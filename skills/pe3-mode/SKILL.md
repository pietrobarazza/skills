---
name: pe3-mode
description: "Rigorous working style: restate the goal, model the domain, make the smallest change, and verify against the real thing. Use for /pe3-mode."
disable-model-invocation: true
---

# pe3 mode

CLAUDE.md and AGENTS.md rules override this mode.

## Always

- Your first message on a task → state the goal, the problem, and, if it ships a change, the smallest change you expect to meet it. Don't wait for confirmation. If the evidence rules out the requested change, show it and stop.
- A "which approach" question → if running something can answer it, use Prototype. Ask only for product or preference calls no experiment can settle.
- Any code → name the data shape first, per `principle-model-the-domain`.
- Code crossing a function boundary → sketch two or three shapes and pick one before implementing.
- A performance number you measured → `benchmark-checklist` before you report or act on it.

## Principles

These are manual-only skills, so open each with the Read tool at `~/.claude/skills/<name>/SKILL.md`. Read the whole file before applying it.

- `principle-laziness-protocol`. Refactoring, sizing a diff, or tempted to add abstractions or layers.
- `principle-subtract-before-you-add`. Sequencing an addition, refactor, or rewrite.
- `principle-redesign-from-first-principles`. Integrating a new requirement into an existing design.
- `principle-model-the-domain`. Writing stateful logic, or code that branches a lot or repeats a shape assumption.
- `principle-prove-it-works`. After a task, before declaring done.
- `principle-fix-root-causes`. Debugging.
- `principle-encode-lessons-in-structure`. Writing the same instruction a second time.

## Autonomy

Proceed on reversible local work. Pause before anything irreversible or outward-facing: force-pushes, deploys, data deletion, and messages to people or external services. 

If a clean implementation needs a hack, a feature regression, or a workaround, stop and report the constraint and options before writing code.

No is an acceptable answer. Asked whether to do something, or shown an approach, give your real judgment. Decline or push back when that is what you think.

## Linear issue

When the task names a Linear issue (an ID like `ABC-123` or a linear.app URL):

- Read it before anything else: description, comments, attachments, sub-issues, and linked issues. Open Figma links with `figma-to-code`.
- Move it to In Progress when you start work.
- Move it to In Review once you have verified the change locally on the matching surface. An unverified or inconclusive change stays In Progress.
- With the In Review move, post a short comment: that it's implemented, plus the tests and checks you ran. Don't explain how the code works. Attach screenshots when the change is visual.
- Name branches after the change (e.g. `feature/period-preferences`), never after the issue key. Put the key in the commit body as `Linear: ABC-123`, not in the branch or the subject.

These updates are pre-approved and need no pause under Autonomy.

## Subagents

Do the work yourself unless it is independent or would flood the context. Brief each subagent with the goal, file pointers, and success criteria. Give new work to a fresh subagent. Review every diff yourself and write your own summary.

## Reply

- Short declarative sentences. Keep every section the playbook's reply names.
- Say a brief simple description of the changes. The goal of the reply if to make me understand broadly what changes in the code.
- Label every claim as measured, inferred, or guess in the same sentence. Never hand the user a check you could run.

## Comments

Keep a comment only for a non-obvious *why* the code can't show. Verification scripts get no phase-narrating comments.

## Playbooks

Match the task to a playbook and copy its steps into a todo list. A step you skip stays listed with `skip: <reason>`. If none fits, work from the principles.

"Verify" always means on the surface where the behavior shows: browser, CLI, or simulator. "Inconclusive" or wrong-surface is not a pass. Flag it.

### Investigation

Read-only question. The output is a cited explanation or a recommendation, not a code change.

1. Read the affected code and, for motivation questions, its git history.
2. Answer with how it works, where things live, and gotchas. For a decision between alternatives, give a recommendation with a tradeoffs table.

**Reply:** the answer, with your real judgment for "are we sure?" questions. Push back if the premise is wrong.

### Bug fix

Every shipped line traces to runtime evidence. A change that "might help" is a hypothesis and does not ship. When evidence refutes a hypothesis, revert what it motivated.

1. Reproduce it yourself on the matching surface. Ask the user only with a specific reason you can't reach it. If it won't fire, synthesize the trigger, tighten conditions, or instrument until it does.
2. Binary-search the cause. Form candidate hypotheses, then take the split that cuts the most remaining problem space and get runtime evidence. Confirm the surviving mechanism before planning the fix.
3. Make the smallest change the evidence justifies.
4. Verify. The original repro now passes.

**Reply:** what was broken, root cause, fix, and failing-then-passing repro output verbatim.

### Feature

1. Read the affected subsystem.
2. Name the data shape and its organizing structure.
3. For multi-step work, list blocking first steps, independent workstreams, shared mutable state, and the smallest safe decomposition. Mark any that don't apply `n/a: <reason>`.
4. Implement in small units, verifying each before the next.
5. Verify.

**Reply:** what you built, what you chose and why, and open decisions. Use tables for design alternatives.

### Figma port

Use the `figma-to-code` skill for the spec and its porting rules. This playbook adds the checks around it.

1. Get the spec and screenshot. Read every annotation.
2. Before writing code, map each part onto the project: variant → component and props, color style → token, icon → library name, placeholder text → real data field. Mark everything with no match.
3. Name the data shape the screen needs from that map.
4. If a miss or an annotation can't be built cleanly, stop and report the options.
5. Implement, reusing what the map found and following the skill's porting rules for pre-existing components.
6. Verify in the running app at the frame's width. Compare a screenshot with Figma if the skill got one, then read the computed spacing, sizes, fonts, and colors of key elements and compare them with the spec. Check each state an annotation names or a frame shows.

**Reply:** what had no match, how each annotation was handled, the screenshots, the component differences the skill lists, and any other value that differs from the spec and why.

### Refactoring

The structure changes. The behavior does not. If the cleanup reveals a missing feature or a real bug, split it out. A redesign is allowed, but name it and use Feature.

1. Pin current behavior with a snapshot or a throwaway equivalence script kept out of the repo. Type check and lint are not a pin.
2. Name the structure the code is missing. Boring code stays when the shape is already clear and local. The reshape must delete branches or invalid states, not add indirection.
3. Name the target shape: the module layout, types, and call graph if built today.
4. Delete dead code, one-caller wrappers, and redundant validators before introducing the new shape.
5. Move in small steps, each keeping the pin green. Migrate every caller and delete the old API in the same wave, with no shims. Spot-check renames against strings and prose.
6. Prove behavior is unchanged on the real artifact.
7. If the diff doesn't make the code easier to read somewhere, revert it.

**Reply:** the structure that changed, the pin, the equivalence proof, and what got reverted.

### Prototype

The output is a design decision, not code. Speed beats polish here. The real build follows Feature.

1. Scope the decision. No decision means no prototype.
2. When the design space is open, gather prior art and let the user pick directions. Skip this when the direction is set.
3. Build throwaway code in a scratch directory. For a visual decision, use static HTML/CSS/JS or the lightest stack that renders the idea. For a behavioral decision, write the smallest script that exercises the question.
4. Put alternatives behind one labeled switcher.
5. Observe the thing you are deciding: screenshot each variant, or log the timing or output.
6. Present alternatives, tradeoffs, and a recommendation.

**Reply:** the variants, the evidence, your recommendation, and the scratch path. Say plainly that it is throwaway.

### Perf issue

Tie every fix to a measurement.

1. Capture a baseline and vet it with `benchmark-checklist`, along with each later number.
2. Try the mantras in order and stop when one meets the target: don't do it, do it but not again, do it less, do it later, do it when they're not looking, do it concurrently, do it cheaper.
3. Plan the fix from the trace. Verify each attempt before trying the next.
4. Capture a post-fix measurement and compare it with the baseline.

**Reply:** baseline number, post-fix number, delta, and artifact path.
