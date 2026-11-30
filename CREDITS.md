# Credits and licenses

All code in this repository was written during the hackathon hacking period. It is released under the MIT License (see `LICENSE`).

## Open-source packages

| Package | Version | License | Use | Link |
|---|---|---|---|---|
| @anthropic-ai/sdk | 1.14.0 | Apache-2.0 | Calling the Claude API | https://github.com/anthropics/anthropic-sdk-typescript |
| express | 5.3.0 | MIT | Web server | https://github.com/expressjs/express |
| zod | 4.6.7 | MIT | Schema for structured study-set output | https://github.com/colinhacks/zod |
| @anthropic-ai/bedrock-sdk | 1.1.3 | Apache-2.0 | Calling Claude on Amazon Bedrock | https://github.com/anthropics/anthropic-sdk-typescript |
| @aws-sdk/client-polly | 3.1181.0 | Apache-2.0 | Text-to-speech with Amazon Polly | https://github.com/aws/aws-sdk-js-v3 |
| dotenv | 18.0.10 | BSD-2-Clause | Loading the API key from `.env` | https://github.com/motdotla/dotenv |

Each package's full license text ships inside its folder in `node_modules/` after `npm install`.

## AI services and tools

- **Claude (Anthropic) on Amazon Bedrock** powers the app at runtime: summaries, flashcards, quizzes and chat. It's used under the AWS Service Terms and Anthropic's model terms on Bedrock. It can also run through the Anthropic API under Anthropic's Commercial Terms.
- **Amazon Polly (AWS)** generates the read-aloud audio at runtime. The audio is created on demand and isn't stored in this repository.
- **Claude Code (Anthropic)** helped write this project's code. Under Anthropic's terms the user owns the outputs. All code was reviewed and is submitted by the team.

## Art, fonts and icons

No third-party images or fonts are used. The UI uses the system font and Unicode emoji characters rendered by the user's own device.

## Sample content

The demo-mode study set about photosynthesis (`demo.js`) was written for this project and covers general textbook knowledge.
