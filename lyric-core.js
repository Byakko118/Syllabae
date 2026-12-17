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

  const SECTION_RE = /^\s*\[(Zwrotka|Refren|Bridge|Pre-chorus|Outro|Intro).*\]\s*$/i;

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

  const api = {
    sectionRange,
    applyDensity,
    isSectionLine,
    DRAFT_KEY,
    buildDraft,
    parseDraft,
    ZONE_TOLERANCE,
    MATCH_MODES,
    NEIGHBOR_JUMP_THRESHOLD,
    isMismatch,
    isInZone,
    suggestCenterFromBpm,
    neighborDelta,
    isNeighborJump,
    remapByLine,
    previousLineTarget,
    lastWord,
    assignLetters,
    analyzeScheme,
    computeSchemeLetters,
    countSyllablesInWord,
    countSyllablesInLine,
    filterRhymeGroupsBySyllables,
  };
  if (typeof self !== "undefined") Object.assign(self, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this);
