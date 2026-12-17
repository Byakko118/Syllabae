# Spec: Lyrics density zone (targets that fit flow, not poems)

**Status:** Ready to implement  
**Date:** 2026-12-17  
**Based on:** Research Brief (lyrics targets/density) + fake-user feedback tweaks  
**Version bump:** `v1.6` → `v1.7` when shipping

## Problem

Density chips `8 | 12 | 16` and exact `count === target` match train **isosyllabic / poem-flat** writing. Lyricists writing to a beat need a **planning band** (zone), optional tempo-informed suggestion, and a light “this line is much denser than the last” signal — without a 16-slot bar grid or silent BPM→target sync.

## Goals

1. **Zone match** as primary lyrics-fit semantics when a target is set.
2. **Exact mode** remains available (pin, match-prev, chips, drills, flat hooks).
3. **Opt-in BPM → suggest zone → Apply** (never auto on load / BPM scrub).
4. **Neighbor density delta** on by default in zone mode.
5. **Day-one clarity:** chips *set* the number; zone *how strict* the match is.
6. Copy never claims green = “pasuje do beatu.”

## Non-goals (kill list stays)

- No 16-slot bar grid / syllable↔beat mapping  
- No silent BPM→`lineTargets` sync  
- No stress scansion underlines, AI lyrics, beat library/mic  
- No multi-line “bar proxy” structure  
- No treating textarea line as musical bar in primary copy

## Current behavior (keep)

- Opt-in `lineTargets`; gutter `live/target`; unset quiet  
- Warm mismatch (`.sylab-mismatch`), match (`.sylab-match`)  
- Pin / Jak wyżej / Wyczyść; density chips + custom + Bez celów via `applyDensity`  
- Sections `[Zwrotka]` / `[Refren]` / …; section-scoped density  
- Draft `syllabae.draft.v1` persists text, targets, alternates, bpm, metrum, sound  
- Metronome BPM + metrum; beat pulse; no syllable→beat map

---

## Product behavior

### 1. Match modes

| Mode | When | Match predicate | Gutter / status copy |
|------|------|-----------------|----------------------|
| **Strefa (zone)** | Default when any target exists | `\|count − target\| ≤ tolerance` | In-zone: match chrome. Out-of-zone: mismatch chrome. Status: `cel N ±T` or `strefa N±T` |
| **Dokładnie (exact)** | User selects exact | `count === target` (today’s `isMismatch`) | Status: `cel N (dokładnie)` |

- Default mode: **strefa**.  
- Default tolerance: **±2** (constant `ZONE_TOLERANCE = 2` in `lyric-core.js`).  
- Tolerance is fixed in v1.7 (no slider). Preference for later.  
- Unset target (`null`): still quiet; no match/mismatch class.

**API (lyric-core.js):**

```js
// extend / replace call sites of isMismatch(count, target)
isMismatch(count, target, opts?)  
// opts: { mode: 'zone' | 'exact', tolerance?: number }
// unset target → false (not mismatch)
// exact: count !== target
// zone: Math.abs(count - target) > tolerance

isInZone(count, target, tolerance = 2)  // helper for tests/UI
```

Keep existing `isMismatch(count, target)` signature working as **exact** for backward-compatible unit tests, **or** update all tests and call sites in one pass — prefer one clear API used everywhere in app + tests:

```js
function isMismatch(count, target, mode = "zone", tolerance = ZONE_TOLERANCE)
```

Document in tests both modes.

### 2. Neighbor density delta (zone mode only)

When `matchMode === 'zone'` and both current and previous **non-empty, non-section** lines have syllable counts `> 0`:

- If `Math.abs(count[i] − count[prev]) ≥ 5` → mark line `i` with a quiet gutter hint (e.g. class `sylab-neighbor-jump`, title `Duża różnica gęstości względem poprzedniej linii (±Δ)`).  
- Threshold **5** (BitRymDym-ish “3–4 suspicious” → use ≥5 so ±2–4 zone noise doesn’t spam).  
- **On by default** in zone mode; no toggle in v1.7.  
- **Off / ignored** in exact mode.  
- Section markers and empty lines break the “previous” chain (same spirit as scheme reset / `previousLineTarget`).

Helper in `lyric-core.js`:

```js
neighborDelta(counts, lines, index) → number | null
// null if no eligible previous line
isNeighborJump(counts, lines, index, threshold = 5) → boolean
```

### 3. Opt-in BPM → strefa → Apply

**UI placement:** in the `Gęstość` craft group (or a small sub-row under it), Polish copy:

- Button: **Z BPM** (or **Strefa z BPM**)  
- Shows preview of suggested **center** from current `bpm` (and implied zone `center ± 2`), e.g. title/`craft-status` hint: `Sugerowana strefa ~11 ±2 przy 90 BPM (planowanie, nie beat)`.  
- Click **Apply** sets **every non-empty line in current section**’s `lineTargets` to that **center** (reuse `applyDensity`), and sets `matchMode` to `zone` if not already.  
- Does **not** change targets when user only changes BPM later.  
- Does **not** run on load / draft restore.

**Suggestion table** (coarse bands — planning only):

| BPM | Suggested center |
|-----|------------------|
| < 85 | 14 |
| 85–99 | 12 |
| 100–119 | 10 |
| 120–139 | 9 |
| ≥ 140 | 8 |

```js
suggestCenterFromBpm(bpm) → number  // lyric-core.js, pure, unit-tested
```

Copy Must-not: “pasuje do beatu”, “idealna gęstość”. Prefer: `planowanie`, `strefa`, `sugerowana`.

Half-time caveat: one-line tip near the control (title or muted hint): `Trap half-time: strefa może być za niska/wysoka — popraw ręcznie.`

### 4. Day-one clarity (chips vs zone)

Required chrome (not optional taste):

1. Under density chips (or as `craft-label` subtitle / `title` on the group), short Polish helper visible without hovering only:

   - `Chip ustawia cel · tryb: jak ściśle liczyć`  
   - Or two labels: group **Cel (ustaw)** for chips; separate control **Tryb: Strefa | Dokładnie**

2. Explicit **Tryb** control in the craft toolbar:

   - Toggle or two chip-buttons: **Strefa** | **Dokładnie**  
   - Active state styled like existing `.chip-btn.active`  
   - Persisted in draft

3. Status line update examples:

   - Zone: `Linia 3: 11 sylab · cel 12 ±2`  
   - Exact: `Linia 3: 11 sylab · cel 12 (dokładnie)`  
   - Out of zone: cel value gets `.warn` as today

### 5. Persistence

Extend draft schema (still key `syllabae.draft.v1` **or** bump to `syllabae.draft.v2` if cleaner — prefer **same key** with additive fields + tolerant `parseDraft`):

```js
{
  text, lineTargets, alternates, bpm, metrum, metroSoundType, savedAt,
  matchMode: "zone" | "exact",   // default "zone"
  // tolerance fixed at 2 for v1.7 — do not persist unless easy; default 2 on load
}
```

`parseDraft`: unknown/missing `matchMode` → `"zone"`; invalid → `"zone"`.

### 6. Visual / gutter

- Reuse `.sylab-match` / `.sylab-mismatch` with zone-aware `isMismatch`.  
- Neighbor jump: distinct, quiet (e.g. soft amber underline or small `↕` / `Δ` mark — must not collide with scheme letter / `gr` / `⋯` / `~N`). Prefer a class on `.sylab-line` + `title` tooltip rather than a new gutter column if space is tight (gutter already ~140px).  
- Toolbar must stay usable at **1400px** (one row ideal; wrap to two acceptable below ~1300px, same as v1.6 ledger).  
- Mobile (~760px): no clipped labels; neighbor mark still discoverable via title.

### 7. Version & docs

- Header version → **v1.7**  
- Short README note under lyric-craft tools: strefa ±2, tryb dokładny, Z BPM (planowanie).  
- Progress ledger: `docs/superpowers/plans/2026-12-17-lyrics-density-zone-progress.md`

---

## Acceptance criteria

### Unit (`node --test tests/*.test.js`)

- [ ] `isMismatch` / zone: `|11−12|≤2` → not mismatch; `|9−12|>2` → mismatch; unset → false  
- [ ] exact mode still `|11−12|` → mismatch  
- [ ] `suggestCenterFromBpm` table boundaries (84→14, 85→12, 99→12, 100→10, 139→9, 140→8)  
- [ ] `isNeighborJump` / `neighborDelta`: skips empties & section lines; threshold 5  
- [ ] `parseDraft` defaults `matchMode` to zone; persists round-trip  
- [ ] Existing lyric-craft + rhyme-core tests still green (update call sites if signature changes)

### UI (local server + screenshots)

- [ ] Default new session: Tryb = Strefa; chips still set exact integers as targets  
- [ ] With cel 12, line 11 and 13 show **match**; line 9 shows **mismatch**  
- [ ] Switch to Dokładnie: 11 vs 12 shows mismatch  
- [ ] Neighbor: lines 10 then 16 show jump hint on second; 10 then 12 do not  
- [ ] Z BPM at 90 suggests ~12; Apply sets section targets to 12; change BPM to 140 **without** Apply leaves targets at 12  
- [ ] Helper text visible distinguishing chip vs tryb  
- [ ] No copy claiming beat-fit; version shows v1.7  
- [ ] Screenshots reviewed: contrast, gutter overflow, toolbar wrap, Polish labels

---

## File map

| File | Change |
|------|--------|
| `lyric-core.js` | Zone mismatch, tolerance const, BPM suggest, neighbor helpers, draft parse/build fields |
| `tests/lyric-craft.test.js` | New tests; update isMismatch call sites |
| `app.js` | `matchMode` state, wire UI, neighbor computed, Apply from BPM, status copy |
| `index.html` | Tryb toggle, Z BPM control, clarity helper, status template, neighbor mark |
| `style.css` | Tryb active, neighbor hint, helper text |
| `README.md` | Brief v1.7 note |
| `docs/superpowers/plans/2026-12-17-lyrics-density-zone-progress.md` | Ledger |

## Implementation order

1. Pure helpers + unit tests (red → green) in `lyric-core.js`  
2. Wire `matchMode` + zone-aware gutter/status in app  
3. Neighbor jump chrome  
4. Z BPM suggest + Apply  
5. Clarity helper + polish CSS  
6. Draft persistence + version bump + README  
7. Full unit suite  
8. UI screenshots + visual QA → fix → ledger

## Risks

1. Over-claiming beat fit in copy → use “strefa / planowanie” only  
2. Toolbar overcrowding → prefer compact Tryb chips; wrap OK under 1300px  
3. Neighbor spam → threshold 5, zone-mode only  
4. Confusion chips vs tryb → required helper text (acceptance)  
