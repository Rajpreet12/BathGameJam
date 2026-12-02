# Study Buddy ✦

An AI study partner. Paste your notes or upload a PDF, and Study Buddy turns them into:

- **A summary** and key points
- **Flashcards** you can flip, shuffle and move through with the keyboard
- **A multiple-choice quiz** with explanations and a score
- **An "Ask" chat** that answers from your notes first, and still helps with questions beyond them (clearly marked), streamed live
- **🔊 Read-aloud** for summaries, flashcards, quiz questions and chat answers, using Amazon Polly

**💼 Interview prep mode:** upload your resume (and optionally a job description) to get:

- **Scenario-based interview questions** tied to your real projects, jobs and skill gaps, each with why it's asked, how to answer and a sample answer
- **Practice** with typed or spoken answers (🎤 browser speech recognition) and a 1-10 score, specific fixes and a stronger rewrite
- **An interview coach chat** for tricky questions or a mock interview

**Live demo:** https://dqt8byqqgdzcv.cloudfront.net

It runs on **Claude through Amazon Bedrock** (Haiku 4.5 for everyday features, Sonnet 4.6 for interview questions) (or the Anthropic API) and **Amazon Polly** for speech.

## Run it

Requires Node.js 20 or later and an AWS account with Claude enabled in Amazon Bedrock.

```bash
npm install
cp .env.example .env     # defaults to Bedrock in us-east-1
npm start
```

Open http://localhost:3000.

The app uses your normal AWS credentials (`aws configure`, `aws sso login`, environment variables or `AWS_PROFILE`). The IAM user or role needs `bedrock:InvokeModel`, `bedrock:InvokeModelWithResponseStream` and `polly:SynthesizeSpeech`.

**Options** (in `.env`):

| Setting | What it does |
|---|---|
| `AI_PROVIDER` | `bedrock` (default), `anthropic` (needs `ANTHROPIC_API_KEY`), or `demo` (sample answers, no AI) |
| `CLAUDE_MODEL` | Model for study sets, chat and answer feedback. Defaults to Claude Haiku 4.5 on Bedrock (`us.anthropic.claude-haiku-4-5-20251001-v1:0`), which is about 3x cheaper than Sonnet. IDs starting with `anthropic.` (e.g. `anthropic.claude-opus-5-5`) use the newer Claude in Amazon Bedrock endpoint |
| `INTERVIEW_MODEL` | Model for writing interview question sets. Defaults to Claude Sonnet 4.6 (`us.anthropic.claude-sonnet-4-6`), which handles that long, detailed task more reliably |
| `POLLY_VOICE`, `POLLY_ENGINE` | Polly voice (default `Joanna`) and engine (default `generative`, falls back to `neural`) |
| `POLLY=off` | Use the browser's built-in voice instead of Polly |

## How it works

- `server.js` is a small Express server:
  - `POST /api/study` sends the material to Claude with a Zod schema (structured outputs), so the summary, flashcards and quiz always come back as valid JSON.
  - `POST /api/chat` streams Claude's answer back as plain text.
  - `POST /api/speak` turns text into speech with Amazon Polly and returns an MP3.
  - `POST /api/interview` turns a resume (plus optional job description) into structured interview questions.
  - `POST /api/feedback` scores a practice answer and suggests improvements.
- PDFs are sent to Claude directly as document blocks, so no PDF parsing library is needed.
- The material is marked for **prompt caching**, so follow-up chat questions about the same notes are cheaper and faster.
- `public/` holds the frontend: plain HTML, CSS and JavaScript with no build step. It supports light and dark mode and keyboard controls.

## License

MIT. See [LICENSE](LICENSE). Third-party packages and services are listed in [CREDITS.md](CREDITS.md).
