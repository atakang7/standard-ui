# OAI (standard-ui)

A Claude Code-style web UI for [Axon](https://github.com/atakang7/axon) coding agents, powered only by OpenRouter.

```
browser ── Shell ─┬─ Axon frame ───► /api/axon/workspace ──► one Axon per thread ──► OpenRouter
                  ├─ Chat ─────────► /api/chat ────────────► OpenRouter
                  └─ Orchestrator ──► /api/orchestrator ──► OpenRouter ⇄ tools ──► Axon agents
```

- **Projects:** Axon's own UI on a project folder, history included. `+` runs another Axon on the same folder; each thread is its own process and chat, and stays until closed.
- **Chats:** a plain conversation with a model: no project, no tools.
- **Orchestrator:** an OpenRouter model that plans work and drives Axon agents across your projects.
- **Models:** any OpenRouter model, searchable from the composer.

## Run

```
npm install
npm run dev        # predev installs the latest Axon (needs Go)
```

The OpenRouter key is read from `~/.config/axon/.env`, the same file Axon uses. `OPENROUTER_API_KEY` in the environment is the fallback.

## Map

| Path | What |
| --- | --- |
| `components/shell.tsx` | Layout, view state, projects |
| `components/axon-frame.tsx` | Axon's webview for one thread: polls snapshots, sends commands |
| `components/chat-view.tsx` | Plain model chat |
| `components/orchestrator-view.tsx` | Streams orchestrator NDJSON |
| `components/transcript.tsx` | Claude Code-style turns, tool rows, status line |
| `app/api/_lib/axon-agents.ts` | A project's threads |
| `app/api/_lib/axon-workspace.ts` | Axon process runtime |
| `app/api/_lib/axon-runtime-env.ts` | Axon data folder, binary, first-run credentials, launches |
| `app/api/_lib/axon-disk-sessions.ts` | Chats on disk: scan, per-agent file names, open chat |
| `app/api/_lib/axon-tool-events.ts` | Tool call, usage and goal normalization |
| `app/api/_lib/axon-message-slim.ts` | Clipping messages and serving pasted image previews |
| `app/api/_lib/orchestrator-tools.ts` | Tools the orchestrator can call |
| `app/api/_lib/openrouter.ts` | Key, model list, completions |
| `scripts/setup-axon.mjs` | Installs the latest Axon release |

## License

MIT
