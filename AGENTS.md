# BSM Frontend — Agent & Contributor Guide

Follow [CONTRIBUTING.md](CONTRIBUTING.md) when modifying this repository.

This workspace contains the BSM Web UI (`frontend/`), shared TypeScript packages (`packages/api-client`, `packages/frontend`, `packages/runtime`, `packages/storage`), and the Python asset wrapper (`python/`).

## Architecture & Separation of Responsibilities

- **UI (`frontend/`, `packages/frontend`)**: Presentation, state management, and user interaction only. Communicate with the backend exclusively through `@bedrock-server-manager/api-client` and `@bedrock-server-manager/runtime`.
- **Shared packages (`packages/*`)**: Keep transport, runtime, and storage abstractions decoupled from app-specific UI views so downstream consumers (such as Home Assistant cards) can reuse them cleanly.
- **Python wrapper (`python/`)**: Packaging and static asset serving only — no backend business logic.
- Keep Web UI behavior consistent with backend API contracts and CLI capabilities.

## Code Quality, Edge Cases & Standards

- Inspect existing components, hooks, and package boundaries before editing.
- Account for edge cases: loading/empty/error states, permission-gated UI controls, WebSocket disconnects/reconnects, stale or partial API responses, concurrent actions, keyboard/accessibility behavior, and responsive layouts.
- Follow `prettier`, `eslint`, and strict TypeScript checks across all workspaces (`eslint.config.js`, `prettier.config.js`).
- **Never hand-edit generated OpenAPI client code**: update `packages/api-client/src/generated/openapi.json` from the backend contract and run `npm run api:generate`.
- Never weaken dependency constraints, and never commit real credentials, tokens, or private server URLs.

## Testing & Verification

- **Prefer integration tests where possible** (exercising rendered component workflows, user interactions, and runtime/storage integration with Vitest / Testing Library), supplemented by focused unit and tooling tests for pure logic, error states, and edge cases.
- Run before submitting:

```sh
npm run check
pre-commit run --all-files
```

(`npm run check` runs `build:packages`, `api:check`, `lint`, `typecheck`, and `test`.)

## Git, Commits & Pull Requests

- Branch from `dev` (`feature/...`, `fix/...`) and target `dev`.
- Prefer smaller, focused, logical commits over a single monolithic commit that bundles everything at once; each commit should represent one coherent unit of change.
- Use Conventional Commits for commit messages and PR titles (`<type>(<optional-scope>)<!>: <lowercase concise summary>`), with `!` for breaking changes.
- Format PR descriptions with `## Summary`, `## Breaking Changes` (when applicable), and `## Verification` (exact commands run).
- Keep commits, PRs, code comments, and docs strictly about what the code changes do and why — never include chat-specific language or internal tracking references.
