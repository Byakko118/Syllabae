// Formy wierszy: ile sylab ma mieć linia, gdzie wypada średniówka i co się z czym rymuje.
(function (root) {
  const isNode = typeof module !== "undefined" && module.exports;
  const rhymeCore = isNode ? require("./rhyme-core.js") : root;
  const lyricCore = isNode ? require("./lyric-core.js") : root;

  const SCHEMES = {
    none: { name: "Bez układu", letters: null },
    abab: { name: "ABAB", letters: "ABAB" },
    aabb: { name: "AABB", letters: "AABB" },
    abba: { name: "ABBA", letters: "ABBA" },
    italian: { name: "Włoski", letters: "ABBAABBACDCDCD" },
    shakespeare: { name: "Szekspirowski", letters: "ABABCDCDEFEFGG" },
    limerick: { name: "AABBA", letters: "AABBA" },
  };

  const STANZA_SCHEMES = ["none", "abab", "aabb", "abba"];

  // pattern: sylaby kolejnych linii strofy; lines: długość całego wiersza.
  const FORMS = {
    free: { name: "Wiersz wolny", note: "Bez reguł, piszesz po swojemu", schemes: STANZA_SCHEMES },
    s8: { name: "8-zgłoskowiec", note: "Krótki i śpiewny", syllables: 8, schemes: STANZA_SCHEMES },
    s11: { name: "11-zgłoskowiec", note: "Średniówka 5+6", syllables: 11, caesura: 5, schemes: STANZA_SCHEMES },
    s13: { name: "13-zgłoskowiec", note: "Średniówka 7+6, jak w „Panu Tadeuszu”", syllables: 13, caesura: 7, schemes: STANZA_SCHEMES },
    sonnet: { name: "Sonet", note: "14 linii po 11 sylab", syllables: 11, caesura: 5, lines: 14, schemes: ["italian", "shakespeare"] },
    haiku: { name: "Haiku", note: "Trzy linie: 5, 7, 5", pattern: [5, 7, 5], schemes: ["none"] },
    limerick: { name: "Limeryk", note: "Pięć linii, rymy AABBA", pattern: [9, 9, 6, 6, 9], tolerance: 2, schemes: ["limerick"] },
  };

  function validForm(id) {
    return Object.hasOwn(FORMS, id) ? id : "free";
  }

  function validScheme(formId, schemeId) {
    const allowed = FORMS[validForm(formId)].schemes;
    return allowed.includes(schemeId) ? schemeId : allowed[0];
  }

  // Dla każdej linii: czego oczekuje forma. null = pusta linia albo znacznik sekcji.
  function planPoem(lines, formId, schemeId) {
    const form = FORMS[validForm(formId)];
    const letters = SCHEMES[validScheme(formId, schemeId)].letters;
    const size = form.lines || (form.pattern ? form.pattern.length : null);
    let pos = 0;
    let stanza = 0;
    return lines.map((line) => {
      if (line.trim() === "" || lyricCore.isSectionLine(line)) {
        // sonet liczy linie przez cały wiersz, reszta form zaczyna od nowa w każdej strofie
        if (!form.lines && pos > 0) {
          pos = 0;
          stanza++;
        }
        return null;
      }
      const p = pos++;
      const extra = size !== null && p >= size;
      const cycle = letters && size === null ? Math.floor(p / letters.length) : 0;
      return {
        target: extra ? null : form.pattern ? form.pattern[p] : form.syllables || null,
        tolerance: form.tolerance || 0,
        caesura: extra ? null : form.caesura || null,
        slot: letters && !extra ? letters[size === null ? p % letters.length : p] : null,
        group: stanza + ":" + cycle,
        extra,
      };
    });
  }

  // status: "ok" | "loose" | "off" | "" ; word: słowo z wcześniejszej linii, do którego szukamy rymu.
  // Pierwsza linia danej litery nie ma się jeszcze do czego rymować, więc nigdy nie jest "off".
  function checkRhymes(lines, plan) {
    const words = lines.map((line, i) => (plan[i] && plan[i].slot ? lyricCore.lastWord(line) : null));
    const profiles = words.map((w) => (w ? rhymeCore.getRhymeProfile(w) : null));
    return plan.map((item, i) => {
      if (!item || !item.slot) return { status: "", word: null };
      const mates = [];
      plan.forEach((o, j) => {
        if (j !== i && o && o.slot === item.slot && o.group === item.group && profiles[j]) mates.push(j);
      });
      const earlier = mates.filter((j) => j < i);
      const word = earlier.length ? words[earlier[earlier.length - 1]] : null;
      const same = (key) => profiles[i] && mates.some((j) => profiles[j][key] === profiles[i][key]);
      let status = "";
      if (same("deep")) status = "ok";
      else if (earlier.length) status = same("loose") ? "loose" : "off";
      return { status, word };
    });
  }

  // Miejsce w tekście tuż za słowem, na którym kończy się n-ta sylaba. null, gdy wypada w środku słowa.
  function caesuraOffset(line, n) {
    if (!n) return null;
    let count = 0;
    let offset = null;
    for (const m of line.matchAll(/\S+/g)) {
      const syllables = lyricCore.countSyllablesInWord(m[0]);
      if (offset !== null && syllables > 0) return offset;
      count += syllables;
      if (count > n) return null;
      if (count === n && offset === null) offset = m.index + m[0].length;
    }
    return null;
  }

  const api = { FORMS, SCHEMES, validForm, validScheme, planPoem, checkRhymes, caesuraOffset };
  if (typeof self !== "undefined") Object.assign(self, api);
  if (isNode) module.exports = api;
})(typeof self !== "undefined" ? self : this);
