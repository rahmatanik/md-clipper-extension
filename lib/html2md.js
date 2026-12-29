// HTML -> Markdown converter with its own small HTML parser, so it runs the same in the popup and in Node tests.

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW_TEXT = new Set(["script", "style"]);
const DROP = new Set(["script", "style", "noscript", "template", "svg", "iframe", "head", "button", "select", "textarea", "canvas", "video", "audio", "object", "embed"]);
const BLOCK = new Set(["p", "div", "section", "article", "main", "header", "footer", "figure", "figcaption", "aside", "nav", "address", "details", "summary", "dl", "dt", "dd", "fieldset"]);
const P_CLOSERS = new Set(["p", "div", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "table", "pre", "blockquote", "hr", "section", "article", "li"]);

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "\u2014", ndash: "\u2013", hellip: "\u2026", rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201d", ldquo: "\u201c", copy: "\u00a9", reg: "\u00ae", trade: "\u2122", middot: "\u00b7", bull: "\u2022", laquo: "\u00ab", raquo: "\u00bb", times: "\u00d7" };

export function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return Object.prototype.hasOwnProperty.call(ENTITIES, e.toLowerCase()) ? ENTITIES[e.toLowerCase()] : m;
  });
}

/** Parse HTML into a light tree: { tag, attrs, children } and { text } nodes. Forgiving of unclosed and stray tags. */
export function parseHtml(html) {
  const root = { tag: "#root", attrs: {}, children: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const push = (node) => top().children.push(node);
  let i = 0;
  const n = html.length;
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt < 0) { push({ text: html.slice(i) }); break; }
    if (lt > i) push({ text: html.slice(i, lt) });
    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 4);
      i = end < 0 ? n : end + 3;
      continue;
    }
    if (html[lt + 1] === "!" || html[lt + 1] === "?") {
      const end = html.indexOf(">", lt);
      i = end < 0 ? n : end + 1;
      continue;
    }
    const close = /^<\/([a-zA-Z][\w:-]*)\s*>/.exec(html.slice(lt, lt + 80));
    if (close) {
      const tag = close[1].toLowerCase();
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tag === tag) { stack.length = k; break; }
      }
      i = lt + close[0].length;
      continue;
    }
    const open = /^<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/.exec(html.slice(lt, lt + 4000));
    if (!open) { push({ text: "<" }); i = lt + 1; continue; }
    const tag = open[1].toLowerCase();
    const attrs = {};
    for (const m of open[2].matchAll(/([^\s=\/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
    }
    i = lt + open[0].length;
    if (tag === "li") {
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tag === "li") { stack.length = k; break; }
        if (stack[k].tag === "ul" || stack[k].tag === "ol") break;
      }
    }
    if (P_CLOSERS.has(tag) && top().tag === "p") stack.pop();
    const node = { tag, attrs, children: [] };
    push(node);
    if (RAW_TEXT.has(tag)) {
      const end = html.toLowerCase().indexOf("</" + tag, i);
      i = end < 0 ? n : html.indexOf(">", end) + 1 || n;
      continue;
    }
    if (!VOID.has(tag) && !open[0].endsWith("/>")) stack.push(node);
  }
  return root;
}

function safeUrl(url, base) {
  const u = (url || "").trim();
  if (!u || u.startsWith("#")) return "";
  if (/^\s*(javascript|vbscript|data|file):/i.test(u)) return "";
  try {
    const abs = base ? new URL(u, base) : new URL(u);
    return /^(https?|mailto|tel):$/.test(abs.protocol) ? abs.href : "";
  } catch {
    return /^[a-z][a-z0-9+.-]*:/i.test(u) ? "" : u;
  }
}

const mdEscape = (s) =>
  s.replace(/\\/g, "\\\\").replace(/([*`\[\]])/g, "\\$1").replace(/(^|\s)_|_(?=\s|$)/g, (m) => m.replace("_", "\\_")).replace(/<(?=[a-zA-Z\/!])/g, "\\<");

function textOf(node) {
  if (node.text !== undefined) return decodeEntities(node.text);
  if (node.tag === "br") return "\n";
  return node.children.map(textOf).join("");
}

function hidden(node) {
  return "hidden" in node.attrs || /display\s*:\s*none/i.test(node.attrs.style || "");
}

function fence(content, lang) {
  let ticks = "```";
  while (content.includes(ticks)) ticks += "`";
  return `\n\n${ticks}${lang}\n${content.replace(/\n+$/, "")}\n${ticks}\n\n`;
}

function inlineCode(text) {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return "";
  const ticks = t.includes("`") ? "``" : "`";
  return ticks + (t.startsWith("`") || t.endsWith("`") ? ` ${t} ` : t) + ticks;
}

function wrapInline(mark, inner) {
  // Emphasis cannot span paragraphs in Markdown, so wrap each paragraph separately.
  return inner.split(/(\n{2,})/).map((part) => {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(part);
    return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : part;
  }).join("");
}

function renderChildren(node, ctx) {
  return node.children.map((c) => render(c, ctx)).join("");
}

function renderList(node, ctx, depth) {
  const ordered = node.tag === "ol";
  let index = parseInt(node.attrs.start || "1", 10) || 1;
  const lines = [];
  for (const li of node.children) {
    if (!li.tag || li.tag !== "li") continue;
    const marker = ordered ? `${index++}. ` : "- ";
    const pad = " ".repeat(marker.length);
    const nested = [];
    const own = li.children
      .map((c) => {
        if (c.tag === "ul" || c.tag === "ol") { nested.push(renderList(c, ctx, depth + 1)); return ""; }
        return render(c, ctx);
      })
      .join("")
      .replace(/\n{2,}/g, "\n")
      .trim();
    const ownLines = own.split("\n");
    lines.push(marker + ownLines[0]);
    for (const l of ownLines.slice(1)) lines.push(l ? pad + l : "");
    for (const block of nested) for (const l of block.split("\n")) lines.push(pad + l);
  }
  return lines.join("\n");
}

function renderTable(node, ctx) {
  const rows = [];
  const collect = (n) => {
    for (const c of n.children) {
      if (c.tag === "tr") rows.push(c);
      else if (c.children) collect(c);
    }
  };
  collect(node);
  const cells = rows.map((tr) =>
    tr.children.filter((c) => c.tag === "td" || c.tag === "th").map((c) => renderChildren(c, { ...ctx, inTable: true }).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|").trim())
  ).filter((r) => r.length);
  if (!cells.length) return "";
  const width = Math.max(...cells.map((r) => r.length));
  const pad = (r) => [...r, ...Array(width - r.length).fill("")];
  const line = (r) => "| " + pad(r).join(" | ") + " |";
  return "\n\n" + [line(cells[0]), line(Array(width).fill("---")), ...cells.slice(1).map(line)].join("\n") + "\n\n";
}

function render(node, ctx) {
  if (node.text !== undefined) {
    const decoded = decodeEntities(node.text);
    return mdEscape(ctx.inPre ? decoded : decoded.replace(/\s+/g, " "));
  }
  const tag = node.tag;
  if (DROP.has(tag) || hidden(node)) return "";
  switch (tag) {
    case "h1": case "h2": case "h3": case "h4": case "h5": case "h6": {
      const t = renderChildren(node, ctx).replace(/\s+/g, " ").trim();
      return t ? `\n\n${"#".repeat(Number(tag[1]))} ${t}\n\n` : "";
    }
    case "br": return "  \n";
    case "hr": return "\n\n---\n\n";
    case "strong": case "b": return wrapInline("**", renderChildren(node, ctx));
    case "em": case "i": return wrapInline("*", renderChildren(node, ctx));
    case "del": case "s": case "strike": return wrapInline("~~", renderChildren(node, ctx));
    case "code": return inlineCode(textOf(node));
    case "pre": {
      const codeEl = node.children.find((c) => c.tag === "code");
      const cls = `${node.attrs.class || ""} ${(codeEl && codeEl.attrs.class) || ""}`;
      const lang = (/(?:language|lang)-([\w+#-]+)/.exec(cls) || [])[1] || "";
      return fence(textOf(node), lang);
    }
    case "a": {
      const inner = renderChildren(node, ctx).trim();
      const href = safeUrl(node.attrs.href, ctx.base);
      if (!inner) return "";
      return href ? `[${inner}](${href.replace(/\)/g, "%29").replace(/ /g, "%20")})` : inner;
    }
    case "img": {
      const src = safeUrl(node.attrs.src || node.attrs["data-src"], ctx.base);
      const alt = (node.attrs.alt || "").replace(/[\[\]\n]/g, " ").trim();
      return src ? `![${alt}](${src.replace(/\)/g, "%29").replace(/ /g, "%20")})` : alt;
    }
    case "ul": case "ol": return "\n\n" + renderList(node, ctx, 0) + "\n\n";
    case "blockquote": {
      const inner = renderChildren(node, ctx).replace(/\n{3,}/g, "\n\n").trim();
      return inner ? "\n\n" + inner.split("\n").map((l) => (l ? "> " + l : ">")).join("\n") + "\n\n" : "";
    }
    case "table": return renderTable(node, ctx);
    case "figcaption": { const t = renderChildren(node, ctx).trim(); return t ? `\n\n*${t}*\n\n` : ""; }
    default:
      if (BLOCK.has(tag) || tag === "p") {
        const inner = renderChildren(node, ctx);
        return inner.trim() ? `\n\n${inner.trim()}\n\n` : "";
      }
      return renderChildren(node, ctx);
  }
}

const LINE_START = /^(\s*)([#>+-]|\d+\.)(?=\s)/;

/** Convert an HTML string to Markdown. `base` resolves relative links and image URLs. */
export function htmlToMarkdown(html, options = {}) {
  const tree = parseHtml(String(html || ""));
  const raw = renderChildren(tree, { base: options.base, inPre: false });
  let inFence = false;
  const lines = raw.replace(/[ \t]+\n/g, (m) => (m.startsWith("  ") ? "  \n" : "\n")).split("\n").map((l) => {
    if (/^\s*(```|~~~)/.test(l)) inFence = !inFence;
    return l;
  });
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

const yaml = (s) => JSON.stringify(String(s ?? ""));

/** Final document: optional YAML front matter and title heading. */
export function buildDocument({ title, url, html, clippedAt }, options = {}) {
  const body = htmlToMarkdown(html, { base: url });
  const parts = [];
  if (options.frontMatter) {
    parts.push(`---\ntitle: ${yaml(title)}\nsource: ${yaml(url)}\nclipped: ${yaml((clippedAt || new Date()).toISOString().slice(0, 10))}\n---\n\n`);
  }
  if (options.titleHeading && title && !/^#\s/.test(body)) parts.push(`# ${title.replace(/\s+/g, " ").trim()}\n\n`);
  parts.push(body);
  return parts.join("");
}

export function fileNameFor(title) {
  const slug = String(title || "clip").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return (slug || "clip") + ".md";
}
