# How scripted E2E works

> Playwright scripts do the routine checking. AI testers step in only where a script goes red. Every check is proven able to fail.

| | Plain AI testers | Plain scripts | Scripted E2E |
| --- | :---: | :---: | :---: |
| Runs on every change | ❌ hours, many tokens | ✅ minutes | ✅ minutes |
| A green check means something | ✅ | ❓ maybe checks nothing | ✅ proven by a mutation |
| A red check tells you what broke | ✅ | ❓ app or script? | ✅ a tester decides |

**Contents** · [The four pieces](#the-four-pieces) · [What "proven" means](#what-proven-means) · [The run](#the-run) · [Guardrails](#guardrails) · [Free extras](#free-extras) · [What the project provides](#what-the-project-provides) · [Limits](#limits)

## The problem

- **AI testers clicking through every screen** find real bugs, but a full pass takes hours and a lot of tokens. You can't run it on every change.
- **Plain scripts** are fast, but:
  - a green script can be checking nothing: a loose locator, an `expect` on the wrong element, a value pasted from what the app happened to show;
  - when a script goes red, you don't know whether the app broke or the script went stale.

This flow keeps the speed of scripts and deals with both.

## The four pieces

```mermaid
flowchart LR
  C["📋 Checklist<br/><i>what the app should do</i>"] --> CL["🎯 Claims<br/><i>one sentence per promise</i>"]
  CL --> S["🤖 Script<br/><i>one expect per claim,<br/>the claim as its message</i>"]
  CL --> M["💥 Mutation<br/><i>breaks one claim,<br/>names it in caughtBy</i>"]
  S -. never read each other .- M
  S --> P{"Script red at<br/>that expect?"}
  M --> P
  P -- yes --> OK["✅ claim proven"]
  P -- no --> W["⚠️ script is weak"]
```

| Piece | What it is | Who changes it |
| --- | --- | --- |
| **Checklist** | Markdown, one row per check, with a stable ID and an expected result | Only a person |
| **Claims** | Per row, what it promises, one short sentence each: "the request is saved for emp1 on the 30th" | Written from the checklist, before anything else |
| **Script** | Replays checklist rows. Each test title starts with its row ID. Each claim has an `expect` whose message is the claim's exact text | The script writer, or a repair |
| **Mutation** | Breaks one claim on purpose, in the API traffic or the database, while everything else keeps working | The mutation writer, only with the user's OK afterwards |

### Why two blind authors

If one agent writes both the script and the mutation, it picks the breaks the script already catches, and the proof means nothing. So:

- the script writer never reads the mutations, and the mutation writer never reads the tests;
- the claims are the only thing they share;
- when a mutation stays green, the script writer gets the claim and a one-line description of the bug, never the mutation's code;
- a mutation is never changed so that the script can catch it.

### Why mutations must be accepted bugs

A mutation the server refuses only proves the script notices an error message. A useful mutation is a bug a real backend or frontend could ship: the request is accepted, the success toast shows, and the data is quietly wrong (the wrong day, the wrong person, one item missing). The mutation writer checks each one by hand against the local API before handing it in.

## What "proven" means

A claim is **proven** when the script, run with its mutation, goes red at that row and at the `expect` with that message. Every claim ends up in one of three states:

| State | Meaning | Counts as coverage |
| --- | --- | :---: |
| ✅ **Proven** | A mutation broke it and the script caught it at the right `expect` | Yes |
| 🔒 **Limited** | No mutation of the API or the database can make it false. It carries its reason, and gets no mutation | Checked, not proven |
| ⚠️ **Unproven** | No limit and no proof yet | No: it's a gap |

The three limits:

| Limit | The claim is… | Example |
| --- | --- | --- |
| `browser(…)` | decided in the browser | a disabled button, a validation hint |
| `unsaved(…)` | kept in the browser until saved | undo, redo, unsaved edits |
| `accepted(…)` | a success message, shown whenever the write is accepted | "Saved" toast |

A claim gets a limit only once the mutation writer reports it can't break it. A mutation that names a limited claim stops the runner: it proves the limit wrong, so the limit comes off.

### The runner's verdicts

For each mutation, the runner runs its spec alone with `MUTATION=<id>` and judges the first failure:

| Verdict | Meaning | Whose job |
| --- | --- | --- |
| ✅ `proven` | Red at the mutation's row, and the error contains `caughtBy` | — |
| `wrong assertion` | Red at the right row, but at another `expect` | Script writer |
| `stayed green` | The script didn't notice | Script writer |
| `failed elsewhere (<row>)` | Red at an earlier row: the mutation leaks | Mutation writer |
| `mutation crashed` | The mutation's own code threw | Mutation writer |
| `never applied` | Green, and the mutation changed nothing: its route matches no request, its SQL updates no row | Mutation writer (it's dead, the check isn't weak) |
| `inconclusive` | The stack broke the run: `fetch failed`, or a 429 in the error or in the kept trace | Nobody: fix the stack, rerun |
| `setup failed` | The spec's `beforeAll` threw | Nobody: fix the setup, rerun |

`inconclusive` and `setup failed` never count as a lost proof: an earlier proof stands.

## The run

```mermaid
flowchart TD
  A["Stack up? (checked, never started by the agent)"] --> B[Run all specs]
  B --> G{All green?}
  G -- yes --> SP["Stale proofs check<br/>+ request report"] --> R([Reply])
  G -- no --> RR[Rerun red specs once]
  RR -- green now --> NR[NOT REPRODUCED] --> R
  RR -- still red --> KB{"Open issue with this row<br/>and the same message?"}
  KB -- yes --> K[Known bug: skip] --> R
  KB -- no --> T["One tester per red spec<br/>redoes the rows BY HAND<br/>against the CHECKLIST"]
  T --> V1[STALE SCRIPT]
  T --> V2[APP BUG]
  T --> V3[SPEC QUESTION]
  V1 --> X1["Repair it yourself,<br/>reprove its mutations"] --> B
  V2 --> X2["File it with its cause,<br/>leave the script red"] --> R
  V3 --> X3["File it, ask the user"] --> R
```

The tester judges by the checklist, never by the script, because the script is one of the two suspects. In doubt between a bug and a spec question, it's a spec question: an agent never decides new behaviour is intended.

| Verdict | Then |
| --- | --- |
| `STALE SCRIPT` | You repair the script. Never filed |
| `APP BUG` | Filed with steps, a screenshot and the cause if found. The script stays red on purpose |
| `SPEC QUESTION` | Filed and asked. *Intended* → the checklist, claim and script change together. *Not intended* → it's an app bug |

## Guardrails

### 🔧 Repairs can't weaken checks

| A repair may change | A repair may never change |
| --- | --- |
| locators, clicks, navigation, waits | expected values, quoted text |
| UI helpers | `expect` messages |
| the field path of an API read | the number of `expect`s, matcher strictness |
| | skips, retries, timeouts |
| | claims, mutations, the runner, the seeding |

After a repair, the spec's mutations run again. A mutation that was proven and isn't any more means the repair weakened the check, so it's undone.

### 🔁 Known bugs close the loop

Every filed issue has a "Verification" section naming the red row and its `expect` message. The next run finds the issue by row ID and skips triage while the message matches. When the row turns green, the run comments on the issue but doesn't close it: green on a local tree doesn't mean the fix is merged.

### ⏳ Stale proofs get re-proven

Proofs are cached, and the cache key doesn't include the app or the backend. If the app changes how it calls an endpoint, or the backend changes a table, a mutation can quietly stop doing anything while its proof still says `proven`. So after a green run:

1. the runner prints each spec's oldest proof date;
2. older than 14 days (or unknown): re-prove those specs from scratch;
3. otherwise, diff the app and the backend since that date, read the diffs against the mutations, and re-prove only the ones whose endpoint, body or table moved.

## Free extras

| | What it catches | Fails a row? |
| --- | --- | :---: |
| **Screen watch** | After every green row: an uncaught error, a `console.error`, a failed request, a 5xx, or `undefined`, `NaN`, `null`, `Invalid Date` on screen. What an AI tester would notice on every screen, for free | Yes |
| **Request report** | Work that changes nothing on screen, so no claim sees it: a duplicate fetch, a refetch loop, an invalidation that refetches too much, a row sending far more requests than its budget | No, report only |
| **Shortcuts** | Log in through the API and set the session cookie (the auth specs still use the form). Stub slow services whose output isn't the frontend's job, keeping the request the app sends. Each spec seeds its own data, so specs run in parallel | — |

The request report, in detail:
- **Duplicate:** a page sends the same GET (same URL and query) again in the same row, with no write, page load or path change in between. A change of query only (a tab, a dialog) isn't a navigation.
- **Polls** (`refetchInterval`) are listed apart. A repeat of a polled URL is the poll once its interval has passed, and a duplicate when it comes sooner.
- **Budget:** a green row is over budget when it sends more than 1.5× its baseline and at least 3 requests more. Refresh the baseline from two green runs (counts move a little with timing), in the same commit as a change that adds requests on purpose.

## What the project provides

The skill is only the flow. The project builds these, and names them in `.claude/e2e.md` (template: `config-template.md`).

### Stack

A command the **user** runs from their own terminal (anything an agent starts dies with its session), plus a `--check` the agent runs. It starts what is down (database, API, mail catcher, app builds) and leaves it running. Test production-like builds, not the dev server, and rebuild them when the app code changes.

### Seeding

A function that makes an independent set of data (accounts, a team) with a unique tag, plus an API client per account. Specs call it in `beforeAll`. A plain test run deletes what it seeded, and a keep flag (`KEEP_TEAMS=1`) leaves it for testers and authors working at the same time.

### Claims file

<details>
<summary><code>claims.ts</code></summary>

```ts
const limited = (limit: string) => (claim: string) => ({ claim, limit })
const browser = limited('decided in the browser: no API response or database row makes it false')
const unsaved = limited('kept in the browser until saved: undo, redo and unsaved edits send nothing')
const accepted = limited('shown whenever the write is accepted, and a mutation keeps the write accepted')

export const claims: Record<string, Array<string | ReturnType<typeof browser>>> = {
  'REQ-04': [
    'the vacation is saved for emp1 on the requested days',
    'the pending list shows the new request first',
    browser('Send is disabled until a day is picked'),
  ],
}
```

</details>

### Mutations file

<details>
<summary><code>mutations.ts</code></summary>

```ts
type Mutation<Ctx> = {
  spec: string
  row: string
  what: string          // the bug, in words
  caughtBy: string      // a claim of `row`, word for word, with no limit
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

A page that gets its data from the app's own server (server rendering) never shows those calls to the browser. Its mutation breaks the data in the database as the page's `document` request goes out.

</details>

### Row tracking

<details>
<summary>called once at the top of every spec</summary>

```ts
export const mutation = process.env.MUTATION ? mutations[process.env.MUTATION] : undefined
let currentRow = ''
export const active = () => !!mutation && (mutation.activeIn ?? [mutation.row]).includes(currentRow)

export const trackRows = () => {
  test.beforeAll(resetWatch)
  test.beforeEach(({}, info) => { currentRow = info.title.split(' ')[0] })
  test.afterEach(({}, info) => info.status === info.expectedStatus ? expectCleanScreens() : resetWatch())
}

// In every row: right after the success message in a row that writes,
// first line in a row that reads (before its page loads)
export const afterWrite = async (ctx: Team, row: string) => {
  if (mutation?.row === row) await mutation.tamper?.(ctx)
}
```

The `request` and `response` helpers wrap `context.route` and act only while `active()`. Everything else falls through.

**Tracing.** Each route notes `applied` when it actually changes a request or a response (a plain fallback or an unchanged body doesn't count), and each `tamper` notes it when its SQL changes a row. Things it can't see (an init script, cookies, a write through the API) note `untraced`. A green run with neither is `never applied`.

</details>

### Screen watch and request recording

`watch(context)` listens to `pageerror`, `console` errors, `requestfailed` and responses ≥ 500 on every page. `expectCleanScreens()` also scans each open page's text for `undefined|NaN|null|Invalid Date`, then calls `expect(found, 'no errors and no leaked values on screen').toEqual([])`.

The same watch records every API call the browser makes (method, URL and query, time, actor, row, page) to `<runs>/<OUT>/requests/<spec>.jsonl`, except in mutation runs. A requests command reads it into the report, and keeps the budget in a baseline file.

### Mutation runner

| It… | Details |
| --- | --- |
| **validates first** | every `caughtBy` is a claim of its row, with no limit. Otherwise it exits 2 and runs nothing |
| **caches proofs** | under a hash of the mutation, its spec, its row's claim texts and the shared test code, with the date each was made. `--fresh` ignores the cache, `--since` prints each spec's oldest proof date |
| **retries** | a run that failed without proving anything runs again alone at the end, once its spec's last run is past the API's rate-limit window. `stayed green`, `never applied`, `mutation crashed` and `setup failed` aren't retried |
| **keeps evidence** | the report and traces of a run that didn't prove anything. `--judge <id>` judges it again without running anything |
| **prints grep-able output** | every line starts with `mutate: `: one per mutation, then `<n>/<total> claims proven · <n> limited · <n> unproven`, a `lost proof` line per proof lost, the `unproven` claims, and last `mutate: exit <code> · <reasons>` |
| **exits** | `0` no gap · `1` a gap (a full pass: any mutation not proven, lost proof or unproven claim; a partial run: only its own mutations) · `2` nothing ran |

```
$ node mutate.ts p5n13-reads-refused p5n13-change-back-cut
mutate: 1 proofs reused (unchanged since proven)
mutate: wrong assertion            p5n13-change-back-cut · P5N-13 · Error: both password changes are confirmed …
mutate: 1/2 mutations proven
mutate: lost proof  p5n13-change-back-cut · P5N-13 · wrong assertion · the final password logs in
mutate: 1/2 claims proven · 0 limited · 1 unproven
mutate: unproven  P5N-13 · the final password logs in
mutate: exit 1 · 1 mutations not proven · 1 proofs lost
```

## Limits

- **UI-only claims** (a disabled button, a validation hint) can't be broken from the API or database. They carry a limit: still checked, just not proven.
- **Unreachable claims.** A claim that shows data an earlier claim of the same row already checks can never be the first to fail. Drop it from the claims and keep its `expect`.
- **Third-party backends.** Mutations need the API traffic or the database. A fully third-party backend leaves only the browser-side ones.
- **Nondeterministic services** (solvers, AI) can't be hard-coded. Scripts read their output from the page or response and build the expected result from it, and new specs must pass five times in a row instead of three.
- **Rate limits.** Mutation runs side by side can trip the API's rate limit. The runner spots 429s (even hidden ones, in the trace) and retries, but a 429 behind the app's own server reaches the browser as that server's answer and can't be seen.
- **Not exploratory testing.** It checks what the checklist says and nothing more. A full AI pass over the checklist is still useful before big releases.
