# How scripted E2E works

An E2E flow where Playwright scripts do the routine checking, AI testers step in only where a script goes red, and every check is proven able to fail.

## The problem it solves

- **AI testers clicking through every screen** find real bugs, but a full pass takes hours and a lot of tokens. You can't run it on every change.
- **Plain scripts** are fast, but they have two problems:
  - A green script can be checking nothing: a loose locator, an `expect` on the wrong element, a value pasted from what the app happened to show.
  - When a script goes red, you don't know whether the app broke or the script went stale.

This flow keeps the speed of scripts and deals with both problems.

## Four things, each with one job

```
checklist ──► claims ──┬──► script     (written by one agent)
  what the     one      │      replays the row, one `expect` per claim,
  app should   sentence │      with the claim as its message
  do           per      │
               promise  └──► mutation   (written by another agent, blind to the script)
                               breaks one claim on purpose, names it in `caughtBy`
```

- **The checklist** (Markdown, one row per check, with a stable ID and an expected result) says what the app should do. Only a person changes what it expects.
- **The claims** list, row by row, what each row promises, one short sentence each: "the request is saved for emp1 on the 30th", "the list shows 3 pending requests".
- **A script** replays checklist rows. Each test title starts with its row ID. Each claim has an `expect` whose message is the claim's exact text.
- **A mutation** breaks one claim on purpose, in the API traffic (a request the browser sends, a response it gets) or in the database right after the write, while everything else keeps working. It names the claim it breaks in `caughtBy`.

A claim is **proven** when the script, run with its mutation, goes red at that row and at the `expect` with that message. Proven claims are the coverage you can trust. Unproven claims, like pure UI logic such as a disabled button, are listed separately.

### Why two blind authors

If one agent writes both the script and the mutation, it picks the breaks the script already catches, and the proof means nothing. The script writer never reads the mutations, and the mutation writer never reads the tests. The claims are the only thing they share. When a mutation stays green, the script writer gets the claim and a one-line description of the bug, never the mutation's code. A mutation is never changed so the script can catch it.

### Why mutations must be accepted bugs

A mutation the server refuses only proves the script notices an error message. A useful mutation is a bug a real backend or frontend could ship: the request is accepted, the success toast shows, and the data is quietly wrong (the wrong day, the wrong person, one item missing). The mutation writer checks each one by hand against the local API before handing it in.

## The run

```
stack up ─► run all specs ─► all green? ─► reply (one line)
                │
                ▼ red
          rerun red specs once ─► green now ─► NOT REPRODUCED
                │
                ▼ still red
          open issue with this row + same message? ─► known bug, skip
                │
                ▼
          one tester per red spec, redoes the rows BY HAND against the CHECKLIST
                │
     ┌──────────┼──────────────┐
     ▼          ▼              ▼
STALE SCRIPT  APP BUG      SPEC QUESTION
repair it     file it,     file it, ask the user:
yourself      leave red    intended → change checklist + claim + script together
                           not intended → it's an app bug
```

The tester judges by the checklist, never by the script, because the script is one of the two suspects. When in doubt between bug and spec question, it's a spec question: an agent never decides new behaviour is intended.

### Repairs can't weaken checks

A stale script may only change **how it finds things** (locators, clicks, waits). It may never change **what it claims** (expected values, quoted text, `expect` messages, the number of `expect`s, matcher strictness, skips, retries). After a repair, the spec's mutations run again. A mutation that was proven and isn't any more means the repair weakened the check, so it's undone.

### Known bugs close the loop

Every filed issue has a "Verification" section naming the red row and its `expect` message. The next run finds the issue by row ID and skips triage while the message matches. When the row turns green, the run comments on the issue but doesn't close it: green on a local tree doesn't mean the fix is merged.

## Two more pieces that make it cheap

- **Screen watch.** After every green row, the script fails if any page had an uncaught error, a `console.error`, a failed request, a 5xx, or shows `undefined`, `NaN`, `null` or `Invalid Date`. It's what an AI tester would notice on every screen, for free.
- **Shortcuts outside the thing under test.** Log in through the API and set the session cookie instead of filling the login form (the auth specs still use the form). Stub slow services whose output isn't the frontend's job, but keep the request the app sends, so the UI around it is still checked. Each spec seeds its own data, so specs run in parallel.

## What the project provides

The skill is only the flow. The project builds these, and names them in `.claude/e2e.md` (template: `config-template.md`).

**Stack command.** Starts what is down (database, API, mail catcher, app builds) and leaves it running. Test production-like builds, not the dev server, and rebuild them when the app code changes.

**Seeding.** A function that makes an independent set of data (accounts, a team) with a unique tag, plus an API client per account. Specs call it in `beforeAll`. The seed command calls it for triage testers.

**Claims file.**

```ts
export const claims: Record<string, Array<string>> = {
  'REQ-04': [
    'the vacation is saved for emp1 on the requested days',
    'the pending list shows the new request first',
  ],
}
```

**Mutations file.**

```ts
type Mutation<Ctx> = {
  spec: string
  row: string
  what: string          // the bug, in words
  caughtBy: string      // a claim of `row`, word for word
  activeIn?: string[]   // rows the browser routes act in (default: [row])
  // Browser side: tamper with one actor's requests or responses while the row runs
  apply?: (context: BrowserContext, actor: string, ctx: Ctx) => Promise<void>
  // Server side: corrupt the data right after the write, before the read-back
  tamper?: (ctx: Ctx) => Promise<void>
}

export const mutations: Record<string, Mutation<Team>> = {
  'REQ-04-day-shifted': {
    spec: 'requests-emp1',
    row: 'REQ-04',
    what: 'the API stores the vacation one day later',
    caughtBy: 'the vacation is saved for emp1 on the requested days',
    apply: request(/\/requests$/, 'POST', (body) => ({ ...body, startDate: addDays(body.startDate, 1) })),
  },
}
```

**Row tracking**, called once at the top of every spec:

```ts
export const mutation = process.env.MUTATION ? mutations[process.env.MUTATION] : undefined
let currentRow = ''
export const active = () => !!mutation && (mutation.activeIn ?? [mutation.row]).includes(currentRow)

export const trackRows = () => {
  test.beforeAll(resetWatch)
  test.beforeEach(({}, info) => { currentRow = info.title.split(' ')[0] })
  test.afterEach(({}, info) => info.status === info.expectedStatus ? expectCleanScreens() : resetWatch())
}

// In every row: right after the success message in a row that writes, first line in a row that reads
export const afterWrite = async (ctx: Team, row: string) => {
  if (mutation?.row === row) await mutation.tamper?.(ctx)
}
```

The `request` and `response` helpers wrap `context.route` and act only while `active()`. Everything else falls through.

**Screen watch.** `watch(context)` listens to `pageerror`, `console` errors, `requestfailed` and responses ≥ 500 on every page. `expectCleanScreens()` also scans each open page's text for `undefined|NaN|null|Invalid Date`, then calls `expect(found, 'no errors and no leaked values on screen').toEqual([])`.

**Mutation runner.** For each mutation, it runs its spec alone with `MUTATION=<id>` and a JSON reporter, finds the first failed test, and gives a verdict:

| Verdict | Meaning |
| --- | --- |
| `proven` | Red at the mutation's row, and the error contains `caughtBy` |
| `wrong assertion` | Red at the right row, but at another `expect` |
| `failed elsewhere (<row>)` | Red at an earlier row: the mutation leaks |
| `stayed green` | The script didn't notice: it's weak |
| `mutation crashed` | The mutation's own code threw |
| `inconclusive` | The stack broke (connection refused, 429): no verdict |

It also:
- checks before running that every `caughtBy` is a claim of its row;
- caches each proof under a hash of the mutation, its spec, its row's claims and the shared test code, and reruns everything with `--fresh` after app or backend changes;
- prints `<n>/<total> claims proven`, a `lost proof` line for each mutation that was proven before and isn't now, and the unproven claims of the specs it ran;
- retries a failed run once, alone, at the end, so rate limits from parallel runs don't read as weak checks.

## Limits

- Claims about pure UI logic (a disabled button, a validation hint) can't be broken from the API or database, so they stay unproven. They're still checked, just not proven.
- Mutations need access to the API traffic or the database. A fully third-party backend leaves only the browser-side ones.
- Nondeterministic services (solvers, AI) can't be hard-coded. Scripts read their output from the page or response and build the expected result from it, and new specs must pass five times in a row instead of three.
- The flow doesn't replace exploratory testing. It checks what the checklist says and nothing more. A full AI pass over the checklist is still useful before big releases.
