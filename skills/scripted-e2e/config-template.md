# E2E config

Read by the `scripted-e2e` skill. Copy to `.claude/e2e.md` in the project and fill it in.

## Commands

Run from: `e2e/`

| Name | Command | Contract |
| --- | --- | --- |
| stack | `node stack.ts` | Starts what is down (database, API, app builds, mail catcher), waits until it answers, leaves it running, ends with "stack ready". Logs go to a file it names. |
| test | `npx playwright test` | Runs every spec. Reads `OUT`. Writes a JSON report and, per red test, a failure context (error, page state, script source) under `<runs>/<OUT>/`. |
| rerun | `npx playwright test <spec files>` | Same as `test`, for some specs. |
| mutate | `node mutate.ts [--fresh] [spec or mutation id …]` | One verdict per mutation, then `<n>/<total> claims proven`, a `lost proof` line per lost proof, and the unproven claims of the specs it ran. |
| seed | `node seed.ts <n>` | Makes n independent sets of test data (accounts, a team…) and prints or writes them for the testers. |

## Files

- Checklists: `TODO` (one file per area; rows with a stable ID and an expected result)
- Claims: `e2e/claims.ts`
- Mutations: `e2e/mutations.ts`
- Tests: `e2e/tests/`
- Runs: `e2e-runs/` (gitignored)
- Backend repo, for causes: `TODO` (or none)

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
