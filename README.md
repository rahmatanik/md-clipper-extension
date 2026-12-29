# md-clipper-extension

[![CI](https://github.com/rahmatanik/md-clipper-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/rahmatanik/md-clipper-extension/actions/workflows/ci.yml) ![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white) ![No tracking](https://img.shields.io/badge/tracking-none-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

Save any article as clean Markdown in one click, ready for Obsidian, Notion, a blog, or as context for
an AI assistant. Everything runs inside your browser: no accounts, no servers, no analytics.

## Features

- **Clips the main content** of the page (skips menus, sidebars, footers, cookie banners, comments)
- **Or just your selection:** highlight text first and only that part is clipped
- **Faithful conversion:** headings, bold/italic, links, images, lists (nested), code blocks with language, blockquotes and tables
- **Copy to clipboard** or **download a `.md` file** named after the page title
- Optional **YAML front matter** (title, source URL, date) and title heading
- Relative links and images are turned into absolute URLs; `javascript:` links are removed

## Install (developer mode)

1. Download or clone this repository
2. Open `chrome://extensions` and switch on **Developer mode**
3. Click **Load unpacked** and select this folder
4. Pin the extension, open any article and click the icon

## Privacy and permissions

| Permission | Why |
|---|---|
| `activeTab` | read the page you are on, only when you click the icon |
| `scripting` | run the content extractor in that tab |

No host permissions, no network requests, nothing is stored.

## How it works

`lib/extract.js` runs in the page and picks the most article-like element (paragraph text weighted
against link density). `lib/html2md.js` is a dependency-free HTML parser and Markdown converter, so it
behaves the same in the popup and in the tests.

## Development

```bash
npm test          # Node 22+, no dependencies
npm run zip       # package for the Chrome Web Store
```

## License

MIT © Rahmat Ullah
