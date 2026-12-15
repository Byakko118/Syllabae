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
        n0 === "ć" || n2 === "ci" || n2 === "dź" || n3 === "dzi"
      ) repl = isA ? "oń" : "eń";
      else if (
        n0 === "t" || n0 === "d" || n0 === "c" ||
        n2 === "dz" || n2 === "cz"
      ) repl = isA ? "on" : "en";
      else if (n0 === "k" || n0 === "g") repl = isA ? "oŋ" : "eŋ";
      else if ("szżśźfwh".includes(n0) || n2 === "sz") repl = isA ? "o~" : "e~";
      else repl = isA ? "o~" : "e~";
      out += repl;
    }
    return out;
  }

  const DIGRAPHS = ["dż", "dź", "dz", "sz", "cz"];
  const VOICE = {
    b: "p", d: "t", g: "k", w: "f", z: "s", ź: "ś", ż: "sz",
    dz: "c", dź: "ć", dż: "cz",
    p: "b", t: "d", k: "g", f: "w", s: "z", ś: "ź", sz: "ż",
    c: "dz", ć: "dź", cz: "dż"
  };
  const VOICED = new Set(["b", "d", "g", "w", "z", "ź", "ż", "dz", "dź", "dż"]);
  const VOICELESS = new Set(["p", "t", "k", "f", "s", "ś", "sz", "c", "ć", "cz"]);

  function tokenize(w) {
    const toks = [];
    for (let i = 0; i < w.length; ) {
      const d = DIGRAPHS.find((g) => w.startsWith(g, i));
      if (d) { toks.push(d); i += d.length; }
      else { toks.push(w[i]); i += 1; }
    }
    return toks;
  }

  function isObstruent(t) { return VOICED.has(t) || VOICELESS.has(t); }

  function forceVoicing(tok, voiced) {
    if (voiced) return VOICED.has(tok) ? tok : (VOICE[tok] || tok);
    return VOICELESS.has(tok) ? tok : (VOICE[tok] || tok);
  }

  function isVoicelessTrigger(t) {
    return VOICELESS.has(t) || t === "h";
  }

  function assimilate(w) {
    const t = tokenize(w);
    for (let i = 0; i < t.length - 1; i++) {
      if (!isVoicelessTrigger(t[i])) continue;
      if (t[i + 1] === "ż") t[i + 1] = "sz";
    }
    for (let i = t.length - 2; i >= 0; i--) {
      if (!isObstruent(t[i]) || !isObstruent(t[i + 1])) continue;
      t[i] = forceVoicing(t[i], VOICED.has(t[i + 1]));
    }
    return t.join("");
  }

  function finalDevoice(w) {
    const t = tokenize(w);
    if (!t.length) return w;
    const last = t[t.length - 1];
    if (isObstruent(last)) t[t.length - 1] = forceVoicing(last, false);
    return t.join("");
  }

  function toPhonetic(word) {
    let w = String(word).toLowerCase();
    w = w.replace(/ch/g, "h");
    w = w.replace(/rz/g, "ż");
    w = w.replace(/ó/g, "u");
    w = w.replace(/x/g, "ks");
    w = expandNasals(w);
    w = assimilate(w);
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

  function vowelContour(words, n = 3) {
    const phonetic = toPhonetic(words.join(""));
    const vowels = [];
    for (let i = 0; i < phonetic.length; i++) {
      const char = phonetic[i];
      if (!VOWELS.includes(char)) continue;
      if (char === "i" && i + 1 < phonetic.length && VOWELS.includes(phonetic[i + 1])) continue;
      vowels.push(char);
    }
    if (vowels.length === 0) return null;
    return {
      vowels: vowels.slice(-n).join(""),
      count: vowels.length,
      last: phonetic[phonetic.length - 1],
    };
  }

  function mapPosToCategory(rawTag) {
    if (!rawTag) return "inne";
    const tag = rawTag.split(":")[0].toLowerCase();
    switch (tag) {
      case "subst":
      case "depr":
      case "ger":
        return "rzeczownik";
      case "adj":
      case "adja":
      case "adjp":
      case "adjc":
      case "pact":
      case "ppas":
      case "pacta":
        return "przymiotnik";
      case "verb":
      case "pred":
      case "fin":
      case "praet":
      case "impt":
      case "inf":
      case "imps":
      case "bedzie":
      case "aglt":
      case "winien":
      case "cond":
      case "pcon":
      case "pant":
        return "czasownik";
      case "adv":
        return "przysłówek";
      case "pron":
      case "ppron12":
      case "ppron3":
      case "siebie":
        return "zaimek";
      case "num":
      case "numcol":
        return "liczebnik";
      default:
        return "inne";
    }
  }

  function suffixFamily(word) {
    const w = word.toLowerCase();
    if (/(anie|eniu|ania|aniem|enie|eniu)$/.test(w)) return "anie";
    if (/(ali|ały|eli|ely)$/.test(w)) return "ali";
    if (/(ego|emu|ych|ymi)$/.test(w)) return "ego";
    if (/(ość|ości|ością|ościach|ościami|ościom)$/.test(w)) return "osc";
    if (/(łem|łam|łeś|łaś|liśmy|łyśmy)$/.test(w)) return "praet";
    if (/(ować|ujesz|uje|ujemy)$/.test(w)) return "owac";
    // -ach/-ami są jednoznacznie przypadkowe; -om tylko po miękkiej spółgłosce (-iom, -jom),
    // żeby nie łapać rzeczowników typu atom, ogrom.
    if (/[aąeęioóuy].+(ach|ami)$/.test(w)) return "przyp";
    if (/[aąeęioóuy].*(i|j)om$/.test(w)) return "przyp";
    return null;
  }

  const api = { toPhonetic, getRhymeProfile, vowelContour, mapPosToCategory, suffixFamily, VOWELS };
  if (typeof self !== "undefined") Object.assign(self, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this);
