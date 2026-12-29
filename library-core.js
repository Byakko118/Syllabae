// Lista tekstów w localStorage. Każdy tekst to szkic z lyric-core plus tryb, tytuł i forma wiersza.
(function (root) {
  const isNode = typeof module !== "undefined" && module.exports;
  const lyricCore = isNode ? require("./lyric-core.js") : root;
  const poemCore = isNode ? require("./poem-core.js") : root;

  const LIBRARY_KEY = "syllabae.library.v1";
  const MODES = ["lyrics", "poem"];

  function buildText(state, now) {
    return {
      ...lyricCore.buildDraft(state, now),
      id: state.id,
      mode: MODES.includes(state.mode) ? state.mode : "lyrics",
      title: state.title || "",
      form: poemCore.validForm(state.form),
      scheme: poemCore.validScheme(state.form, state.scheme),
    };
  }

  function normalizeText(data) {
    const draft = lyricCore.normalizeDraft(data);
    if (!draft || typeof data.id !== "string" || data.id === "") return null;
    return {
      ...draft,
      id: data.id,
      mode: MODES.includes(data.mode) ? data.mode : "lyrics",
      title: typeof data.title === "string" ? data.title : "",
      form: poemCore.validForm(data.form),
      scheme: poemCore.validScheme(data.form, data.scheme),
    };
  }

  function byNewest(a, b) {
    return (b.savedAt || 0) - (a.savedAt || 0);
  }

  // libraryRaw: null, dopóki nikt nic nie zapisał w nowym formacie - wtedy bierzemy stary, pojedynczy szkic.
  // broken: zapis istnieje, ale nie da się go odczytać (wołający robi kopię, zanim go nadpisze).
  function parseLibrary(libraryRaw, legacyDraftRaw) {
    if (libraryRaw === null || libraryRaw === undefined) {
      const old = lyricCore.parseDraft(legacyDraftRaw);
      const texts = old && old.text.trim() !== "" ? [normalizeText({ ...old, id: "draft-v1" })] : [];
      return { texts, broken: false };
    }
    try {
      const data = JSON.parse(libraryRaw);
      if (!data || !Array.isArray(data.texts)) return { texts: [], broken: true };
      const texts = data.texts.map(normalizeText).filter(Boolean);
      return { texts: texts.sort(byNewest), broken: texts.length !== data.texts.length };
    } catch (e) {
      return { texts: [], broken: true };
    }
  }

  function serializeLibrary(texts) {
    return JSON.stringify({ texts });
  }

  function upsertText(texts, item) {
    return [item, ...texts.filter((t) => t.id !== item.id)].sort(byNewest);
  }

  function textLabel(item) {
    if (item.title.trim() !== "") return item.title.trim();
    const line = item.text.split("\n").find((l) => l.trim() !== "" && !lyricCore.isSectionLine(l));
    return line ? line.trim() : "Bez tytułu";
  }

  // Znacznik sekcji od nowej linii, z pustą linią nad nim i kursorem pod nim.
  function planSectionInsert(text, caret, name) {
    const start = text.lastIndexOf("\n", caret - 1) + 1;
    const nl = text.indexOf("\n", caret);
    const end = nl === -1 ? text.length : nl;
    const verses = (text.match(/^\s*\[Zwrotka/gim) || []).length;
    const marker = "[" + (name === "Zwrotka" ? "Zwrotka " + (verses + 1) : name) + "]\n";
    if (text.slice(start, end).trim() !== "") return { start: end, end, insert: "\n\n" + marker };
    const above = text.slice(0, start).split("\n").slice(-2)[0];
    return { start, end, insert: (above.trim() !== "" ? "\n" : "") + marker };
  }

  const api = {
    LIBRARY_KEY,
    MODES,
    buildText,
    parseLibrary,
    serializeLibrary,
    upsertText,
    textLabel,
    planSectionInsert,
  };
  if (typeof self !== "undefined") Object.assign(self, api);
  if (isNode) module.exports = api;
})(typeof self !== "undefined" ? self : this);
