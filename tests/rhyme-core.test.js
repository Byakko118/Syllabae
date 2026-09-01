const { test } = require("node:test");
const assert = require("node:assert/strict");
const { toPhonetic, getRhymeProfile } = require("../rhyme-core.js");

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

test("użytkowy paroksyton: -ika/-yka i -liśmy jak żeńskie", () => {
  assert.equal(getRhymeProfile("matematyka").deep, getRhymeProfile("muzyka").deep);
  assert.equal(getRhymeProfile("polityce").deep.endsWith("yce"), true);
  assert.equal(getRhymeProfile("byliśmy").deep, getRhymeProfile("robiliśmy").deep);
});
