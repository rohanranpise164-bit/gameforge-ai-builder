# GameForge AI Studio

A full-stack starter for an AI game-building studio. It includes a browser game prototype builder and a Core Agent that can research the web and discover open-source GitHub projects.

## Run locally

1. Install Node.js 20.9 or newer.
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env.local` and set `OPENROUTER_API_KEY` to a key from [OpenRouter](https://openrouter.ai/).
4. Start the development server with `npm run dev`, then open http://localhost:3000.

The API key is read only by the server route and is never sent to the browser. The generated prototype is saved in browser local storage and previewed in a sandboxed iframe. The AI model may change availability; choose a model enabled for your OpenRouter account in `app/page.tsx` and `app/api/agent/route.ts`.

## Features

- Generate self-contained HTML game prototypes with a selectable engine and genre.
- Preview, inspect, copy, and download generated games.
- Ask the Core Agent for project planning, implementation help, web research, and GitHub discovery.
- Keep prompts and prototypes local to the browser; no account or database is required.

The supplied HTML was treated as a visual and feature reference. Its embedded encrypted payload and client-side API integrations are not imported.

## Deploy to GitHub Pages + Render

The GitHub Pages build is a static frontend; Render runs the Next.js API so the OpenRouter key remains server-side.

1. In Render, create a new **Blueprint** from this repository and set `OPENROUTER_API_KEY` when prompted. The included `render.yaml` configures the `https://gameforge-ai-builder.onrender.com` API and restricts browser requests to this GitHub Pages origin.
2. In GitHub, open **Settings → Pages**, select **GitHub Actions** as the build and deployment source, and save.
3. In **Actions → Deploy GitHub Pages**, choose **Run workflow**. The workflow exports the static site to `out` and publishes it at https://rohanranpise164-bit.github.io/gameforge-ai-builder/.
4. If Render assigns a different service URL, update `NEXT_PUBLIC_AGENT_API_URL` in `.github/workflows/deploy-pages.yml` and the `ALLOWED_ORIGINS` value in `render.yaml`, then push again.

The first Pages deployment may require enabling **Settings → Pages → Build and deployment → GitHub Actions** in the repository. The frontend is served at the project path `/gameforge-ai-builder/`.
