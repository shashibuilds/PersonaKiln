# PersonaKiln — Local-First AI Roleplay Workbench (Character Card V2/V3, CHARX & Lorebook Editor)

**Live App (PWA):** [personakiln.vercel.app](https://personakiln.vercel.app) · **Source:** [github.com/shashibuilds/PersonaKiln](https://github.com/shashibuilds/PersonaKiln) · **Docs:** [Platform Support](docs/PLATFORM_SUPPORT.md) | [Roadmap (historical)](docs/ROADMAP.md)

**PersonaKiln** (formerly RoleplayForge) is a local-first browser workbench for authoring, organizing, converting, and testing AI roleplay assets. The aim is to give creators a reliable place to manage **Character Cards (V2/V3, PNG, JSON, CHARX)**, **lorebooks**, **generation presets**, and **repeatable LLM evaluations** without overstating cross-platform compatibility.

**Why I built this:** Desktop tools like SillyTavern and RisuAI are powerful for running chats, but painful for editing cards, debugging lorebooks, and running quick sanity tests on a phone. PersonaKiln stays strictly a fast, mobile-first card-authoring and testing workbench rather than trying to be another full cloud chat client.

> **Repository state (v0.3.0):** Production deploys from `main` to [personakiln.vercel.app](https://personakiln.vercel.app) as an installable Progressive Web App (PWA). Includes a phone-first Library and Details layout, a pinned context bar (undo, redo, save status), paste-to-card import, an overhauled chat test bench (saved user personas, alternate greeting switcher, message edit/regenerate/rewind, stop/abort, and group preview support), multi-card ZIP import/export, backup export that can leave API keys out, and an install prompt. Move data between devices with a backup file. CI (Node 24) verifies lint/type checking, the test suite, and a production PWA build, and runs a non-blocking dependency audit (`npm audit --omit=dev --audit-level=high`, `continue-on-error: true`), so an audit finding alone does not fail CI. The version shown in the app comes from `package.json`.

---

## Key Features

- **Character Card V2 & V3 Studio:** Searchable card gallery and full Character Card V2/V3 editing workflows with phone-first layouts.
- **Multi-Format Import & Export:** PNG card metadata (with V2 backfill and extra-asset chunk preservation), JSON, CHARX, and multi-card ZIP import/export paths, plus an "Add from link" path (Chub links and direct PNG/JSON card links, previewed before saving) and paste-to-card import.
- **Lorebook Editor & Live Diagnostics:** Lorebook entry editing, activation keys, regex options, position preservation, overlap utilities, and a live stack simulator mirroring real scan semantics.
- **Schema-Validated AI Patching:** Conversational Q&A separated from explicit AI-proposed card patches, with diff review, selective application, and undo/redo support.
- **Scenario Testing & Chat Test Bench:** Card variants, comparison tools, scenario runs, transcript review, diagnostic metrics, and a mobile-friendly Chat Preview workbench with saved `{{user}}` personas, `< 1 / N >` alternate greeting switching, edit/regenerate/rewind controls, abort/stop support, and a full sent-prompt inspector.
- **Multi-Provider LLM Connections:** Direct connections to configured model providers, including **Google Gemini**, **OpenAI**, **Anthropic**, **OpenRouter**, and local **Ollama** endpoints where supported.
- **Local-First Storage & Backups:** Local browser storage (IndexedDB), backup/restore (with the option to exclude API keys), and optional passphrase/passkey encryption for saved API keys.
- **Mature-Content Filter:** Mature-tagged cards (explicit mature tag/topic or Chub nsfw flag, never a prose scan) stay hidden in the Library until "Show mature content" is turned on in Settings with an 18+ confirmation. It is a label filter, not an age gate.
- **Keyword Leak Check:** Crucible probes check for set phrases and copied system-prompt/post-history text; a probe passes only if all 3 runs pass. It misses paraphrases, so a pass is evidence, not proof.
- **Autosave & Draft Recovery:** Edits autosave to local browser storage, and an edit interrupted by a reload or tab close is kept as a recoverable draft and restored on reopen. Local only, not cloud sync.
- **No Bundled Cards:** A fresh install opens on an empty library and seeds nothing — create your own cards or import them.
- **Installable PWA:** Progressive Web App configuration for offline-capable, installable desktop and mobile browser use (with the tokenizer precached for offline token counts and heavy provider SDKs lazy-loaded).

Feature presence does not, by itself, prove complete compatibility with every receiving platform. See the [platform support matrix](docs/PLATFORM_SUPPORT.md) for the limits of current claims.

---

## Product Principles

- **One workbench, specialist workflows.** Card building, lorebook design, preset coaching, and test analysis share the same project data and history rather than fragmenting into separate bots or apps.
- **Local-first by default.** Keep character data in the user's browser unless a deliberate feature says otherwise. AI operations send selected content directly to the user's chosen provider; make that boundary clear.
- **Review before applying.** Material AI edits must be inspectable and selectively applicable, with undo support.
- **Loss-aware conversion.** Preserve unknown fields where feasible. When data must be transformed or dropped, provide a clear conversion report instead of silently losing it.
- **Repeatable evaluation.** Store enough information about the asset versions, model, settings, scenario, and evaluator to explain comparisons.
- **Evidence-led compatibility.** Label features as implemented, partially supported, verified, or planned. Do not equate successful import with equivalent runtime behavior.

---

## Work Areas

### Library and Card Studio
Organize character cards, edit supported V2/V3 fields, import and export known formats (PNG, JSON, CHARX, ZIP), manage variants, and run local consistency and token-budget checks.

### Lorebook Studio
Create and edit world-info/lorebook entries, activation keys, regex options, ordering, and live activation simulations. Expand toward fixture-based validation of platform-specific activation behavior.

### AI Assistance
Use structured, schema-validated proposals with previews and selective application rather than allowing unreviewed model output to rewrite a project.

### Testing Lab & Chat Preview
Run roleplay scenarios against configured LLM providers, test cards interactively with saved user personas and alternate greetings, review transcripts, compare card variants, and inspect diagnostic signals. Evaluator scores are fallible evidence, not ground truth.

### Preset Workshop — *Planned*
Manage versioned generation settings separately from provider credentials. Show which parameters map cleanly across platforms and which are platform-specific or unsupported.

### Compatibility Center — *Planned*
Offer per-format/per-platform import and export adapters, round-trip tests, and conversion receipts describing preserved, transformed, unsupported, and dropped fields.

---

## Privacy and Security

The application is designed around local browser storage and direct calls to the user's chosen model provider. Do not assume that prompts, selected card text, or transcripts stay local when an AI feature is used: they may be sent to that provider.

Cards and lorebooks are stored in browser IndexedDB (`RoleplayForgeDB`). The optional master passphrase or passkey encrypts saved API keys; it does **not** encrypt all card/lorebook content stored in the browser. Losing the passphrase and recovery key can make encrypted keys unrecoverable. The project has not undergone a formal third-party security audit. Review the in-app security guidance before storing sensitive content.

---

## Roadmap and Documentation

- [Product vision](docs/PRODUCT_VISION.md): mission, principles, work areas, and boundaries.
- [Roadmap (historical)](docs/ROADMAP.md): earlier phased delivery plan, kept for history; it is not the current plan.
- [Platform and format support](docs/PLATFORM_SUPPORT.md): implemented paths versus verified compatibility.
- [Testing strategy](docs/TESTING_STRATEGY.md): required checks, integrity tests, and release smoke tests.

---

## Local Development

Requirements: **Node.js 24+** (Node 24 LTS is used by CI) or a compatible Bun environment.

```bash
npm ci
npm run dev
npm run lint
npm test
npm run build
```

---

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 CardCrucible; PersonaKiln is derived from the CardCrucible project, and the original copyright notice is retained as the MIT license requires.
