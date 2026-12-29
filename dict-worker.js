let dictData = [];

importScripts("rhyme-core.js", "lyric-core.js");

const deepIndex = new Map();
const looseIndex = new Map();
const wordIndex = new Map();

function indexPush(map, key, i) {
  let arr = map.get(key);
  if (!arr) {
    arr = [];
    map.set(key, arr);
  }
  arr.push(i);
}

const DEMO_WORDS = [
  "miasto", "ciasto", "hasło", "masło", "jasno", "ciasno", "własno",
  "droga", "trwoga", "błoga", "noga", "podłoga", "załoga",
  "serce", "wielce", "szelce", "kielce", "ręce", "męce",
  "życie", "bycie", "mycie", "picie", "bicie", "wycie", "szycie",
  "świat", "kwiat", "brat", "bat", "kat", "chwat", "gnat",
  "niebo", "trzebo", "glebo", "drzewo", "lewo", "prawo",
  "czas", "las", "pas", "kwas", "bas", "hałas", "taras",
  "rap", "klap", "człap", "trap", "map", "czap",
  "rytm", "byt", "zbyt", "szczyt", "płyt", "mit", "kit",
  "słowo", "nowo", "zdrowo", "kolorowo", "odlotowo",
  "chleb", "sklep", "lep", "step",
  "kod", "kot", "lot", "płot",
  "lód", "cud", "brud", "trud",
  "twarz", "gospodarz", "kałamarz"
];
const DEMO_POS = DEMO_WORDS.map(() => "subst");

processData(DEMO_WORDS, DEMO_POS);

self.onmessage = async (e) => {
  const { type, payload } = e.data;

  if (type === "LOAD") {
    await loadDictionary(payload.url);
  } else if (type === "FIND") {
    findRhymes(payload.word, payload.syllables, payload.tag);
  }
};

function processData(words, posTags) {
  dictData = [];
  deepIndex.clear();
  looseIndex.clear();
  wordIndex.clear();
  const seen = new Set();
  for (let i = 0; i < words.length; i++) {
    const word = words[i].trim().toLowerCase().replace(/[^a-zqcąęćłńóśźż]/g, "");
    if (!word || word.length < 2 || seen.has(word)) continue;
    seen.add(word);
    const profile = getRhymeProfile(word);
    const cat = mapPosToCategory(posTags[i]);
    const idx = dictData.length;
    dictData.push({
      word,
      cat,
      deepKey: profile.deep,
      looseKey: profile.loose,
      family: suffixFamily(word)
    });
    wordIndex.set(word, idx);
    indexPush(deepIndex, profile.deep, idx);
    indexPush(looseIndex, profile.loose, idx);
  }
}

function detectSeparator(line) {
  if (line.includes('\t')) return '\t';
  if (line.includes(',')) return ',';
  return /\s+/;
}

async function loadDictionary(url) {
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("Brak pliku słownika");

    const text = await resp.text();
    const lines = text.split(/\r?\n/);

    console.log(`Worker: Parsowanie pliku (${lines.length} linii)...`);

    let separator = /\s+/;
    for (let i = 0; i < Math.min(lines.length, 10); i++) {
        if (lines[i].trim() && !lines[i].toLowerCase().startsWith("spelling")) {
            separator = detectSeparator(lines[i]);
            break;
        }
    }

    const newWords = [];
    const newPos = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) continue;
      if (i === 0 && line.toLowerCase().startsWith("spelling")) continue;

      const parts = line.split(separator);
      if (parts.length >= 2) {
        newWords.push(parts[0]);
        newPos.push(parts[1]);
      }
    }

    processData(newWords, newPos);

    console.log(`Worker: Przetworzono ${dictData.length} słów.`);

    self.postMessage({
      type: "READY",
      count: dictData.length
    });

  } catch (error) {
    console.warn("Worker: Błąd ładowania pliku. Używam demo.", error);
    processData(DEMO_WORDS, DEMO_POS);
    self.postMessage({ type: "READY", count: dictData.length });
  }
}

function pushCapped(bucket, key, word, limit) {
  if (!bucket[key]) bucket[key] = [];
  if (bucket[key].length < limit) bucket[key].push(word);
}

// tag wraca razem z wynikami, żeby było wiadomo, które zapytanie to odpowiedź
function findRhymes(rawTarget, syllables, tag) {
  const target = rawTarget.toLowerCase().trim().replace(/[^a-zqcąęćłńóśźż]/g, "");
  if (!target) {
    self.postMessage({ type: "RESULTS", tag, results: null });
    return;
  }
  const targetProfile = getRhymeProfile(target);
  let targetCat = null;
  if (wordIndex.has(target)) targetCat = dictData[wordIndex.get(target)].cat;
  const targetFam = suffixFamily(target);

  const deepResults = { "⭐ Rymy Szlachetne": [], "rym gramatyczny": [] };
  const looseResults = {};
  const LIMIT_PER_CAT = 40;
  const NOBLE_LIMIT = 60;
  const GRAM_LIMIT = 20;

  const deepIds = deepIndex.get(targetProfile.deep) || [];
  for (let k = 0; k < deepIds.length; k++) {
    const entry = dictData[deepIds[k]];
    if (entry.word === target) continue;
    if (syllables && countSyllablesInWord(entry.word) !== syllables) continue;
    const isNoble =
      targetCat &&
      entry.cat !== "inne" &&
      targetCat !== "inne" &&
      entry.cat !== targetCat;
    if (isNoble) {
      pushCapped(deepResults, "⭐ Rymy Szlachetne", entry.word, NOBLE_LIMIT);
      continue;
    }
    const gram = entry.family && entry.family === targetFam;
    if (gram) {
      pushCapped(deepResults, "rym gramatyczny", entry.word, GRAM_LIMIT);
    } else {
      pushCapped(deepResults, entry.cat, entry.word, LIMIT_PER_CAT);
    }
  }

  const looseIds = looseIndex.get(targetProfile.loose) || [];
  for (let k = 0; k < looseIds.length; k++) {
    const entry = dictData[looseIds[k]];
    if (entry.word === target) continue;
    if (entry.deepKey === targetProfile.deep) continue;
    if (syllables && countSyllablesInWord(entry.word) !== syllables) continue;
    pushCapped(looseResults, entry.cat, entry.word, LIMIT_PER_CAT);
  }

  if (deepResults["⭐ Rymy Szlachetne"].length === 0) delete deepResults["⭐ Rymy Szlachetne"];
  if (deepResults["rym gramatyczny"].length === 0) delete deepResults["rym gramatyczny"];

  self.postMessage({ type: "RESULTS", tag, results: { deep: deepResults, loose: looseResults } });
}
