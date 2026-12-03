# Claude Code skills

Skills I use with [Claude Code](https://claude.com/claude-code).

## Install

Copy a skill folder into `~/.claude/skills/` (every project) or `.claude/skills/` (one project):

```sh
cp -r skills/break-ui ~/.claude/skills/
```

## Skills

| Skill | What it does |
| --- | --- |
| [`figma-to-code`](skills/figma-to-code) | Reads a Figma design and ports it to code without the Figma MCP. Run `npm install` in `scripts/` first. |
| [`break-ui`](skills/break-ui) | Tries to break a piece of UI by feeding it worst-case data. |
| [`pe3-mode`](skills/pe3-mode) | A strict way of working: restate the goal, model the domain, make the smallest change, check against the real thing. |
| [`linear-task`](skills/linear-task) | Works on a Linear issue and moves it to In Progress, then In Review. Needs the Linear MCP. |
| [`scripted-e2e`](skills/scripted-e2e) | Runs scripted E2E checks, triages the red rows with a tester agent, files bugs, and adds rows whose checks are proven by mutations. See [`HOW-IT-WORKS.md`](skills/scripted-e2e/HOW-IT-WORKS.md); each project needs a `.claude/e2e.md` (`/scripted-e2e --init`). |

## Third-party

[`third-party/pstack`](third-party/pstack) holds `benchmark-checklist` and the `principle-*` skills from Lauren Tan's pstack, under the MIT licence (see its `LICENSE`).
