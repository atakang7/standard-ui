# OAI (standard-ui)

A Claude Code-style web UI for [Axon](https://github.com/atakang7/axon) coding agents, powered only by OpenRouter.

```
browser ── Shell ─┬─ Session view ──► /api/axon/workspace ──► Axon (latest @main) ──► OpenRouter
                  └─ Orchestrator ──► /api/orchestrator ──► OpenRouter ⇄ tools ──► Axon agents
```

- **Sessions:** one Axon agent per project folder. The transcript shows every thinking block, tool call (args and output) and reply.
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
| `components/session-view.tsx` | Axon session: polls snapshots, sends commands |
| `components/orchestrator-view.tsx` | Streams orchestrator NDJSON |
| `components/transcript.tsx` | Claude Code-style turns, tool rows, status line |
| `app/api/_lib/axon-workspace.ts` | Axon process runtime |
| `app/api/_lib/orchestrator-tools.ts` | Tools the orchestrator can call |
| `app/api/_lib/openrouter.ts` | Key, model list, completions |
| `scripts/setup-axon.mjs` | Installs Axon `@main` |

## License

MIT
