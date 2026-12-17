const { test } = require("node:test");
const assert = require("node:assert/strict");
const { toPhonetic, getRhymeProfile, mapPosToCategory, suffixFamily } = require("../rhyme-core.js");

test("ó ch rz x i wygłos", () => {
  assert.equal(toPhonetic("lód"), "lut");
  assert.equal(toPhonetic("kod"), "kot");
  assert.equal(toPhonetic("chleb"), "hlep");
  assert.equal(toPhonetic("góra"), "gura");
  assert.equal(toPhonetic("rzeka"), "żeka");
  assert.equal(toPhonetic("extra"), "ekstra");
});

test("ą/ę: kontekstowa realizacja, jedno jądro", () => {
  assert.equal(toPhonetic("kąt"), "kont");
  assert.equal(toPhonetic("ząb"), "zomp");
  assert.equal(toPhonetic("idę"), "ide");
  assert.equal(toPhonetic("idą"), "ido~");
  assert.equal(toPhonetic("wzięli"), "wzieli");
  assert.equal(toPhonetic("zaczął"), "zaczoł");
  assert.equal(toPhonetic("wąż"), "wo~sz");
  assert.equal(toPhonetic("będzie"), "beńdzie");
  assert.equal(toPhonetic("chęci"), "heńci");
  assert.equal(toPhonetic("sądzi"), "sońdzi");
  assert.equal(toPhonetic("pędź"), "peńć");
  assert.equal(toPhonetic("pięć"), "pieńć");
  assert.equal(toPhonetic("kręć"), "kreńć");
  assert.equal(getRhymeProfile("kąt").deep, getRhymeProfile("front").deep); // ont
  assert.equal(getRhymeProfile("idę").deep.includes("ę"), false);
  assert.equal(getRhymeProfile("idą").deep.includes("ą"), false);
  assert.notEqual(getRhymeProfile("idę").deep, getRhymeProfile("idą").deep);
});

test("wewnętrzne ubezdźwięcznienie: ławka = trawka", () => {
  assert.match(toPhonetic("ławka"), /afka$/);
  assert.match(toPhonetic("prośba"), /proźba$/);
  assert.equal(getRhymeProfile("ławka").deep, getRhymeProfile("trawka").deep);
});

test("progresywne rz po bezdźwięcznej: pszemoc, nie bżut", () => {
  assert.equal(toPhonetic("przód"), "pszut");
  assert.equal(toPhonetic("trzeba"), "tszeba");
  assert.equal(toPhonetic("krzak"), "kszak");
  assert.equal(toPhonetic("chrzest"), "hszest");
  assert.equal(toPhonetic("patrz"), "patsz");
  assert.equal(toPhonetic("wiatrze"), "wiatsze");
  assert.equal(toPhonetic("rzeka"), "żeka");
});

test("użytkowy paroksyton: -ika/-yka i -liśmy jak żeńskie", () => {
  assert.equal(getRhymeProfile("matematyka").deep, getRhymeProfile("muzyka").deep);
  assert.equal(getRhymeProfile("polityce").deep.endsWith("yce"), true);
  assert.equal(getRhymeProfile("byliśmy").deep, getRhymeProfile("robiliśmy").deep);
});

test("NKJP flexemes", () => {
  assert.equal(mapPosToCategory("ger:sg:nom:n:perf:aff"), "rzeczownik");
  assert.equal(mapPosToCategory("pact:sg:nom:m1:imperf:aff"), "przymiotnik");
  assert.equal(mapPosToCategory("ppas:sg:nom:n:perf"), "przymiotnik");
  assert.equal(mapPosToCategory("praet:sg:m1:perf"), "czasownik");
  assert.equal(mapPosToCategory("cond:sg:m1:imperf"), "czasownik");
  assert.equal(mapPosToCategory("fin:sg:ter:imperf"), "czasownik");
  assert.equal(mapPosToCategory("verb"), "czasownik");
  assert.equal(mapPosToCategory("numcol"), "liczebnik");
  assert.equal(mapPosToCategory("tsym"), "inne");
});

test("suffix families", () => {
  assert.equal(suffixFamily("kochanie"), "anie");
  assert.equal(suffixFamily("śpiewanie"), "anie");
  assert.equal(suffixFamily("kochali"), "ali");
  assert.equal(suffixFamily("miłego"), "ego");
  assert.equal(suffixFamily("miłość"), "osc");
  assert.equal(suffixFamily("woda"), null);
});

test("suffix families: czas przeszły, przypadki, -ość, -ować", () => {
  assert.equal(suffixFamily("robiłem"), suffixFamily("mówiłem"));
  assert.equal(suffixFamily("robiłem"), "praet");
  assert.equal(suffixFamily("byłaś"), "praet");
  assert.equal(suffixFamily("kochaliśmy"), "praet");
  assert.equal(suffixFamily("miłości"), "osc");
  assert.equal(suffixFamily("radością"), "osc");
  assert.equal(suffixFamily("pracować"), "owac");
  assert.equal(suffixFamily("kupujesz"), "owac");
  assert.equal(suffixFamily("kupuje"), "owac");
  assert.equal(suffixFamily("domami"), "przyp");
  assert.equal(suffixFamily("ludziach"), "przyp");
  assert.equal(suffixFamily("ludziom"), "przyp");
  assert.equal(suffixFamily("strach"), null);
  assert.equal(suffixFamily("dom"), null);
});

test("przyp: rzeczowniki na -om (atom, ogrom) nie są rodziną gramatyczną", () => {
  assert.equal(suffixFamily("atom"), null);
  assert.equal(suffixFamily("ogrom"), null);
  assert.notEqual(suffixFamily("atom"), suffixFamily("ogrom") || "x");
  assert.equal(suffixFamily("ludziom"), "przyp");
});

test("gramatyczne rymy mają wspólny klucz deep i rodzinę", () => {
  const a = "robiłem", b = "mówiłem";
  assert.equal(getRhymeProfile(a).deep, getRhymeProfile(b).deep);
  assert.equal(suffixFamily(a), suffixFamily(b));
});

const { vowelContour } = require("../rhyme-core.js");

test("vowelContour: ostatnie samogłoski ponad granicą słów", () => {
  const phrase = vowelContour(["po", "co", "mi"]);
  assert.equal(phrase.vowels, "ooi");
  assert.equal(phrase.last, "i");
  const word = vowelContour(["sokoli"]);
  assert.equal(word.vowels, "ooi");
  assert.equal(word.last, "i");
  assert.equal(vowelContour(["miasto"]).vowels, "ao");
  assert.equal(vowelContour(["kot"]).vowels, "o");
  assert.equal(vowelContour([]), null);
  assert.equal(vowelContour(["pstr"]), null);
});
