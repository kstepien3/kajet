# Research notes: README & community documentation best practices (2026)

Researched 2026-12-29 for `kstepien3/kajet` (pre-1.0, AGPL-3.0, self-hosted family cookbook).
Method: primary sources only — GitHub's own docs (docs.github.com), raw README files fetched from the
benchmark repos themselves, shields.io's own docs site, and direct HTTP probes. Every claim carries its
source URL. Unverified/unreachable sources are flagged explicitly rather than guessed.

Benchmark repos actually fetched (raw files, 2026-12-29):

| Repo              | Fetched from                                                            | Note                                                                                                                                                                              |
| ----------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| immich-app/immich | `raw.githubusercontent.com/immich-app/immich/main/README.md`            | default branch `main`                                                                                                                                                             |
| Mealie            | `raw.githubusercontent.com/mealie-recipes/mealie/mealie-next/README.md` | default branch is `mealie-next`, not `main`                                                                                                                                       |
| Tandoor           | `raw.githubusercontent.com/vabene1111/recipes/develop/README.md`        | **not archived**: GitHub API redirects the repo to `TandoorRecipes/recipes`, `archived: false`, last push 2026-12-28 (source: `api.github.com/repositories/221546437`)            |
| cal.com           | `raw.githubusercontent.com/calcom/cal.com/main/README.md`               | **repo now redirects to `calcom/cal.diy`** (MIT community fork); README reviewed is the Cal.diy one (source: `api.github.com/repos/calcom/cal.com` → `full_name: calcom/cal.diy`) |
| paperless-ngx     | `raw.githubusercontent.com/paperless-ngx/paperless-ngx/main/README.md`  |                                                                                                                                                                                   |
| Karakeep          | `raw.githubusercontent.com/karakeep-app/karakeep/main/README.md`        | repo renamed from Hoarder; `karakeep-app/karakeep`, default branch `main`. `hoarder-community/hoarder-app` raw URL 404s                                                           |

---

## 1. Community Health Files (GitHub official guidance)

### 1.1 README.md

GitHub's "About the repository README file" says a README "typically include[s] information on":

- What the project does
- Why the project is useful
- How users can get started with the project
- Where users can get help with your project
- Who maintains and contributes to the project

Also documented: recognition priority is `.github/` → repo root → `docs/`; rendered README is
**truncated beyond 500 KiB**; GitHub auto-generates a table of contents ("Outline" menu) from headings;
longer documentation "is best suited for wikis" (though most modern repos use a docs site instead).
Source: https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes

GitHub does **not** prescribe a README section template — the 5 bullets above are the only official
"recommended content" list. The rest of §2 is community convention, not GitHub policy.

### 1.2 The community profile checklist

The community profile checks for "recommended community health files, such as README,
CODE_OF_CONDUCT, LICENSE, or CONTRIBUTING, in a supported location". For the issue-template item to
show a checkmark, templates must live in `.github/ISSUE_TEMPLATE` with valid YAML frontmatter:
`name:` + `about:` keys for `.md` templates, `name:` + `description:` for `.yml` issue forms.
Sources:

- https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/about-community-profiles-for-public-repositories
- https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions (index of the community-health-files docs)

### 1.3 CONTRIBUTING.md

Official guidance on _content_: contribution guidelines "could include":

- Steps for creating good issues or pull requests.
- Links to external documentation, mailing lists, or a code of conduct.
- Community and behavioral expectations.

Placement: root, `docs/`, or `.github/`; precedence when multiple exist: `.github/` → root → `docs/`.
GitHub surfaces the file in a "Contributing" tab, sidebar link, README, and Code of conduct links.
Source: https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/setting-guidelines-for-repository-contributors

GitHub links Ruby on Rails and the Open Government project as exemplar CONTRIBUTING files (same page).

### 1.4 SECURITY.md and private vulnerability reporting

Adding a security policy: the docs instruct maintainers to add `SECURITY.md` "add[ing] information
about **supported versions** of your project and **how to report a vulnerability**" — that is the
entire official content prescription. Source:
https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/add-security-policy

**Private vulnerability reporting** (repo setting, enabled per-repository by owners/admins of public
repos) is important context for what SECURITY.md must say:

- "Private vulnerability reporting is **separate from a repository's `SECURITY.md` file**. You can
  only report vulnerabilities privately for repositories where this feature is enabled. If the
  repository has a security policy, the policy is **displayed above the reporting form**."
- If the feature is _not_ enabled, reporters must "initiate the reporting process by following the
  instructions in the security policy" or open an issue asking for a security contact.
- The report form requires summary, details, proof of concept, and impact statement by default;
  reporters can start a temporary private fork; rate limits apply (25/day globally, 5/day per repo,
  10/day default per-repo total).

Sources:

- https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately
- https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository

**Implication:** with private vulnerability reporting enabled, SECURITY.md's job is to state supported
versions and point reporters at the "Report a vulnerability" form (it renders above the form anyway);
without it, SECURITY.md must contain the actual reporting channel (e.g., email).

### 1.5 Issue templates

- Stored on the **default branch** in `.github/ISSUE_TEMPLATE`; only there are they offered.
- Two flavors: markdown templates (`.md`, YAML frontmatter with `name:`/`about:`) and **issue forms**
  (`.yml`, GitHub form schema; inputs are converted to a markdown issue; inputs can be required).
- `config.yml` in the same folder customizes the template chooser.
- GitHub's stated rationale for forms: "If you want contributors to provide specific, structured
  information when they open issues, issue forms help ensure that you receive your desired
  information."

Sources:

- https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/about-issue-and-pull-request-templates
- https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/configuring-issue-templates-for-your-repository

---

## 2. Top self-hosted repo READMEs (fetched 2026-12-29)

### 2.1 Per-repo anatomy

**immich-app/immich** — source: README fetch above.

- Hero: `<p align="center">` badge row → centered logo inside a `<picture>` element → `<h3 align="center">` tagline ("High performance self-hosted photo and video management solution").
- Badges (only 2, `style=for-the-badge`): License AGPL v3 (static shields URL with custom colors), Discord. No release/CI badge in the hero (repo stats are delegated to Repobeats + contrib.rocks lower down).
- Screenshots: **single composed hero image** (`design/immich-screenshots.png`) linked to the website. No screenshot grid.
- Feature showcase: a **markdown table** (Features × Mobile/Web Yes/N-A), not screenshots.
- Quick start: **none in README** — a `> [!NOTE]` alert points to the docs site; Links list covers Documentation/Installation/Roadmap/Demo.
- Demo section with a credentials **table** (`demo@immich.app` / `demo`).
- i18n: 21 separate translated READMEs under `readme_i18n/README_<locale>.md` linked as a plain-text centered paragraph (includes Polski).
- Extras: `> [!WARNING]` backup alert, Weblate translation-status badge, Repobeats activity SVG, `contrib.rocks` contributor-image grid.
- Roadmap: external link (`immich.app/roadmap`), no in-README roadmap.

**Mealie (mealie-recipes/mealie)** — source: README fetch above.

- Hero: reference-style badge block (7 badges: Latest Release, Contributors, Stargazers, Issues, AGPL License, Docker Pulls, GHCR Pulls — all `style=flat-square`), centered inline-SVG logo, `<h3 align="center">` name, one-line description, then the classic "Explore the docs » / View Demo · Report Bug · GitHub Container Registry" link row.
- Badge URL patterns (bottom-of-file reference definitions): `img.shields.io/github/v/release/mealie-recipes/mealie?style=flat-square`, `.../contributors/...`, `.../stars/...`, `.../issues/...`, `.../license/...`, `img.shields.io/docker/pulls/hkotel/mealie`, and a **GHCR pulls badge via a dynamic/json endpoint** (`img.shields.io/badge/dynamic/json?url=...backage...&query=$.downloads`) — i.e. GHCR download counts require a third-party JSON source, there is no native shields GHCR-pulls endpoint (see §4).
- Screenshots: **single product screenshot** (`docs/docs/assets/img/home_screenshot.png`).
- Quick start: **none in README**; "About The Project" paragraph + Key Features bullet list with bolded keywords; contributing → external contributors guide + VSCode Dev Containers mention.
- No roadmap section. Tech stack not listed. Sponsors section (GitHub Sponsors + Buy Me a Coffee + Depot badge).
- Translation: Crowdin (badge-free, link only).

**Tandoor Recipes (now TandoorRecipes/recipes; README fetched from old path `vabene1111/recipes` @ `develop`)** — source: README fetch above.

- Hero: `<h1 align="center">` with 256px logo, `<h4 align="center">` tagline, badge row: **GitHub-native CI badge** (`github.com/vabene1111/recipes/workflows/.../badge.svg?branch=master`), shields stars, forks, badgen Discord, Docker pulls, latest release, demo "available" badge; then a centered text link row (Website • Installation • Docs • Demo • Community • Discord).
- Screenshots: **single** `docs/preview.png`.
- Feature showcase: emoji-bulleted lists grouped under themed headers ("Core Features", "Made by and for power users", "All the must haves").
- Quick start: none in README; links to docs install pages.
- No roadmap; support/sponsor section is prominent; contact section uses an **HTML table** (Community/Discord rows).
- License: AGPL-3.0 + Commons Clause (with a long explanatory note) — a cautionary example of non-standard licensing copy in a README.
- Note: repo **is not archived**; it moved orgs (see table at top).

**cal.com (now calcom/cal.diy)** — source: README fetch above.

- Hero: opens with `> [!WARNING]` (self-host risk disclaimer) and `> [!TIP]` (sales pitch) alerts **above everything**; centered logo/`<h3>`/tagline; badge row: static license badge, stars, `commit-activity/m` (commits/month), Docker pulls, "Help Wanted" static badge, Contributor Covenant badge.
- Screenshots: **single full-width** screenshot in About (`<img width="100%" ...>`).
- Quick start: **full local-dev getting-started in README** (prerequisites with version pins, clone/install/env steps) — the most "developer template"-like of the six.
- `<details><summary>` collapsible used for a long DATABASE_URL side-explanation.
- Tech stack: "Built With" plain link list (Next.js, tRPC, React, Tailwind, Prisma, Daily.co).
- Roadmap: none; contrib.rocks contributor image at the bottom.

**paperless-ngx** — source: README fetch above.

- Hero: mixed badge block: **GitHub-native CI badge**, Crowdin badge, GitHub deployments "docs" status badge (shields `github/deployments/.../github-pages`), codecov badge, Matrix chat badge, Cronitor demo-uptime badge; centered **adaptive logo via `<picture>` with explicit dark and light `prefers-color-scheme` sources**; `# omit in toc` marker on the H1.
- One-sentence description; demo with credentials inline (`demo`/`demo`); hand-written TOC list.
- Screenshots: **light/dark adaptive pair** via `<picture>` in the Features section (`docs/assets/screenshots/documents-smallcards.png` + `-dark.png` suffix convention). Full screenshot gallery lives in the docs site, not the README.
- Quick start: `docker compose` as "the easiest way to deploy" + one-line curl install script; links to docs for alternatives.
- No roadmap; no tech-stack list. Sections: Features / Getting started / Contributing (Community Support, Translation, Feature Requests→Discussions, Bugs) / Related Projects / Important Note (security caveat as blockquote).
- **Asset location convention: `docs/assets/` and `docs/assets/screenshots/`.**

**Karakeep (karakeep-app/karakeep)** — source: README fetch above.

- Hero: `<div align="center">` badge row with **shields workflow-status badge** (`img.shields.io/github/actions/workflow/status/karakeep-app/karakeep/ci.yml`), release badge, Discord badge; then the **logo adaptive-switching inside the H1 heading itself** (`# <picture>...`), alt text on every img.
- Screenshots: **single adaptive hero screenshot** (`<picture>` with dark source `./docs/static/img/screenshots/homepage-dark.png`, light fallback `./screenshots/homepage.png`), descriptive alt text.
- Feature showcase: long plain bullet list; "Stack" as a linked plain list (NextJS, Drizzle, Better Auth, tRPC, Puppeteer, OpenAI, Meilisearch).
- Quick start: none in README (docs links); Demo section with credentials in code blocks; Alternatives section (comparative positioning); star-history chart SVG at the bottom.
- No roadmap section. Translations explained via source files (no Crowdin/Weblate).

### 2.2 Pattern conclusions

| Pattern                              | immich                         | Mealie             | Tandoor        | cal.diy               | paperless-ngx               | Karakeep             |
| ------------------------------------ | ------------------------------ | ------------------ | -------------- | --------------------- | --------------------------- | -------------------- |
| Centered hero block                  | ✅                             | ✅                 | ✅             | ✅                    | ✅ (logo only)              | ✅                   |
| Badge count in hero                  | 2                              | 7                  | 7              | 6                     | 6                           | 3                    |
| Badge style                          | for-the-badge                  | flat-square (refs) | default flat   | default flat          | default flat                | default flat         |
| Reference-style badge links          | no                             | ✅                 | no             | no                    | no                          | no                   |
| Screenshot layout                    | 1 composed hero                | 1                  | 1              | 1 full-width          | 1 adaptive pair             | 1 adaptive           |
| Screenshot **table/grid**            | ❌ (feature **table** instead) | ❌                 | ❌             | ❌                    | ❌                          | ❌                   |
| Light/dark adaptive `<picture>`      | ❌ (light logo only)           | ❌                 | ❌             | ❌                    | ✅ logo + screenshot        | ✅ logo + screenshot |
| Docker compose quick-start in README | ❌ (docs site)                 | ❌ (docs site)     | ❌ (docs site) | dev-from-source steps | ✅ compose + install script | ❌ (docs site)       |
| Demo link + credentials              | ✅ table                       | link only          | link + badge   | ❌                    | ✅ inline                   | ✅ code blocks       |
| Roadmap in README                    | link only                      | ❌                 | ❌             | ❌                    | ❌                          | ❌                   |
| Tech-stack section                   | ❌                             | ❌                 | ❌             | ✅ "Built With"       | ❌                          | ✅ "Stack"           |
| i18n presentation                    | per-language README files      | Crowdin            | Crowdin        | ❌                    | Crowdin                     | source files         |
| contrib.rocks / star-history         | contrib.rocks                  | ❌                 | ❌             | contrib.rocks         | ❌                          | star-history         |

Key takeaways: nobody uses screenshot grids in the README hero (they belong on the docs site); the
dominant hero is centered logo → tagline → 1 adaptive screenshot; recipe-domain leaders (Mealie,
Tandoor) push quick-starts to the docs site, while paperless-ngx proves a 5-line compose snippet in
the README works well; roadmap sections are rare (issue tracker / Discussions serve that role).

---

## 3. GFM syntax verification (against GitHub docs + live repos)

### 3.1 Adaptive light/dark images via `<picture>`

**Officially supported.** The "Basic writing and formatting syntax" doc has a dedicated section:
"The `<picture>` HTML element is supported." Source:
https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#the-picture-element

Live proof of the pattern (fetched READMEs above): paperless-ngx uses
`<picture><source media="(prefers-color-scheme: dark)" srcset="...">...` for logo and screenshots;
Karakeep uses it inside the H1. Caveats observed in the wild (not in official docs):

- Always include a fallback `<img>` as the last child (both repos do; this is also the HTML spec).
- GitHub sanitizes raw HTML in markdown; `<picture>`, `<source>`, `<img>`, `<a>`, `<div align>`,
  `<details>`, `<summary>`, `<sub>/<sup>`, `<ins>` are all demonstrably rendered (docs for sub/sup/ins
  - the fetched READMEs). The sanitizer's allowlist is not published as a docs page.
- The `width="50%"` attributes used by paperless-ngx show that sizing must be done via HTML
  attributes/links since markdown images can't set width.
- **Unverified:** no GitHub docs statement about `srcset` media queries beyond the `<picture>`
  sentence itself; behavior confirmed only empirically via the two live repos.

### 3.2 GitHub Alerts

Exactly **five** types, current as of the fetched doc (2026-12-29): `[!NOTE]`, `[!TIP]`,
`[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`. Official usage guidance (same page): "Use alerts only
when they are crucial for user success and limit them to one or two per article… avoid placing alerts
consecutively. Alerts cannot be nested within other elements." Source:
https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#alerts

### 3.3 `<details><summary>` collapsibles

**Not mentioned in any GitHub docs page I could find** (checked basic syntax, About READMEs, advanced
formatting index). Support is de-facto: cal.com's README and othneildrew/Best-README-Template both
use `<details><summary>` for TOCs/side-explanations and they render on github.com (fetched sources
above). No documented attribute requirements; `open` attribute behavior is not officially documented
either. **Flagged: no primary source; rely on empirical support only.**

### 3.4 `<div align="center">`, HTML tables vs markdown tables, anchors

- `<div align="center">` / `<p align="center">`: not in docs but used pervasively by all six benchmark
  READMEs and by Best-README-Template; renders fine (fetched sources).
- Markdown tables are fully native (immich's feature matrix; cal.com demo credentials). HTML tables
  are used when cells contain block content/links with layout (Tandoor "Get in touch"). Rule of
  thumb from the corpus: markdown tables for data, HTML tables only for layout-as-table (which is
  an anti-pattern to avoid).
- **Anchor/slug rules are officially documented** ("Section links"): letters → lower-case; spaces →
  hyphens; "any other whitespace or punctuation characters are removed"; leading/trailing whitespace
  removed; markup removed; duplicates get `-1`, `-2` suffixes. The doc's own example proves
  **non-ASCII letters are preserved** (Greek `Θ` appears in the generated anchor
  `#thisll-be-a-helpful-section-about-the-greek-letter-Θ`) and that apostrophes are dropped
  (`This'll` → `thisll`). Source:
  https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#section-links
  - Accents (e.g. Polish `ą`, `ł`): not explicitly covered by the doc; since they are letters, not
    punctuation, they should survive like `Θ` — **flagged: inferred, not documented**.
  - Emoji: not covered by the doc; they are removed by the "punctuation characters are removed" rule
    in practice — **flagged: inferred, not documented**.
- Custom anchors via `<a name="..."></a>` are officially documented (and excluded from the ToC).
  Same page as above.
- Renaming a heading silently breaks its anchor — documented NOTE on the same page.

### 3.5 SVG rendering and the Camo proxy

- **Documented:** GitHub rewrites image URLs through Camo (`https://<subdomain>.githubusercontent.com/`,
  historically `camo.githubusercontent.com`) and Camo only serves content types listed in its
  `mime-types.json` — which includes `image/svg+xml`, `image/png`, and `image/webp` (verified by
  fetching https://raw.githubusercontent.com/atmos/camo/master/mime-types.json).
  Source: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-anonymized-urls
- Camo caches aggressively (`Cache-Control` from origin matters; purge requires `curl -X PURGE` on
  the Camo URL) — same doc.
- **SVG internals:** GitHub's docs do **not** publish an SVG-sanitization policy. What is
  verifiable from primary-ish sources: shields.io badge SVGs (the canonical example of an SVG served
  through GitHub) use **system font stacks only** (`font-family="Verdana,Geneva,DejaVu Sans,sans-serif"`
  — visible in the 404-badge SVG returned by shields.io during this research) and shield responses
  carry `content-security-policy: script-src 'none'` (verified via `curl -I
https://img.shields.io/github/v/release/kstepien3/kajet`, 2026-12-29). Community write-ups
  (blog-tier, not primary — flagged as such: prlens.dev "Animated SVG in GitHub comments",
  github/markup issue #1057, community discussions #102194/#140885) consistently report that
  **external resources inside SVGs (remote `@import`/`@font-face` URLs, external `<image href>`)
  do not load** when the SVG is proxied, while **data-URI-embedded content works**. Practical rule:
  if you hand-craft an SVG for a README, use system fonts or embedded data-URI fonts and inline
  paths; never remote references. **Flagged: the "stripped/blocked" specifics are community-reported,
  not in official docs.**

---

## 4. shields.io endpoints (from shields.io's own docs, fetched 2026-12-29)

All badges are SVGs: `curl -I https://img.shields.io/github/v/release/kstepien3/kajet` returned
`content-type: image/svg+xml;charset=utf-8`, `cache-control: max-age=300, s-maxage=300`,
`content-security-policy: script-src 'none'` (direct probe). GitHub then serves the badge through
Camo like any external image (§3.5). Every dynamic badge doc page lists the same universal query
parameters: `style` (`flat`, `flat-square`, `plastic`, `for-the-badge`, `social`), `logo`
(simple-icons slug), `logoColor`, `logoSize`, `label` (URL-encoded), `labelColor`, `color`,
`cacheSeconds`, `link` — confirming query-param customization. (`link` only works with `<object>`,
not `<img>`/markdown.)

Exact URL formats (path params per badge doc pages):

| Badge                               | URL template                                                                                                                                                                                                                                                                                                                                                            | Source                                                                                                     |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Latest release                      | `https://img.shields.io/github/v/release/OWNER/REPO` (params: `include_prereleases`, `sort=date\|semver`, `filter`, `display_name=tag\|release`)                                                                                                                                                                                                                        | https://shields.io/badges/git-hub-release                                                                  |
| License                             | `https://img.shields.io/github/license/OWNER/REPO`                                                                                                                                                                                                                                                                                                                      | https://shields.io/badges/git-hub-license                                                                  |
| Actions workflow status             | `https://img.shields.io/github/actions/workflow/status/OWNER/REPO/WORKFLOW.yml` (params: `branch`, `event`)                                                                                                                                                                                                                                                             | https://shields.io/badges/git-hub-actions-workflow-status                                                  |
| Contributors                        | `https://img.shields.io/github/contributors/OWNER/REPO` (metric `contributors` excludes anon commits; large repos can show `repository too large`)                                                                                                                                                                                                                      | https://shields.io/badges/git-hub-contributors                                                             |
| Discussions                         | page exists at https://shields.io/badges/git-hub-discussions plus `(all)` and custom-search variants (confirmed via search-result snippets of those pages; the page itself served a 404-badge SVG to my fetcher — content-negotiation quirk — so **exact URL path not re-verified**; expected pattern `https://img.shields.io/github/discussions/OWNER/REPO` — flagged) | https://shields.io/badges/git-hub-discussions                                                              |
| GitHub-native CI badge (no shields) | `https://github.com/OWNER/REPO/actions/workflows/WORKFLOW-FILE/badge.svg` with `?branch=` / `?event=`                                                                                                                                                                                                                                                                   | https://docs.github.com/en/actions/monitoring-and-troubleshooting-workflows/adding-a-workflow-status-badge |
| GHCR pulls                          | **No native shields endpoint.** Mealie solves it with a third-party JSON: `https://img.shields.io/badge/dynamic/json?url=<encoded json>&query=$.downloads&label=ghcr%20pulls` (its README's reference definitions). Generic alternative: shields `endpoint` badge fed by your own JSON.                                                                                 | Mealie README (§2.1); https://shields.io/badges/endpoint-badge                                             |

GitHub-native workflow badges: default-branch scope, fall back to most recent run across branches,
`?branch=` and `?event=` supported; **not embeddable externally from private repos**
(https://docs.github.com/en/actions/monitoring-and-troubleshooting-workflows/adding-a-workflow-status-badge).

---

## 5. Badge/README quality conventions (Best-README-Template + awesome-readme)

**othneildrew/Best-README-Template** (fetched): the canonical section skeleton —

1. Badge block (reference-style links, "for readability", declared at file bottom).
2. Centered logo → `<h3>` name → one-line tagline → "**Explore the docs »**" + "View Demo · Report
   Bug · Request Feature" link row.
3. Collapsible ToC (`<details><summary>`), "back to top" anchors.
4. About The Project with a single product screenshot; **Built With** as badge-link list.
5. Getting Started (Prerequisites/Installation), Usage, **Roadmap as a `- [x]`/`- [ ]` task list**,
   Contributing, License, Contact, Acknowledgments.

**matiassingers/awesome-readme** (fetched, file is `readme.md` lowercase): a curated list where each
entry is praised for concrete elements — "Project logo", "clear description", "GIF demo", "TOC",
"Badges", "step-by-step installation", "links for documentation/discord". The recurring vocabulary
is: logo, one-line description, demo (GIF/screenshot), TOC, badges, install guide, useful links.

What earns a badge vs clutters (synthesis of the benchmark READMEs + templates):

- **Earns a badge:** anything that changes and can be wrong or stale — CI status, latest release,
  license, downloads/pulls, translation status, demo uptime. These are _live signals_.
- **Clutters:** vanity metrics for their own sake (forks, commit activity, "Contributor Covenant"
  badges, star-count badges) — cal.diy/Tandoor carry them, immich and Karakeep (the two most
  polished 2020s READMEs) carry ≤3. immich's 2-badge hero is the extreme end.
- Consistency rule observed: pick **one badge style** (flat vs flat-square vs for-the-badge) and one
  alignment; Mealie uses flat-square + reference links; immich uses for-the-badge; Karakeep/default
  flat. No README mixes styles randomly.
- **Bilingual EN|PL:** no badge convention exists in any fetched source. The observed primary-source
  convention for multilingual projects is **per-language README files** (immich:
  `readme_i18n/README_<locale>.md`, including `README_pl_PL.md`, linked as a centered plain-text
  row) or a translation-platform badge/link (Weblate/Crowdin: immich, Mealie, Tandoor, paperless-ngx).
  A static "docs: EN | PL" link pair in the hero is the lightweight version. **Flagged: "EN|PL badge"
  is not an established convention; flagged as opinion below.**

---

## 6. Screenshot conventions

**No official GitHub documentation exists** on high-DPI capture, light/dark pairs, WebP support in
READMEs, or recommended max widths — I checked the README/syntax docs and found nothing; flagged
explicitly. What is documented: image upload by drag-drop/paste into `.md` files ("Uploading
assets"), relative-path recommendation for in-repo images, and the 500 KiB README truncation limit
(both in §1.1 sources). Conventions below are therefore **observed from the fetched repos**:

- **Format: PNG everywhere** across all six repos (paperless-ngx `docs/assets/screenshots/*.png`,
  Mealie `home_screenshot.png`, Karakeep `homepage.png`). Camo supports `image/webp`
  (mime-types.json, §3.5) but **no benchmark repo ships WebP in its README** — safest choice is PNG
  (or AVIF/WebP only if you verify rendering; flagged: rendering untested here).
- **Light/dark pairs:** the `-dark.png` filename-suffix convention (paperless-ngx:
  `documents-smallcards.png` + `documents-smallcards-dark.png`) selected via `<picture>` +
  `prefers-color-scheme` (§3.1). Only repos with dark-mode UIs (paperless-ngx, Karakeep) do this.
- **Placement:** `docs/assets/` + `docs/assets/screenshots/` (paperless-ngx), `docs/docs/assets/img/`
  (Mealie), repo-root `screenshots/` (Karakeep), `design/` (immich). No repo uses `.github/` for
  README images. `docs/assets/` is the cleanest convention and matches kajet's existing
  `docs/assets/` directory.
- **Sizing:** capture at 2× device-pixel-ratio and constrain with HTML `width` attributes
  (`width="100%"` full-width in cal.diy; `width="50%"` for logos in paperless-ngx). High-DPI capture
  practice itself is community lore, not documented anywhere primary — flagged.
- One hero screenshot; galleries belong on the docs site (§2.2).

---

## Recommendations for kstepien3/kajet

1. **Hero layout (single centered block):** badge row → adaptive logo via `<picture>` → one-line
   tagline (`<p align="center">` or `<h3 align="center">`) → "Explore the docs · View Demo · Report
   Bug · Request Feature" link row. This is the Best-README-Template skeleton used by Mealie/Karakeep
   and fits a family app (warm, short, one screenshot). Keep the Polish etymology note — it's a
   differentiator — but move it below the fold.

2. **Badge row — max 5, one style (`flat-square` or default `flat`), reference-style URLs at file
   bottom (Mealie pattern). Exact templates for this repo:**
   - License: `https://img.shields.io/github/license/kstepien3/kajet`
   - Release: `https://img.shields.io/github/v/release/kstepien3/kajet?sort=semver` (skip until first
     stable tag; add `include_prereleases` only if you tag `v0.x` pre-releases)
   - CI: `https://img.shields.io/github/actions/workflow/status/kstepien3/kajet/ci.yml` (shields) or
     the GitHub-native `https://github.com/kstepien3/kajet/actions/workflows/ci.yml/badge.svg`
     (works without any third party; `release.yml` gets its own badge only if it's user-meaningful)
   - Discussions (once enabled): `https://img.shields.io/github/discussions/kstepien3/kajet`
     (verify the rendered URL once; see §4 caveat)
   - Skip: forks, commit-activity, stars, contributor-count badges pre-1.0 (immich/Karakeep precedent:
     ≤3 badges beats 7). Add GHCR pulls only via the dynamic/json trick (Mealie pattern) — there is
     no native endpoint (§4).

3. **Bilingual presentation, no invented badges:** English README as canonical, plus
   `README.pl.md` (or `docs/readme_i18n/` like immich) linked as a centered "English · Polski" text
   row in the hero. i18n app → per-language README files is the only convention with primary-source
   precedent (§5). Do not fabricate an "EN|PL" shields badge.

4. **One adaptive hero screenshot, light + dark pair:** capture the Planner or Recipe-detail screen
   (the "family cookbook" moment) at 2× DPI, crop to ~1200–1600 CSS px wide, PNG, stored under
   `docs/assets/screenshots/` with a `-dark.png` suffix, wrapped in
   `<picture><source media="(prefers-color-scheme: dark)" srcset="...">` per paperless-ngx/Karakeep.
   One image only; full gallery goes to the docs site (§2.2, §6). Use `<img width="100%">`-style
   sizing via HTML attributes.

5. **Quick start belongs in the README, compose-style (paperless-ngx pattern), not dev-from-source:**
   kajet is single-container + postgres + redis, so a 10-line `docker compose up -d` block with the
   GHCR image, a "Demo" link (with credentials if a demo exists — all six repos show one), and a
   `> [!IMPORTANT]` alert about setting `POSTGRES_PASSWORD` beats both immich's pure link-out and
   cal.diy's 40-step local-dev walkthrough. Move env-var reference to docs.

6. **Alerts: 1–2 per document max, never consecutive, never nested** (official guidance, §3.2).
   Concrete uses for kajet's README: one `> [!WARNING]` for backup/`POSTGRES_PASSWORD` before first
   boot; optionally one `> [!NOTE]` pointing to the docs site. Reserve `[!CAUTION]` for
   upgrade/migration hazards only.

7. **Structure the body as:** Features (bulleted, bolded keywords à la Mealie — not a screenshot
   table; nobody does grids) → Quick start → Demo → Screenshots (adaptive, 1–2) → Roadmap →
   Contributing → i18n → License. Keep the roadmap as a short `- [x]`/`- [ ]` task list (template
   pattern) or, better pre-1.0, a link to GitHub Issues/Discussions since no benchmark repo keeps a
   real roadmap in-README (§2.2). A "Built With"/"Stack" list (Karakeep pattern) is optional — nice
   for self-hosters evaluating the ops footprint (Nx, NestJS, Angular, Prisma, BullMQ).

8. **Use `<details><summary>` for anything long** (full compose file with all options, env-var
   table, sample `.env`): cal.diy and Best-README-Template precedent (§3.3), keeps the rendered README
   skimmable. Also respects the 500 KiB truncation limit (§1.1).

9. **Community files, minimum viable set for pre-1.0:** `SECURITY.md`, `CONTRIBUTING.md`,
   `.github/ISSUE_TEMPLATE/` with **issue forms** (`.yml`) for Bug report and Feature request
   (required fields = structured data, per GitHub's rationale §1.5) + a recipe-import/translation
   template, `CODE_OF_CONDUCT.md` (checklist item §1.2), and issue/PR templates on the default
   branch only (§1.5). CONTRIBUTING content per official bullets: good-issue steps, links,
   behavioral expectations (§1.3) — plus kajet-specifics: pnpm/Nx sandbox commands, `db:push`
   workflow, Parents Test rules.

10. **SECURITY.md structure (3 sections, ~20 lines):** (1) Supported versions table (e.g. "latest
    `v0.x` — supported; older — best effort"); (2) **Enable private vulnerability reporting in repo
    settings** and state that reports go through the "Report a vulnerability" form (GitHub renders
    SECURITY.md above that form, §1.4) — do **not** put a personal email as the primary channel;
    (3) scope notes (what's in/out of scope for a self-hosted app: auth, JWT secret handling,
    `sourceType: 'imported'` privacy invariant is a security property worth naming).

11. **Anchor hygiene for PL content:** heading anchors drop punctuation and dedupe with `-1`
    suffixes (§3.4); Polish diacritics/emoji in headings are only partially documented (flagged).
    Keep anchor-bearing headings ASCII-simple, use `<a name="...">` custom anchors for anything
    link-targeted, and never rename a linked heading without updating links (documented NOTE).

12. **Camo-aware asset policy:** all README images either in-repo (relative paths — preferred per
    GitHub docs §1.1) or from shields.io (SVG via Camo, cached ~5 min, §4/§3.5). Avoid hand-authored
    SVGs with remote fonts/references (stripped per community reports, §3.5); if you make a
    decorative SVG, inline everything and use system fonts. Star-history/contrib.rocks widgets are
    optional garnish (Karakeep/immich) — skip them pre-1.0; they add external dependencies to the
    hero area.

### Sources that were unreachable or unverifiable (not guessed around)

- `https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/adding-contributing-to-a-project` → 404 (renamed; replaced by "Setting guidelines for repository contributors").
- `raw.githubusercontent.com/hoarder-community/hoarder-app/main/README.md` → 404 (repo moved to `karakeep-app/karakeep`; fetched there instead).
- `raw.githubusercontent.com/mealie-recipes/mealie/main/README.md` → 404 (default branch is `mealie-next`; fetched there).
- `matiassingers/awesome-readme/master/README.md` → 404 (file is lowercase `readme.md`; fetched that).
- shields.io Discussions badge doc page: search results confirm pages `git-hub-discussions`, `git-hub-discussions-all`, and custom-search variants exist, but direct fetch returned a 404-badge SVG (content-negotiation quirk); exact URL path marked unverified in §4.
- `<details>/<summary>` support: no official GitHub docs page found — empirical support only (§3.3).
- SVG external-resource stripping and accent/emoji anchor behavior: community-reported/inferred only, flagged inline (§3.4, §3.5).
- High-DPI screenshot capture and WebP-in-README rendering: no primary source exists; marked as observed convention (§6).
