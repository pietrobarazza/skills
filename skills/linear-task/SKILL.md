---
name: linear-task
description: Work on a task tied to a Linear issue. Use when the user gives a prompt together with a Linear issue id/key or number (e.g. "WG-123", "123", or a linear.app URL). Moves the issue to In Progress when work starts and to In Review when it's done.
---

# Linear task

The user gives a task prompt plus a Linear issue (key like `WG-123`, a bare number, or a `linear.app` URL).

## Tools

Use the Linear MCP tools (`mcp__linear__*`: get issue, update issue, list issue statuses, create comment). If they aren't loaded, search for them with ToolSearch (`linear`). If none exist, tell the user to run `/mcp` and authenticate the `linear` server, then stop.

If only a bare number is given, find the team key from the user's teams (ask if there's more than one).

## Flow

1. **Read the issue.** Fetch it, and use its title, description and comments as extra context for the user's prompt. The user's prompt wins where they conflict.
2. **Set it to In Progress.** Find the team's workflow states and pick the "started" type one (usually "In Progress"). Assign it to the user ("me") if it isn't assigned.
3. **Do the work** as you normally would for the prompt.
4. **Set it to In Review** when the work is done and verified: pick the state named like "In Review" / "Review" (a "started" type state after In Progress). If the team has no review state, leave it in progress and say so. Never move it to Done.
5. **Comment** on the issue in a few lines: that it's implemented, the tests and checks you ran, and the branch or PR link if there is one. Don't explain how the code works.

If the work gets blocked or you stop before finishing, leave the issue In Progress and tell the user why.

Name branches after the change (e.g. `feature/period-preferences`), never after the issue key. Put the key in the commit body (and PR body) as `Linear: WG-123`, not in the branch name, commit subject or PR title.
