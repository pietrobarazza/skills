# E2E config

Read by the `scripted-e2e` skill. Copy to `.claude/e2e.md` in the project and fill it in.

## Commands

Run from: `e2e/`

| Name | Command | Contract |
| --- | --- | --- |
| stack | `node stack.ts` | Run by the **user**, in their own terminal: what an agent starts dies with its session. Starts what is down (database, API, app builds, mail catcher), rebuilds the builds when the app code changed, waits until it answers, leaves it running, ends with "stack ready". Logs go to a file it names. |
| stack-check | `node stack.ts --check` | Starts nothing. Reports what is down. |
| test | `npx playwright test` | Runs every spec. Reads `OUT`. Writes a JSON report and, per red test, a failure context (error, page state, script source) under `<runs>/<OUT>/`. Deletes the data it seeded at the end, unless the keep flag is set. |
| rerun | `npx playwright test <spec files>` | Same as `test`, for some specs. |
| mutate | `node mutate.ts [--fresh] [spec or mutation id …]` | One `mutate: <verdict> <id> · <row> · <error>` line per mutation, then the claim counts, a `lost proof` line per lost proof, the unproven claims, and `mutate: exit <code> · …`. Exit 0 no gap, 1 a gap, 2 nothing ran. `--since` prints each spec's oldest proof date. `--judge <id>` judges a kept run again. |
| requests | `node requests.ts` | Reads `OUT`. Reports duplicate fetches, polls and rows over budget. Never fails. `--baseline <runs>` refreshes the budget. |
| seed | `node seed.ts <n>` | Makes n independent sets of test data (accounts, a team…) and prints or writes them for the testers. |

- Keep flag: `KEEP_TEAMS=1` (a test run that keeps the data it seeded)

## Files

- Checklists: `TODO` (one file per area; rows with a stable ID and an expected result)
- Claims: `e2e/claims.ts`
- Mutations: `e2e/mutations.ts`
- Tests: `e2e/tests/`
- Request budget: `e2e/request-baseline.json`
- Runs: `e2e-runs/` (gitignored)
- App paths, for stale proofs: `TODO` (for example `apps packages`)
- Backend repo, for causes: `TODO` (or none)
- Backend paths, for stale proofs: `TODO` (for example `api/src api/prisma`, or none)

## Testers

- Browser tools: `TODO` (for example the Playwright MCP, or the T3 preview tools)
- Hosts, one per tester so sessions don't mix: `http://triage-<role>-<id>.localhost:<port>`
  - admin: port `TODO`, 1440×900
  - user: port `TODO`, 390×844
- Tester notes: `TODO` (project-specific: how custom controls behave, slow operations, known issues not to report, where emails land)

## Tracker

- Tool: `TODO` (Linear, GitHub Issues…)
- Team or repo: `TODO`
- New issues: state `TODO`, no assignee
- Labels: bug `TODO`; platform `Frontend` / `Backend` when the cause is known
- Priority from severity: blocker `TODO`, major `TODO`, minor and cosmetic `TODO`
- Language: `TODO`
- Spec question title prefix: `TODO` (for example "To decide: ")
