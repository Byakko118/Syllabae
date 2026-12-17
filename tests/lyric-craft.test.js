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

test("niezgodność celu: brak celu jest cichy", () => {
  assert.equal(isMismatch(11, null), false);
  assert.equal(isMismatch(11, undefined), false);
  assert.equal(isMismatch(0, null), false);
  assert.equal(isMismatch(11, 11), false);
  assert.equal(isMismatch(9, 11), true);
  assert.equal(isMismatch(12, 11), true);
  assert.equal(isMismatch(0, 11), true);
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
    savedAt: 1700000000000,
  });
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
