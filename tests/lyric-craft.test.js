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
