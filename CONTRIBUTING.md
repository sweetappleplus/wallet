# Contributing

## Conventions

- TypeScript with `strictNullChecks`; no `any`.
- Code, comments, commit messages and documentation are in English.
- Money is `Decimal` end to end (`DECIMAL(18,2)` in PostgreSQL, `Prisma.Decimal`
  in code, the `Decimal` scalar on the wire). Never a `number`.
- Every rule that protects money (positive amounts, no overdraft, one
  transaction per idempotency key) is enforced by the database, not only by
  application code.
- Design decisions and their reasoning go to [`DECISIONS.md`](DECISIONS.md).

## Workflow

```bash
npm ci                      # installs and generates the Prisma client
cp .env.example .env        # point DATABASE_URL at a local PostgreSQL
npm run migrate:deploy      # apply migrations
npm run start:dev           # http://localhost:3000/graphql

npm run lint                # eslint + prettier (fixes in place)
npm run typecheck
npm test                    # unit tests, no database needed
make up background=yes      # full stack in Docker (db, migrate, 2 x app, nginx)
make e2e                    # end-to-end tests against the stack
```

Before opening a merge request: `npm run lint`, `npm run typecheck`, `npm test`
and `make e2e` must pass.

## Database changes

- Change `prisma/schema.prisma`, then `npm run migrate:dev -- --name <what>`
  to generate the migration. Review the SQL; add by hand what Prisma cannot
  express (CHECK constraints, `setval`, data fixes).
- Never edit a migration that may have been applied somewhere. Add a new one.
- Keep every migration safe to run while the previous version of the app is
  still serving traffic (add columns as nullable or with defaults; drop in a
  later release).

## Commits

- Imperative subject, capitalized, no trailing period, at most 72 characters:
  `Add transfer mutation`.
- One logical change per commit; formatting and behaviour do not mix.
- The body explains why, wrapped at 72 characters.
