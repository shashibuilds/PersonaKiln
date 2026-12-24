# HANDOFF: lossless round-trip hardening

**To resume:** read this file, do only the next unchecked step, update this file, report to the owner, stop. Delete this file before opening the PR.

## Task (owner's words)

Harden PersonaKiln (main with fix/jszip-precache-offline merged) for card creators: PR 1 — lossless V2/V3 + lorebook + asset round-trip. No new features, no collections, no schema expansion unless required to stop silent data loss.

1. Audit every import/export/edit path (PNG tEXt/iTXt, JSON V2/V3, CHARX, ZIP archive/restore) for silent stripping or mutation of:
   - Character & V3 fields (extensions, depth_prompt, first_mes, alternate/group greetings, creator_notes_multilingual, source, creation_date, modification_date)
   - Lorebook entries & book-level settings/config flags (including entry ordering, keys, regex flags, token budget)
   - Embedded/linked assets and cover art references
2. Fix any round-trip loss or drift, keeping Report Shell warnings/defaults accurate and deterministic.
3. Add round-trip parity tests covering both real-world cards (e.g. Chub Helper) and edge-case V2/V3 fixtures.
4. Keep lockfile unchanged, secret scan clean, and vendor-jszip precached. Run typecheck, lint, tests, and build; open PR and stop before merge.

Also: be efficient without cutting scope or lowering test quality.

## Agreed assumptions

- Lossless means equal JSON values and identical asset bytes, not byte-identical containers.
- Unknown fields and `extensions` are preserved as they are.
- `modification_date` changes only on a real edit.
- V2 cards stay V2 unless the owner chooses to convert.
- Ask before any schema change.

## Steps

- [x] 1. Branch and baseline
- [ ] 2. Audit every path: table of each loss with file and cause
- [ ] 3. Failing round-trip tests (edge-case V2/V3 fixtures, Chub Helper)
- [ ] 4. Fix in small commits: card fields, then lorebook, then assets and cover
- [ ] 5. Verify Report Shell warnings, lockfile, secret scan, jszip precache; delete this file; open PR; **stop before merge**

## Baseline (`main` @ `eae0a2d`, which includes the jszip precache fix, #88; Node 24.24.0)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npx eslint .` | 0 errors, 46 warnings |
| `npm test` | 86 files, 585 tests pass (about 106 s) |
| `npm run build` | passes; `vendor-jszip-*.js` is listed in `dist/sw.js` |
| `package-lock.json` blob | `f91d5977ec46772a2ca3ac03299d60839fdc620a` |
| gitleaks 8.21.2, 332 commits | 4 findings, all mock `wrappedKeyHex` values in `test/sessionPasskeySlice.test.ts` and `test/vaultLlmSafety.test.ts` |

"Secret scan clean" for this PR means nothing beyond those four.

## Working notes

- The repo is public: clone over HTTPS. CI uses Node 24 (`npm install --prefix ~/node24 node@24`, add `node_modules/node/bin` to `PATH`), then `npm ci`.
- `npm run build` rewrites 7 PNGs in `public/`. Run `git checkout -- public` afterwards and never commit them.
- Push only to `harden/lossless-roundtrip`, never `main` (`docs/AUTOMATION.md`, a historical doc, says the Claude connector can bypass the ruleset).
- The GitHub connector resends whole files. Keep edits surgical, and after each push `git fetch` and diff against the local copy.

## Leads for step 2

- Code: `src/io/`, `src/schemas/`, `src/utils/` (`normalizeLorebook`, `importReport`, `cardDefaults`, `applyCardPatch`, `zipFileNames`), `src/core/` (`coverAsset`, `pasteImport`), `src/db/`, `src/store/`, editor and lorebook components.
- `docs/research/004-real-fixture-check.md` reported (at `0d2b44c`) that a numeric SillyTavern world-info `position` is lost on layer import. Re-check.
- Read `docs/DECISIONS.md` before changing behaviour.

## Needed from the owner

- A Chub Helper card for step 3. None is in the repo, and a committed card would be public.
