<p align="center">
  <a href="./docs/hero.svg">
    <img src="./docs/hero.svg" alt="standard-ui provider-agnostic chat workspace" width="1100">
  </a>
</p>

<h1 align="center">standard-ui</h1>

<p align="center">
  <strong>Provider adapters at the edge. Session-owned history in the client. Local runtime state by default.</strong>
</p>

<p align="center">
  Axon agents · Ollama · OpenAI-compatible APIs · Anthropic · custom gateways
</p>

<p align="center">
  <a href="https://github.com/atakang7/standard-ui/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/atakang7/standard-ui/actions/workflows/ci.yml/badge.svg"></a>
  <a href="./LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-1f6feb.svg"></a>
  <img alt="Next.js 14" src="https://img.shields.io/badge/Next.js-14-111111?logo=nextdotjs&logoColor=white">
  <img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white">
</p>

<p align="center">
  <a href="#runtime">Runtime</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#project-contracts">Contracts</a> ·
  <a href="#docs">Docs</a>
</p>

`standard-ui` is a provider-agnostic chat workspace for local and hosted model backends. Its core contract is narrow: keep provider differences at the API boundary, preserve saved thread history, and avoid turning local runtime state into a managed platform.

## Runtime

Development:

```bash
npm run setup
```

Open `http://localhost:3000`.

| Need | Command |
| --- | --- |
| npm dev | `npm install && npm run dev` |
| Axon runtime | `npm run setup:axon` once, then `npm run dev` |
| Docker | `docker compose up --build` |
| Production | `npm install && npm run prod` |

## Configuration

Use `.env` only for non-default backends:

```bash
cp .env.example .env
```

| Backend | Minimum config |
| --- | --- |
| Ollama | none by default; set `OLLAMA_BASE_URL` only when needed |
| OpenAI-compatible | `OPENAI_ENABLED=true`, `OPENAI_BASE_URL`, `OPENAI_API_KEY` |
| Anthropic | `ANTHROPIC_ENABLED=true`, `ANTHROPIC_API_KEY` |
| Axon | an Axon config plus `npm run setup:axon` (the Docker image includes Axon) |

Docker defaults Ollama to `http://host.docker.internal:11434` so a container can talk to a host Ollama process.

When Axon's normal `.env` contains `OPENROUTER_API_KEY`, standard-ui automatically exposes OpenRouter as its chat backend using that same server-side credential. The key is never copied into browser storage or returned by an API.

### Axon

Axon powers **Work** mode through its ACP transport. Switch between **Chat** and **Work** directly in the composer. Add local folders under **Settings → Axon projects**; Work mode shows a project picker and starts Axon directly in that folder. Each chat-and-project pair gets its own durable Axon session and tool workspace. The UI forwards streamed answers, reasoning, tool calls, cancellation, and attachments. Axon continues to own its model/tool loop, MCP servers, retries, context pruning, memory, background processes, and on-disk session data.

For native development, install the pinned Axon binary into the ignored runtime directory:

```bash
npm run setup:axon
```

To build the exact source checkout you are working on:

```bash
AXON_SOURCE_DIR=/path/to/axon npm run setup:axon
```

Axon reads its normal `axon.yaml` and `.env`. Override discovery with `AXON_CONFIG` and `AXON_ENV`; `AXON_WORKDIR` supplies the initial default project, while additional projects are managed in the UI. `AXON_COMMAND` and `AXON_ARGS_JSON` can point standard-ui at another ACP-compatible Axon build. Set `AXON_ENABLED=false` to hide the backend.

Runtime session and attachment data stays in `.standard-ui/axon/`, which is gitignored. In Docker Compose, the repository is available to Axon at `/workspace`, and the Axon binary is included in the image.

## Project Contracts

- Thread history is persisted session data; request history is derived and may be windowed.
- Provider-specific payloads stay behind `/api/backends`, `/api/models`, and `/api/chat`.
- Custom gateways live in `.standard-ui/provider-plugins.json`, not in hardcoded UI branches.
- Uploads and provider plugins live in `.standard-ui`; selected UI state lives in browser storage.
- Engineering rules live in [`docs/engineering.md`](./docs/engineering.md) and [`docs/frontend-state.md`](./docs/frontend-state.md).

Supported backend shapes:

| Backend | Model list | Chat |
| --- | --- | --- |
| OpenAI-compatible | `GET /models` | `POST /chat/completions` |
| Anthropic | `GET /models` | `POST /messages` |
| Ollama | `GET /api/tags` | `POST /api/chat` |
| Custom gateway | `modelsPath` | `chatPath` |
| Axon | configured by Axon | ACP over stdio |

Custom provider schema: [`app/api/_lib/provider-plugins.ts`](./app/api/_lib/provider-plugins.ts).

## Repo Map

- [`app/api/_lib/backends.ts`](./app/api/_lib/backends.ts): provider translation
- [`hooks/use-chat-threads.ts`](./hooks/use-chat-threads.ts): thread lifecycle
- [`hooks/use-chat-streaming.ts`](./hooks/use-chat-streaming.ts): request streaming
- [`lib/thread-storage.ts`](./lib/thread-storage.ts): local thread persistence guard
- [`components/chat`](./components/chat): chat surface
- [`docs/frontend-state.md`](./docs/frontend-state.md): frontend state contract

## Docs

- [`CONTRIBUTING.md`](./CONTRIBUTING.md)
- [`SECURITY.md`](./SECURITY.md)
- [`CHANGELOG.md`](./CHANGELOG.md)
- [`docs/engineering.md`](./docs/engineering.md)

## License

MIT. See [`LICENSE`](./LICENSE).
