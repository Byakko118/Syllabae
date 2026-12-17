# Lyric-craft features: progress ledger and self-review

Copied from `.superpowers/sdd/progress.md` (that directory is gitignored). Screenshots were taken on the agent VM (Chrome on the VM display, driven through CDP) and live outside the repo.

- [x] Task 1 same-count filter — 24b343c — UI PASS: caption 'sylaby: N' + toggle visible, tags match syllable count (miasto→ciasto, kolorowo→4-syl list), no clipping (screenshots t1-*.png)
- [x] Task 2 scheme letters — a92d03f — UI PASS: letters A/B/C right of counts align with lines, '11 A' fits in 112px gutter, scroll sync holds at 38 lines (t2-*.png)
- [x] Task 3 grammatical marker — 357cd21 — UI PASS: gram letters dull gray + 'gr' tag (kochanie/śpiewanie, robiłem/mówiłem), noble B bright cyan, singleton dim; fixed baseline shift so rows stay aligned (t3-gram.png)
- [x] Task 4 syllable targets — faa78be — UI PASS: '11/11' green, '9/11','2/11','15/11' amber, unset lines quiet, cursor row highlighted, toolbar status 'Linia N: x sylab · cel y' (t4-*.png)
- [x] Task 5 localStorage + copy — a160c85 — UI PASS: reload restores text and 11/11 target, clipboard text verified, toast 'Skopiowano tekst do schowka' and 'zapisano HH:MM' legible, toolbar not clipped (t5-*.png)
- [x] Task 6 section markers — 442bf3a — UI PASS: [Zwrotka 1]/[Refren]/[Bridge – cicho] rows show dim '0 §', verse letters restart at A per section, no overflow (t6-sections.png)
- [x] Task 7 density presets — c76adc6 — UI PASS: clicking 12 in verse gives '/12' on verse lines only, Refren stays '/16', active chip highlighted, custom '9' works, toolbar fits one row at 1400px (t7-*.png)
- [x] Task 8 alternates — 9cf20d2 — UI PASS: Zapisz alt → '~11' gutter hint + ALT popover with count, Zamień swaps text/targets intact (11/11 after swap), gutter widened to 132px, toolbar now wraps to 2 rows at 1400px (acceptable) (t8-*.png)
- [x] Task 9 multisyllabic mark — fca95a3 — UI PASS: 'nie wiem po co mi' / 'lecą w górze sokoli' both show violet ⋯ (zoomed check legible), plain rhymes unmarked; toolbar back to one row after moving copy button to header (t9-*.png)
- [x] Task 10 beat pulse — 158df2d — UI PASS: playing at 90 BPM cycles beats 1-4 (sampled 0..3), active dot cyan/pink glow clearly visible in panel and as header dots when panel closed (t10-*.png)
- [x] Final smoke + version bump v1.6 — aa83321 — UI PASS: all features together at 1400px (final-all.png) and 760px (narrow-760.png): no clipping, gutter fits '11/12 Agr', '~9 9/9 Bgr', '5/12 C⋯'

## Self-review notes

- Layout drift after later tasks: gutter ended at 140px (3 columns: alt hint, count/target, letter + `gr`/`⋯`); the copy button and "zapisano" label moved to the header in Task 9 to keep the toolbar on one row at 1400px. It wraps to two rows below roughly 1300px, which is acceptable.
- Pure helpers live in `lyric-core.js` (loaded before `app.js`, also `importScripts`-ed by the worker); `rhyme-core.js` gained `vowelContour` and widened `suffixFamily`.
- The worker pre-filters by syllable count before capping results, so the same-count filter does not starve the 40/60 per-category caps. A client-side filter remains for tab switching and the toggle.
- Scheme letters reset at each section marker. Gutter gram/noble state has no POS data, so "noble" means "exact rhyme without a shared inflectional family".
- Multi-word detection is limited to lines in one section where at least one final word is monosyllabic and the last 3 vowels plus final phoneme match while deep keys differ. It is detection only.
- Targets and alternates follow lines through edits with a prefix/suffix line diff (`remapByLine`); a rewrite of many lines at once may drop them.
- Tests: `node --test tests/*.test.js` (46 passing).
