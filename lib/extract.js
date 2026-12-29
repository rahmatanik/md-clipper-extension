// Injected into the page by chrome.scripting.executeScript. It must be fully self-contained (no imports or outer variables).
export function extractFromPage() {
  const REMOVE = "script,style,noscript,template,nav,footer,aside,form,iframe,svg,button,dialog,[aria-hidden='true'],[role='navigation'],[role='banner'],[role='complementary'],[role='contentinfo'],.sidebar,.advert,.ads,.ad,.cookie,.cookie-banner,.newsletter,.share,.social,.comments,#comments,.related,.breadcrumb,.breadcrumbs";

  const meta = (sel) => document.querySelector(sel)?.getAttribute("content") || "";
  const h1 = document.querySelector("h1")?.textContent?.trim() || "";
  const title = (meta('meta[property="og:title"]') || h1 || document.title || "Untitled").trim();

  const sel = window.getSelection();
  if (sel && !sel.isCollapsed && sel.rangeCount) {
    const wrap = document.createElement("div");
    for (let i = 0; i < sel.rangeCount; i++) wrap.appendChild(sel.getRangeAt(i).cloneContents());
    if (wrap.textContent.trim()) return { title, url: location.href, html: wrap.innerHTML, selection: true };
  }

  const textLen = (el) => (el.textContent || "").replace(/\s+/g, " ").trim().length;
  const linkLen = (el) => Array.from(el.querySelectorAll("a")).reduce((n, a) => n + textLen(a), 0);
  const score = (el) => {
    const paras = Array.from(el.querySelectorAll("p")).reduce((n, p) => n + textLen(p), 0);
    const total = textLen(el) || 1;
    return paras * (1 - Math.min(0.9, linkLen(el) / total));
  };

  let best = null;
  const preferred = Array.from(document.querySelectorAll("article, [role='main'], main, .post-content, .entry-content, .article-body, .article-content, .post-body, #content"));
  for (const el of preferred) if (textLen(el) > 200 && (!best || score(el) > score(best))) best = el;
  if (!best) {
    for (const el of document.querySelectorAll("div, section")) if (!best || score(el) > score(best)) best = el;
  }
  const source = best && textLen(best) > 200 ? best : document.body;
  const clone = source.cloneNode(true);
  clone.querySelectorAll(REMOVE).forEach((n) => n.remove());
  return { title, url: location.href, html: clone.innerHTML, selection: false };
}
