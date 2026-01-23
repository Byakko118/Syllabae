let dictData = []; 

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
    findRhymes(payload.word);
  }
};


function toPhonetic(word) {
  let w = word.toLowerCase();

  w = w.replace(/ch/g, 'h');
  w = w.replace(/rz/g, 'ż');
  w = w.replace(/ó/g, 'u');

  if (w.endsWith('dz')) w = w.slice(0, -2) + 'c';
  else if (w.endsWith('dź')) w = w.slice(0, -2) + 'ć';
  else if (w.endsWith('dż')) w = w.slice(0, -2) + 'cz';
  else if (w.endsWith('b')) w = w.slice(0, -1) + 'p';
  else if (w.endsWith('d')) w = w.slice(0, -1) + 't';
  else if (w.endsWith('g')) w = w.slice(0, -1) + 'k';
  else if (w.endsWith('w')) w = w.slice(0, -1) + 'f';
  else if (w.endsWith('z')) w = w.slice(0, -1) + 's';
  else if (w.endsWith('ź')) w = w.slice(0, -1) + 'ś';
  else if (w.endsWith('ż')) w = w.slice(0, -1) + 'sz';

  return w;
}

function getRhymeProfile(word) {
  const phonetic = toPhonetic(word);
  const vowels = ['a', 'ą', 'e', 'ę', 'i', 'o', 'u', 'y'];
  
  let syllableIndices = [];

  
  for (let i = 0; i < phonetic.length; i++) {
    const char = phonetic[i];
    if (vowels.includes(char)) {
      
      if (char === 'i' && i + 1 < phonetic.length && vowels.includes(phonetic[i + 1])) {
        continue;
      }
      syllableIndices.push(i);
    }
  }

  if (syllableIndices.length === 0) {
    
    const last = phonetic[phonetic.length - 1];
    const suffix = vowels.includes(last) ? "_V" : "_C";
    return { deep: phonetic, loose: phonetic + suffix };
  }

  
  let stressIndex = 0;
  if (syllableIndices.length === 1) {
    stressIndex = syllableIndices[0]; 
  } else {
    stressIndex = syllableIndices[syllableIndices.length - 2]; 
  }
  
  const deepKey = phonetic.slice(stressIndex);
  
  let looseKey = "";
  for (let i = stressIndex; i < phonetic.length; i++) {
    if (vowels.includes(phonetic[i])) {
      looseKey += phonetic[i];
    }
  }
  
  const lastChar = phonetic[phonetic.length - 1];
  if (vowels.includes(lastChar)) {
    looseKey += "_V"; 
  } else {
    looseKey += "_C"; 
  }

  return { deep: deepKey, loose: looseKey };
}

function processData(words, posTags) {
  dictData = [];
  const seen = new Set();

  for (let i = 0; i < words.length; i++) {
    
    const rawWord = words[i];
    
    const word = rawWord.trim().toLowerCase().replace(/[^a-zqcąęćłńóśźż]/g, "");
    
    if (!word || word.length < 2 || seen.has(word)) continue;
    
    seen.add(word);
    
    const profile = getRhymeProfile(word);
    const cat = mapPosToCategory(posTags[i]);

    dictData.push({
      word: word,
      cat: cat,
      deepKey: profile.deep,
      looseKey: profile.loose
    });
  }
}

function mapPosToCategory(rawTag) {
  if (!rawTag) return "inne";
  const tag = rawTag.split(':')[0].toLowerCase();

  switch (tag) {
    case "subst": case "depr": return "rzeczownik";
    case "adj": case "adja": case "adjp": return "przymiotnik";
    case "verb": case "pred": case "fin": case "praet": case "impt": case "inf": return "czasownik";
    case "adv": return "przysłówek";
    case "pron": case "ppron12": case "ppron3": case "siebie": return "zaimek";
    case "num": return "liczebnik";
    default: return "inne";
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

function findRhymes(rawTarget) {
  const target = rawTarget.toLowerCase().trim().replace(/[^a-zqcąęćłńóśźż]/g, "");
  
  if (!target) {
    self.postMessage({ type: "RESULTS", results: null });
    return;
  }

  
  const targetProfile = getRhymeProfile(target);
  
  
  const matches = {
    "rzeczownik":   { deep: [], loose: [] },
    "czasownik":    { deep: [], loose: [] },
    "przymiotnik":  { deep: [], loose: [] },
    "przysłówek":   { deep: [], loose: [] },
    "zaimek":       { deep: [], loose: [] },
    "liczebnik":    { deep: [], loose: [] },
    "inne":         { deep: [], loose: [] }
  };

  const LIMIT_PER_CAT = 30; 

  
  for (let i = 0; i < dictData.length; i++) {
    const entry = dictData[i];
    
    
    if (entry.word === target) continue;

    const bucket = matches[entry.cat];
    if (!bucket) continue; 

    
    if (bucket.deep.length >= LIMIT_PER_CAT && bucket.loose.length >= LIMIT_PER_CAT) continue;

    
    if (entry.deepKey === targetProfile.deep) {
      if (bucket.deep.length < LIMIT_PER_CAT) {
        bucket.deep.push(entry.word);
      }
    }
    
    else if (entry.looseKey === targetProfile.loose) {
      if (bucket.loose.length < LIMIT_PER_CAT) {
        bucket.loose.push(entry.word);
      }
    }
  }

  
  const deepResults = {};
  const looseResults = {};

  for (const [cat, bucket] of Object.entries(matches)) {
    if (bucket.deep.length > 0) deepResults[cat] = bucket.deep;
    if (bucket.loose.length > 0) looseResults[cat] = bucket.loose;
  }

  self.postMessage({ 
    type: "RESULTS", 
    results: { 
      deep: deepResults, 
      loose: looseResults 
    } 
  });
}