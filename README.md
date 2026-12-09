# Homelab Fix Log

Production-ready static technical blog built with **Astro** + **Tailwind CSS**, optimized for **Cloudflare Pages** and **Google AdSense** readiness.

## Features

- **Centralized Configuration (`src/config.ts`)**: Manage site title, domain (`https://homelabfixlog.com`), contact email, categories, and Google AdSense Publisher ID in one place.
- **Strict Content Schema (`src/content.config.ts`)**: Zod-validated schema for `src/content/posts/*.md` and `.mdx` (enforces 140–160 char meta descriptions, categories, tags, `testedVersion`, and `sources`).
- **Developer-Friendly Reading UX**:
  - Light & dark mode toggle (zero-FOUC inline initializer + Shiki dual themes)
  - Auto-generated sticky Table of Contents (desktop sidebar + mobile collapsible)
  - One-click **Copy** button on all code blocks
  - Styled comparison tables, warning/tip/info callouts, and terminal output blocks
  - Automatic `Tested: <version>` badge, **Official Sources** box, and verification footer note
- **Fast Client-Side Search**: Lazy-loaded `/search-index.json` modal (`Ctrl+K` / `/`) for searching error codes, software names, and tags.
- **SEO & AdSense Ready**:
  - `@astrojs/sitemap`, `@astrojs/rss`, and dynamic `/robots.txt`
  - OpenGraph, Twitter Cards, canonical URLs, and `TechArticle` + `BreadcrumbList` JSON-LD
  - `AdSlot.astro` placeholders (`top`, `inArticle`, `bottom`) that stay hidden until `adsensePublisherId` is configured in `src/config.ts`
  - Legal & trust pages: `/about`, `/contact`, `/privacy-policy`, `/terms`

## Project Structure

```text
├── public/
│   ├── favicon.svg
│   └── images/              # Static post & OG images
├── src/
│   ├── components/          # AdSlot, BaseHead, Header, Footer, PostCard, SearchModal, ToC
│   ├── content/
│   │   └── posts/           # Markdown / MDX troubleshooting guides
│   ├── layouts/             # BaseLayout, PostLayout
│   ├── pages/               # Home, /blog/[...page], /blog/[...slug], categories, tags, legal, RSS, robots, search-index
│   ├── styles/global.css    # Tailwind v4 + Typography + Callout/Terminal/Shiki styles
│   ├── utils/posts.ts       # Collection queries, slugify, formatting
│   ├── config.ts            # Site identity, AdSense ID, navigation
│   └── content.config.ts    # Astro Content Layer Zod schema
└── astro.config.mjs
```

## Local Development

```bash
npm install
npm run dev
```

Build static output to `dist/`:

```bash
npm run build
npm run preview
```

## Deploying to Cloudflare Pages

1. Push this repository to GitHub or GitLab.
2. In the **Cloudflare Dashboard**, go to **Workers & Pages → Create → Pages → Connect to Git**.
3. Configure the build settings:
   - **Framework preset**: `Astro`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Add environment variable (recommended):
   - `NODE_VERSION` = `22` (or `24` / `26`)
5. Deploy. After approval, set `adsensePublisherId` and `adSlots` in `src/config.ts` and redeploy.
