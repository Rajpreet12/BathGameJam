import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { demoStudySet, demoChatReply } from "./demo.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const DEMO_MODE = !process.env.ANTHROPIC_API_KEY;

// Server-side refusal fallback: if the main model declines, the API retries on a fallback model.
const FALLBACK = { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };

const client = DEMO_MODE ? null : new Anthropic();
const app = express();
app.use(express.json({ limit: "35mb" }));
app.use(express.static(path.join(here, "public")));

const StudySet = z.object({
  title: z.string(),
  summary: z.string(),
  keyPoints: z.array(z.string()),
  flashcards: z.array(z.object({ front: z.string(), back: z.string() })),
  quiz: z.array(
    z.object({
      question: z.string(),
      options: z.array(z.string()),
      answerIndex: z.number().int(),
      explanation: z.string(),
    }),
  ),
});

const SYSTEM = `You are Study Buddy, a patient tutor helping a student learn from their own study material.
Stay faithful to the material: don't invent facts that aren't in it. If something is unclear or missing, say so.
Write in plain, friendly language a high-school or university student would understand.`;

/** Turn the client's material ({kind:"text", text} or {kind:"pdf", data, name}) into content blocks. */
function materialBlocks(material) {
  if (material?.kind === "pdf" && typeof material.data === "string") {
    return [
      {
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: material.data },
        title: material.name || "Study material",
        cache_control: { type: "ephemeral" },
      },
    ];
  }
  if (material?.kind === "text" && material.text?.trim()) {
    return [
      {
        type: "text",
        text: `<study_material>\n${material.text}\n</study_material>`,
        cache_control: { type: "ephemeral" },
      },
    ];
  }
  return null;
}

function sendError(res, err) {
  console.error(err);
  let status = 500;
  let message = "Something went wrong talking to Claude.";
  if (err instanceof Anthropic.AuthenticationError) {
    status = 401;
    message = "Your Anthropic API key was rejected. Check ANTHROPIC_API_KEY in .env.";
  } else if (err instanceof Anthropic.RateLimitError) {
    status = 429;
    message = "Rate limited by the API. Wait a moment and try again.";
  } else if (err instanceof Anthropic.BadRequestError) {
    status = 400;
    message = `The request was rejected: ${err.message}`;
  } else if (err instanceof Anthropic.APIError) {
    status = err.status || 502;
    message = `Claude API error: ${err.message}`;
  } else if (err?.userMessage) {
    status = 400;
    message = err.userMessage;
  }
  if (!res.headersSent) res.status(status).json({ error: message });
  else res.end(`\n\n[Error: ${message}]`);
}

app.get("/api/status", (_req, res) => {
  res.json({ demoMode: DEMO_MODE, model: MODEL });
});

app.post("/api/study", async (req, res) => {
  const { material, cards = 10, questions = 6 } = req.body || {};
  const blocks = materialBlocks(material);
  if (!blocks) return res.status(400).json({ error: "Add some notes or upload a file first." });

  if (DEMO_MODE) return res.json(demoStudySet());

  try {
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      ...FALLBACK,
      output_config: { effort: "medium", format: betaZodOutputFormat(StudySet) },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            ...blocks,
            {
              type: "text",
              text: `Build a study set from the material above:
- title: a short title for the topic
- summary: 1-3 short paragraphs covering the big ideas
- keyPoints: 5-8 one-sentence takeaways
- flashcards: about ${cards} cards. Front is a question or term, back is a concise answer
- quiz: about ${questions} multiple-choice questions with exactly 4 options each, answerIndex is the 0-based index of the correct option, and explanation says why it is right
Mix easy recall with questions that test understanding.`,
            },
          ],
        },
      ],
    });

    if (response.stop_reason === "refusal") {
      return res.status(422).json({ error: "Claude couldn't make a study set from this material." });
    }
    if (!response.parsed_output) {
      return res.status(502).json({ error: "Claude's answer was cut off or malformed. Try shorter material." });
    }
    res.json(response.parsed_output);
  } catch (err) {
    sendError(res, err);
  }
});

app.post("/api/chat", async (req, res) => {
  const { material, history = [] } = req.body || {};
  const blocks = materialBlocks(material);
  if (!blocks) return res.status(400).json({ error: "Add some notes or upload a file first." });

  const turns = history
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-20);
  if (!turns.length || turns[turns.length - 1].role !== "user") {
    return res.status(400).json({ error: "Ask a question first." });
  }

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");

  if (DEMO_MODE) {
    const reply = demoChatReply(turns[turns.length - 1].content);
    for (const word of reply.split(/(\s+)/)) {
      res.write(word);
      await new Promise((r) => setTimeout(r, 15));
    }
    return res.end();
  }

  // The material rides along in the first user turn so it can be cached across the conversation.
  const messages = turns.map((m, i) =>
    i === 0 ? { role: "user", content: [...blocks, { type: "text", text: m.content }] } : { role: m.role, content: m.content },
  );

  try {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 8000,
      ...FALLBACK,
      output_config: { effort: "low" },
      system: `${SYSTEM}
Answer the student's questions about the material. Keep answers short (under 200 words) unless they ask for more.
When it helps, end with a quick check-for-understanding question. Use simple Markdown (bold, lists) sparingly.`,
      messages,
    });
    stream.on("text", (delta) => res.write(delta));
    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal") res.write("\n\n[Claude declined to answer that one.]");
    res.end();
  } catch (err) {
    sendError(res, err);
  }
});

app.listen(PORT, () => {
  console.log(`Study Buddy running at http://localhost:${PORT}`);
  if (DEMO_MODE) console.log("No ANTHROPIC_API_KEY found: running in demo mode with sample answers.");
});
