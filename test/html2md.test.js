import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDocument, decodeEntities, fileNameFor, htmlToMarkdown, parseHtml } from "../lib/html2md.js";

const md = (html, base) => htmlToMarkdown(html, { base });

test("headings, paragraphs and inline formatting", () => {
  assert.equal(
    md("<h1>Title</h1><p>Some <strong>bold</strong>, <em>italic</em> and <del>gone</del> text with <code>code()</code>.</p>"),
    "# Title\n\nSome **bold**, *italic* and ~~gone~~ text with `code()`.\n"
  );
});

test("keeps spaces outside emphasis markers", () => {
  assert.equal(md("<p>a<b> bold </b>b</p>"), "a **bold** b\n");
  assert.equal(md("<p><b> </b>x</p>"), "x\n");
});

test("links and images resolve against the base URL and drop unsafe schemes", () => {
  assert.equal(md('<p><a href="/docs/a">Docs</a> <a href="javascript:alert(1)">bad</a> <a href="#top">top</a></p>', "https://example.com/blog/post"), "[Docs](https://example.com/docs/a) bad top\n");
  assert.equal(md('<img src="/i.png" alt="A [cat]">', "https://example.com/x"), "![A  cat](https://example.com/i.png)\n");
  assert.equal(md('<img src="data:image/png;base64,AAAA" alt="inline">'), "inline\n");
  assert.equal(md('<a href="https://x.test/a(b)">link</a>'), "[link](https://x.test/a(b%29)\n");
});

test("lists: nested, ordered with start, and implied li closing", () => {
  assert.equal(md("<ul><li>one<ul><li>nested</li></ul></li><li>two</li></ul>"), "- one\n  - nested\n- two\n");
  assert.equal(md('<ol start="3"><li>c<li>d</ol>'), "3. c\n4. d\n");
});

test("code blocks keep whitespace, language and use longer fences when needed", () => {
  assert.equal(md('<pre><code class="language-js">const a = 1;\n  if (a) {}\n</code></pre>'), "```js\nconst a = 1;\n  if (a) {}\n```\n");
  const out = md("<pre>```\nx\n```</pre>");
  assert.ok(out.startsWith("````\n") && out.trimEnd().endsWith("````"));
});

test("inline code with backticks", () => {
  assert.equal(md("<p><code>a`b</code></p>"), "``a`b``\n");
});

test("blockquote and horizontal rule", () => {
  assert.equal(md("<blockquote><p>Quote</p><p>Two</p></blockquote><hr><p>after</p>"), "> Quote\n>\n> Two\n\n---\n\nafter\n");
});

test("tables become GitHub-flavoured Markdown", () => {
  const html = "<table><thead><tr><th>Name</th><th>Qty</th></tr></thead><tbody><tr><td>Pen | blue</td><td>2</td></tr><tr><td>Ink</td></tr></tbody></table>";
  assert.equal(md(html), "| Name | Qty |\n| --- | --- |\n| Pen \\| blue | 2 |\n| Ink |  |\n");
});

test("drops scripts, styles, hidden content and forms controls", () => {
  const html = "<p>Keep</p><script>alert(1)</script><style>p{}</style><div hidden>no</div><p style='display:none'>no</p><button>Click</button><!-- c --><p>this</p>";
  assert.equal(md(html), "Keep\n\nthis\n");
});

test("escapes Markdown and HTML-looking characters in text", () => {
  assert.equal(md("<p>2 * 3 [x] _a_ snake_case &lt;b&gt;hi&lt;/b&gt;</p>"), "2 \\* 3 \\[x\\] \\_a\\_ snake_case \\<b>hi\\</b>\n");
});

test("decodes entities and survives malformed HTML", () => {
  assert.equal(decodeEntities("&amp;&lt;&#65;&#x42;&nbsp;&unknown;"), "&<AB &unknown;");
  assert.equal(md("<p>one<p>two <b>bold<p>three"), "one\n\ntwo **bold**\n\n**three**\n");
  assert.equal(md("a < b and 5 > 3"), "a < b and 5 > 3\n");
  assert.doesNotThrow(() => parseHtml("<div <<>> <a href='x'"));
});

test("figure captions and line breaks", () => {
  assert.equal(md('<figure><img src="https://x.test/a.jpg" alt="a"><figcaption>Caption</figcaption></figure>'), "![a](https://x.test/a.jpg)\n\n*Caption*\n");
  assert.equal(md("<p>line1<br>line2</p>"), "line1  \nline2\n");
});

test("buildDocument adds front matter and a title heading once", () => {
  const clip = { title: 'My "Post"', url: "https://x.test/p", html: "<p>Hello</p>", clippedAt: new Date("2026-12-29T00:00:00Z") };
  assert.equal(
    buildDocument(clip, { frontMatter: true, titleHeading: true }),
    '---\ntitle: "My \\"Post\\""\nsource: "https://x.test/p"\nclipped: "2026-12-29"\n---\n\n# My "Post"\n\nHello\n'
  );
  assert.equal(buildDocument({ ...clip, html: "<h1>Own</h1><p>x</p>" }, { titleHeading: true }), "# Own\n\nx\n");
  assert.equal(buildDocument(clip, {}), "Hello\n");
});

test("file names are safe slugs", () => {
  assert.equal(fileNameFor("Hello, World! \u2014 A Test"), "hello-world-a-test.md");
  assert.equal(fileNameFor("../../etc/passwd"), "etc-passwd.md");
  assert.equal(fileNameFor("   "), "clip.md");
  assert.equal(fileNameFor("\u09ac\u09be\u0982\u09b2\u09be \u09b2\u09c7\u0996\u09be"), "\u09ac\u09be\u0982\u09b2\u09be-\u09b2\u09c7\u0996\u09be.md");
});
