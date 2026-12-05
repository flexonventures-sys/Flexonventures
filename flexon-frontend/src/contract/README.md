# src/contract

Zod schemas for every entity, every API payload and every realtime event, with the TypeScript types inferred from them (`z.infer`). This is the single source of truth for data shapes (decision L-05): `src/api` adapters, the mock data and every view import from `@/contract`, and the backend engineer reads `docs/api-contract.md`, which is generated from these files (`npm run docs:api`).

- `rules.ts` holds the engine-facing schemas and belongs to the engine tester (D-10). The other files import from it and never copy it; `index.ts` re-exports the names API callers meet.
- Ids are branded strings (`ids.ts`), money is integer paise, instants are UTC ISO strings shown in the tournament's venue time zone (`common.ts`).
- Errors are a closed set of stable codes (`errors.ts`); the sentence for a code lives in `src/copy`.
- No read schema holds a PIN, a login code or a link token. `src/api/__tests__/contract.test.ts` checks it.
- Change a schema, the client, the mock, the Supabase stub and the doc together, and add first: to change or remove a field, list and update every caller.
