(function (root) {
  const VOWELS = ["a", "ą", "e", "ę", "i", "o", "u", "y"];

  function expandNasals(w) {
    let out = "";
    for (let i = 0; i < w.length; i++) {
      const ch = w[i];
      if (ch !== "ą" && ch !== "ę") {
        out += ch;
        continue;
      }
      const rest = w.slice(i + 1);
      const n0 = rest[0] || "";
      const n2 = rest.slice(0, 2);
      const n3 = rest.slice(0, 3);
      const isA = ch === "ą";
      let repl;
      if (rest.length === 0) repl = isA ? "o~" : "e";
      else if (n0 === "ł" || (!isA && n0 === "l")) repl = isA ? "o" : "e";
      else if (n0 === "p" || n0 === "b") repl = isA ? "om" : "em";
      else if (
        n0 === "t" || n0 === "d" || n0 === "c" ||
        n2 === "dz" || n2 === "cz"
      ) repl = isA ? "on" : "en";
      else if (
        n0 === "ć" || n2 === "ci" || n2 === "dź" || n3 === "dzi"
      ) repl = isA ? "oń" : "eń";
      else if (n0 === "k" || n0 === "g") repl = isA ? "oŋ" : "eŋ";
      else if ("szżśźfwh".includes(n0) || n2 === "sz") repl = isA ? "o~" : "e~";
      else repl = isA ? "o~" : "e~";
      out += repl;
    }
    return out;
  }

  function finalDevoice(w) {
    if (w.endsWith("dz")) return w.slice(0, -2) + "c";
    if (w.endsWith("dź")) return w.slice(0, -2) + "ć";
    if (w.endsWith("dż")) return w.slice(0, -2) + "cz";
    if (w.endsWith("b")) return w.slice(0, -1) + "p";
    if (w.endsWith("d")) return w.slice(0, -1) + "t";
    if (w.endsWith("g")) return w.slice(0, -1) + "k";
    if (w.endsWith("w")) return w.slice(0, -1) + "f";
    if (w.endsWith("z")) return w.slice(0, -1) + "s";
    if (w.endsWith("ź")) return w.slice(0, -1) + "ś";
    if (w.endsWith("ż")) return w.slice(0, -1) + "sz";
    return w;
  }

  function toPhonetic(word) {
    let w = String(word).toLowerCase();
    w = w.replace(/ch/g, "h");
    w = w.replace(/rz/g, "ż");
    w = w.replace(/ó/g, "u");
    w = w.replace(/x/g, "ks");
    w = expandNasals(w);
    w = finalDevoice(w);
    return w;
  }

  function getRhymeProfile(rawWord) {
    const phonetic = toPhonetic(rawWord);
    const syllableIndices = [];
    for (let i = 0; i < phonetic.length; i++) {
      const char = phonetic[i];
      if (!VOWELS.includes(char)) continue;
      if (char === "i" && i + 1 < phonetic.length && VOWELS.includes(phonetic[i + 1])) continue;
      syllableIndices.push(i);
    }
    let stressIndex = 0;
    if (syllableIndices.length === 0) stressIndex = 0;
    else if (syllableIndices.length === 1) stressIndex = syllableIndices[0];
    else stressIndex = syllableIndices[syllableIndices.length - 2];
    const deep = phonetic.slice(stressIndex);
    let loose = "";
    for (let i = stressIndex; i < phonetic.length; i++) {
      if (VOWELS.includes(phonetic[i])) loose += phonetic[i];
    }
    const last = phonetic[phonetic.length - 1];
    loose += VOWELS.includes(last) ? "_V" : "_C";
    return { deep, loose };
  }

  const api = { toPhonetic, getRhymeProfile, VOWELS };
  if (typeof self !== "undefined") Object.assign(self, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this);
