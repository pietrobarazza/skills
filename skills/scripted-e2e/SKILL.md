---
name: scripted-e2e
description: Run a project's scripted E2E checks, send a tester agent only to the rows that go red, file app bugs, repair stale scripts, and add new rows whose claims are proven by mutations. Needs a .claude/e2e.md config in the project.
disable-model-invocation: true
---

# Scripted E2E

A fast pass over the checklist rows that have a script. You run the scripts, and you bring in a tester only for the rows that go red, to find out whether the app or the script is wrong. How it works and why: `HOW-IT-WORKS.md` next to this file.

Modes:
- no arguments: **Run** the checks.
- `--add <row IDs>`: write scripts for more checklist rows (**Adding rows**).
- `--init`: set the project up (**Init**).

## Config

Read `.claude/e2e.md` in the project. It names the commands (`stack`, `test`, `rerun`, `mutate`, `seed`), the folders (checklists, claims, mutations, tests, runs), the hosts and viewports for testers, the browser tools, the issue tracker and the project's tester notes. Below, `<config.x>` means the value of `x` there.

No config: do **Init** and stop.

## Init

1. Read the project: `package.json`, any existing E2E or Playwright folder, the README, how the app is started.
2. Write `.claude/e2e.md` from `config-template.md` in this skill folder. Fill in what you found and mark the rest `TODO`.
3. List what the project still has to build ("What the project provides" in `HOW-IT-WORKS.md`), and stop. Don't write test code in this mode.

## Run

### 0 · Preflight

1. **Stack.** Run `<config.stack>`. It must start what is down and leave it running. If it fails, read the log it names. Leave the stack running at the end.
2. **Run folder.** `<config.runs>/<yyMMddHHmm>/`. Pass it to every command as `OUT=<id>`. It holds working files, not a report: the user gets the result in your reply.
3. **Tracker.** Load the tools for `<config.tracker>` with `ToolSearch`. If they don't load, run the pass anyway and put each issue's full text in your reply.

### 1 · Run

- Run `OUT=<id> <config.test>`. Read its report and the failure context of each red test (error, page state at the failure, script source).
- All green: go to **Reply**.
- Run the red spec files once more, together and only once (`<config.rerun>`, `OUT=<id>/rerun`). A spec that passes there: its red rows are `NOT REPRODUCED` and aren't triaged.
- A spec runs in order and stops at its first red row. Later rows of that file are `BLOCKED` until it's green again.

### 2 · Known bugs

A row filed in an earlier run stays red until the fix lands. Triaging it again spends a tester for nothing.
- For each red spec, search the open issues in `<config.tracker>` for its red row's ID.
- An open issue that names the row in its "Verification" section and quotes the same red `expect` message makes the spec a **known bug**. Don't triage it, and list it in your reply.
- If the issue quotes another message, the row now fails in a new way: triage it.

### 3 · Triage (one tester per red spec)

The tester redoes the rows **by hand, judged against the checklist**. It must not judge the app by what the script expects: the script is one of the two suspects.

1. Make fresh data for each tester with `<config.seed>`. Each tester gets its own accounts and its own hosts, so they don't share sessions.
2. Launch the testers in one message (opus · high, in the foreground) with this brief:

```
You are the triage tester for <spec> in scripted run <id>. Row <ID> failed.
Read, in order: <skill folder>/tester-rules.md, <config.tester-notes>, the section "3 · Triage" of
<skill folder>/SKILL.md, the checklist rows <first row of the spec … ID> in <checklist files>,
and the failure context <path>.
Your data: <accounts / seed entry>. Hosts: <hosts and viewports>.
From the script, read only the header comment and the test titles, for the scenario (who, which data).
Do the rows by hand from the first one to <ID>. Write your verdict to <runs>/<id>/triage/<spec>.md.
For an APP BUG, then find its cause (step 4). Don't edit any file.
```

3. The tester gives the failed row exactly one verdict:

| Verdict | When | The tester records |
|---|---|---|
| `STALE SCRIPT` | By hand, the checklist's expected result happens. The script looked for it the wrong way | What the script looked for and what is there now: role, accessible name, the step that changed |
| `APP BUG` | The expected result doesn't happen | A finding (format in `tester-rules.md`) with a screenshot. Its steps are what a user does in the app, not the seeding |
| `SPEC QUESTION` | The app does something else, and it looks deliberate: consistent, complete, maybe explained by a commit (`git log --oneline -5 -- <feature folder>`) | The checklist text, what the app does, the commit if any |

- **When the red `expect` reads data** (an API read-back, a database check), the screen can't settle it. The tester reads the same data through the API. The same value under a renamed or moved field is `STALE SCRIPT`. Another value is `APP BUG` or `SPEC QUESTION`.
- **When the screen watch is red** (console errors, failed requests, leaked `undefined`), it's never `STALE SCRIPT`. An error the row provokes on purpose and the app logs deliberately is a `SPEC QUESTION`. Anything else is an `APP BUG`.
- **In doubt between `APP BUG` and `SPEC QUESTION`**, it's `SPEC QUESTION`. The tester never decides that new behaviour is intended.

4. **Cause (`APP BUG` only).** Once the verdict is written, the tester looks for where the bug comes from, reading only the app, the backend (if `<config.backend>` names it) and `git log`. It records: frontend or backend; the files and functions with line numbers; why it happens and a fix when one is clear; how sure it is. No cause found is a valid answer. A guess presented as the cause is not.

### 4 · Act on the verdict

- **`APP BUG`:** leave the script red, it's doing its job. File it (below).
- **`SPEC QUESTION`:** change nothing. File it and ask the user in your reply.
  - "Intended": change the checklist row, its claim if the wording no longer fits, the script's expected value and, if needed, the mutation, together. Verify as in a repair. Close the issue with a comment naming the change.
  - "Not intended": it becomes an `APP BUG`. Relabel the issue and add the cause if known.
- **`STALE SCRIPT`:** repair the script yourself (below). It never goes to the tracker.
- **`NOT REPRODUCED`** and **`BLOCKED`** rows never go to the tracker.

#### Filing

You file, not the testers, so that you can merge and dedupe.

1. **One issue per bug.** Red specs with the same cause (the same failing request, the same broken component) get one issue that lists all their rows.
2. **Duplicates.** Search the open issues for the symptom (two or three keywords). If one describes the same bug, don't file a new one: comment with the row, the run and the screenshot, and add the row to its "Verification" section.
3. **Create** in `<config.tracker>` with its state, labels and priority rules. A `SPEC QUESTION` gets no bug label and no priority.
4. **Title:** the symptom as a user sees it, in `<config.language>`. A `SPEC QUESTION` starts with the config's question prefix.
5. **Screenshots:** upload them to the tracker. Run folders get deleted, so never point to a local path in the part people read.
6. **Description**, short sentences, for people. Technical detail goes in closing agent notes:

```
<One or two sentences: what's wrong, and for whom.>

## Steps
1. <What a user does in the app>

## Expected
<The checklist row's expected result>

## Actual
<What happens>
<screenshot>

## Cause
<Only if found. Say "probably" when the tester wasn't sure>

## Verification
The E2E test `<spec>` (<ID>, "<red expect message>") is left red on purpose and must turn green.

Agent notes:
* Run: <id>, commit <short sha>, with or without local changes.
* Error: <from the failure context>
* Cause: <files, functions, lines, the fix if clear>
* Reproduce: `<config.stack> && OUT=<new id> <config.rerun> <spec>`
```

For a `SPEC QUESTION`, replace Expected, Actual and Cause with: "The checklist says", "The app does" (with the commit, if any), and "To decide" (intended: the checklist and script change; not intended: it becomes a bug).

#### Rows that turned green

- List the open issues that mention the tests folder.
- For each one whose "Verification" rows are all green in this run, comment "Green in run <id> (commit <short sha>, with or without local changes)", unless the latest comment already says so.
- Don't change the issue's state. Green on a local tree doesn't mean the fix is merged.

#### Repair

1. Start from a spec with no uncommitted changes. If it has some, they're the user's: ask first.
2. Change only **how the script finds and operates the UI**: locators, clicks, navigation, waits, UI helpers, the field path of an API read.
3. Never change **what a row claims**:
   - the people, dates, counts, statuses and values an `expect` compares against;
   - any text the checklist quotes. If that text changed, the verdict was wrong: it's a `SPEC QUESTION`;
   - an `expect`'s message, which is how its mutation finds it;
   - the number of `expect`s. Don't remove one, loosen a matcher, or add skips, retries or longer timeouts;
   - the claims, the mutations, the mutation runner and the seeding.
4. Verify:
   - the spec passes three times in a row;
   - `OUT=<id>/repairs <config.mutate> <spec>` gives `proven` for every mutation of that spec. A mutation that was proven and isn't any more means the repair weakened the check: undo it and repair again.
   - If a mutation can't work any more because the API itself changed, stop and ask the user. Mutations change only with the user's OK.
5. Only the spec file is changed. Don't commit: the user reviews the repair first.

After the repairs, run step 1 again. Rows that were `BLOCKED` now run, and a new red row goes through triage.

### 5 · Reply

No report file. Reply with the result, shortest first:
- **One line:** green, red, blocked, skipped and the duration. All green and no issue touched: that line is the whole reply.
- **Questions for you:** each `SPEC QUESTION` with its issue link: the checklist text, what the app does, the choice to make.
- **Tracker:** one line per issue with its link and rows, grouped: filed now, added to an existing issue, known bugs still red, now green.
- **Repairs:** each repaired script: what changed in the UI, and the diff. A repair is the one place a check can get weaker.
- **Not reproduced:** rows red once and green on the rerun.
- **Lost proofs:** the `lost proof` lines from the repairs' mutation runs.

Leave out empty headings.

## Adding rows (`--add <IDs>`)

The script and its mutations are written by **two agents that never see each other's file**. An author who writes both picks the breaks the script already catches, and the proof is worth nothing. The claims are what they share.

1. **Claims (you).** For each row, add its claims to `<config.claims>` from the row's expected result: one short sentence for each thing the row promises that wrong data could contradict (who, which day, what was saved). A promise about pure UI logic (a disabled button) is a claim too. It will stay unproven.
2. **Recording (one tester, opus · high).** Seed data and create through the API whatever the rows start from, and save the ids to `<runs>/<id>/setup.json`. The tester does the rows by hand on that data, as in triage, and writes `<runs>/<id>/recording.md`:
   - every control it used, with role and accessible name, and each URL change;
   - what each screen showed after each step;
   - the API calls of each row: method, path, and the shape of the body and response.
   - Where the app disagrees with the checklist, that's a `SPEC QUESTION` for the user. A script is never written to match the app against the checklist.
3. **Script and mutations**, launched in one message (opus · high). Give both the scenario and the order of the rows.
   - **Script writer.** Reads the checklist rows, the claims, the recording, the shared test helpers and one existing spec for conventions. Must not read the mutations file. Writes the spec:
     - one test per row, its title starting with the row ID;
     - at least one `expect` per claim, with the claim's exact text as its message;
     - expected values built from the checklist and the seeded data, never pasted from the recording;
     - no text that depends on the hour or weekday of the run;
     - every write read back, on screen and through the API;
     - the after-write hook once per row: right after the success message in a row that writes, first thing in a row that only reads;
     - nothing a nondeterministic service decides is hard-coded: read it from the page or response.
   - **Mutation writer.** Reads the checklist rows, the claims, the recording's API calls, and the mutations file for its helpers and style. Must not read the tests or run the mutation runner. Adds one mutation per claim:
     - a bug that makes the claim false while the rest of the row still works: the server accepts the request and the success message still shows;
     - checked by hand through the local API or database: the changed request is accepted and the data read back is wrong. A break the server refuses only proves the script notices an error;
     - `what` says in words which bug it is. A claim it can't break from the API or database, it reports with the reason.
4. **Prove (you).** The spec passes three times in a row (five when rows depend on a nondeterministic service). Then `OUT=<id> <config.mutate> <spec>`:
   - `proven`: done.
   - `stayed green` or `wrong assertion`: the script is weak. Send the script writer the claim and the mutation's `what`, not its code. Never change a mutation so that the script catches it.
   - `mutation crashed`, or `failed elsewhere` in an earlier row: the mutation is broken. Send the mutation writer the error line.
   - Still unproven after two rounds: leave it and say so.
5. **Reply.** The rows added, the claims proven and unproven, and any `SPEC QUESTION`. Don't commit.
