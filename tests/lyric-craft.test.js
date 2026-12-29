const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  countSyllablesInWord,
  countSyllablesInLine,
  filterRhymeGroupsBySyllables,
} = require("../lyric-core.js");

test("liczenie sylab w słowie i linii", () => {
  assert.equal(countSyllablesInWord("dom"), 1);
  assert.equal(countSyllablesInWord("miasto"), 2);
  assert.equal(countSyllablesInWord("kolorowo"), 4);
  assert.equal(countSyllablesInWord("bias"), 1);
  assert.equal(countSyllablesInWord("..."), 0);
  assert.equal(countSyllablesInLine("  "), 0);
  assert.equal(countSyllablesInLine("ala ma kota"), 5);
});

test("filtr tej samej liczby sylab zostawia tylko słowa o N sylabach", () => {
  const groups = {
    "⭐ Rymy Szlachetne": ["ciasto", "miasto", "hasło", "kolorowo", "las"],
    "rzeczownik": ["masło", "zbyt"],
    "przymiotnik": ["kolorowo", "las"],
  };
  const out = filterRhymeGroupsBySyllables(groups, 2);
  assert.deepEqual(out["⭐ Rymy Szlachetne"], ["ciasto", "miasto", "hasło"]);
  assert.deepEqual(out["rzeczownik"], ["masło"]);
  assert.equal("przymiotnik" in out, false);
  for (const words of Object.values(out)) {
    for (const w of words) assert.equal(countSyllablesInWord(w), 2);
  }
});

test("filtr bez liczby sylab zwraca grupy bez zmian", () => {
  const groups = { rzeczownik: ["dom", "miasto"] };
  assert.deepEqual(filterRhymeGroupsBySyllables(groups, 0), groups);
  assert.deepEqual(filterRhymeGroupsBySyllables(groups, null), groups);
  assert.deepEqual(filterRhymeGroupsBySyllables(null, 2), {});
});

const { lastWord, computeSchemeLetters, assignLetters } = require("../lyric-core.js");

test("lastWord pomija interpunkcję i puste linie", () => {
  assert.equal(lastWord("Kocham to miasto,"), "miasto");
  assert.equal(lastWord("  świat!!! "), "świat");
  assert.equal(lastWord("..."), null);
  assert.equal(lastWord(""), null);
});

test("litery schematu: AABB dla rymów dokładnych", () => {
  const lines = [
    "Kocham to miasto",
    "jem pyszne ciasto",
    "w oknie widzę kwiat",
    "bo to mój świat",
  ];
  assert.deepEqual(computeSchemeLetters(lines), ["A", "A", "B", "B"]);
});

test("litery schematu: ABAB i różne litery dla braku rymu", () => {
  const lines = ["miasto", "kwiat", "ciasto", "świat", "dom"];
  assert.deepEqual(computeSchemeLetters(lines), ["A", "B", "A", "B", "C"]);
});

test("litery schematu: puste linie dostają null i nie zajmują liter", () => {
  const lines = ["miasto", "", "   ", "ciasto", "kwiat"];
  assert.deepEqual(computeSchemeLetters(lines), ["A", null, null, "A", "B"]);
});

test("litery schematu używają tylko rymu dokładnego (deep), nie luźnego", () => {
  const { getRhymeProfile } = require("../rhyme-core.js");
  assert.equal(getRhymeProfile("dom").loose, "o_C");
  assert.equal(getRhymeProfile("kot").loose, getRhymeProfile("dom").loose);
  assert.deepEqual(computeSchemeLetters(["dom", "kot", "dom"]), ["A", "B", "A"]);
});

test("assignLetters: po Z litery przechodzą w A2, B2...", () => {
  const keys = Array.from({ length: 30 }, (_, i) => "k" + i);
  const letters = assignLetters(keys);
  assert.equal(letters[0], "A");
  assert.equal(letters[25], "Z");
  assert.equal(letters[26], "A2");
  assert.equal(letters[29], "D2");
  assert.equal(new Set(letters).size, 30);
  assert.deepEqual(assignLetters([null, "x", null, "x"]), [null, "A", null, "A"]);
});

const { analyzeScheme } = require("../lyric-core.js");

test("gramatyczny rym: ten sam klucz deep i ta sama rodzina końcówek", () => {
  const out = analyzeScheme(["lubię kochanie", "lubię śpiewanie", "idę przez miasto", "jem ciasto"]);
  assert.deepEqual(out.map((o) => o.letter), ["A", "A", "B", "B"]);
  assert.deepEqual(out.map((o) => o.gram), [true, true, false, false]);
});

test("szlachetny rym (bez wspólnej rodziny) nie jest gramatyczny", () => {
  const out = analyzeScheme(["on przyszedł tu pierwszy", "i mówił o nas", "taki to czas", "nie zasnę"]);
  assert.equal(out.every((o) => o.gram === false), true);
});

test("czas przeszły: robiłem / mówiłem to rym gramatyczny", () => {
  const out = analyzeScheme(["wszystko robiłem", "o tobie mówiłem"]);
  assert.deepEqual(out.map((o) => o.letter), ["A", "A"]);
  assert.deepEqual(out.map((o) => o.gram), [true, true]);
});

test("gram: pusta linia i samotna linia nie są gramatyczne", () => {
  const out = analyzeScheme(["kochanie", "", "dom"]);
  assert.equal(out[0].gram, false);
  assert.equal(out[1].letter, null);
  assert.equal(out[1].gram, false);
});

const { isMismatch, remapByLine, previousLineTarget } = require("../lyric-core.js");

test("niezgodność celu: brak celu jest cichy w obu trybach", () => {
  for (const mode of ["zone", "exact"]) {
    assert.equal(isMismatch(11, null, mode), false, mode);
    assert.equal(isMismatch(11, undefined, mode), false, mode);
    assert.equal(isMismatch(0, null, mode), false, mode);
  }
  assert.equal(isMismatch(11, null), false);
});

test("niezgodność celu: tryb dokładny wymaga równej liczby", () => {
  assert.equal(isMismatch(11, 11, "exact"), false);
  assert.equal(isMismatch(9, 11, "exact"), true);
  assert.equal(isMismatch(12, 11, "exact"), true);
  assert.equal(isMismatch(0, 11, "exact"), true);
  assert.equal(isMismatch(11, 12, "exact"), true);
});

const { ZONE_TOLERANCE, isInZone } = require("../lyric-core.js");

test("strefa: domyślny tryb z tolerancją ±2", () => {
  assert.equal(ZONE_TOLERANCE, 2);
  assert.equal(isMismatch(11, 12), false);
  assert.equal(isMismatch(13, 12), false);
  assert.equal(isMismatch(10, 12), false);
  assert.equal(isMismatch(14, 12), false);
  assert.equal(isMismatch(12, 12), false);
  assert.equal(isMismatch(9, 12), true);
  assert.equal(isMismatch(15, 12), true);
  assert.equal(isMismatch(0, 12), true);
  assert.equal(isMismatch(11, 12, "zone"), false);
  assert.equal(isMismatch(9, 12, "zone"), true);
});

test("strefa: własna tolerancja", () => {
  assert.equal(isMismatch(11, 12, "zone", 0), true);
  assert.equal(isMismatch(9, 12, "zone", 3), false);
});

test("isInZone: w strefie tylko z ustawionym celem", () => {
  assert.equal(isInZone(11, 12), true);
  assert.equal(isInZone(14, 12), true);
  assert.equal(isInZone(9, 12), false);
  assert.equal(isInZone(11, null), false);
  assert.equal(isInZone(11, undefined), false);
  assert.equal(isInZone(11, 12, 0), false);
});

const { suggestCenterFromBpm } = require("../lyric-core.js");

test("suggestCenterFromBpm: progi tabeli planowania", () => {
  assert.equal(suggestCenterFromBpm(30), 14);
  assert.equal(suggestCenterFromBpm(84), 14);
  assert.equal(suggestCenterFromBpm(85), 12);
  assert.equal(suggestCenterFromBpm(90), 12);
  assert.equal(suggestCenterFromBpm(99), 12);
  assert.equal(suggestCenterFromBpm(100), 10);
  assert.equal(suggestCenterFromBpm(119), 10);
  assert.equal(suggestCenterFromBpm(120), 9);
  assert.equal(suggestCenterFromBpm(139), 9);
  assert.equal(suggestCenterFromBpm(140), 8);
  assert.equal(suggestCenterFromBpm(300), 8);
});

test("suggestCenterFromBpm: brak poprawnego BPM to null", () => {
  assert.equal(suggestCenterFromBpm(""), null);
  assert.equal(suggestCenterFromBpm(null), null);
  assert.equal(suggestCenterFromBpm(undefined), null);
  assert.equal(suggestCenterFromBpm(NaN), null);
  assert.equal(suggestCenterFromBpm(0), null);
  assert.equal(suggestCenterFromBpm(-90), null);
});

const { neighborDelta, isNeighborJump, NEIGHBOR_JUMP_THRESHOLD } = require("../lyric-core.js");

test("neighborDelta: różnica względem poprzedniej linii ze znakiem", () => {
  const lines = ["a", "b", "c"];
  assert.equal(neighborDelta([10, 16, 12], lines, 1), 6);
  assert.equal(neighborDelta([10, 16, 12], lines, 2), -4);
  assert.equal(neighborDelta([10, 16, 12], lines, 0), null);
});

test("neighborDelta: pusta linia i znacznik sekcji przerywają łańcuch", () => {
  assert.equal(neighborDelta([10, 0, 16], ["a", "", "b"], 2), null);
  assert.equal(neighborDelta([10, 0, 16], ["a", "   ", "b"], 2), null);
  assert.equal(neighborDelta([10, 0, 16], ["a", "[Refren]", "b"], 2), null);
  assert.equal(neighborDelta([0, 16], ["[Zwrotka]", "b"], 1), null);
});

test("neighborDelta: bieżąca linia pusta, sekcja lub bez sylab to null", () => {
  assert.equal(neighborDelta([10, 0], ["a", ""], 1), null);
  assert.equal(neighborDelta([10, 0], ["a", "[Refren]"], 1), null);
  assert.equal(neighborDelta([10, 0], ["a", "..."], 1), null);
  assert.equal(neighborDelta([0, 10], ["...", "a"], 1), null);
});

test("isNeighborJump: próg 5 w obie strony", () => {
  const lines = ["a", "b"];
  assert.equal(NEIGHBOR_JUMP_THRESHOLD, 5);
  assert.equal(isNeighborJump([10, 16], lines, 1), true);
  assert.equal(isNeighborJump([10, 15], lines, 1), true);
  assert.equal(isNeighborJump([16, 10], lines, 1), true);
  assert.equal(isNeighborJump([10, 14], lines, 1), false);
  assert.equal(isNeighborJump([10, 12], lines, 1), false);
  assert.equal(isNeighborJump([10, 16], lines, 0), false);
  assert.equal(isNeighborJump([10, 0, 16], ["a", "", "b"], 2), false);
  assert.equal(isNeighborJump([10, 0, 16], ["a", "[Refren]", "b"], 2), false);
  assert.equal(isNeighborJump([10, 13], lines, 1, 3), true);
});

test("isNeighborJump: na prawdziwych liniach tekstu", () => {
  const lines = ["ala ma kota a kot ma", "ala ma kota a kot ma ale nie wiem czemu tak"];
  const counts = lines.map(countSyllablesInLine);
  assert.equal(counts[1] - counts[0] >= 5, true);
  assert.equal(isNeighborJump(counts, lines, 1), true);
});

test("remapByLine: edycja linii zachowuje cele", () => {
  const before = ["a", "b", "c"];
  const targets = [8, null, 11];
  assert.deepEqual(remapByLine(targets, before, ["a", "bb", "c"]), [8, null, 11]);
});

test("remapByLine: Enter na końcu linii zostawia cel na pierwszej części", () => {
  assert.deepEqual(remapByLine([8, 11], ["a", "b"], ["a", "b", ""]), [8, 11, null]);
  assert.deepEqual(remapByLine([8, 11], ["a", "b"], ["a", "", "b"]), [8, null, 11]);
});

test("remapByLine: Enter na początku linii nie przesuwa celu na pustą linię", () => {
  assert.deepEqual(remapByLine([8, 11], ["a", "b"], ["", "a", "b"]), [null, 8, 11]);
});

test("remapByLine: usunięcie linii przesuwa cele w górę", () => {
  assert.deepEqual(remapByLine([8, 9, 11], ["a", "b", "c"], ["a", "c"]), [8, 11]);
  assert.deepEqual(remapByLine([8, 9, 11], ["a", "b", "c"], ["a", "b"]), [8, 9]);
});

test("remapByLine: wyrównuje długość i czyści przy zerowej tablicy", () => {
  assert.deepEqual(remapByLine([], [""], ["a", "b"]), [null, null]);
  assert.deepEqual(remapByLine(undefined, [""], [""]), [null]);
});

test("previousLineTarget: bierze cel poprzedniej niepustej linii, inaczej jej liczbę", () => {
  const counts = [11, 0, 9, 7];
  const targets = [10, null, null, null];
  assert.equal(previousLineTarget(counts, targets, 2), 10);
  assert.equal(previousLineTarget(counts, targets, 3), 9);
  assert.equal(previousLineTarget(counts, targets, 0), null);
  assert.equal(previousLineTarget([0, 0, 5], [null, null, null], 2), null);
});

const { DRAFT_KEY, buildDraft, parseDraft } = require("../lyric-core.js");

test("klucz szkicu i serializacja", () => {
  assert.equal(DRAFT_KEY, "syllabae.draft.v1");
  const d = buildDraft(
    { text: "a\nb", lineTargets: [11, null], bpm: 100, metrum: 3, metroSoundType: "rock" },
    1700000000000
  );
  assert.deepEqual(JSON.parse(JSON.stringify(d)), {
    text: "a\nb",
    lineTargets: [11, null],
    alternates: [],
    bpm: 100,
    metrum: 3,
    metroSoundType: "rock",
    matchMode: "zone",
    openingGoal: null,
    savedAt: 1700000000000,
  });
});

test("buildDraft: zapisuje tryb, niepoprawny tryb to strefa", () => {
  const base = { text: "a", lineTargets: [null], bpm: 90, metrum: 4, metroSoundType: "classic" };
  assert.equal(buildDraft({ ...base, matchMode: "exact" }, 1).matchMode, "exact");
  assert.equal(buildDraft({ ...base, matchMode: "zone" }, 1).matchMode, "zone");
  assert.equal(buildDraft({ ...base, matchMode: "bogus" }, 1).matchMode, "zone");
});

test("parseDraft: tryb dopasowania domyślnie strefa, round-trip zachowuje dokładny", () => {
  assert.equal(parseDraft(JSON.stringify({ text: "a" })).matchMode, "zone");
  assert.equal(parseDraft(JSON.stringify({ text: "a", matchMode: "foo" })).matchMode, "zone");
  assert.equal(parseDraft(JSON.stringify({ text: "a", matchMode: 5 })).matchMode, "zone");
  const raw = JSON.stringify(
    buildDraft({ text: "a", lineTargets: [12], bpm: 90, metrum: 4, metroSoundType: "classic", matchMode: "exact" }, 2)
  );
  assert.equal(parseDraft(raw).matchMode, "exact");
  const rawZone = JSON.stringify(
    buildDraft({ text: "a", lineTargets: [12], bpm: 90, metrum: 4, metroSoundType: "classic", matchMode: "zone" }, 2)
  );
  assert.equal(parseDraft(rawZone).matchMode, "zone");
});

test("parseDraft: poprawny JSON round-trip", () => {
  const raw = JSON.stringify(
    buildDraft({ text: "x\ny", lineTargets: [8, null], bpm: 120, metrum: 4, metroSoundType: "hiphop" }, 5)
  );
  const d = parseDraft(raw);
  assert.equal(d.text, "x\ny");
  assert.deepEqual(d.lineTargets, [8, null]);
  assert.equal(d.bpm, 120);
  assert.equal(d.metroSoundType, "hiphop");
  assert.equal(d.savedAt, 5);
});

test("parseDraft: uszkodzone dane to null lub bezpieczne wartości domyślne", () => {
  assert.equal(parseDraft(null), null);
  assert.equal(parseDraft("{not json"), null);
  assert.equal(parseDraft("[]"), null);
  assert.equal(parseDraft('{"text": 5}'), null);
  const d = parseDraft(
    JSON.stringify({ text: "a\nb\nc", lineTargets: [11, "x", -3], bpm: 9999, metrum: 0, metroSoundType: "zzz" })
  );
  assert.deepEqual(d.lineTargets, [11, null, null]);
  assert.equal(d.bpm, 500);
  assert.equal(d.metrum, 1);
  assert.equal(d.metroSoundType, "classic");
});

test("parseDraft: cele i alternatywy dopasowane do liczby linii", () => {
  const d = parseDraft(
    JSON.stringify({ text: "a\nb", lineTargets: [1, 2, 3, 4], alternates: ["z"] })
  );
  assert.deepEqual(d.lineTargets, [1, 2]);
  assert.deepEqual(d.alternates, ["z", null]);
});

const { isSectionLine } = require("../lyric-core.js");

test("znaczniki sekcji są rozpoznawane", () => {
  for (const l of ["[Refren]", "  [Zwrotka 1]  ", "[refren x2]", "[Bridge]", "[Pre-chorus]", "[Outro]", "[Intro]", "[Zwrotka 2: Gość]"]) {
    assert.equal(isSectionLine(l), true, l);
  }
  for (const l of ["Refren", "[Coda]", "to jest [Refren] w tekście", "", "[Refren] a potem tekst"]) {
    assert.equal(isSectionLine(l), false, l);
  }
});

test("linia sekcji ma 0 sylab", () => {
  assert.equal(countSyllablesInLine("[Zwrotka 1]"), 0);
  assert.equal(countSyllablesInLine("[Refren]"), 0);
});

test("sekcje nie dostają liter i resetują schemat", () => {
  const lines = ["[Zwrotka 1]", "miasto", "kwiat", "[Refren]", "świat", "ciasto"];
  const out = analyzeScheme(lines);
  assert.deepEqual(out.map((o) => o.letter), [null, "A", "B", null, "A", "B"]);
  assert.deepEqual(out.map((o) => !!o.section), [true, false, false, true, false, false]);
  assert.equal(out[1].rhymed, false);
});

const { sectionRange, applyDensity } = require("../lyric-core.js");

test("sectionRange: cały dokument bez znaczników", () => {
  assert.deepEqual(sectionRange(["a", "b", "c"], 1), { start: 0, end: 3 });
});

test("sectionRange: od poprzedniego do następnego znacznika", () => {
  const lines = ["[Zwrotka]", "a", "b", "[Refren]", "c", "d"];
  assert.deepEqual(sectionRange(lines, 2), { start: 1, end: 3 });
  assert.deepEqual(sectionRange(lines, 5), { start: 4, end: 6 });
  assert.deepEqual(sectionRange(lines, 3), { start: 4, end: 6 });
  assert.deepEqual(sectionRange(["x", "[Refren]", "c"], 0), { start: 0, end: 1 });
});

test("applyDensity: cel tylko dla niepustych linii w bieżącej sekcji", () => {
  const lines = ["[Zwrotka]", "a", "", "b", "[Refren]", "c"];
  const out = applyDensity(lines, [null, null, null, null, null, 7], 1, 12);
  assert.deepEqual(out, [null, 12, null, 12, null, 7]);
});

test("applyDensity: bez znaczników obejmuje cały dokument, null czyści", () => {
  const lines = ["a", "b", ""];
  assert.deepEqual(applyDensity(lines, [], 0, 8), [8, 8, null]);
  assert.deepEqual(applyDensity(lines, [8, 8, null], 1, null), [null, null, null]);
});

test("rym składany: końcówka wielowyrazowa pasuje do wielosylabowego słowa", () => {
  const out = analyzeScheme(["nie wiem po co mi", "lecą w górze sokoli"]);
  assert.equal(out[0].multi, true);
  assert.equal(out[1].multi, true);
  assert.notEqual(out[0].letter, out[1].letter);
  assert.deepEqual(out[0].multiWith, [1]);
  assert.deepEqual(out[1].multiWith, [0]);
});

test("rym składany: nie oznacza zwykłych rymów ani przypadkowych linii", () => {
  const plain = analyzeScheme(["idę przez miasto", "jem pyszne ciasto"]);
  assert.equal(plain.every((o) => !o.multi), true);
  const unrelated = analyzeScheme(["kocham to miasto", "w oknie widzę kwiat", "dom"]);
  assert.equal(unrelated.every((o) => !o.multi), true);
});

test("rym składany: dwa wielosylabowe słowa o innych kluczach nie są oznaczane", () => {
  const out = analyzeScheme(["wszyscy wołali", "chodzili ciemnością"]);
  assert.equal(out.every((o) => !o.multi), true);
});

test("rym składany: nie łączy linii z różnych sekcji", () => {
  const out = analyzeScheme(["nie wiem po co mi", "[Refren]", "lecą w górze sokoli"]);
  assert.equal(out.every((o) => !o.multi), true);
});

test("rym składany: indeksy partnerów uwzględniają przesunięcie po sekcji", () => {
  const out = analyzeScheme(["[Zwrotka]", "nie wiem po co mi", "lecą w górze sokoli"]);
  assert.deepEqual(out[1].multiWith, [2]);
  assert.deepEqual(out[2].multiWith, [1]);
});

test("sylaby: au/eu rozdzielone na granicy przedrostka i w -eum/-eusz", () => {
  const expected = {
    nieustanny: 4, nieufny: 3, nieuwaga: 4, nieuk: 2, nieuszkodzony: 5, przeuroczy: 4,
    muzeum: 3, liceum: 3, mauzoleum: 4, jubileusz: 4, tadeusz: 3, kreuje: 3,
    nauka: 3, nauczyciel: 4, nienaukowe: 5, zaufanie: 4, zaułek: 3, niezauważony: 6,
  };
  for (const [w, n] of Object.entries(expected)) assert.equal(countSyllablesInWord(w), n, w);
});

test("sylaby: prawdziwe dyftongi au/eu to nadal jedna sylaba", () => {
  const expected = {
    auto: 2, pauza: 2, laur: 1, europa: 3, dinozaur: 3, astronauta: 4, nautilus: 3,
    inauguracja: 5, terapeuta: 4, feudalny: 3, klaun: 1, nieautentyczny: 5,
  };
  for (const [w, n] of Object.entries(expected)) assert.equal(countSyllablesInWord(w), n, w);
});

test("znaczniki sekcji: Hook, Verse, Chorus i polskie odpowiedniki", () => {
  for (const l of ["[Hook]", "[Verse 2]", "[Chorus]", "[Prechorus]", "[Przedrefren]", "[Mostek]"]) {
    assert.equal(isSectionLine(l), true, l);
    assert.equal(countSyllablesInLine(l), 0, l);
  }
});

const { planRhymeInsert } = require("../lyric-core.js");
const applyInsert = (t, s, e, rhyme, source) => {
  const p = planRhymeInsert(t, s, e, rhyme, source);
  return t.slice(0, p.start) + p.insert + t.slice(p.end);
};

test("wstawianie rymu: szukane słowo zostaje, rym idzie do nowej linii", () => {
  assert.equal(applyInsert("przez miasto\ndalej", 6, 12, "ciasto", "miasto"), "przez miasto\nciasto\ndalej");
  assert.equal(applyInsert("Miasto", 0, 6, "ciasto", "miasto"), "Miasto\nciasto");
  assert.equal(applyInsert("miasto nocą", 0, 7, "ciasto", "miasto"), "miasto nocą\nciasto");
  assert.equal(applyInsert("miasto \nx", 0, 7, "ciasto", "miasto"), "miasto \nciasto\nx");
});

test("wstawianie rymu: przy kursorze, bez sklejania słów", () => {
  assert.equal(applyInsert("dobre", 5, 5, "ciasto", "miasto"), "dobre ciasto");
  assert.equal(applyInsert("dobre ", 6, 6, "ciasto", "miasto"), "dobre ciasto");
  assert.equal(applyInsert("a\n", 2, 2, "ciasto", "miasto"), "a\nciasto");
  assert.equal(applyInsert("dobre jutro", 6, 6, "ciasto", "miasto"), "dobre ciasto jutro");
  assert.equal(applyInsert("dobre coś tam", 6, 13, "ciasto", "miasto"), "dobre ciasto");
});

const { restoreSwappedAlternates } = require("../lyric-core.js");

test("cofnięcie zamiany: wariant wraca, ponowienie znów go odwraca", () => {
  const swaps = [["druga", "pierwsza"]];
  assert.deepEqual(restoreSwappedAlternates([null, "druga"], ["a", "pierwsza"], ["a", "druga"], swaps), [null, "pierwsza"]);
  assert.deepEqual(restoreSwappedAlternates([null, "pierwsza"], ["a", "druga"], ["a", "pierwsza"], swaps), [null, "druga"]);
});

test("cofnięcie zamiany: linia, która przed zamianą była pusta", () => {
  const swaps = [["", "pierwsza"]];
  assert.deepEqual(restoreSwappedAlternates([null], ["pierwsza"], [""], swaps), ["pierwsza"]);
  assert.deepEqual(restoreSwappedAlternates(["pierwsza"], [""], ["pierwsza"], swaps), [null]);
  assert.deepEqual(restoreSwappedAlternates([null], ["coś innego"], [""], swaps), [null]);
});

test("cofnięcie zwykłego pisania nie rusza wariantów", () => {
  const swaps = [["druga", "pierwsza"]];
  assert.deepEqual(restoreSwappedAlternates(["abc"], ["abcd"], ["abc"], swaps), ["abc"]);
  assert.deepEqual(restoreSwappedAlternates(["druga", null], ["druga", "xy"], ["druga", "x"], swaps), ["druga", null]);
});

const { sectionGoal, setSectionGoal, inheritGoals } = require("../lyric-core.js");

// Symuluje pisanie: kolejne stany tekstu przechodzą przez remap + dziedziczenie.
const typeThrough = (states, targets, openingGoal) => {
  let t = targets;
  for (let i = 1; i < states.length; i++) {
    const a = states[i - 1].split("\n");
    const b = states[i].split("\n");
    t = inheritGoals(remapByLine(t, a, b), a, b, openingGoal);
  }
  return t;
};

test("cel ustawiony na pustej kartce obejmuje później napisane linie", () => {
  const set = setSectionGoal([""], [null], 0, 8, null);
  assert.equal(set.openingGoal, 8);
  const t = typeThrough(["", "i", "idę", "idę\n", "idę\nn", "idę\nnoc"], set.targets, set.openingGoal);
  assert.deepEqual(t, [8, 8]);
});

test("cel sekcji nie wpływa na inne sekcje, a nowa linia bierze cel swojej", () => {
  const lines = ["[Zwrotka]", "a", "[Refren]", "b"];
  let s = setSectionGoal(lines, [null, null, null, null], 1, 12, null);
  s = setSectionGoal(lines, s.targets, 3, 8, s.openingGoal);
  assert.deepEqual(s.targets, [12, 12, 8, 8]);
  assert.equal(s.openingGoal, null);
  assert.equal(sectionGoal(lines, s.targets, 1, null), 12);
  const t = typeThrough([lines.join("\n"), "[Zwrotka]\na\nc\n[Refren]\nb"], s.targets, null);
  assert.deepEqual(t, [12, 12, 12, 8, 8]);
});

test("nowa sekcja przejmuje cel poprzedniej, pisana i wklejona", () => {
  assert.deepEqual(typeThrough(["a", "a\n", "a\n[", "a\n[Refren]", "a\n[Refren]\nb"], [8], 8), [8, 8, 8]);
  assert.deepEqual(typeThrough(["a", "a\n[Refren]\nb"], [8], 8), [8, 8, 8]);
});

test("bez celu: nowe linie zostają bez celu, zdjęty cel linii nie wraca przy edycji", () => {
  assert.deepEqual(typeThrough(["a", "a\nb"], [null], null), [null, null]);
  assert.deepEqual(typeThrough(["a\nb", "a\nbc"], [8, null], 8), [8, null]);
  const cleared = setSectionGoal(["[Refren]", "a"], [8, 8], 1, null, null);
  assert.deepEqual(cleared.targets, [null, null]);
});

test("starszy szkic bez zapisanego celu: liczy się wspólny cel co najmniej dwóch linii", () => {
  assert.equal(sectionGoal(["a", "b"], [12, 12], 0, null), 12);
  assert.equal(sectionGoal(["a", "b"], [12, 10], 0, null), null);
  assert.equal(sectionGoal(["a", ""], [12, null], 0, null), null);
});

test("szkic zapamiętuje cel początku tekstu", () => {
  const raw = JSON.stringify(buildDraft({ text: "", lineTargets: [null], openingGoal: 8 }, 1));
  assert.equal(parseDraft(raw).openingGoal, 8);
  assert.equal(parseDraft('{"text":"a"}').openingGoal, null);
  assert.equal(parseDraft('{"text":"a","openingGoal":"x"}').openingGoal, null);
});

const { rhymeLetters } = require("../lyric-core.js");

test("litery w rynnie: tylko rymujące się linie, po kolei, od nowa w sekcji", () => {
  const lines = ["okno", "miasto", "kwiat", "ciasto", "świat", "", "[Refren]", "sam", "czas", "nas"];
  assert.deepEqual(rhymeLetters(analyzeScheme(lines)), ["", "A", "B", "A", "B", "", "", "", "A", "A"]);
});

const { rhymeCandidates, pickRhymes } = require("../lyric-core.js");
const candidates = (text, index) => rhymeCandidates(text.split("\n"), index).words;

test("podpowiedzi: linia bez pary, najbliższa najpierw", () => {
  assert.deepEqual(candidates("idę przez miasto\n", 1), ["miasto"]);
  assert.deepEqual(candidates("idę przez miasto\nliczę czas\n", 2), ["czas", "miasto"]);
  assert.deepEqual(candidates("idę przez miasto\nliczę czas\njem ciasto\n", 3), ["czas"]);
});

test("podpowiedzi: gotowe pary, także luźne, już nie czekają", () => {
  assert.deepEqual(rhymeCandidates(["czas", "nas", ""], 2), { words: [], started: true });
  assert.deepEqual(rhymeCandidates(["miasto", "jasno", ""], 2), { words: [], started: true });
  assert.deepEqual(candidates("czas\nkwiat\n", 2), ["kwiat", "czas"]);
});

test("podpowiedzi: bieżąca linia nie zmienia listy, linie pod spodem się liczą", () => {
  assert.deepEqual(candidates("miasto\nciasto", 1), ["miasto"]);
  assert.deepEqual(candidates("miasto\n\nciasto", 1), []);
  assert.deepEqual(candidates("miasto\nx\nciasto", 1), []);
});

test("podpowiedzi: pusta linia i sekcja zaczynają od nowa", () => {
  assert.deepEqual(rhymeCandidates(["miasto", "", "a"], 2), { words: [], started: false });
  assert.deepEqual(rhymeCandidates(["miasto", "[Refren]", ""], 2), { words: [], started: false });
  assert.deepEqual(rhymeCandidates(["miasto", "[Refren]"], 1), { words: [], started: false });
  assert.deepEqual(rhymeCandidates([""], 0), { words: [], started: false });
  assert.deepEqual(rhymeCandidates(["a"], 5), { words: [], started: false });
});

test("pickRhymes: kolejność grup, bez powtórek i słów użytych, z limitem", () => {
  const groups = { "rym gramatyczny": ["g"], "⭐ Rymy Szlachetne": ["s1", "s2"], czasownik: ["c", "s1"] };
  assert.deepEqual(pickRhymes(groups, new Set(["s2"]), 10), ["s1", "c", "g"]);
  assert.deepEqual(pickRhymes(groups, new Set(), 2), ["s1", "s2"]);
  assert.deepEqual(pickRhymes(null, new Set(), 5), []);
});

test("pickRhymes: obelgi nie są podsuwane, zwykłe podobne słowa zostają", () => {
  const groups = { rzeczownik: ["pederasto", "ciasto", "pedał", "pedałek", "ciotka", "pedagog", "żyd"] };
  assert.deepEqual(pickRhymes(groups, new Set(), 10), ["ciasto", "ciotka", "pedagog", "żyd"]);
});
