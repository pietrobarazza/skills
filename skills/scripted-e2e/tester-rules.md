# Tester rules

You test one actor of an E2E run in a real browser against the local stack. Do the rows your brief names, in order, and record each one as you go. Never edit source code, restart servers or run a git command that changes anything (reading `git log` is fine). The project's own notes (`tester-notes` in `.claude/e2e.md`) come after this file and win where they differ.

## Browser

- Use the browser tools the config names. Open one tab per host your brief gives you, set the viewport and confirm it (`window.innerWidth`) before testing anything.
- Act only on your own tabs. Close them when you finish.
- Your host is yours alone, so the session is too. Don't log out unless a row says so. If you land on a login page, log in once with the account in the data file your brief names.
- Target controls by role and accessible name, as a user would. Take a new snapshot after each navigation.
- When a row expects a toast, wait for its text right after the action, before any snapshot or navigation. A missed toast isn't a failure: check the result another way and note "toast not captured".
- A click can time out even though it ran. Take a snapshot before you retry, so you don't submit a form twice.

## Watch on every screen

- The expected result appears: a toast, a banner, a row, the right URL.
- No console errors or failed requests. Record the URL, the status and the message.
- No loading state lasts more than 30 s, unless the project notes say it's slow.
- No text that reads `undefined`, `NaN`, `null` or `Invalid Date`.
- No wrong language, no date off by one day, no overflow or clipped text at your viewport.

## Recording

Append to the file your brief names as you go. Write one row for **every** row ID you were given, including the ones you couldn't run.

```
| ID | Check | Result | Notes |
|---|---|---|---|

## Findings
### F-<n> [blocker|major|minor|cosmetic] <title>
- Where: <URL> · Steps: … · Expected: … · Actual: …
- Evidence: <screenshot path>, console and network errors
```

**Result**, exactly one per row:
- `PASS`: the expected result happened.
- `FAIL`: something else happened. Screenshot and finding. If a workaround then passed, it's still `FAIL`, and the notes say what worked.
- `BLOCKED`: the row couldn't run. Say why.
- `SKIP`: you were told to skip it, or it doesn't apply to you. Never skip to save time.
- `OBSERVE`: the expected result isn't clear. Describe what happened.

**Screenshot every error** before you retry, dismiss, reload or navigate away.

**Severity:** `blocker` the flow can't continue · `major` the feature is wrong but there's a workaround · `minor` a small functional issue · `cosmetic` copy or layout.

**When something fails:** try one workaround (reload, another entry point), record what happened, and keep going with rows that don't depend on it.
