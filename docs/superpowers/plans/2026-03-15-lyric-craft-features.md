# Lyric Craft Features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship ten lyric-craft features in build order 2→3→4→1→5→6→7→8→9→10 so Syllabae answers “does this Polish line fit?” without AI, backend, or leaving the `<textarea>` editor.

**Architecture:** Keep Vue 3 CDN SPA + `dict-worker.js` + `rhyme-core.js`. Surface existing phonetic engine in the syllable gutter (letters, targets, marks). Filter rhyme results client-side by `countSyllablesInWord`. Persist with `localStorage`. After every task: unit tests where logic exists, then **VM UI test** (HTTP server + browser on the agent VM — never the user’s desktop): screenshot editor + relevant panels, analyze visuals against acceptance criteria, fix if wrong, commit.

**Tech Stack:** Vue 3 (CDN), vanilla JS, Web Worker, Web Audio, Node assert tests (`node --test` or plain `node tests/*.js`), Python/`npx serve` for static HTTP.

## Global Constraints

- Polish-first UI copy; keep existing glass/dark visual language (cyan `#00d2ff` accents, Outfit + Consolas).
- Stay on `<textarea id="text-editor">` — no contenteditable rewrite; scheme/targets live in `.sylab-container` gutter.
- No AI lyric generation, no backend, no accounts, no 16-slot bar grid, no stress underlines on every word.
- No BPM→auto syllable target.
- Ask-when-needed rhymes (existing select/search); do not live-suggest on every keystroke.
- Preserve Worker + `file://` guard already in `app.js`.
- Widen gutter as needed (currently 60px) so `11 A` / `11/10` stay readable; keep line-height `1.8rem` synced with textarea.
- After each task: commit; serve app on localhost; enter editor (click ROZPOCZNIJ PISANIE); exercise the new UI; take screenshots; analyze visuals; fix regressions before next task.
- Tests: extend `tests/rhyme-core.test.js` for core changes; add `tests/lyric-craft.test.js` for pure helpers extracted from `app.js` when needed. Export helpers via `module.exports` only under Node, keep browser globals working.
- Bump header version string when shipping (end state `v1.6` or keep incremental).

## File map

| File | Role |
|------|------|
| `app.js` | Editor state, gutter computed, targets, persistence, beat pulse, alternate lines |
| `index.html` | Gutter markup, toolbar buttons (export, density chips, alternate) |
| `style.css` | Gutter width, scheme/gram styles, beat pulse, chips |
| `rhyme-core.js` | Widen `suffixFamily`; optional multi-syllable contour helper |
| `dict-worker.js` | Optional: pass syllable filter hint (prefer client filter first) |
| `tests/rhyme-core.test.js` | suffixFamily / contour tests |
| `tests/lyric-craft.test.js` | scheme letters, targets, section detection, same-count filter |

---

### Task 1: Same-count rhyme filter (plan feature #2)

**Files:** `app.js`, `index.html` (optional caption), `tests/lyric-craft.test.js`, `style.css` if needed

- [ ] Add failing tests: given query word with N syllables, filtered list contains only words with N syllables (`countSyllablesInWord`).
- [ ] Extract or duplicate syllable count for filter so worker results are filtered in a computed `currentRhymeList` (or filter inside RESULTS handler). Prefer computed so tabs still work.
- [ ] Show small caption under search: `sylaby: N` when input has a count.
- [ ] Run unit tests green.
- [ ] **VM UI:** Serve app → enter editor → open rhyme panel → select/type a 2-syllable word → search → screenshot results → verify tags look like same-length words and caption visible → analyze screenshot → commit.

### Task 2: Scheme letters in gutter (plan feature #3)

**Files:** `app.js`, `index.html`, `style.css`, `tests/lyric-craft.test.js`, load `rhyme-core.js` on page

- [ ] Add `<script src="rhyme-core.js"></script>` before `app.js` in `index.html` (Worker already importScripts it).
- [ ] Failing tests: lines ending with rhyming words (same `getRhymeProfile().deep`) share letter A; non-rhymes get distinct letters; empty/unset lines get `null`; use **deep** only (not loose).
- [ ] Compute `schemeLetters: (string|null)[]` parallel to `syllableCounts`.
- [ ] Gutter render: e.g. `{{ count }}{{ letter ? ' ' + letter : '' }}` or two spans. Widen `.sylab-container` (~90–110px).
- [ ] Style letters muted cyan/gray; don’t break scroll sync.
- [ ] **VM UI:** Paste AABB sample Polish lyrics → screenshot gutter with A/B → verify letters align with lines → commit.

### Task 3: Grammatical vs noble marker (plan feature #4)

**Files:** `rhyme-core.js`, `tests/rhyme-core.test.js`, `app.js`, `style.css`

- [ ] Widen `suffixFamily` endings: add `łem|łam|łeś|łaś|liśmy|łyśmy`, `ach|ami|om`, `ości|ością|ościach`, `ować|ujesz|uje` (keep strict: family match only when deep keys already match for gutter mark).
- [ ] Failing tests for new families (`robiłem`/`mówiłem`, `miłości` if applicable).
- [ ] On scheme letter: if two lines share deep key AND same `suffixFamily`, mark letter as grammatical (e.g. class `scheme-gram`, duller color / lowercase / `Aᵍ`). Noble (different POS categories when both known) stays bright — for gutter without full dict POS, grammatical = shared suffixFamily; otherwise default bright letter.
- [ ] **VM UI:** Lines with `-anie/-anie` vs true cross-POS rhyme → screenshot dull vs bright letters → commit.

### Task 4: Opt-in syllable targets (plan feature #1)

**Files:** `app.js`, `index.html`, `style.css`, `tests/lyric-craft.test.js`

- [ ] State: `lineTargets: (number|null)[]` or Map; default all null (no red on empty draft).
- [ ] Actions: pin current line count as target; “match previous line”; clear target. UI: small gutter click or header control “Cel: pin / match prev / clear” applying to cursor line.
- [ ] Gutter show `live/target` when target set; mismatch class `sylab-mismatch` (warm warn, not screaming red).
- [ ] Tests: mismatch detection; unset lines quiet.
- [ ] **VM UI:** Pin 11, write shorter/longer line → screenshot match vs mismatch → commit.

### Task 5: localStorage + plain-text export (plan feature #5)

**Files:** `app.js`, `index.html`, `style.css`

- [ ] Key `syllabae.draft.v1`: `{ text, lineTargets, bpm, metrum, metroSoundType, savedAt }`.
- [ ] Autosave debounced (~400ms) on change; restore on mount (before landing dismiss optional: restore text so enter still works).
- [ ] Toolbar button “Kopiuj tekst” — clipboard plain lyrics only (no counts). Toast/brief feedback.
- [ ] **VM UI:** Type text, reload page, confirm restore; copy button works → screenshots → commit.

### Task 6: Section markers (plan feature #6)

**Files:** `app.js`, `tests/lyric-craft.test.js`, `style.css`

- [ ] Lines matching `/^\s*\[(Zwrotka|Refren|Bridge|Pre-chorus|Outro|Intro).*\]\s*$/i` count as **0** syllables and get no scheme letter (or label `§`).
- [ ] Optional: section inherits a default target for following lines until next marker (preset number stored per section type later in Task 7).
- [ ] Gutter style for section lines (dim / different).
- [ ] **VM UI:** Insert `[Refren]` + lyrics → screenshot zero-count section line → commit.

### Task 7: Rap density preset (plan feature #7)

**Files:** `app.js`, `index.html`, `style.css`

- [ ] Chips `8 | 12 | 16` (+ optional custom) applying target to all non-section lines in current section (from previous marker to next), or whole doc if no markers.
- [ ] Does not auto-run on load; user clicks chip.
- [ ] **VM UI:** Click 12 → gutter shows `/12` on verse lines → screenshot → commit.

### Task 8: One alternate per line (plan feature #8)

**Files:** `app.js`, `index.html`, `style.css`

- [ ] `alternates: (string|null)[]` parallel to lines; persist in localStorage.
- [ ] UI: “Alt” on cursor line — save current line to alternate / swap with alternate; show alt syllable count in a tiny popover or gutter hint `~N`.
- [ ] **VM UI:** Save alt, swap, screenshot → commit.

### Task 9: Multisyllabic ending mark (plan feature #9)

**Files:** `rhyme-core.js`, `app.js`, `style.css`, tests

- [ ] Helper: last two words’ vowel contours from stress/end; if multi-word contour rhymes more than final-word deep alone, gutter quiet mark (e.g. `⋯` or class `scheme-multi`).
- [ ] Detection only — no phrase dictionary search.
- [ ] **VM UI:** Sample rym składany line → mark visible → screenshot → commit.

### Task 10: Beat pulse beside metronome (plan feature #10)

**Files:** `index.html`, `style.css`, `app.js`

- [ ] Enlarge/ensure beat dots in metronome panel clearly show `currentBeat` while playing (may already exist — strengthen visibility + optional compact pulse in header when panel closed).
- [ ] Do not map syllables to beats.
- [ ] **VM UI:** Start metronome → screenshot active beat → commit.

### Final

- [ ] Run full unit suite; smoke VM UI of full editor with all features once; bump version; progress ledger complete.
- [ ] Whole-branch self-review notes in `docs/superpowers/plans/` or `.superpowers/sdd/progress.md`.

## Kill list (do not build)

AI complete/rewrite · 16-slot grid · stress scansion · phrase search / Słowosieć · beat library / mic · chords · accounts/collab · live keystroke rhymes.

## VM UI test protocol (every task)

1. `python -m http.server 8765` (or equivalent) from repo root on the **agent VM**.
2. Open `http://127.0.0.1:8765/` in the VM browser (computer use). Never use the user’s local desktop browser.
3. Click through landing → editor.
4. Perform task-specific interactions.
5. Screenshot full editor (and open panels).
6. Read/analyze screenshots: alignment, contrast, gutter overflow, Polish labels, no clipped text.
7. Fix visual issues before marking task done.
8. Commit with message focusing on why (`feat: …`).
