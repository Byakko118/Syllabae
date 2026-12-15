(function (root) {
  const rhymeCore =
    typeof module !== "undefined" && module.exports ? require("./rhyme-core.js") : root;

  function countSyllablesInWord(rawWord) {
    const word = String(rawWord).toLowerCase().replace(/[^a-zqcąęćłńóśźż]/g, "");
    if (!word) return 0;
    const vowels = word.match(/[aąeęioóuy]/g);
    if (!vowels) return 0;
    let score = vowels.length;
    const iMatches = word.match(/i[aąeęioóuy]/g);
    if (iMatches) score -= iMatches.length;
    const auEuMatches = word.match(/[ae]u/g);
    if (auEuMatches) {
      score -= auEuMatches.length;
      if (word.startsWith("nau") || word.startsWith("zau")) score += 1;
    }
    return Math.max(score, 1);
  }

  function countSyllablesInLine(line) {
    if (!line || line.trim() === "") return 0;
    return line
      .trim()
      .split(/\s+/)
      .reduce((total, word) => total + countSyllablesInWord(word), 0);
  }

  function filterRhymeGroupsBySyllables(groups, n) {
    if (!groups) return {};
    if (!n) return groups;
    const out = {};
    for (const [cat, words] of Object.entries(groups)) {
      const kept = words.filter((w) => countSyllablesInWord(w) === n);
      if (kept.length) out[cat] = kept;
    }
    return out;
  }

  function lastWord(line) {
    if (!line) return null;
    const tokens = line.trim().split(/\s+/);
    for (let i = tokens.length - 1; i >= 0; i--) {
      const cleaned = tokens[i].toLowerCase().replace(/[^a-zqcąęćłńóśźż]/g, "");
      if (cleaned) return cleaned;
    }
    return null;
  }

  function letterName(n) {
    const base = String.fromCharCode(65 + (n % 26));
    return n < 26 ? base : base + (Math.floor(n / 26) + 1);
  }

  function assignLetters(keys) {
    const seen = new Map();
    return keys.map((key) => {
      if (key === null || key === undefined) return null;
      if (!seen.has(key)) seen.set(key, letterName(seen.size));
      return seen.get(key);
    });
  }

  function deepKey(line) {
    const w = lastWord(line);
    return w ? rhymeCore.getRhymeProfile(w).deep : null;
  }

  function computeSchemeLetters(lines) {
    return assignLetters(lines.map(deepKey));
  }

  const api = {
    lastWord,
    assignLetters,
    computeSchemeLetters,
    countSyllablesInWord,
    countSyllablesInLine,
    filterRhymeGroupsBySyllables,
  };
  if (typeof self !== "undefined") Object.assign(self, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this);
