# Deploying MiLaSi to GitHub Pages

Status: BUILT 11.12.2026

## What this gives

A public, free, static URL for the project: `https://mkercin67.github.io/milasi/`.
No server, no database, no account beyond the GitHub one the repository already has.
Good enough for a handful of trial users; not meant for heavy traffic.

## What changed in the repository

- `vite.config.ts`: `base` is `'./'` (relative) for a production build and `/` for
  `npm run dev`. A relative base makes every built asset URL relative to the page
  itself, so the same build works at a domain root or under a sub-path like GitHub
  Pages' `/milasi/`, with no environment variable to set.
- `index.html` and `src/ui/ScoreView.tsx`: the Bravura font URL used the fixed path
  `/fonts/Bravura.woff2`. Under a sub-path like `/milasi/` that path is wrong and the
  notation font fails to load. Both now build the URL from the base path
  (`%BASE_URL%` in `index.html`, `import.meta.env.BASE_URL` in the component), the
  same way `soundEnginesImpl.ts` already did for the SoundFont file.
- `.github/workflows/deploy.yml`: a new workflow, separate from `ci.yml`. On every
  push to `main` it runs `npm run build` and publishes the `dist/` folder to GitHub
  Pages. `ci.yml` (tests, lint, Playwright) is unchanged and still gates every push
  the same way it always has.

## One-time setup (the repository owner only, not from here)

GitHub Pages must be turned on by hand once, in the repository's own settings — an
automated tool cannot do this part:

1. On GitHub, open the repository → **Settings** → **Pages**.
2. Under "Build and deployment", set **Source** to **GitHub Actions**.
3. Push to `main` (or re-run the `Deploy to GitHub Pages` workflow from the
   **Actions** tab). The first run creates the `github-pages` environment and
   publishes the site.
4. The URL appears in the workflow's summary and under Settings → Pages. It will be
   `https://mkercin67.github.io/milasi/`.

## Licensing on a public URL

`docs/THIRD_PARTY.md` already records the SoundFont's MIT licence and the required
notices. Serving the built site publicly does not change what must be shown — the
licence file next to the SoundFont (`public/soundfonts/MuseScore_General_License.md`)
is still served as-is, and the sound-source tooltip in the toolbar still carries the
credit. No corpus file (SymbTr) is part of the build; `docs/CORPUS_POLICY.md` already
forbids that.

## Size

The built site is roughly 43 MB, almost all of it the SoundFont
(`MuseScore_General.sf3`, 38 MB) plus the Bravura font and the JS bundles (about
3.4 MB). GitHub Pages has no per-file size problem with this (its soft limits are a
1 GB site and 100 GB/month of bandwidth) — fine for a small group of testers, not
sized for a public launch.

## What was not changed

- `src/main.tsx` and `favicon.svg` are referenced from `index.html` as
  root-relative paths (`/src/main.tsx`, `/favicon.svg`); Vite's own HTML build step
  rewrites these to the configured base automatically, so they needed no edit.
- This was not an exhaustive scan of every file for a hard-coded absolute path.
  After the first deploy, open the published URL and check that notation glyphs,
  sound and playback all work — if something is missing, it is almost always a
  leftover `/...` path that should read `${import.meta.env.BASE_URL}...` instead.
