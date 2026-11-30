import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { AnthropicBedrock, AnthropicBedrockMantle } from "@anthropic-ai/bedrock-sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { PollyClient, SynthesizeSpeechCommand } from "@aws-sdk/client-polly";
import { demoStudySet, demoChatReply } from "./demo.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

// AI_PROVIDER: "bedrock" (default, uses your AWS credentials), "anthropic" (uses ANTHROPIC_API_KEY) or "demo".
let PROVIDER = (process.env.AI_PROVIDER || "bedrock").toLowerCase();
if (PROVIDER === "anthropic" && !process.env.ANTHROPIC_API_KEY) PROVIDER = "demo";
const DEMO_MODE = PROVIDER === "demo";
const AWS_REGION = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1";

// On Bedrock, "anthropic.*" IDs (e.g. anthropic.claude-opus-5-5) use the newer Claude in Amazon Bedrock
// endpoint, and inference-profile IDs (e.g. us.anthropic.claude-sonnet-4-6) use bedrock-runtime.
const MODEL =
  process.env.CLAUDE_MODEL || (PROVIDER === "bedrock" ? "us.anthropic.claude-sonnet-4-6" : "claude-opus-5-5");

function makeClient() {
  if (DEMO_MODE) return null;
  if (PROVIDER !== "bedrock") return new Anthropic();
  const opts = { awsRegion: AWS_REGION, ...(process.env.AWS_PROFILE && { awsProfile: process.env.AWS_PROFILE }) };
  return MODEL.startsWith("anthropic.") ? new AnthropicBedrockMantle(opts) : new AnthropicBedrock(opts);
}
const client = makeClient();

// Server-side refusal fallback (Anthropic API only; Bedrock doesn't offer it): if the main
// model declines, the API retries on a fallback model.
const FALLBACK =
  PROVIDER === "anthropic" ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {};
// Amazon Polly read-aloud. Set POLLY=off to disable; the browser then falls back to its built-in voice.
const POLLY_ENABLED = (process.env.POLLY || "on").toLowerCase() !== "off";
const POLLY_VOICE = process.env.POLLY_VOICE || "Joanna";
const POLLY_ENGINE = process.env.POLLY_ENGINE || "generative";
const polly = POLLY_ENABLED
  ? new PollyClient({ region: process.env.POLLY_REGION || AWS_REGION, ...(process.env.AWS_PROFILE && { profile: process.env.AWS_PROFILE }) })
  : null;

const app = express();
// Visitors arrive via CloudFront, then the Elastic Beanstalk nginx proxy: trust both hops so req.ip is the visitor.
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS) || 2);
app.use(express.json({ limit: "35mb" }));

// Simple per-visitor rate limits so a public demo can't run up the AWS bill.
// Override with e.g. LIMIT_STUDY=20 (requests per visitor per hour); set RATE_LIMIT=off to disable.
const LIMITS = {
  study: Number(process.env.LIMIT_STUDY) || 15,
  chat: Number(process.env.LIMIT_CHAT) || 60,
  speak: Number(process.env.LIMIT_SPEAK) || 200,
};
const DAILY_STUDY_CAP = Number(process.env.DAILY_STUDY_CAP) || 300; // across all visitors
const hits = new Map();
let daily = { day: new Date().toDateString(), study: 0 };

function rateLimit(kind) {
  return (req, res, next) => {
    if ((process.env.RATE_LIMIT || "on") === "off") return next();
    const now = Date.now();
    const key = `${kind}:${req.ip}`;
    const recent = (hits.get(key) || []).filter((t) => now - t < 3600_000);
    if (recent.length >= LIMITS[kind]) {
      return res.status(429).json({ error: "You've hit the demo's hourly limit. Please try again a bit later." });
    }
    if (kind === "study") {
      const today = new Date().toDateString();
      if (daily.day !== today) daily = { day: today, study: 0 };
      if (daily.study >= DAILY_STUDY_CAP) {
        return res.status(429).json({ error: "The demo has reached today's limit. Please try again tomorrow." });
      }
      daily.study++;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (!v.some((t) => now - t < 3600_000)) hits.delete(k);
}, 600_000).unref();

const MAX_TEXT_CHARS = 150_000;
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
  if (err?.name === "CredentialsProviderError" || /credential/i.test(err?.message || "") && !(err instanceof Anthropic.APIError)) {
    status = 401;
    message = "No AWS credentials found. Run `aws configure` or `aws sso login`, then restart the server.";
  } else if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    status = err.status;
    message =
      PROVIDER === "bedrock"
        ? `AWS rejected the request: ${err.message}. Check your AWS credentials and that Claude is enabled in Bedrock for ${AWS_REGION}.`
        : "Your Anthropic API key was rejected. Check ANTHROPIC_API_KEY in .env.";
  } else if (err instanceof Anthropic.NotFoundError) {
    status = 404;
    message = `Model ${MODEL} wasn't found. Check CLAUDE_MODEL and that it's available in ${AWS_REGION}.`;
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
  res.json({ demoMode: DEMO_MODE, provider: PROVIDER, model: MODEL, polly: POLLY_ENABLED });
});

/** Strip Markdown and split into Polly-sized chunks (Polly bills up to 3000 characters per request). */
function speechChunks(text, max = 2800) {
  const plain = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[`*_#>]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 6000);
  const sentences = plain.match(/[^.!?]+[.!?]*\s*/g) || [plain];
  const chunks = [];
  let cur = "";
  for (const s of sentences) {
    if ((cur + s).length > max && cur) { chunks.push(cur); cur = ""; }
    cur += s.length > max ? s.slice(0, max) : s;
  }
  if (cur.trim()) chunks.push(cur);
  return chunks;
}

async function synthesize(text, engine) {
  const out = await polly.send(
    new SynthesizeSpeechCommand({ Text: text, OutputFormat: "mp3", VoiceId: POLLY_VOICE, Engine: engine }),
  );
  return Buffer.from(await out.AudioStream.transformToByteArray());
}

app.post("/api/speak", rateLimit("speak"), async (req, res) => {
  if (!POLLY_ENABLED) return res.status(503).json({ error: "Polly is turned off." });
  const text = String(req.body?.text || "");
  const chunks = speechChunks(text);
  if (!chunks.length) return res.status(400).json({ error: "Nothing to read." });
  try {
    const parts = [];
    for (const chunk of chunks) {
      try {
        parts.push(await synthesize(chunk, POLLY_ENGINE));
      } catch (err) {
        // Not every voice supports every engine: fall back to neural.
        if (POLLY_ENGINE === "neural" || err?.name !== "EngineNotSupportedException") throw err;
        parts.push(await synthesize(chunk, "neural"));
      }
    }
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    res.end(Buffer.concat(parts));
  } catch (err) {
    console.error("Polly error:", err?.name, err?.message);
    res.status(502).json({ error: `Amazon Polly couldn't read that: ${err?.message || "unknown error"}` });
  }
});

app.post("/api/study", rateLimit("study"), async (req, res) => {
  const { material, cards = 10, questions = 6 } = req.body || {};
  const blocks = materialBlocks(material);
  if (!blocks) return res.status(400).json({ error: "Add some notes or upload a file first." });
  if (material?.kind === "text" && material.text.length > MAX_TEXT_CHARS) {
    return res.status(413).json({ error: `That's over ${MAX_TEXT_CHARS.toLocaleString()} characters. Try one chapter or topic at a time.` });
  }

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

app.post("/api/chat", rateLimit("chat"), async (req, res) => {
  const { material, history = [] } = req.body || {};
  const blocks = materialBlocks(material);
  if (!blocks) return res.status(400).json({ error: "Add some notes or upload a file first." });
  if (material?.kind === "text" && material.text.length > MAX_TEXT_CHARS) {
    return res.status(413).json({ error: `That's over ${MAX_TEXT_CHARS.toLocaleString()} characters. Try one chapter or topic at a time.` });
  }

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
      system: `You are Study Buddy, a patient tutor. The student has shared their study material, and you answer their questions.
- Base your answer on the material whenever it covers the question.
- If the question goes beyond the material (a related topic, a deeper "why", a real-world example, or a different subject), still answer it from your general knowledge. Start that part with "This isn't in your notes, but..." so the student knows it didn't come from their material.
- If the material and general knowledge disagree, point that out.
- Write in plain, friendly language a high-school or university student would understand.
Keep answers short (under 200 words) unless they ask for more.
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
  if (DEMO_MODE) console.log("Running in demo mode with sample answers.");
  else console.log(`Using ${PROVIDER === "bedrock" ? `Amazon Bedrock (${AWS_REGION})` : "the Anthropic API"} with model ${MODEL}.`);
});
