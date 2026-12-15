(function (root) {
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

  const api = {
    countSyllablesInWord,
    countSyllablesInLine,
    filterRhymeGroupsBySyllables,
  };
  if (typeof self !== "undefined") Object.assign(self, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this);
