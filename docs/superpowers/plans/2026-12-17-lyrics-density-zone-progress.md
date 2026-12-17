# Lyrics density zone (v1.7): progress ledger

Spec: `docs/superpowers/specs/2026-12-17-lyrics-density-zone.md`. Work is uncommitted on `main`, waiting for parent review.

- [x] 1. Pure helpers + unit tests: `ZONE_TOLERANCE`, `MATCH_MODES`, `NEIGHBOR_JUMP_THRESHOLD`, zone-aware `isMismatch(count, target, mode = "zone", tolerance)`, `isInZone`, `suggestCenterFromBpm`, `neighborDelta`, `isNeighborJump`, `matchMode` in `buildDraft`/`parseDraft`. Red (13 failing) → green.
- [x] 2. `matchMode` state, `targetMismatch` wrapper used by the gutter, the alt `~N` fit hint, and the status line. Status reads `cel 12 ±2` or `cel 12 (dokładnie)`.
- [x] 3. Neighbor jump: `.sylab-neighbor-jump` adds a dotted amber underline under the count, with a `title` on `.sy-count`. The status line adds `· skok +6` for the cursor line so it can be found on touch screens. Zone mode only.
- [x] 4. `Z BPM` chip opens a preview row (`Sugerowana strefa ~N ±2 przy B BPM (planowanie, nie beat)`, `Zastosuj`, half-time tip, close). `Zastosuj` reuses `applyDensity` for the cursor section and switches to Strefa. Nothing watches `bpm`.
- [x] 5. Clarity: group labels `Gęstość · ustaw cel` and `Tryb · jak ściśle` (always visible), with `Strefa ±2 | Dokładnie` chips. Active chips now render icons black (the `Z BPM` gauge was invisible on cyan).
- [x] 6. Draft persists `matchMode` (same key, additive field), header `v1.7`, README note.
- [x] 7. `node --test tests/*.test.js`: 60 / 60 passing.
- [x] 8. Screenshot QA by parent (2026-12-17): zone/exact/Z BPM/Apply/no-silent-sync verified in Cursor browser; 1400px two-row wrap OK; 760px no horizontal overflow (Tryb/Z BPM on wrapped rows); mismatch color on current line is warm amber (not cyan — glow only); neighbor dotted underline readable on 16/8; copy uses planowanie/strefa only.

## Agent smoke test (local `python -m http.server`, Cursor browser)

- With a section target of 12, lines of 11, 13, 10 and 12 syllables match and 9 and 16 are mismatches. Only 10 → 16 gets the jump mark (13 → 9 and 16 → 12 are Δ4, so no mark).
- In Dokładnie mode, every line except 12/12 is a mismatch, there are no jump marks, and the status reads `cel 12 (dokładnie)`.
- The preview at 90 BPM shows ~12, and at 140 BPM it shows ~8. Changing BPM without Zastosuj left targets at 12. Zastosuj at 140 set the section to 8 and switched Dokładnie back to Strefa, and a later change to 90 BPM left the targets at 8.
- Reloading restored `matchMode: "exact"`. The suggestion row is closed on load and nothing is applied automatically.
- At 1400px the toolbar wraps to two rows (Alt + status on row 2). At 760px there is no horizontal overflow and the labels are not clipped.
- Neither "pasuje do beatu" nor "idealna gęstość" appears in the rendered page.

## Notes / deviations

- "Previous line" for the neighbor delta is the line directly above. An empty line, a section marker, or a line with 0 syllables breaks the chain, following the spec's "break the previous chain" wording. Lines are never skipped to find an earlier one.
- At 1400px the toolbar wraps to two rows, not one, because the required clarity labels, the Tryb group and the Z BPM chip add roughly 400px. The spec lists one row as ideal.
- `suggestCenterFromBpm` returns `null` for an empty, zero or invalid BPM, and the preview then asks the user to set a tempo.
