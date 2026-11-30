# Study Buddy ✦

An AI study partner. Paste your notes or upload a PDF, and Study Buddy turns them into:

- **A summary** and key points
- **Flashcards** you can flip, shuffle and move through with the keyboard
- **A multiple-choice quiz** with explanations and a score
- **An "Ask" chat** that answers questions using only your material, streamed live

It's powered by Claude (`claude-opus-5-5`) through the Anthropic API.

## Run it

Requires Node.js 20 or later.

```bash
npm install
cp .env.example .env     # then paste your ANTHROPIC_API_KEY into .env
npm start
```

Open http://localhost:3000.

**No key yet?** Just run `npm start`. The app starts in **demo mode** with a sample study set, so you can try the interface.

## How it works

- `server.js` is a small Express server with two endpoints:
  - `POST /api/study` sends the material to Claude with a Zod schema (structured outputs), so the summary, flashcards and quiz always come back as valid JSON.
  - `POST /api/chat` streams Claude's answer back as plain text.
- PDFs are sent to Claude directly as document blocks, so no PDF parsing library is needed.
- The material is marked for **prompt caching**, so follow-up chat questions about the same notes are cheaper and faster.
- **Refusal fallback** is turned on: if Claude declines a request, the API automatically retries it on a fallback model.
- `public/` holds the frontend: plain HTML, CSS and JavaScript with no build step. It supports light and dark mode.

## License

MIT. See [LICENSE](LICENSE). Third-party packages and AI tools are listed in [CREDITS.md](CREDITS.md).
