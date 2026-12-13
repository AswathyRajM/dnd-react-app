# AGENTS.md

## Project

A Jira-like notes and issue tracker, built as a portfolio project.
We are upgrading an existing React drag-and-drop app that stores data in localStorage.
Do not rewrite it from scratch. Reuse the working components.

## Stack

- Frontend: React + Vite, TanStack Query, React Router, Tiptap (hosted on Vercel)
- Backend: FastAPI, Pydantic, SQLAlchemy 2.0, Alembic (hosted on Render)
- Database: PostgreSQL (Neon in production)
- Tooling: uv, Ruff, pytest, Vitest
- Current state: JavaScript, React 19, React Router 7, react-icons, Vite 7, ESLint.
- Not installed yet: TypeScript, Vitest, TanStack Query, Tiptap, any drag-and-drop library.
- Add each of these only when a task needs it, after asking.
- Keep the current drag-and-drop code unless there is a clear reason to change it.

## Structure

- frontend/ React app
- backend/app/ routers/, models/, schemas/, services/
- backend/tests/
- docs/ plan.md and decisions.md

## How to work

- Before changing code, read the relevant files and propose a short plan. Wait for approval.
- One small feature per task. Keep diffs focused.
- Run lint and tests before saying a task is done. Report anything that failed.
- Ask before adding a dependency, changing the database schema or deleting files.
- I am new to FastAPI: briefly explain backend choices.

## Code rules

- New frontend code is TypeScript. Convert old files only when editing them.
- Components never call localStorage or fetch directly. They go through a data layer.
- Generate the API client from the OpenAPI schema. Do not hand-write API types.
- Every schema change has an Alembic migration.
- Keep routers thin. Business logic goes in services.
- No blocking calls inside async routes.

## Security

- Never commit secrets. Use .env and keep .env.example up to date.
- Every query for user data checks that the current user has access.
- Validate all input on the server.

## Migration order

1. Document current features in docs/plan.md.
2. Add tests for current behaviour.
3. Move all localStorage access into one data module. No behaviour change.
4. Build the FastAPI CRUD API and database, including card order.
5. Switch the data module to the API, with loading and error states.
6. Add a one-time import of existing localStorage data.
7. Add auth and per-user permissions. Do not deploy publicly before this.
8. Add notes, links between notes and issues, and highlight-to-ticket.
