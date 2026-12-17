const { createApp, ref, watch, onMounted, onUnmounted, computed, nextTick } = Vue;

createApp({
  setup() {
    const audioContext = ref(null);
    const xylophoneBuffer = ref(null);
    const introBuffer = ref(null);
    const buffers = { rockKick: null, rockSnare: null, hhKick: null, hhSnare: null };

    async function loadSounds() {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        audioContext.value = new AudioContext();
        const loadFile = async (url) => {
          const resp = await fetch(url);
          if (!resp.ok) throw new Error(`Brak: ${url}`);
          const buf = await resp.arrayBuffer();
          return await audioContext.value.decodeAudioData(buf);
        };
        xylophoneBuffer.value = await loadFile("static/xylophone.wav");
        introBuffer.value = await loadFile("static/xylo-intro.wav");
        try {
          buffers.rockKick = await loadFile("static/rock-kick.wav");
          buffers.rockSnare = await loadFile("static/rock-snare.wav");
          buffers.hhKick = await loadFile("static/hh-kick.wav");
          buffers.hhSnare = await loadFile("static/hh-snare.wav");
        } catch (e) {}
      } catch (err) { console.error(err); }
    }

    function playTone(semitones) {
      if (!audioContext.value || !xylophoneBuffer.value) return;
      if (audioContext.value.state === "suspended") audioContext.value.resume();
      const s = audioContext.value.createBufferSource();
      s.buffer = xylophoneBuffer.value;
      s.playbackRate.value = Math.pow(2, semitones/12);
      s.connect(audioContext.value.destination);
      s.start(0);
    }

    function playIntroSound() {
      if (!audioContext.value || !introBuffer.value) return;
      if (audioContext.value.state === "suspended") audioContext.value.resume();
      const s = audioContext.value.createBufferSource();
      s.buffer = introBuffer.value;
      s.connect(audioContext.value.destination);
      s.start(0);
    }

    const showRhymePanel = ref(false);
    const rhymeInput = ref("");
    const rhymeResultsRaw = ref({ deep: {}, loose: {} });
    const dictionaryCount = ref(0);
    const hasSearched = ref(false);
    
    const rhymeTab = ref("deep"); // 'deep' lub 'loose'
    const searchedWord = ref("");
    const sameSyllablesOnly = ref(true);

    let dictWorker = null;

    function initWorker() {
      // Workers + fetch nie działają przy otwarciu pliku jako file:// — potrzebny lokalny serwer HTTP
      try {
        dictWorker = new Worker("dict-worker.js");
      } catch (err) {
        console.error(
          "Nie udało się uruchomić workera słownika. Otwórz stronę przez lokalny serwer HTTP (np. python -m http.server), a nie przez dwuklik w plik.",
          err
        );
        return;
      }
      dictWorker.onmessage = (e) => {
        const { type, count, results } = e.data;
        if (type === "READY") {
          dictionaryCount.value = count;
        } else if (type === "RESULTS") {
          rhymeResultsRaw.value = results || { deep: {}, loose: {} };
          const hasDeep = Object.keys(filteredResults.value.deep).length > 0;
          const hasLoose = Object.keys(filteredResults.value.loose).length > 0;
          rhymeTab.value = !hasDeep && hasLoose ? "loose" : "deep";
        }
      };
      dictWorker.postMessage({ type: "LOAD", payload: { url: "static/slownik.txt" } });
    }

    function toggleRhymePanel() {
      showRhymePanel.value = !showRhymePanel.value;
      if (showRhymePanel.value) showMetronomePanel.value = false;
    }

    function findRhymes() {
      hasSearched.value = true;
      if (!rhymeInput.value) return;
      searchedWord.value = rhymeInput.value;
      requestRhymes(rhymeInput.value);
    }

    function requestRhymes(word) {
      if (!dictWorker) return;
      const syllables = sameSyllablesOnly.value ? countSyllablesInWord(word) : 0;
      dictWorker.postMessage({ type: "FIND", payload: { word, syllables } });
    }

    watch(sameSyllablesOnly, () => {
      if (searchedWord.value) requestRhymes(searchedWord.value);
    });

    const rhymeSyllables = computed(() =>
      countSyllablesInWord(searchedWord.value || rhymeInput.value)
    );

    const filteredResults = computed(() => {
      const raw = rhymeResultsRaw.value || { deep: {}, loose: {} };
      const n = sameSyllablesOnly.value ? rhymeSyllables.value : 0;
      return {
        deep: filterRhymeGroupsBySyllables(raw.deep, n),
        loose: filterRhymeGroupsBySyllables(raw.loose, n),
      };
    });

    const currentRhymeList = computed(() => filteredResults.value[rhymeTab.value] || {});

    const hasAnyResults = computed(() => {
      return Object.keys(currentRhymeList.value).length > 0;
    });

    const filteredOut = computed(() => {
      if (!sameSyllablesOnly.value || hasAnyResults.value) return false;
      const raw = rhymeResultsRaw.value[rhymeTab.value] || {};
      return Object.keys(raw).length > 0;
    });

    function updateSelection(e) {
      if (!showRhymePanel.value) return;
      const el = e.target;
      const s = el.selectionStart;
      const end = el.selectionEnd;
      if (s !== end) {
        const sel = el.value.substring(s, end).trim();
        if (sel && !sel.includes(" ")) {
          rhymeInput.value = sel;
          findRhymes();
        }
      }
    }

    function insertRhyme(word) {
      const el = document.getElementById("text-editor");
      if (!el) return;
      const s = el.selectionStart;
      const e = el.selectionEnd;
      const v = text.value;
      text.value = v.substring(0, s) + word + v.substring(e);
      this.$nextTick(() => { el.focus(); el.selectionStart = el.selectionEnd = s + word.length; });
    }

    const showMetronomePanel = ref(false);
    const isPlaying = ref(false);
    const bpm = ref(90);
    const metrum = ref(4);
    const metroSoundType = ref("classic");
    const currentBeat = ref(0);
    let nextNoteTime = 0.0;
    let timerID = null;
    let beatInBar = 0;
    const lookahead = 0.1;

    function toggleMetronomePanel() {
      showMetronomePanel.value = !showMetronomePanel.value;
      if (showMetronomePanel.value) showRhymePanel.value = false;
    }
    
    watch(bpm, v => { if (v>500) bpm.value=500; if(v<10 && v!=="") bpm.value=10; });

    function nextNote() {
      const safe = bpm.value || 60;
      nextNoteTime += 60.0/safe;
      beatInBar++;
      if (beatInBar >= metrum.value) beatInBar = 0;
    }

    function scheduleNote(beat, time) {
      setTimeout(() => currentBeat.value = beat, (time - audioContext.value.currentTime)*1000);
      if (metroSoundType.value === "classic") playOsc(beat, time);
      else if (metroSoundType.value === "rock") playSam(beat, time, buffers.rockKick, buffers.rockSnare);
      else playSam(beat, time, buffers.hhKick, buffers.hhSnare);
    }

    function playOsc(beat, time) {
      const o = audioContext.value.createOscillator();
      const g = audioContext.value.createGain();
      o.frequency.value = (beat===0)?1000:800;
      g.gain.exponentialRampToValueAtTime(0.001, time+0.1);
      o.connect(g); g.connect(audioContext.value.destination);
      o.start(time); o.stop(time+0.1);
    }

    function playSam(beat, time, k, s) {
      if(!k||!s) { playOsc(beat, time); return; }
      const src = audioContext.value.createBufferSource();
      src.buffer = (beat===0)?k:s;
      src.connect(audioContext.value.destination);
      src.start(time);
    }

    function scheduler() {
      while (nextNoteTime < audioContext.value.currentTime + lookahead) {
        scheduleNote(beatInBar, nextNoteTime);
        nextNote();
      }
      if (isPlaying.value) timerID = requestAnimationFrame(scheduler);
    }

    function togglePlay() {
      if(!audioContext.value) { loadSounds(); return; }
      isPlaying.value = !isPlaying.value;
      if (isPlaying.value) {
        if (audioContext.value.state==="suspended") audioContext.value.resume();
        beatInBar=0; currentBeat.value=0;
        nextNoteTime=audioContext.value.currentTime+0.05;
        scheduler();
      } else cancelAnimationFrame(timerID);
    }

    const showLanding = ref(true);
    const text = ref("");
    const lines = computed(() => text.value.split("\n"));
    const syllableCounts = computed(() => lines.value.map(countSyllablesInLine));
    const schemeInfo = computed(() => analyzeScheme(lines.value));

    function letterTitle(index) {
      const info = schemeInfo.value[index];
      if (!info) return "";
      const parts = [];
      if (info.section) return "znacznik sekcji";
      if (info.gram) parts.push("rym gramatyczny");
      else if (info.rhymed) parts.push("rym dokładny");
      if (info.multi) parts.push("rym składany z linią " + info.multiWith.map((j) => j + 1).join(", "));
      return parts.join(" · ");
    }

    const lineTargets = ref([null]);
    const alternates = ref([null]);
    const cursorLine = ref(0);
    const matchMode = ref("zone");
    const zoneTolerance = ZONE_TOLERANCE;
    let restoring = false;

    function setMatchMode(mode) {
      if (MATCH_MODES.includes(mode)) matchMode.value = mode;
    }

    function targetMismatch(count, target) {
      return isMismatch(count, target, matchMode.value);
    }

    const neighborJumps = computed(() => {
      const all = lines.value;
      if (matchMode.value !== "zone") return all.map(() => null);
      const counts = syllableCounts.value;
      return all.map((_, i) => (isNeighborJump(counts, all, i) ? neighborDelta(counts, all, i) : null));
    });

    function signedDelta(d) {
      return (d > 0 ? "+" : "−") + Math.abs(d);
    }

    function neighborTitle(index) {
      const d = neighborJumps.value[index];
      return d == null ? null : "Duża różnica gęstości względem poprzedniej linii (" + signedDelta(d) + ")";
    }

    watch(
      text,
      (next, prev) => {
        if (restoring) return;
        const prevLines = prev.split("\n");
        const nextLines = next.split("\n");
        lineTargets.value = remapByLine(lineTargets.value, prevLines, nextLines);
        alternates.value = remapByLine(alternates.value, prevLines, nextLines);
      },
      { flush: "sync" }
    );

    function updateCursor(e) {
      const el = (e && e.target) || document.getElementById("text-editor");
      if (!el || el.selectionStart === undefined) return;
      cursorLine.value = text.value.slice(0, el.selectionStart).split("\n").length - 1;
    }

    function setTarget(index, value) {
      const next = lineTargets.value.slice();
      next[index] = value;
      lineTargets.value = next;
    }

    const currentCount = computed(() => syllableCounts.value[cursorLine.value] || 0);
    const currentTarget = computed(() => {
      const t = lineTargets.value[cursorLine.value];
      return t === undefined ? null : t;
    });
    const prevTarget = computed(() =>
      previousLineTarget(syllableCounts.value, lineTargets.value, cursorLine.value)
    );
    const currentNeighborDelta = computed(() => {
      const d = neighborJumps.value[cursorLine.value];
      return d == null ? null : d;
    });

    function pinTarget() {
      if (currentCount.value > 0) setTarget(cursorLine.value, currentCount.value);
    }
    function matchPreviousTarget() {
      if (prevTarget.value != null) setTarget(cursorLine.value, prevTarget.value);
    }
    function clearTarget() {
      setTarget(cursorLine.value, null);
    }

    const currentAlt = computed(() => alternates.value[cursorLine.value] || null);
    const currentAltCount = computed(() => (currentAlt.value ? countSyllablesInLine(currentAlt.value) : 0));

    function setAlternate(index, value) {
      const next = alternates.value.slice();
      next[index] = value;
      alternates.value = next;
    }

    function replaceLine(index, value) {
      const all = lines.value.slice();
      all[index] = value;
      text.value = all.join("\n");
      nextTick(() => {
        const el = document.getElementById("text-editor");
        if (!el) return;
        const pos = all.slice(0, index + 1).join("\n").length;
        el.focus();
        el.selectionStart = el.selectionEnd = pos;
        updateCursor({ target: el });
      });
    }

    function saveAlternate() {
      const i = cursorLine.value;
      const line = lines.value[i];
      if (!line || line.trim() === "") return;
      setAlternate(i, line);
      showToast("Zapisano wariant alternatywny linii " + (i + 1));
    }

    function swapAlternate() {
      const i = cursorLine.value;
      const alt = alternates.value[i];
      if (!alt) return;
      const old = lines.value[i];
      replaceLine(i, alt);
      setAlternate(i, old.trim() === "" ? null : old);
    }

    function clearAlternate() {
      setAlternate(cursorLine.value, null);
    }

    const customDensity = ref(null);

    function applyDensityPreset(value) {
      if (value !== null) {
        const n = Math.round(Number(value));
        if (!Number.isFinite(n) || n < 1 || n > 40) return;
        value = n;
      }
      lineTargets.value = applyDensity(lines.value, lineTargets.value, cursorLine.value, value);
    }

    const activeDensity = computed(() => {
      const { start, end } = sectionRange(lines.value, cursorLine.value);
      let found = null;
      for (let i = start; i < end; i++) {
        if (lines.value[i].trim() === "") continue;
        const t = lineTargets.value[i];
        if (t == null || (found !== null && t !== found)) return null;
        found = t;
      }
      return found;
    });

    const showBpmSuggest = ref(false);
    const bpmCenter = computed(() => suggestCenterFromBpm(bpm.value));
    const bpmSuggestTitle = computed(() =>
      bpmCenter.value == null
        ? "Ustaw tempo w metronomie, aby zobaczyć sugerowaną strefę"
        : "Sugerowana strefa ~" + bpmCenter.value + " ±" + zoneTolerance + " przy " + bpm.value +
          " BPM (planowanie, nie beat)"
    );

    function toggleBpmSuggest() {
      showBpmSuggest.value = !showBpmSuggest.value;
    }

    function applyBpmSuggestion() {
      const center = bpmCenter.value;
      if (center == null) return;
      applyDensityPreset(center);
      matchMode.value = "zone";
      showBpmSuggest.value = false;
      showToast("Strefa ~" + center + " ±" + zoneTolerance + " dla tej sekcji (planowanie)");
    }

    function enterApp() { playIntroSound(); showLanding.value=false; }
    
    function syncScroll() {
      const ta = document.getElementById("text-editor");
      const sc = document.querySelector(".sylab-container");
      if(ta && sc) sc.scrollTop = ta.scrollTop;
    }
    watch(showLanding, v => { if(!v) setTimeout(() => document.getElementById("text-editor")?.addEventListener("scroll", syncScroll), 100); });

    const savedAt = ref(null);
    const toast = ref("");
    let saveTimer = null;
    let toastTimer = null;

    function saveDraft() {
      try {
        const draft = buildDraft({
          text: text.value,
          lineTargets: lineTargets.value,
          alternates: alternates.value,
          bpm: bpm.value,
          metrum: metrum.value,
          metroSoundType: metroSoundType.value,
          matchMode: matchMode.value,
        });
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        savedAt.value = draft.savedAt;
      } catch (err) {
        console.warn("Nie udało się zapisać szkicu", err);
      }
    }

    function restoreDraft() {
      let draft = null;
      try {
        draft = parseDraft(localStorage.getItem(DRAFT_KEY));
      } catch (err) {
        return;
      }
      if (!draft) return;
      restoring = true;
      text.value = draft.text;
      restoring = false;
      lineTargets.value = draft.lineTargets;
      alternates.value = draft.alternates;
      bpm.value = draft.bpm;
      metrum.value = draft.metrum;
      metroSoundType.value = draft.metroSoundType;
      matchMode.value = draft.matchMode;
      savedAt.value = draft.savedAt;
    }

    restoreDraft();
    watch([text, lineTargets, alternates, bpm, metrum, metroSoundType, matchMode], () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveDraft, 400);
    }, { deep: true });

    function flushDraft() {
      if (saveTimer === null) return;
      clearTimeout(saveTimer);
      saveTimer = null;
      saveDraft();
    }
    window.addEventListener("beforeunload", flushDraft);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) flushDraft();
    });

    const savedLabel = computed(() => {
      if (!savedAt.value) return "";
      const d = new Date(savedAt.value);
      return "zapisano " + d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
    });

    function showToast(msg) {
      toast.value = msg;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.value = ""; }, 2000);
    }

    function legacyCopy(value) {
      const ta = document.createElement("textarea");
      ta.value = value;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (err) {}
      document.body.removeChild(ta);
      return ok;
    }

    async function copyLyrics() {
      const value = text.value;
      let ok = false;
      try {
        await navigator.clipboard.writeText(value);
        ok = true;
      } catch (err) {
        ok = legacyCopy(value);
      }
      showToast(ok ? "Skopiowano tekst do schowka" : "Nie udało się skopiować tekstu");
    }

    onMounted(() => { loadSounds(); initWorker(); });
    onUnmounted(() => { clearTimeout(saveTimer); if(timerID) cancelAnimationFrame(timerID); dictWorker?.terminate(); });

    return {
      showLanding, enterApp, text, syllableCounts, schemeInfo, playTone,
      letterTitle, savedLabel, toast, copyLyrics, alternates, currentAlt, currentAltCount, saveAlternate, swapAlternate, clearAlternate, countSyllablesInLine, customDensity, applyDensityPreset, activeDensity,
      lineTargets, cursorLine, updateCursor, currentCount, currentTarget, prevTarget, pinTarget, matchPreviousTarget, clearTarget,
      matchMode, setMatchMode, zoneTolerance, targetMismatch, neighborJumps, neighborTitle, signedDelta, currentNeighborDelta,
      showBpmSuggest, bpmCenter, bpmSuggestTitle, toggleBpmSuggest, applyBpmSuggestion,
      showMetronomePanel, toggleMetronomePanel, bpm, metrum, metroSoundType, isPlaying, togglePlay, currentBeat,
      showRhymePanel, toggleRhymePanel, rhymeInput, rhymeTab, currentRhymeList, findRhymes, insertRhyme, hasSearched, updateSelection, dictionaryCount, hasAnyResults,
      rhymeSyllables, sameSyllablesOnly, filteredOut
    };
  }
}).mount("#app");
