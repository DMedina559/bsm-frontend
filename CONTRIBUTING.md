# Contributing to BSM Frontend

Thank you for contributing to `bsm-frontend`!

## Getting Started

Requires Node.js (`^22.13.0 || >=24`).

```bash
npm install
pre-commit install
```

## Architecture & Standards

- **Separation of responsibilities**:
  - `frontend/` and `packages/frontend` own UI presentation, state management, and user interaction.
  - `packages/api-client`, `packages/runtime`, and `packages/storage` own reusable transport, runtime, and storage abstractions.
  - `python/` owns static asset packaging only.
  - Communicate with the backend exclusively through `@bedrock-server-manager/api-client` and `@bedrock-server-manager/runtime`.
- **Generated code**: Never hand-edit generated OpenAPI client files. Update `packages/api-client/src/generated/openapi.json` and run `npm run api:generate`.
- **Formatting, linting & typing**: Follow the workspace `prettier`, `eslint`, and TypeScript checks.
- **Edge cases & reliability**: Cover loading/empty/error states, permission-gated actions, WebSocket reconnects, accessibility, and responsive layouts. Never weaken dependency constraints or commit real tokens, credentials, or private server URLs.

## Testing & Validation

**Prefer integration tests where possible** (exercising rendered component workflows, user interactions, and runtime/storage integration with Vitest / Testing Library), supplemented by focused unit and tooling tests for pure logic, error states, and edge cases.

```bash
npm run check
pre-commit run --all-files
```

(`npm run check` runs `build:packages`, `api:check`, `lint`, `typecheck`, and `test`.)

## AI-Assisted Contributions

AI tools are allowed when contributing to this repository, provided the following boundaries are respected:

- **Full contributor ownership**: You are responsible for every line of code, test, and documentation you submit.
- **Read and understand everything**: Review all AI-generated code line by line and be able to explain how it works during PR review.
- **Verify locally**: Run the build, lint, typecheck, tests, and real UI flows locally yourself before opening a PR.
- **Keep changes focused**: Avoid unreviewed bulk changes or speculative refactors outside the scope of your PR.
- **Disclosure & clean history**: Note substantial AI assistance in the PR description when helpful for reviewers, and never include chat transcripts or prompt-specific language in commits, code comments, or docs.
- **Licensing & security**: Respect project licensing and never include real credentials, tokens, or private data in prompts or submitted files.

## Pull Requests & Commits

- Branch from `dev` (`feature/...`, `fix/...`) and target `dev`.
- Prefer smaller, focused, logical commits over a single monolithic commit that bundles everything at once; each commit should represent one coherent unit of change.
- Format commit messages and PR titles using [Conventional Commits](https://www.conventionalcommits.org/): `<type>(<optional-scope>)<!>: <lowercase concise summary>` (use `!` for breaking changes).
- Structure PR descriptions with `## Summary`, `## Breaking Changes` (when applicable), and `## Verification`.
- Keep commits, PRs, comments, and docs strictly about what the code changes do and why.
