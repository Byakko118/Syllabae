const { test } = require("node:test");
const assert = require("node:assert/strict");
const { FORMS, SCHEMES, validScheme, planPoem, checkRhymes, caesuraOffset } = require("../poem-core.js");
const {
  LIBRARY_KEY, buildText, parseLibrary, serializeLibrary, upsertText, textLabel, planSectionInsert,
} = require("../library-core.js");
const { countSyllablesInLine, isSectionLine } = require("../lyric-core.js");

const targets = (lines, form, scheme) => planPoem(lines, form, scheme).map((p) => p && p.target);
const slots = (lines, form, scheme) => planPoem(lines, form, scheme).map((p) => p && p.slot);

test("formy i układy są spójne", () => {
  for (const [id, f] of Object.entries(FORMS)) {
    for (const s of f.schemes) assert.ok(SCHEMES[s], id + "/" + s);
    const size = f.lines || (f.pattern && f.pattern.length);
    for (const s of f.schemes) if (size && SCHEMES[s].letters) assert.equal(SCHEMES[s].letters.length, size, id);
  }
  assert.equal(validScheme("sonnet", "abab"), "italian");
  assert.equal(validScheme("nieznana", "abab"), "abab");
});

test("haiku: 5-7-5, od nowa po pustej linii, czwarta linia jest nadmiarowa", () => {
  assert.deepEqual(targets(["a", "b", "c", "d", "", "e"], "haiku"), [5, 7, 5, null, null, 5]);
  assert.deepEqual(planPoem(["a", "b", "c", "d"], "haiku").map((p) => p.extra), [false, false, false, true]);
});

test("wiersz wolny nie ma celów", () => {
  assert.deepEqual(targets(["a", "b"], "free", "none"), [null, null]);
});

test("układ strofy powtarza się co cztery linie, puste linie na początku nic nie zmieniają", () => {
  assert.deepEqual(slots(["", "a", "b", "c", "d", "e"], "s8", "abba"), [null, "A", "B", "B", "A", "A"]);
  const plan = planPoem(["a", "b", "c", "d", "e", "", "f"], "s8", "abab");
  assert.equal(new Set([plan[0], plan[4], plan[6]].map((p) => p.group)).size, 3);
});

test("sonet liczy linie przez strofy i kończy się na 14", () => {
  const lines = "a a a a . a a a a . a a a . a a a . a".split(" ").map((x) => (x === "." ? "" : x));
  const plan = planPoem(lines, "sonnet", "italian").filter(Boolean);
  assert.equal(plan.map((p) => p.slot || "-").join(""), "ABBAABBACDCDCD-");
  assert.equal(plan[14].extra, true);
  assert.equal(plan[0].caesura, 5);
});

test("rymy w układzie: zgodne, luźne, brakujące", () => {
  const lines = [
    "Pod starym mostem cicho płynie rzeka",
    "i gaśnie lampa w zapomnianym domu",
    "a moje okno na kogoś wciąż czeka",
    "lecz o tym nigdy nie powiem nikomu",
  ];
  const plan = planPoem(lines, "s11", "abab");
  assert.deepEqual(lines.map(countSyllablesInLine), [11, 11, 11, 11]);
  assert.deepEqual(checkRhymes(lines, plan).map((r) => r.status), ["ok", "ok", "ok", "ok"]);
  assert.equal(checkRhymes(lines, plan)[3].word, "domu");

  const wrong = lines.slice(0, 3).concat("lecz o tym nigdy nie powiem ci słowa");
  assert.deepEqual(checkRhymes(wrong, plan).map((r) => r.status), ["ok", "", "ok", "off"]);

  const loose = ["miasto", "jasno"];
  assert.deepEqual(checkRhymes(loose, planPoem(loose, "free", "aabb")).map((r) => r.status), ["", "loose"]);
});

test("rymy nie przechodzą między strofami", () => {
  const lines = ["rzeka", "dom", "", "czeka", "las"];
  assert.deepEqual(checkRhymes(lines, planPoem(lines, "free", "abab")).map((r) => r.status), ["", "", "", "", ""]);
});

test("średniówka: na granicy słów albo wcale", () => {
  const line = "Pod starym mostem cicho płynie rzeka";
  assert.equal(caesuraOffset(line, 5), "Pod starym mostem".length);
  assert.equal(caesuraOffset(line, 4), null);
  assert.equal(caesuraOffset("Pod starym mostem", 5), null);
  assert.equal(caesuraOffset("wiatr niesie liście w ciemność", 5), "wiatr niesie liście".length);
  assert.equal(caesuraOffset("", 5), null);
  assert.equal(caesuraOffset(line, null), null);
});

const sample = (over) => buildText({ id: "x", text: "a", lineTargets: [null], alternates: [null], bpm: 90, metrum: 4, metroSoundType: "classic", ...over }, 5);

test("biblioteka: stary pojedynczy szkic staje się pierwszym tekstem", () => {
  const legacy = JSON.stringify({ text: "Idę nocą\nprzez miasto", lineTargets: [8, null], bpm: 120, savedAt: 7 });
  const { texts, broken } = parseLibrary(null, legacy);
  assert.equal(broken, false);
  assert.equal(texts.length, 1);
  assert.equal(texts[0].text, "Idę nocą\nprzez miasto");
  assert.deepEqual(texts[0].lineTargets, [8, null]);
  assert.equal(texts[0].bpm, 120);
  assert.equal(texts[0].mode, "lyrics");
  assert.deepEqual(parseLibrary(null, null).texts, []);
  assert.deepEqual(parseLibrary(null, '{"text":"  "}').texts, []);
  assert.deepEqual(parseLibrary('{"texts":[]}', legacy).texts, []);
});

test("biblioteka: round-trip, kolejność i podmiana", () => {
  assert.equal(LIBRARY_KEY, "syllabae.library.v1");
  const poem = sample({ id: "p", mode: "poem", title: "Rzeka", form: "sonnet", scheme: "shakespeare" });
  let texts = upsertText([sample({ id: "a" })], { ...poem, savedAt: 9 });
  texts = upsertText(texts, { ...sample({ id: "a", text: "nowy" }), savedAt: 20 });
  assert.deepEqual(texts.map((t) => t.id), ["a", "p"]);
  const back = parseLibrary(serializeLibrary(texts), null);
  assert.deepEqual(back, { texts, broken: false });
});

test("biblioteka: uszkodzony zapis jest zgłaszany, a zdrowe teksty przeżywają", () => {
  assert.equal(parseLibrary("{nie json", null).broken, true);
  assert.equal(parseLibrary("[]", null).broken, true);
  const mixed = JSON.stringify({ texts: [sample(), { id: "bez tekstu" }, null] });
  const out = parseLibrary(mixed, null);
  assert.deepEqual([out.texts.length, out.broken], [1, true]);
});

test("nazwa na liście: tytuł, potem pierwsza linia bez znacznika", () => {
  assert.equal(textLabel(sample({ title: " Rzeka " })), "Rzeka");
  assert.equal(textLabel(sample({ text: "\n[Zwrotka 1]\nIdę nocą" })), "Idę nocą");
  assert.equal(textLabel(sample({ text: "" })), "Bez tytułu");
});

const insertSection = (text, caret, name) => {
  const p = planSectionInsert(text, caret, name);
  return text.slice(0, p.start) + p.insert + "|" + text.slice(p.end);
};

test("wstawianie sekcji: pusta kartka, koniec linii, pusta linia, numeracja zwrotek", () => {
  assert.equal(insertSection("", 0, "Zwrotka"), "[Zwrotka 1]\n|");
  assert.equal(insertSection("abc", 1, "Refren"), "abc\n\n[Refren]\n|");
  assert.equal(insertSection("abc\n", 4, "Refren"), "abc\n\n[Refren]\n|");
  assert.equal(insertSection("abc\n\n", 5, "Bridge"), "abc\n\n[Bridge]\n|");
  assert.equal(insertSection("[Zwrotka 1]\na\n\n", 15, "Zwrotka"), "[Zwrotka 1]\na\n\n[Zwrotka 2]\n|");
  assert.equal(insertSection("a\nb", 0, "Refren"), "a\n\n[Refren]\n|\nb");
  assert.equal(isSectionLine("[Zwrotka 2]"), true);
});
