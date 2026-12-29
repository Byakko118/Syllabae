(function (root) {
  const rhymeCore =
    typeof module !== "undefined" && module.exports ? require("./rhyme-core.js") : root;

  // "au"/"eu" to zwykle jedna sylaba (auto, dinozaur), ale na granicy przedrostka
  // i w końcówkach -eum/-eusz samogłoski czyta się osobno (nie-ufny, muze-um, Tade-usz).
  const HIATUS_RE = /^(?:nie)?(?:nau(?!t)|zau)|nau(?=k|cz)|pozau|^nieu|przeu|kreu(?=j)|eusz|eum$/g;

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
      score += (word.match(HIATUS_RE) || []).length;
    }
    return Math.max(score, 1);
  }

  const SECTION_RE =
    /^\s*\[(Zwrotka|Refren|Bridge|Mostek|Pre-?chorus|Przedrefren|Outro|Intro|Hook|Verse|Chorus).*\]\s*$/i;

  function isSectionLine(line) {
    return SECTION_RE.test(line || "");
  }

  function countSyllablesInLine(line) {
    if (!line || line.trim() === "" || isSectionLine(line)) return 0;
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

  function lastWords(line, n) {
    if (!line) return [];
    const words = line
      .trim()
      .split(/\s+/)
      .map((t) => t.toLowerCase().replace(/[^a-zqcąęćłńóśźż]/g, ""))
      .filter(Boolean);
    return words.slice(-n);
  }

  function lineKeys(line) {
    const w = lastWord(line);
    if (!w) return { word: null, deep: null, family: null, contour: null, monoLast: false };
    let contour = null;
    for (let n = 1; n <= 3 && !contour; n++) {
      const c = rhymeCore.vowelContour(lastWords(line, n));
      if (c && c.count >= 3) contour = c;
    }
    const lastContour = rhymeCore.vowelContour([w]);
    return {
      word: w,
      deep: rhymeCore.getRhymeProfile(w).deep,
      family: rhymeCore.suffixFamily(w),
      contour: contour ? contour.vowels + "|" + contour.last : null,
      monoLast: !!lastContour && lastContour.count === 1,
    };
  }

  function analyzeSegment(lines, offset) {
    const keys = lines.map(lineKeys);
    const letters = assignLetters(keys.map((k) => k.deep));
    return keys.map((k, i) => {
      let gram = false;
      const rhymed = k.deep !== null && keys.some((o, j) => j !== i && o.deep === k.deep);
      if (k.family) {
        for (let j = 0; j < keys.length; j++) {
          if (j !== i && keys[j].deep === k.deep && keys[j].family === k.family) {
            gram = true;
            break;
          }
        }
      }
      const multiWith = [];
      if (k.contour) {
        keys.forEach((o, j) => {
          if (j === i || o.contour !== k.contour || o.deep === k.deep) return;
          if (k.monoLast || o.monoLast) multiWith.push(j + offset);
        });
      }
      return {
        letter: letters[i],
        gram,
        rhymed,
        section: false,
        multi: multiWith.length > 0,
        multiWith,
      };
    });
  }

  function analyzeScheme(lines) {
    const out = [];
    let segment = [];
    const flush = () => {
      out.push(...analyzeSegment(segment, out.length));
      segment = [];
    };
    for (const line of lines) {
      if (isSectionLine(line)) {
        flush();
        out.push({ letter: null, gram: false, rhymed: false, section: true, multi: false, multiWith: [] });
      } else {
        segment.push(line);
      }
    }
    flush();
    return out;
  }

  // Litery tylko dla linii, które się z czymś rymują, po kolei od A w każdej sekcji.
  function rhymeLetters(info) {
    let seen = new Map();
    return info.map((o) => {
      if (o.section) seen = new Map();
      if (o.section || !o.rhymed) return "";
      if (!seen.has(o.letter)) seen.set(o.letter, letterName(seen.size));
      return seen.get(o.letter);
    });
  }

  const RHYME_LOOKBACK = 4;

  // Słowa z końców wcześniejszych linii tej strofy, które nie mają jeszcze pary, najbliższe najpierw.
  // Bieżąca linia nie liczy się jako para, więc lista nie skacze, gdy ją piszesz.
  // started: czy w strofie jest już jakaś linia przed bieżącą.
  function rhymeCandidates(lines, index) {
    const isBreak = (i) => lines[i].trim() === "" || isSectionLine(lines[i]);
    if (index >= lines.length || isSectionLine(lines[index])) return { words: [], started: false };
    let start = index;
    while (start > 0 && !isBreak(start - 1)) start--;
    let end = index + 1;
    while (end < lines.length && !isBreak(end)) end++;

    const block = [];
    for (let i = start; i < end; i++) {
      const word = i === index ? null : lastWord(lines[i]);
      if (word) block.push({ i, word, ...rhymeCore.getRhymeProfile(word) });
    }
    // Jedna wspólna samogłoska to za mało na asonans: "czas" i "kwiat" to nie para.
    const isLoose = (a, b) => a.loose === b.loose && a.loose.indexOf("_") > 1;
    const words = [];
    for (const line of block.filter((o) => o.i < index).slice(-RHYME_LOOKBACK).reverse()) {
      const paired = block.some((o) => o !== line && (o.deep === line.deep || isLoose(o, line)));
      if (!paired) words.push(line.word);
    }
    return { words, started: block.some((o) => o.i < index) };
  }

  // Obelg wobec grup ludzi nie podsuwamy sami z siebie. Wyszukiwarka nadal zna cały słownik.
  const NOT_SUGGESTED_RE = /^(pedera[sś]|peda[lł]([^ei]|$)|pedale$|peda[lł]e[mk]|ciot(a|y|o|ą|ę|om|ami|ach)$|cwel|czarnuch|asfaltuch|żydek|żydk|żydzisk|brudas|kacap|szwab|ciapat|downi?(em|ie|y|ów|a)?$|lesb[aiy]$)/;

  // Z grup wyszukiwarki krótka lista: najpierw szlachetne, gramatyczne na końcu, bez słów już użytych.
  function pickRhymes(groups, used, limit) {
    const rank = (name) => (name.startsWith("⭐") ? 0 : name === "rym gramatyczny" ? 2 : 1);
    const names = Object.keys(groups || {}).sort((a, b) => rank(a) - rank(b));
    const out = new Set();
    for (const name of names) {
      for (const word of groups[name]) if (!used.has(word) && !NOT_SUGGESTED_RE.test(word)) out.add(word);
    }
    return [...out].slice(0, limit);
  }

  function computeSchemeLetters(lines) {
    return analyzeScheme(lines).map((o) => o.letter);
  }

  const ZONE_TOLERANCE = 2;
  const MATCH_MODES = ["zone", "exact"];
  const NEIGHBOR_JUMP_THRESHOLD = 5;

  function isMismatch(count, target, mode = "zone", tolerance = ZONE_TOLERANCE) {
    if (target === null || target === undefined) return false;
    if (mode === "exact") return count !== target;
    return Math.abs(count - target) > tolerance;
  }

  function isInZone(count, target, tolerance = ZONE_TOLERANCE) {
    return target !== null && target !== undefined && Math.abs(count - target) <= tolerance;
  }

  function suggestCenterFromBpm(bpm) {
    if (bpm === null || bpm === "" || typeof bpm === "boolean") return null;
    const n = Number(bpm);
    if (!Number.isFinite(n) || n <= 0) return null;
    if (n < 85) return 14;
    if (n < 100) return 12;
    if (n < 120) return 10;
    if (n < 140) return 9;
    return 8;
  }

  function isDensityLine(counts, lines, i) {
    const line = lines[i];
    return typeof line === "string" && line.trim() !== "" && !isSectionLine(line) && counts[i] > 0;
  }

  function neighborDelta(counts, lines, index) {
    if (index < 1 || !isDensityLine(counts, lines, index) || !isDensityLine(counts, lines, index - 1)) {
      return null;
    }
    return counts[index] - counts[index - 1];
  }

  function isNeighborJump(counts, lines, index, threshold = NEIGHBOR_JUMP_THRESHOLD) {
    const d = neighborDelta(counts, lines, index);
    return d !== null && Math.abs(d) >= threshold;
  }

  function remapByLine(values, oldLines, newLines) {
    const old = oldLines.map((_, i) => (values && values[i] !== undefined ? values[i] : null));
    let prefix = 0;
    const maxPrefix = Math.min(oldLines.length, newLines.length);
    while (prefix < maxPrefix && oldLines[prefix] === newLines[prefix]) prefix++;
    let suffix = 0;
    const maxSuffix = maxPrefix - prefix;
    while (
      suffix < maxSuffix &&
      oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
    ) suffix++;
    const oldMid = old.slice(prefix, old.length - suffix);
    const newMidLen = newLines.length - prefix - suffix;
    const newMid = Array.from({ length: newMidLen }, (_, k) => (k < oldMid.length ? oldMid[k] : null));
    return old.slice(0, prefix).concat(newMid, old.slice(old.length - suffix));
  }

  // Ile linii na początku i na końcu zostało bez zmian.
  function changedRange(prevLines, nextLines) {
    const max = Math.min(prevLines.length, nextLines.length);
    let first = 0;
    while (first < max && prevLines[first] === nextLines[first]) first++;
    let tail = 0;
    while (
      tail < max - first &&
      prevLines[prevLines.length - 1 - tail] === nextLines[nextLines.length - 1 - tail]
    ) tail++;
    return { first, tail };
  }

  // Ctrl+Z / Ctrl+Y po "Zamień" cofa tylko tekst, więc wariant alternatywny trzeba odwrócić osobno.
  // swaps: pary [linia przed, linia po]. Ruszamy tylko linie zmienione przez to cofnięcie.
  function restoreSwappedAlternates(alternates, prevLines, nextLines, swaps) {
    const { first, tail } = changedRange(prevLines, nextLines);
    return alternates.map((alt, i) => {
      if (i < first || i >= nextLines.length - tail) return alt;
      const line = nextLines[i];
      for (let k = swaps.length - 1; k >= 0; k--) {
        const [before, after] = swaps[k];
        // zamiana z pustą linią nie zostawiła wariantu
        if (before.trim() === "" && line === before && alt === null) {
          if ((prevLines[i] || "").startsWith(after)) return after;
          continue;
        }
        if (alt !== line) continue;
        const other = line === before ? after : line === after ? before : null;
        if (other !== null) return other.trim() === "" ? null : other;
      }
      return alt;
    });
  }

  // Gdzie wstawić rym. Zaznaczone słowo, do którego szukamy rymu, zostaje nietknięte:
  // rym trafia wtedy do nowej linii pod spodem. W innym razie wchodzi w miejsce kursora.
  function planRhymeInsert(text, start, end, rhyme, sourceWord) {
    const norm = (s) => String(s || "").trim().toLowerCase();
    const selected = norm(text.slice(start, end));
    if (selected && selected === norm(sourceWord)) {
      const wordEnd = start + text.slice(start, end).trimEnd().length;
      const nl = text.indexOf("\n", wordEnd);
      const lineEnd = nl === -1 ? text.length : nl;
      return { start: lineEnd, end: lineEnd, insert: "\n" + rhyme };
    }
    const before = start > 0 && /[^\s([{"„-]/.test(text[start - 1]) ? " " : "";
    const after = /[\p{L}\p{N}]/u.test(text[end] || "") ? " " : "";
    return { start, end, insert: before + rhyme + after };
  }

  function previousLineTarget(counts, targets, index) {
    for (let i = index - 1; i >= 0; i--) {
      if (counts[i] > 0) return targets[i] != null ? targets[i] : counts[i];
    }
    return null;
  }

  const DRAFT_KEY = "syllabae.draft.v1";
  const SOUND_TYPES = ["classic", "rock", "hiphop"];

  function buildDraft(state, now) {
    return {
      text: state.text,
      lineTargets: state.lineTargets,
      alternates: state.alternates || [],
      bpm: state.bpm,
      metrum: state.metrum,
      metroSoundType: state.metroSoundType,
      matchMode: MATCH_MODES.includes(state.matchMode) ? state.matchMode : "zone",
      openingGoal: state.openingGoal === undefined ? null : state.openingGoal,
      savedAt: now === undefined ? Date.now() : now,
    };
  }

  function clampInt(v, min, max, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function parseDraft(raw) {
    if (!raw) return null;
    let data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return null;
    }
    return normalizeDraft(data);
  }

  function normalizeDraft(data) {
    if (!data || typeof data !== "object" || Array.isArray(data) || typeof data.text !== "string") {
      return null;
    }
    const lineCount = data.text.split("\n").length;
    const targets = Array.isArray(data.lineTargets) ? data.lineTargets : [];
    const alternates = Array.isArray(data.alternates) ? data.alternates : [];
    return {
      text: data.text,
      lineTargets: Array.from({ length: lineCount }, (_, i) => {
        const t = targets[i];
        return Number.isInteger(t) && t >= 0 ? t : null;
      }),
      alternates: Array.from({ length: lineCount }, (_, i) =>
        typeof alternates[i] === "string" && alternates[i] !== "" ? alternates[i] : null
      ),
      bpm: clampInt(data.bpm, 10, 500, 90),
      metrum: clampInt(data.metrum, 1, 12, 4),
      metroSoundType: SOUND_TYPES.includes(data.metroSoundType) ? data.metroSoundType : "classic",
      matchMode: MATCH_MODES.includes(data.matchMode) ? data.matchMode : "zone",
      openingGoal: Number.isInteger(data.openingGoal) && data.openingGoal > 0 ? data.openingGoal : null,
      savedAt: Number.isFinite(data.savedAt) ? data.savedAt : null,
    };
  }

  function sectionRange(lines, index) {
    let start = 0;
    for (let i = Math.min(index, lines.length - 1); i >= 0; i--) {
      if (isSectionLine(lines[i])) {
        start = i + 1;
        break;
      }
    }
    let end = lines.length;
    for (let i = Math.max(start, index + 1); i < lines.length; i++) {
      if (isSectionLine(lines[i])) {
        end = i;
        break;
      }
    }
    return { start, end };
  }

  function applyDensity(lines, targets, index, value) {
    const { start, end } = sectionRange(lines, index);
    return lines.map((line, i) => {
      const current = targets && targets[i] !== undefined ? targets[i] : null;
      if (i < start || i >= end) return current;
      if (line.trim() === "") return null;
      return value;
    });
  }

  // Cel sekcji trzymamy przy jej znaczniku ([Refren]), więc wędruje razem z nim.
  // Tekst przed pierwszym znacznikiem nie ma takiej linii - jego cel to openingGoal.
  // Bez zapisanego celu (starsze szkice) liczy się cel wspólny dla wszystkich linii sekcji.
  function sectionGoal(lines, targets, index, openingGoal, skip) {
    const { start, end } = sectionRange(lines, index);
    const own = start > 0 ? targets[start - 1] : openingGoal;
    if (own !== null && own !== undefined) return own;
    let common = null;
    let seen = 0;
    for (let i = start; i < end; i++) {
      if (lines[i].trim() === "" || (skip && skip.has(i))) continue;
      const t = targets[i];
      if (t === null || t === undefined || (seen > 0 && t !== common)) return null;
      common = t;
      seen++;
    }
    return seen > 1 ? common : null;
  }

  function setSectionGoal(lines, targets, index, value, openingGoal) {
    const { start } = sectionRange(lines, index);
    const next = applyDensity(lines, targets, index, value);
    if (start === 0) return { targets: next, openingGoal: value };
    next[start - 1] = value;
    return { targets: next, openingGoal };
  }

  // Świeżo napisane linie przejmują cel swojej sekcji, a nowa sekcja - cel poprzedniej.
  function inheritGoals(targets, prevLines, nextLines, openingGoal) {
    const { first, tail } = changedRange(prevLines, nextLines);
    const out = targets.slice();
    const fresh = new Set();
    for (let i = first; i < nextLines.length - tail; i++) {
      const wasBlank = i >= prevLines.length - tail || prevLines[i].trim() === "";
      if (wasBlank && out[i] === null && nextLines[i].trim() !== "") fresh.add(i);
    }
    for (const i of fresh) {
      if (!isSectionLine(nextLines[i])) out[i] = sectionGoal(nextLines, out, i, openingGoal, fresh);
      else out[i] = i === 0 ? openingGoal : sectionGoal(nextLines, out, i - 1, openingGoal, fresh);
    }
    return out;
  }

  const api = {
    sectionRange,
    sectionGoal,
    setSectionGoal,
    inheritGoals,
    applyDensity,
    isSectionLine,
    DRAFT_KEY,
    buildDraft,
    parseDraft,
    normalizeDraft,
    ZONE_TOLERANCE,
    MATCH_MODES,
    NEIGHBOR_JUMP_THRESHOLD,
    isMismatch,
    isInZone,
    suggestCenterFromBpm,
    neighborDelta,
    isNeighborJump,
    remapByLine,
    planRhymeInsert,
    restoreSwappedAlternates,
    previousLineTarget,
    lastWord,
    assignLetters,
    analyzeScheme,
    rhymeLetters,
    rhymeCandidates,
    pickRhymes,
    computeSchemeLetters,
    countSyllablesInWord,
    countSyllablesInLine,
    filterRhymeGroupsBySyllables,
  };
  if (typeof self !== "undefined") Object.assign(self, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this);
