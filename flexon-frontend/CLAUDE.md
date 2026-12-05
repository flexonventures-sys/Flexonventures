# FLEXON frontend: rules for every session and agent

FLEXON is a sports ecosystem web app: FLEXON home `/`, FLEXON PLAY (Sports Hub) `/play`, organiser `/organiser`, referee `/ref`, team owner `/owner`, and information views `/builds`, `/events`, `/venues`. This folder is self-contained: it is copied out to the backend engineer, so nothing here may depend on files outside it.

## Read first
1. `docs/progress.md`: where the build is, what is next, what is blocked.
2. `docs/decisions.md`: locked decisions (L), resolved contradictions (C), build decisions (D). Never contradict one; to change one, append a row.
3. `docs/feature_list.json`: the feature you are on (deps, acceptance steps, status, evidence).
4. For a screen: its rows in `docs/00-audit.md`, the approved design in `docs/design/` and the references in `reference/`.

## Sources of truth, in order
Locked decisions → `reference/docs/kendu-proposal.pdf` (scope) → `reference/docs/walkthrough.pdf` (rendered in `reference/walkthrough/`) → `reference/prototype/` (behaviour; screenshots in `reference/screens/`, index in `reference/screens/INDEX.md`). Never run prototype JS with node; serving it to a browser is fine.

## Design (approved, D-17)
The approved look is Original+: `docs/design/APPROVED.md` is the law, with the reference demo `docs/design/directions/v2/v2.html` (style `original`) and its README. Scope, roles, rules and data stay as decided. Every visual value lives in `src/theme/tokens.ts`, grouped by style so another style can be added later without touching screens.

## Commands (run from this folder)
- `npm run verify`: typecheck, lint, unit tests, web export. Must be green before any "done". About 15 s warm.
- `npm run build:web` then `npm run serve` (PORT, default 4321): the static export behind the same routing rules nginx will use.
- Parallel agents: set `DIST_DIR=dist-<name>` (and a distinct `PORT`) for `build:web`, `serve` and `e2e` so builds do not overwrite each other.
- Scratch or debug specs go only in `e2e/tmp/` (ignored by typecheck, lint, the suite and git). Never leave debug specs or `console.log` in `e2e/features/`.
- `npm run e2e -- --trace off`: Playwright (1.63.0 pinned; never run `playwright install`). Projects: 390x844, 768x1024, 1440x900.
- `npm test -- <path>`: one unit test file.

## Layout
```
app/            Expo Router routes: thin files that render a screen from src/features
src/theme/      tokens.ts (single source), ThemeProvider, useTheme. Read src/theme/README.md
src/ui/         component kit. Every component appears in /_catalogue in every state
src/features/   screens, grouped by view (home, play, organiser, ref, owner, eco)
src/contract/   Zod schemas: the single source of truth for data shapes (rules.ts = engine types)
src/api/        client.ts (ApiClient), mock/, supabase/ (stub), hooks/
src/lib/        pure engines: scoring, standings, draw, schedule, window, entries, money
src/storage/    storage interface: IndexedDB on web, AsyncStorage on native
e2e/            Playwright specs: e2e/features/<feature-id>.spec.ts, e2e/matchday/
docs/           decisions, audit, feature list, state machines, evidence, design, handover
reference/      proposal, walkthrough, prototype, screenshots. Read-only
scripts/        verify.sh, postexport-pwa.mjs, serve-dist.mjs, stop-hook.sh
```

## Who owns what
| Area | Owner agent | Others may |
|---|---|---|
| `src/lib/**`, `src/contract/rules.ts` | `flexon-engine-tester` (test first) | import only |
| `src/contract/**` (rest), `src/api/**`, `src/storage/**`, `docs/api-contract.md` | `flexon-contract-keeper` | use hooks; request changes |
| `src/ui/**`, `src/features/**`, `app/**` | `flexon-ui-builder` | read |
| `e2e/**`, `docs/evidence/**` | `flexon-qa-verifier` | read |
| design critique reports | `flexon-design-critic` (never edits code) | read |
| plan, briefs, accept or send back, `docs/feature_list.json` status, commits | the conductor (main session) | nobody |

Specialists never spawn other specialists and never commit.

## Hard rules
1. **Done needs evidence.** A feature is done only when `npm run verify` is green, its acceptance steps were run in Playwright, screenshots exist at 390, 768 and 1440 px in light and dark under `docs/evidence/<feature-id>/`, and the design critic passed it. Never write "done" or "should work" for something you did not run.
2. **Screens talk only to `src/api` hooks.** No screen imports the mock adapter, seed data or an engine's internals. Missing method → ask the contract keeper.
3. **Zod is the source of truth.** Types are `z.infer`. A contract change lands in schema, client, mock, stub and `docs/api-contract.md` together.
4. **Engines are pure.** No I/O, no `Date.now()`, no randomness without a passed seed. Time comes in as an argument.
5. **Every action is real** against the mock backend. No toast-only buttons. If a feature is out of scope it says "Coming soon" (practice mode, other sports) and nothing else pretends.
6. **Smallest change** that fully solves the task. Do not refactor, rename or reformat what you were not asked to touch.
7. **TypeScript strict.** No `any`, no `@ts-ignore`, no non-null `!` on data from the API.
8. **Theme.** Colours, type, spacing and motion come from tokens through semantic classes (`bg-bg text-text border-line`). No hex in screens, no `dark:` variants, one font family per weight (never `font-bold`). SVG reads `useTheme().colors`.
9. **Responsive.** Phone first, then `md` 768, `lg` 1024, `xl` 1440: side rail, multi-column lists, two panes. A desktop screen is never a stretched phone.
10. **Accessible.** Touch targets at least 44 px; every control has a role and label; focus is visible; errors are announced; text contrast 4.5:1; motion respects reduced motion.
11. **Static export.** Dynamic screens must not render route params on the first pass (shared `[id].html` shell → hydration error); read them after `useHydrated()`. New dynamic routes need `generateStaticParams` and work on hard refresh through `scripts/serve-dist.mjs`.
12. **Copy.** "web app", never "app"; parts are "views". Sentence case. Indian formats: `₹1,400`, `+91 98300 12345`, 12-hour times, "24 to 25 Oct". Strings live in `src/copy/` so the web app can be translated later.
13. **No secrets, no model identifiers** in files or commits. No real network calls from the mock.
14. **Context.** If your context is filling up, update `docs/progress.md` first so a fresh session can resume.

## Rules of the game (official USA Pickleball 2026 rulebook, adopted by the IPA; defaults editable per category)
Doubles: best of 3 to 11, side-out scoring, start 0-0-2. Singles: 1 game to 15, rally scoring. Win by 2 (golden point optional). Ends change between games and at 6, 8 or 11 in a single or deciding game. Time-outs: 2 a game (3 in games to 21) plus medical, referee, equipment kinds. Conduct: warnings and technical fouls change the score. Table: matches won; ties by the official order (D-21: withdrawn removed, head to head among all tied, point difference, head-to-head point difference, against the next team, points scored). Late arrival from the call: game forfeit at 10 minutes, match forfeit at 15 (D-22). Knockout: group winners meet runners-up from another group. Lineup window: opens 30 minutes before the tie, closes at the start, moves with the tie. Rulebooks: `reference/docs/rules/`; analysis: `docs/rules/rules-analysis.md`; state machines: `docs/state-machines.md`.

## Roles
Organiser: everything; only organisers correct results, and every correction is logged. Referee: court + 4-digit PIN, scores the live match on their court only. Team owner: own team only; lineup hidden from the other team until the start. Player: own entries. The mock enforces these exactly as RLS will.

## Skills the build uses (in the parent repo, optional outside it)
Plan, test first, debug, review, verify: `plugins/dev-kit/skills/{writing-plans,test-driven-development,systematic-debugging,requesting-code-review,verification-before-completion}`. Look: `plugins/design-kit/skills/{frontend-design,ui-ux-pro-max,design-dna}`. Critique: `plugins/design-kit/skills/impeccable`. Motion: `plugins/video-kit/skills/emil-design-eng`. API and performance: `plugins/dev-kit/skills/{api-and-interface-design,performance-optimization}`. Security: `plugins/dev-kit/skills/security-best-practices`. Smallest change: `plugins/dev-kit/skills/ponytail`. Diagrams: `plugins/design-kit/skills/diagram-design`.
