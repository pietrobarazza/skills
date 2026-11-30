// Decodes a Figma clipboard dump (text/html captured from a copy event) and prints
// a compact design spec for a node subtree.
// Usage: node figma-dump.mjs <clipboard.html> [nodeId] [--depth N] [--json out.json]
import { readFileSync, writeFileSync } from "node:fs"
import { inflateRawSync, zstdDecompressSync } from "node:zlib"
import { decodeBinarySchema, compileSchema } from "kiwi-schema"

const args = process.argv.slice(2)
const flag = (name) => {
  const i = args.indexOf(name)
  return i === -1 ? undefined : args.splice(i, 2)[1]
}
const jsonOut = flag("--json")
const maxDepth = Number(flag("--depth") ?? Infinity)
const [input, rootArg] = args

const html = readFileSync(input, "utf8")
const meta = JSON.parse(Buffer.from(html.match(/\(figmeta\)(.*?)\(\/figmeta\)/)[1], "base64").toString())
const buf = Buffer.from(html.match(/\(figma\)(.*?)\(\/figma\)/)[1], "base64")

const chunks = []
for (let offset = 12; offset < buf.length; ) {
  const len = buf.readUInt32LE(offset)
  chunks.push(buf.subarray(offset + 4, offset + 4 + len))
  offset += 4 + len
}
const unpack = (c) => (c[0] === 0x28 && c[1] === 0xb5 ? zstdDecompressSync(c) : inflateRawSync(c))
const schema = compileSchema(decodeBinarySchema(unpack(chunks[0])))
const message = schema.decodeMessage(unpack(chunks[1]))
const nodes = message.nodeChanges

if (jsonOut) {
  const replacer = (_, v) => (v instanceof Uint8Array ? `<${v.length} bytes>` : v)
  writeFileSync(jsonOut, JSON.stringify({ meta, nodes }, replacer, 1))
}

const id = (g) => g && `${g.sessionID}:${g.localID}`
const byId = new Map(nodes.map((n) => [id(n.guid), n]))
const children = new Map()
for (const n of nodes) {
  const p = id(n.parentIndex?.guid)
  if (!children.has(p)) children.set(p, [])
  children.get(p).push(n)
}
for (const list of children.values())
  list.sort((a, b) => (a.parentIndex.position < b.parentIndex.position ? -1 : 1))

const styleByKey = new Map(nodes.filter((n) => n.key && n.styleType).map((n) => [n.key, n.name]))
const styleName = (ref) => ref && (ref.assetRef ? styleByKey.get(ref.assetRef.key) : byId.get(id(ref.guid))?.name)

const usedImages = new Set()
const r = (v) => Math.round(v * 100) / 100
const hex = ({ r: R, g, b, a }, opacity = 1) => {
  const h = [R, g, b].map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")
  const alpha = r(a * opacity)
  return `#${h}${alpha < 1 ? ` @${alpha}` : ""}`
}
const paints = (list, style) => {
  const out = (list ?? [])
    .filter((p) => p.visible !== false)
    .map((p) => {
      if (p.type === "SOLID") return hex(p.color, p.opacity)
      if (p.type === "IMAGE") {
        const hash = p.image?.hash ? Buffer.from(p.image.hash).toString("hex") : "?"
        usedImages.add(hash)
        return `image(${hash}, ${p.imageScaleMode})`
      }
      return `${p.type}(${(p.stops ?? []).map((s) => `${hex(s.color)} ${r(s.position * 100)}%`).join(", ")})`
    })
  if (!out.length) return undefined
  const name = styleName(style)
  return `${out.join(" + ")}${name ? ` [${name}]` : ""}`
}
const unit = (v) => v && (v.units === "PIXELS" ? `${r(v.value)}px` : v.units === "PERCENT" ? `${r(v.value)}%` : `${r(v.value)}`)

const propDefNames = new Map()
const propDefParents = new Map()
for (const n of nodes)
  for (const d of n.componentPropDefs ?? []) {
    if (d.name) propDefNames.set(id(d.id), d.name)
    if (d.parentPropDefId) propDefParents.set(id(d.id), id(d.parentPropDefId))
  }
const propName = (defId) => propDefNames.get(defId) ?? propDefNames.get(propDefParents.get(defId)) ?? defId
const propValue = ({ value, varValue }) => {
  const v = varValue?.value ?? value ?? {}
  if (v.textValue) return JSON.stringify(v.textValue.characters)
  if (v.boolValue !== undefined) return v.boolValue
  const swap = v.symbolIdValue?.guid ?? v.guidValue
  return swap ? componentName(swap) : undefined
}

const categories = new Map(
  [...(message.annotationCategories ?? []), ...nodes.flatMap((n) => n.annotationCategories?.items ?? [])].map((c) => [
    id(c.id),
    c.custom?.label ?? (c.preset && c.preset !== "NONE" ? c.preset.toLowerCase() : undefined),
  ]),
)
const htmlText = (s) =>
  s
    .replace(/<\/(p|li|div|h\d)>|<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .split("\n").map((l) => l.trim()).filter(Boolean)
const nodeRef = (guid) => `#${id(guid)} "${byId.get(id(guid))?.name ?? "?"}"`
const annotationsOf = (n) => [
  ...(n.annotations ?? []).map((a) => {
    const category = categories.get(id(a.categoryId))
    const pinned = (a.properties ?? []).filter((p) => p.type).map((p) => p.type.toLowerCase().replace(/_/g, "-"))
    const lines = htmlText(a.label || a.labelV2 || "")
    if (pinned.length) lines.push(`pinned: ${pinned.join(", ")}`)
    return `annotation${category ? ` [${category}]` : ""}: ${lines.join("\n    ") || "(no text)"}`
  }),
  ...(n.measurements ?? []).map(
    (m) => `measurement: ${m.fromNodeSide ?? ""} of ${nodeRef(m.fromNode)} -> ${nodeRef(m.toNode)}${m.toSameSide ? " (same side)" : ""}${m.freeText ? ` "${m.freeText}"` : ""}`,
  ),
]

const componentName = (symbolId) => {
  const symbol = byId.get(id(symbolId))
  if (!symbol) return `?${id(symbolId)}`
  const parent = byId.get(id(symbol.parentIndex?.guid))
  return parent?.isStateGroup ? `${parent.name} {${symbol.name}}` : symbol.name
}

const describe = (n, parent) => {
  const props = []
  const add = (k, v) => v !== undefined && v !== "" && props.push(`${k}: ${v}`)
  const size = n.size && `${r(n.size.x)}x${r(n.size.y)}`
  const parentAuto = parent?.stackMode && parent.stackMode !== "NONE"
  if (parent && !parentAuto && n.transform && n.stackPositioning !== "ABSOLUTE") add("pos", `${r(n.transform.m02)},${r(n.transform.m12)}`)
  if (n.stackPositioning === "ABSOLUTE") add("pos", `absolute ${r(n.transform.m02)},${r(n.transform.m12)}`)

  if (n.stackMode && n.stackMode !== "NONE") {
    const pad = [n.stackVerticalPadding, n.stackPaddingRight, n.stackPaddingBottom, n.stackHorizontalPadding].map((p) => r(p ?? 0))
    add("layout", n.stackMode === "HORIZONTAL" ? "row" : n.stackMode === "VERTICAL" ? "col" : n.stackMode)
    add("gap", n.stackPrimaryAlignItems === "SPACE_EVENLY" ? "space-between" : r(n.stackSpacing ?? 0))
    if (pad.some(Boolean)) add("pad", pad.join(" "))
    add("justify", n.stackPrimaryAlignItems && n.stackPrimaryAlignItems !== "SPACE_EVENLY" ? n.stackPrimaryAlignItems : undefined)
    add("align", n.stackCounterAlignItems)
    if (n.stackWrap === "WRAP") add("wrap", `gap ${r(n.stackCounterSpacing ?? 0)}`)
  }
  const sizing = []
  if (n.stackPrimarySizing === "RESIZE_TO_FIT" || n.stackPrimarySizing === "RESIZE_TO_FIT_WITH_IMPLICIT_SIZE") sizing.push("hug-main")
  if (n.stackCounterSizing === "RESIZE_TO_FIT" || n.stackCounterSizing === "RESIZE_TO_FIT_WITH_IMPLICIT_SIZE") sizing.push("hug-cross")
  if (n.stackChildPrimaryGrow === 1) sizing.push("fill-main")
  if (n.stackChildAlignSelf === "STRETCH") sizing.push("fill-cross")
  if (n.textAutoResize) sizing.push(`text:${n.textAutoResize}`)
  add("sizing", sizing.join(" "))
  if (n.minSize || n.maxSize) add("min/max", JSON.stringify({ min: n.minSize, max: n.maxSize }))

  const isText = n.type === "TEXT"
  add(isText ? "color" : "bg", paints(n.fillPaints, n.styleIdForFill))
  const stroke = paints(n.strokePaints, n.styleIdForStrokeFill)
  if (stroke) {
    const sides = n.borderStrokeWeightsIndependent
      ? ` t${n.borderTopWeight ?? 0} r${n.borderRightWeight ?? 0} b${n.borderBottomWeight ?? 0} l${n.borderLeftWeight ?? 0}`
      : ` ${r(n.strokeWeight ?? 1)}px`
    add("border", `${stroke}${sides} ${n.strokeAlign ?? ""}${n.dashPattern?.length ? ` dashed(${n.dashPattern})` : ""}`.trim())
  }
  const radii = [n.rectangleTopLeftCornerRadius, n.rectangleTopRightCornerRadius, n.rectangleBottomRightCornerRadius, n.rectangleBottomLeftCornerRadius]
  if (n.rectangleCornerRadiiIndependent && radii.some(Boolean)) add("radius", radii.map((v) => r(v ?? 0)).join(" "))
  else if (n.cornerRadius) add("radius", r(n.cornerRadius))
  if (n.opacity !== undefined && n.opacity < 1) add("opacity", r(n.opacity))
  const effects = (n.effects ?? []).filter((e) => e.visible !== false)
  if (effects.length)
    add("effects", effects.map((e) => `${e.type}(${r(e.offset?.x ?? 0)} ${r(e.offset?.y ?? 0)} ${r(e.radius ?? 0)} ${r(e.spread ?? 0)} ${e.color ? hex(e.color) : ""})`).join(", "))
  if (styleName(n.styleIdForEffect)) add("effect-style", styleName(n.styleIdForEffect))

  if (isText) {
    const f = n.fontName
    add("font", `${f?.family} ${f?.style} ${r(n.fontSize)}px / lh ${unit(n.lineHeight) ?? "auto"} / ls ${unit(n.letterSpacing) ?? 0}`)
    add("text-style", styleName(n.styleIdForText))
    add("case", n.textCase && n.textCase !== "ORIGINAL" ? n.textCase : undefined)
    add("decoration", n.textDecoration && n.textDecoration !== "NONE" ? n.textDecoration : undefined)
    add("text-align", n.textAlignHorizontal && n.textAlignHorizontal !== "LEFT" ? n.textAlignHorizontal : undefined)
    add("truncate", n.textTruncation === "ENDING" ? `${n.maxLines ?? 1} lines` : undefined)
  }
  if (n.type === "INSTANCE" && n.symbolData) {
    add("component", `${componentName(n.symbolData.symbolID)} #${id(n.symbolData.symbolID)}`)
    const texts = (n.symbolData.symbolOverrides ?? []).filter((o) => o.textData).map((o) => JSON.stringify(o.textData.characters))
    add("texts", texts.join(", "))
    const propsAssigned = (n.componentPropAssignments ?? [])
      .map((a) => [propName(id(a.defID)), propValue(a)])
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}=${v}`)
    add("props", propsAssigned.join(", "))
  }
  for (const a of annotationsOf(n)) props.push(a)
  const text = isText ? ` ${JSON.stringify(n.textData?.characters ?? "")}` : ""
  return `${n.type} "${n.name}" #${id(n.guid)} ${size ?? ""}${text}${props.length ? `\n  ${props.join("\n  ")}` : ""}`
}

const print = (n, depth = 0, parent) => {
  const pad = "  ".repeat(depth)
  if (n.visible === false)
    return console.log([`${n.type} "${n.name}" #${id(n.guid)} [hidden]`, ...annotationsOf(n)].map((l, i) => pad + (i ? "  " : "") + l).join("\n"))
  console.log(describe(n, parent).split("\n").map((l) => pad + l).join("\n"))
  if (depth >= maxDepth) return
  for (const c of children.get(id(n.guid)) ?? []) print(c, depth + 1, n)
}

const rootId = rootArg?.replace("-", ":") ?? meta.selectedNodeData?.split("|")[0]
const root = byId.get(rootId)
if (!root) {
  console.error(`Node ${rootId} not in clipboard. Copied selection: ${meta.selectedNodeData}`)
  process.exit(1)
}
print(root)
const annotated = []
const collect = (n) => {
  const list = annotationsOf(n)
  if (list.length) annotated.push(`  ${n.type} "${n.name}" #${id(n.guid)}${n.visible === false ? " [hidden]" : ""}\n${list.map((a) => `    ${a.replace(/\n    /g, "\n      ")}`).join("\n")}`)
  for (const c of children.get(id(n.guid)) ?? []) collect(c)
}
collect(root)
if (annotated.length) console.log(`\nANNOTATIONS (designer notes: follow them):\n${annotated.join("\n")}`)
const images = Object.entries(meta.imageHashes ?? {}).filter(([h]) => usedImages.has(h))
if (images.length) console.log(`\nIMAGES (hash -> signed url):\n${images.map(([h, u]) => `  ${h} ${u}`).join("\n")}`)
