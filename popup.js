import { buildDocument, fileNameFor } from "./lib/html2md.js";
import { extractFromPage } from "./lib/extract.js";

const $ = (id) => document.getElementById(id);
let clip = null;

function currentMarkdown() {
  return buildDocument({ ...clip, clippedAt: new Date() }, { frontMatter: $("front").checked, titleHeading: $("heading").checked });
}

function refresh() {
  if (!clip) return;
  $("preview").value = currentMarkdown();
}

async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractFromPage });
    clip = result;
    $("source").textContent = (clip.selection ? "Selection from: " : "Article: ") + clip.title;
    refresh();
    $("copy").disabled = $("download").disabled = false;
  } catch (e) {
    $("source").textContent = "This page cannot be clipped (browser pages and the Web Store are protected).";
  }
}

$("front").addEventListener("change", refresh);
$("heading").addEventListener("change", refresh);

$("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(currentMarkdown());
  $("status").textContent = "Copied to clipboard.";
});

$("download").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([currentMarkdown()], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileNameFor(clip.title);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  $("status").textContent = "Saved " + a.download;
});

init();
