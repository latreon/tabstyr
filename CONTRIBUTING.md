# Contributing to TabStyr

Thanks for taking a look. TabStyr is a small, local-first browser extension.
Contributions of any size are welcome: typo fixes, bug reports, new locales,
and features.

## Ways to help

- **Report a bug** or a rough edge in the dashboard, popup, or website.
- **Suggest a feature.** Use the [ideas page](https://tabstyr.com/ideas) or open an issue.
- **Improve a translation.** The extension has 11 languages in `lib/i18n/locales/`
  and the website has the same 11 in `landing/src/i18n/locales/`. English
  (`en.json`) is the source. Keep keys identical and only change the values.
- **Fix a bug or build a feature.** Small, focused pull requests are easiest to review.
- **Improve the docs**, including the blog posts in `landing/src/data/blog-posts.ts`.

## Ground rules

- **Privacy first.** Nothing should call out to a third-party server. If a
  change adds a network request of any kind, explain why in the PR. It will
  get extra scrutiny.
- **Tests before merge.** New code paths need a test. Bug fixes need a
  regression test that fails without the fix.
- **Small PRs.** One fix or feature per PR is easier to review than a bundle
  of unrelated changes.
- **Match the project.** Read nearby files first and reuse what exists.

## Getting started

```bash
git clone https://github.com/latreon/tabstyr.git
cd tabstyr
npm install
npm run dev          # Chromium with hot reload
```

Load the unpacked extension from `.output/chrome-mv3` (or `dist/chrome-mv3`
after `npm run build`) via `chrome://extensions`, then **Load unpacked**.
For Firefox, run `npm run build:firefox`.

## Working on the website

The website lives in `landing/` and has its own dependencies:

```bash
cd landing
npm install
npm run dev          # local site with hot reload
npm test             # website unit tests
npm run build        # type check, build and prerender
```

Blog posts are plain objects in `landing/src/data/blog-posts.ts`. Add a post
with a unique `slug`, a `date`, an `excerpt` and a markdown `body`. The sitemap
and the prerender list update from that file when you build.

## Quality gates

Run these before opening a PR. CI runs the same checks:

```bash
npm run lint        # ESLint, zero warnings
npm run typecheck   # vue-tsc, zero type errors
npm test            # unit tests (Vitest)
npm run build       # required before e2e, builds dist/chrome-mv3
npm run e2e         # Playwright end-to-end (Chromium)
```

## Reporting bugs

Open an issue with:

- What you expected and what happened
- Browser and OS
- Steps to reproduce

If it's a privacy concern (an unexpected network call, data leaving the
device), please say so in the title. Those get treated as critical.

## Submitting a PR

1. Fork the repo and branch off `main`.
2. Make your change with tests.
3. Run the quality gates above.
4. Open a PR describing what changed and why.

By contributing, you agree your changes are licensed under the project's
[MIT License](LICENSE).
