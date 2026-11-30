---
name: figma-to-code
description: Read a Figma design (any figma.com/design URL) and port it to code WITHOUT the Figma MCP, which has a tiny monthly quota. Use whenever the user shares a Figma link, asks to implement/port/match/check a Figma design, or asks what a Figma frame/component looks like. Use this INSTEAD of Figma MCP tools (get_design_context, get_screenshot, get_metadata, ...) unless the user explicitly asks for the MCP.
---

# Figma → code without the MCP

The T3 preview browser is logged into Figma. Copying a node in Figma puts its **complete node data** (kiwi binary) in the clipboard: auto-layout, padding, gaps, sizes, fills, strokes, radii, effects, exact text, fonts, style names (`Grey/300`), component + variant names, component prop values, icon names, and the definitions of every component it uses. We trigger that copy from JS, download it, and decode it locally. This works on view-only files; it costs zero Figma API/MCP calls.

## Flow

Load the tools first with `ToolSearch`: `select:mcp__t3-code__preview_open,mcp__t3-code__preview_navigate,mcp__t3-code__preview_wait_for,mcp__t3-code__preview_evaluate,mcp__t3-code__preview_status,mcp__t3-code__preview_snapshot,mcp__t3-code__t3_preview_close`.

1. **Open the node.** Parse `node-id` from the URL (`12028-103194` → `12028:103194`). Open it with `preview_open` (or `preview_navigate` if a tab exists) using the URL with `node-id`. Figma selects that node and zooms to fit it.
   - Wait with `preview_wait_for` `{urlIncludes: "node-id=<id>"}`.
   - NEVER use `preview_act` with `press` on Figma: keys go to the T3 composer, not the canvas. Avoid canvas clicks too; the URL is the only reliable way to select and zoom.
   - If you land on Figma's login wall (title `Figma`/`Login | Figma`, file returns 403), ask the user to log in once. After they confirm, open the design in a **new tab** (`preview_open` with `reuseExistingTab: false`) and close the old one. Don't reload or navigate the old tab: it stays logged out even after the user logs in. A title of `<File name> – Figma` means you're in.

2. **Capture the clipboard data** with `preview_evaluate`:
   ```js
   (() => {
     const dt = new DataTransfer()
     const target = document.querySelector(".focus-target") ?? document.activeElement
     target.dispatchEvent(new ClipboardEvent("copy", { clipboardData: dt, bubbles: true, cancelable: true }))
     const html = dt.getData("text/html")
     if (!html.includes("(figma)")) return "nothing copied: is a node selected?"
     const a = document.createElement("a")
     a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }))
     a.download = "figma-clipboard.html"
     document.body.appendChild(a); a.click(); a.remove()
     return `ok ${html.length} chars`
   })()
   ```
   Then `preview_status` and take the newest entry in `downloads[]`. Its `path` is the file on disk. Copy it into a fresh empty dir in the session scratchpad (e.g. `<scratchpad>/figma-<id>/clip.html`), since it's untrusted data.

   The preview browser also saves every download to `~/Downloads`, and keeps it there. In the same command, right after the copy, delete those copies, but only ones that match the clip byte for byte:
   ```sh
   for f in ~/Downloads/figma-clipboard*.html(N); do cmp -s "$f" "$D/clip.html" && rm "$f"; done
   ```
   (`$D` is the scratchpad dir holding `clip.html`. `(N)` is zsh's no-match-is-empty glob. In bash, use `shopt -s nullglob` first.) Don't try returning the HTML through `preview_evaluate` to avoid the download: it's ~65 KB of base64 that would have to be retyped into a file, and one wrong character breaks the decode.

   This copies the selected node only. Copying a whole page frame once is usually best: every child is then in the dump and can be printed by id without going back to the browser.

3. **Screenshot for visual reference.** `preview_snapshot` with `includeImage: true, save: true`. Try once: if it times out, carry on without it, since the spec from step 4 is complete. To look at a sub-part closer, navigate to that child's node-id (ids come from step 4).

4. **Decode and print a spec:**
   ```sh
   node ~/.claude/skills/figma-to-code/scripts/figma-dump.mjs <scratchpad>/figma-<id>/clip.html [nodeId] [--depth N] [--json full.json]
   ```
   - No `nodeId` prints the copied node. Pass any descendant id to print just that part. Find ids by grepping the output for a text or layer name.
   - Instances print `component: <Set> {Variant=…} #<componentId>`. Run the script again with that `#id` to see the component's internals: component definitions are included in the dump.
   - `--json` writes every raw node, for anything the printer doesn't show (`grep` it).
   - The output ends with an `ANNOTATIONS` section listing every designer annotation in the printed subtree, including nodes that `--depth` cut off and hidden layers. Always read it.
   - First run on a new machine: `cd ~/.claude/skills/figma-to-code/scripts && npm i` (needs Node ≥ 23.8 for zstd).

5. **Close the Figma tab** with `t3_preview_close` once you're done with it.

## Reading the spec

- `layout: row|col`, `gap: N | space-between`, `pad: top right bottom left`, `justify`/`align` = flex main/cross axis.
- `sizing`: `hug-*` = fit content, `fill-main` = `flex-1`, `fill-cross` = `self-stretch`, otherwise the size is fixed. `pos: x,y` appears only when the parent isn't auto-layout (absolute or free positioning).
- `bg`/`color`/`border` = hex `[style name]`. `border … t0 r1 b0 l0` = per-side widths. INSIDE strokes match CSS `border` with `box-sizing: border-box`.
- `font: Family Style size / lh / ls`: `lh 100%` = `leading-none`, `ls 4%` = `tracking-[0.04em]`, `case: UPPER` = `uppercase`.
- Icon instances are named after the icon (`move-right`, `ellipsis-vertical`, `tree-palm`), usually matching lucide names. `props: Icon=…` shows swapped icons.
- Layer names like `Frame 1533` are meaningless. Name things by their role.
- Image fills list a hash, and an `IMAGES` section gives signed URLs to download them.
- `annotation [Category]: …` is a designer note attached to that node. Annotations often hold behavior the static design can't show: conditional visibility, states, interactions, data rules, a11y. `pinned: width, fill` means the designer flagged those properties of the node as important. `measurement: …` is a spec'd distance between two nodes, and its text overrides the measured value.

## Porting to code

1. Don't copy Figma's structure 1:1. Map it onto what the project already has:
   - Variant names → existing components and props (`Button {Variant=Secondary, Size=Small}` → the project's Button with those props).
   - If the design includes a pre-existing component, use it as is, even where it differs from the design.
   - Colors → the project's theme tokens or CSS variables. Check the style name first (`Grey/300` → `gray-300`). Only a color with no style name needs a lookup by value in the theme file, which may not use hex (e.g. `oklch`). Only fall back to arbitrary values if nothing matches.
   - Icons → the project's icon library by name.
2. Collapse wrapper frames that exist only for Figma layout into plain flex containers, and use semantic elements (`table`, `header`, `button`).
3. Annotations are requirements. Implement what each one says (e.g. "doesn't appear if the app is installed" → render the section conditionally on real state), and apply it to the node it's attached to. If one needs data or logic the project doesn't have, or it conflicts with the design or the user's request, don't guess: list it in your reply and ask.
4. Treat dummy text ("Lorem ipsum", "Zion Kohler") as placeholders for real data.
5. Write UI copy in the repo's language, not the design's. Translate design text when they differ, and reuse existing strings.
6. A selection with several frames (a section, or one frame per state) usually shows different states. List the frames with `--depth 2`, print each by id, build every state, and say in your reply which ones you built.
7. After implementing, list in your reply every difference between each pre-existing component used and the design.

Don't verify in the running app unless the user or a calling playbook asks for it. If you didn't verify, say so in your reply.

Only use the Figma MCP if this flow fails (e.g. the browser is logged out). Ask the user before spending a call.
