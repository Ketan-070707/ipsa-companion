# Contributing

Start with [architecture](docs/architecture.md) and [the handoff](docs/collaboration/HANDOFF.md). Work in a dedicated directory using Node.js 24 or 26 and Python 3.11+. Keep fixtures synthetic, UI labels in French, calculations deterministic and external integrations optional.

```sh
npm ci --ignore-scripts
npm test
python -m unittest discover -s tests
npm run build
python backend/server.py
```

With the server running, use a second terminal and run `npm run e2e` with Google Chrome installed. CI uses Playwright Chromium. `npm run dev` is suitable for UI iteration. Browser storage varies by origin. Production-only features include the service worker, Ollama and Noor.

To regenerate screenshots, run `node scripts/screens.mjs` and inspect the synthetic pages in .scratch. The video script requires Playwright's FFmpeg and writes docs/demo.webm and docs/dark.png. Review media before publishing.

Write a regression test for behavior changes. Review staged files, run git diff --cached --check and document new limitations. Avoid changes to other repositories. A license decision is pending. Submit only material you are entitled to share.
