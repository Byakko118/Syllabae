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
        const { type, count, results, tag } = e.data;
        if (type === "READY") {
          dictionaryCount.value = count;
        } else if (type === "RESULTS" && tag) {
          if (tag === suggestTag) suggestRaw.value = results || { deep: {}, loose: {} };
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

    function insertRhyme(word, source = searchedWord.value) {
      const el = document.getElementById("text-editor");
      if (!el) return;
      const plan = planRhymeInsert(el.value, el.selectionStart, el.selectionEnd, word, source);
      replaceRange(el, plan.start, plan.end, plan.insert);
      updateCursor({ target: el });
    }

    // execCommand, bo podmiana value psuje historię Ctrl+Z
    function replaceRange(el, start, end, insert) {
      el.focus();
      el.setSelectionRange(start, end);
      let ok = false;
      try { ok = document.execCommand("insertText", false, insert); } catch (err) {}
      if (!ok) {
        el.setRangeText(insert, start, end, "end");
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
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
    const visibleLetters = computed(() => rhymeLetters(schemeInfo.value));

    function letterTitle(index) {
      const info = schemeInfo.value[index];
      if (!info) return "";
      const parts = [];
      if (info.section) return "znacznik sekcji";
      const item = poemPlan.value[index];
      if (item?.slot) {
        const { status, word } = poemRhymes.value[index];
        if (status === "ok") return "rymuje się zgodnie z układem";
        if (status === "loose") return "rym luźny do „" + word + "”";
        return word ? "układ czeka na rym do „" + word + "”" : "";
      }
      if (info.gram) parts.push("rym gramatyczny");
      else if (info.rhymed) parts.push("rym dokładny");
      if (info.multi) parts.push("rym składany z linią " + info.multiWith.map((j) => j + 1).join(", "));
      return parts.join(" · ");
    }

    // Przy wybranym układzie rymów litera pokazuje, czego układ oczekuje; bez niego - co się rymuje.
    function letterFor(index) {
      if (schemeInfo.value[index].section) return "§";
      // haiku się nie rymuje, więc litery byłyby tylko szumem
      if (isPoem.value && form.value === "haiku") return "";
      return poemPlan.value[index]?.slot || visibleLetters.value[index];
    }

    function showsCount(index) {
      return lines.value[index].trim() !== "" && !schemeInfo.value[index].section;
    }

    function letterClass(index) {
      if (!poemPlan.value[index]?.slot) {
        const info = schemeInfo.value[index];
        return { "scheme-gram": info.gram, "scheme-noble": info.rhymed && !info.gram };
      }
      const { status } = poemRhymes.value[index];
      return {
        "scheme-noble": status === "ok",
        "scheme-loose": status === "loose",
        "scheme-off": status === "off" && index !== cursorLine.value,
      };
    }

    const lineTargets = ref([null]);
    const openingGoal = ref(null);
    const alternates = ref([null]);
    const cursorLine = ref(0);
    const matchMode = ref("zone");
    const zoneTolerance = ZONE_TOLERANCE;
    let restoring = false;
    let lastInputType = "";
    const swaps = [];

    function noteInputType(e) {
      lastInputType = e.inputType || "";
    }

    function setMatchMode(mode) {
      if (MATCH_MODES.includes(mode)) matchMode.value = mode;
    }

    const mode = ref("lyrics");
    const title = ref("");
    const form = ref("free");
    const scheme = ref("none");
    const isPoem = computed(() => mode.value === "poem");
    const poemPlan = computed(() => (isPoem.value ? planPoem(lines.value, form.value, scheme.value) : []));
    const poemRhymes = computed(() => checkRhymes(lines.value, poemPlan.value));

    // W wierszu cel wynika z formy, w piosence z ustawień linii. Cele piosenki czekają nietknięte.
    function offTarget(index, count) {
      const target = shownTargets.value[index];
      if (isPoem.value) return isMismatch(count, target, "zone", poemPlan.value[index]?.tolerance || 0);
      return isMismatch(count, target, matchMode.value);
    }

    // Cel w rynnie: nie przy pustych liniach i nie przy znacznikach sekcji (tam trzymamy cel sekcji).
    const shownTargets = computed(() =>
      syllableCounts.value.map((count, i) => {
        const t = isPoem.value ? poemPlan.value[i]?.target : lineTargets.value[i];
        return count > 0 && t != null ? t : null;
      })
    );

    // "ok" | "off" | "" - linia, którą właśnie piszesz, nie dostaje ostrzeżenia, że jest za krótka
    function targetState(index) {
      const count = syllableCounts.value[index];
      const target = shownTargets.value[index];
      if (target == null) return "";
      if (!offTarget(index, count)) return "ok";
      return index === cursorLine.value && count < target ? "" : "off";
    }

    const neighborJumps = computed(() => {
      const all = lines.value;
      if (isPoem.value || matchMode.value !== "zone") return all.map(() => null);
      const counts = syllableCounts.value;
      return all.map((_, i) => (isNeighborJump(counts, all, i) ? neighborDelta(counts, all, i) : null));
    });

    function signedDelta(d) {
      return (d > 0 ? "+" : "−") + Math.abs(d);
    }

    // Linia, którą właśnie piszesz, zawsze zaczyna jako krótsza - to jeszcze nie skok.
    function showsJump(index) {
      const d = neighborJumps.value[index];
      return d != null && !(index === cursorLine.value && d < 0);
    }

    function neighborTitle(index) {
      const d = neighborJumps.value[index];
      return !showsJump(index) ? null : "Duża różnica gęstości względem poprzedniej linii (" + signedDelta(d) + ")";
    }

    watch(
      text,
      (next, prev) => {
        if (restoring) return;
        const prevLines = prev.split("\n");
        const nextLines = next.split("\n");
        lineTargets.value = inheritGoals(
          remapByLine(lineTargets.value, prevLines, nextLines), prevLines, nextLines, openingGoal.value
        );
        const alts = remapByLine(alternates.value, prevLines, nextLines);
        alternates.value = lastInputType.startsWith("history")
          ? restoreSwappedAlternates(alts, prevLines, nextLines, swaps)
          : alts;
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
    const currentTarget = computed(() => shownTargets.value[cursorLine.value] ?? null);
    const prevTarget = computed(() =>
      previousLineTarget(syllableCounts.value, lineTargets.value, cursorLine.value)
    );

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
      const el = document.getElementById("text-editor");
      if (!el) return;
      const old = lines.value[i];
      const start = lines.value.slice(0, i).reduce((sum, line) => sum + line.length + 1, 0);
      replaceRange(el, start, start + old.length, alt);
      setAlternate(i, old.trim() === "" ? null : old);
      swaps.push([old, alt]);
    }

    function clearAlternate() {
      setAlternate(cursorLine.value, null);
    }

    const GOAL_PRESETS = [8, 12, 16];
    const showGoalPanel = ref(false);
    const goal = computed(() =>
      sectionGoal(lines.value, lineTargets.value, cursorLine.value, openingGoal.value)
    );
    const hasTargets = computed(() => goal.value != null || shownTargets.value.some((t) => t != null));
    const strictness = computed(() => (matchMode.value === "exact" ? "dokładnie" : "około"));

    const goalScope = computed(() => {
      const { start } = sectionRange(lines.value, cursorLine.value);
      if (start > 0) return "Dla sekcji " + lines.value[start - 1].trim() + ", także dla nowych linii.";
      if (lines.value.some(isSectionLine)) return "Dla linii przed pierwszą sekcją, także nowych.";
      return "Dla całego tekstu, także dla nowych linii.";
    });

    function setGoal(value) {
      const next = setSectionGoal(lines.value, lineTargets.value, cursorLine.value, value, openingGoal.value);
      lineTargets.value = next.targets;
      openingGoal.value = next.openingGoal;
    }

    function setCustomGoal(e) {
      const raw = e.target.value.trim();
      const n = Math.round(Number(raw));
      if (raw !== "" && n >= 1 && n <= 40) setGoal(n);
      else if (raw !== "") {
        showToast("Podaj liczbę od 1 do 40");
        e.target.value = GOAL_PRESETS.includes(goal.value) ? "" : goal.value ?? "";
      }
    }

    const bpmCenter = computed(() => suggestCenterFromBpm(bpm.value));

    function applyBpmSuggestion() {
      if (bpmCenter.value == null) return;
      setGoal(bpmCenter.value);
      matchMode.value = "zone";
    }

    // Jedna podpowiedź naraz: najpierw cel, potem średniówka albo duży skok względem poprzedniej linii.
    const lineHint = computed(() => {
      const i = cursorLine.value;
      const count = currentCount.value;
      const target = currentTarget.value;
      if (isPoem.value && nextPoemLine.value?.extra) return "ta forma jest już pełna";
      if (count === 0) {
        if (isSectionLine(lines.value[i])) return "";
        if (!isPoem.value) return goal.value != null ? strictness.value + " " + goal.value + " sylab" : "";
        const next = nextPoemLine.value;
        return next?.target ? (next.tolerance ? "około " : "") + next.target + " sylab" : "";
      }
      if (target != null) {
        if (offTarget(i, count)) {
          return count < target ? "do celu brakuje " + (target - count) : "ponad cel o " + (count - target);
        }
        return missingCaesura.value ? "brak średniówki po " + poemPlan.value[i].caesura + ". sylabie" : "w celu";
      }
      return showsJump(i) ? "o " + neighborJumps.value[i] + " dłuższa niż poprzednia" : "";
    });

    const missingCaesura = computed(() => {
      const i = cursorLine.value;
      const n = poemPlan.value[i]?.caesura;
      return !!n && targetState(i) === "ok" && caesuraOffset(lines.value[i], n) === null;
    });
    const hintState = computed(() =>
      missingCaesura.value || nextPoemLine.value?.extra ? "off" : targetState(cursorLine.value)
    );

    // Czego forma chce od bieżącej linii, także zanim cokolwiek w niej napiszesz.
    const poemPreview = computed(() => {
      if (!isPoem.value) return null;
      const all = lines.value.slice();
      const i = Math.min(cursorLine.value, all.length - 1);
      if (isSectionLine(all[i])) return null;
      if (all[i].trim() === "") all[i] = "x";
      const plan = planPoem(all, form.value, scheme.value);
      return { item: plan[i], rhyme: checkRhymes(all, plan)[i] };
    });
    const nextPoemLine = computed(() => poemPreview.value?.item || null);
    const wantedRhyme = computed(() => {
      const rhyme = poemPreview.value?.rhyme;
      return rhyme && rhyme.status !== "ok" ? rhyme.word : null;
    });

    // --- Podpowiedzi rymów podczas pisania ---
    const SUGGEST_KEY = "syllabae.suggest.v1";
    const suggestOn = ref(true);
    try { suggestOn.value = localStorage.getItem(SUGGEST_KEY) !== "off"; } catch (err) {}
    watch(suggestOn, (on) => {
      try { localStorage.setItem(SUGGEST_KEY, on ? "on" : "off"); } catch (err) {}
    });

    // Haiku się nie rymuje, więc panel tylko by przeszkadzał.
    const showSuggest = computed(() => suggestOn.value && !(isPoem.value && form.value === "haiku"));

    // W wierszu z układem wiadomo, z czym rymować. W innym razie: wcześniejsze linie bez pary.
    const suggestFor = computed(() => {
      const item = nextPoemLine.value;
      if (item?.slot) {
        const { word } = poemPreview.value.rhyme;
        return { words: word ? [word] : [], message: "Ta linia zaczyna nowy rym." };
      }
      if (item?.extra) return { words: [], message: "Ta forma jest już pełna." };
      const { words, started } = rhymeCandidates(lines.value, cursorLine.value);
      const message = started
        ? "Poprzednie linie mają już parę. Czas na nowy rym."
        : "Napisz linię, a przy następnej pojawią się tu rymy.";
      return { words, message };
    });

    const suggestPick = ref(null);
    const suggestWord = computed(() => {
      const { words } = suggestFor.value;
      return words.includes(suggestPick.value) ? suggestPick.value : words[0] || null;
    });

    const suggestRaw = ref({ deep: {}, loose: {} });
    let suggestCount = 0;
    let suggestTag = "";

    // dictionaryCount: słownik doczytuje się w tle, po nim pytamy jeszcze raz
    watch([suggestWord, dictionaryCount, showSuggest], ([word, , on]) => {
      suggestTag = "suggest-" + ++suggestCount;
      suggestRaw.value = { deep: {}, loose: {} };
      if (on && word && dictWorker) {
        dictWorker.postMessage({ type: "FIND", payload: { word, syllables: 0, tag: suggestTag } });
      }
    });

    const suggestions = computed(() => {
      const used = new Set(lines.value.filter((_, i) => i !== cursorLine.value).map(lastWord));
      const deep = pickRhymes(suggestRaw.value.deep, used, 14);
      return { deep, loose: pickRhymes(suggestRaw.value.loose, used, deep.length < 6 ? 14 : 8) };
    });

    // Czy linia z tym słowem na końcu trafi w cel. Ostatnio wstawiona podpowiedź się nie liczy, bo ją podmienimy.
    function suggestionFits(word) {
      const i = cursorLine.value;
      const target = isPoem.value ? nextPoemLine.value?.target : lineTargets.value[i] ?? goal.value;
      if (target == null) return false;
      const line = lines.value[i] || "";
      const base = lastSuggestion.value && line.endsWith(lastSuggestion.value.word)
        ? line.slice(0, -lastSuggestion.value.word.length)
        : line;
      const total = countSyllablesInLine(base) + countSyllablesInWord(word);
      return isPoem.value
        ? !isMismatch(total, target, "zone", nextPoemLine.value.tolerance)
        : !isMismatch(total, target, matchMode.value);
    }

    // Kolejne kliknięcie podmienia poprzednią podpowiedź, żeby dało się przymierzać rymy.
    const lastSuggestion = ref(null);
    watch([text, cursorLine], () => {
      const last = lastSuggestion.value;
      if (last && (last.text !== text.value || last.line !== cursorLine.value)) lastSuggestion.value = null;
    });

    function insertSuggestion(word) {
      const el = document.getElementById("text-editor");
      if (!el) return;
      const last = lastSuggestion.value;
      if (last && el.value === last.text && el.selectionStart === last.end && el.selectionEnd === last.end) {
        replaceRange(el, last.end - last.word.length, last.end, word);
        updateCursor({ target: el });
      } else {
        insertRhyme(word, suggestWord.value);
      }
      const end = el.selectionStart;
      const wordEnd = el.value.slice(0, end).trimEnd().length;
      lastSuggestion.value = { word, end: wordEnd, text: el.value, line: cursorLine.value };
      if (end !== wordEnd) lastSuggestion.value = null;
    }

    function openRhymesFor(word) {
      showRhymePanel.value = true;
      showMetronomePanel.value = false;
      rhymeInput.value = word;
      findRhymes();
    }

    function caesuraAt(index) {
      const n = poemPlan.value[index]?.caesura;
      return n ? caesuraOffset(lines.value[index], n) : null;
    }

    const formLabel = computed(() => {
      const name = FORMS[form.value].name;
      return SCHEMES[scheme.value].letters && FORMS[form.value].schemes.length > 1
        ? name + " · " + SCHEMES[scheme.value].name
        : name;
    });

    function setForm(id) {
      form.value = validForm(id);
      scheme.value = validScheme(id, scheme.value);
    }

    function setScheme(id) {
      scheme.value = validScheme(form.value, id);
    }

    function setMode(next) {
      if (next === mode.value) return;
      mode.value = next;
      showGoalPanel.value = false;
      closeLineMenu();
      if (next === "poem") stopMetronome();
    }

    function stopMetronome() {
      showMetronomePanel.value = false;
      if (isPlaying.value) togglePlay();
    }

    function addSection(name) {
      const el = document.getElementById("text-editor");
      if (!el) return;
      const plan = planSectionInsert(el.value, el.selectionStart, name);
      replaceRange(el, plan.start, plan.end, plan.insert);
      updateCursor({ target: el });
    }

    const lineMenuTop = ref(null);
    const canMatchPrevious = computed(
      () => prevTarget.value != null && prevTarget.value !== currentTarget.value
    );
    const canSaveAlternate = computed(() => currentAlt.value !== lines.value[cursorLine.value]);
    const hasLineTools = computed(() => currentCount.value > 0 && (!isPoem.value || canSaveAlternate.value));

    function toggleLineMenu(e) {
      if (lineMenuTop.value !== null) { closeLineMenu(); return; }
      const wrapper = document.querySelector(".editor-wrapper");
      const row = e.currentTarget.getBoundingClientRect();
      const box = wrapper.getBoundingClientRect();
      lineMenuTop.value = row.bottom - box.top;
      nextTick(() => {
        const menu = document.querySelector(".line-menu");
        if (!menu) return;
        const fits = lineMenuTop.value + menu.offsetHeight <= wrapper.clientHeight - 8;
        if (!fits) lineMenuTop.value = Math.max(8, row.top - box.top - menu.offsetHeight);
      });
    }

    function closeLineMenu() {
      lineMenuTop.value = null;
    }

    function runLineTool(action) {
      action();
      closeLineMenu();
    }

    watch([cursorLine, text], closeLineMenu);

    function closeOnOutsideClick(e) {
      if (!e.target.closest(".goal-wrapper")) showGoalPanel.value = false;
      if (!e.target.closest(".line-menu, .line-btn")) closeLineMenu();
    }
    function closeOnEscape(e) {
      if (e.key !== "Escape") return;
      showGoalPanel.value = false;
      closeLineMenu();
    }

    // Ekran startowy ma własne kolory, ale przyciski na nim biorą je z motywu piosenki.
    watch([mode, showLanding], () => {
      document.documentElement.dataset.theme = showLanding.value ? "lyrics" : mode.value;
    }, { immediate: true });

    // Ekran startowy: "home" -> jedno pytanie ("lyrics" albo "poem") -> edytor
    const startStep = ref("home");
    const texts = ref([]);
    const confirmDelete = ref(null);
    const START_GOALS = [
      { value: 8, name: "Około 8 sylab", note: "Krótkie, śpiewne linie" },
      { value: 12, name: "Około 12 sylab", note: "Opowieść, spokojny rap" },
      { value: 16, name: "Około 16 sylab", note: "Gęsty, szybki rap" },
      { value: null, name: "Bez celu", note: "Sama liczba sylab przy linii" },
    ];

    function enterEditor() {
      cursorLine.value = 0;
      swaps.length = 0;
      lastInputType = "";
      showRhymePanel.value = false;
      showGoalPanel.value = false;
      closeLineMenu();
      playIntroSound();
      showLanding.value = false;
    }

    function startNew(newMode, options) {
      applyText({
        id: "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        mode: newMode, title: "", text: "", lineTargets: [null], alternates: [null],
        openingGoal: options.goal ?? null, matchMode: "zone",
        form: options.form || "free", scheme: validScheme(options.form, "none"),
        bpm: 90, metrum: 4, metroSoundType: "classic", savedAt: null,
      });
      enterEditor();
    }

    function openText(id) {
      const item = readLibrary().find((t) => t.id === id);
      if (!item) { texts.value = readLibrary(); return; }
      applyText(item);
      enterEditor();
    }

    function goHome() {
      flushDraft();
      stopMetronome();
      startStep.value = "home";
      confirmDelete.value = null;
      texts.value = readLibrary();
      showLanding.value = true;
    }

    function deleteText(id) {
      if (textId.value === id) textId.value = null;
      confirmDelete.value = null;
      writeLibrary(readLibrary().filter((t) => t.id !== id));
      texts.value = readLibrary();
    }

    function textMeta(item) {
      const kind = item.mode === "poem" ? FORMS[item.form].name : "Piosenka";
      if (!item.savedAt) return kind;
      return kind + " · " + new Date(item.savedAt).toLocaleDateString("pl-PL", { day: "numeric", month: "long" });
    }
    
    // Długie linie się zawijają, więc każdy wiersz rynny musi mieć tyle rzędów co jego linia.
    // Ukryta kopia tekstu (.wrap-mirror) ma tę samą szerokość i font co textarea.
    const lineRows = ref([1]);
    const mirror = ref(null);
    let wrapObserver = null;

    function measureRows() {
      const ta = document.getElementById("text-editor");
      const box = mirror.value;
      if (!ta || !box) return;
      box.style.width = ta.clientWidth + "px";
      box.style.left = ta.offsetLeft + "px";
      const rowHeight = parseFloat(getComputedStyle(ta).lineHeight);
      const next = Array.from(box.children, (el) => Math.max(1, Math.round(el.offsetHeight / rowHeight)));
      if (next.length !== lineRows.value.length || next.some((n, i) => n !== lineRows.value[i])) {
        lineRows.value = next;
      }
      nextTick(syncScroll);
    }
    // Motyw zmienia krój pisma, a nowy krój doczytuje się dopiero przy pierwszym użyciu.
    watch([text, mode], measureRows, { flush: "post" });
    document.fonts?.addEventListener("loadingdone", measureRows);
    watch(mirror, (box) => {
      wrapObserver?.disconnect();
      wrapObserver = null;
      if (!box) return;
      wrapObserver = new ResizeObserver(measureRows);
      wrapObserver.observe(document.getElementById("text-editor"));
      document.fonts?.ready.then(measureRows);
      nextTick(measureRows);
    }, { flush: "post" });

    function syncScroll() {
      const ta = document.getElementById("text-editor");
      const sc = document.querySelector(".sylab-container");
      if(ta && sc) sc.scrollTop = ta.scrollTop;
      if(ta && mirror.value) mirror.value.scrollTop = ta.scrollTop;
    }
    function onEditorScroll() {
      syncScroll();
      closeLineMenu();
    }
    watch(showLanding, v => {
      if (v) return;
      setTimeout(() => {
        const el = document.getElementById("text-editor");
        if (!el) return;
        el.addEventListener("scroll", onEditorScroll);
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
        updateCursor({ target: el });
      }, 100);
    });

    const savedAt = ref(null);
    const toast = ref("");
    let saveTimer = null;
    let toastTimer = null;

    const textId = ref(null);
    let lastSaved = "";

    function currentText() {
      return buildText({
        id: textId.value,
        mode: mode.value,
        title: title.value,
        form: form.value,
        scheme: scheme.value,
        text: text.value,
        lineTargets: lineTargets.value,
        alternates: alternates.value,
        bpm: bpm.value,
        metrum: metrum.value,
        metroSoundType: metroSoundType.value,
        matchMode: matchMode.value,
        openingGoal: openingGoal.value,
      });
    }

    function fingerprint(item) {
      return JSON.stringify({ ...item, savedAt: null });
    }

    // Czytamy z localStorage przy każdym użyciu, żeby dwie karty nie nadpisywały sobie tekstów.
    function readLibrary() {
      try {
        return parseLibrary(localStorage.getItem(LIBRARY_KEY), localStorage.getItem(DRAFT_KEY)).texts;
      } catch (err) {
        return [];
      }
    }

    function writeLibrary(items) {
      const raw = localStorage.getItem(LIBRARY_KEY);
      // Czegoś nie dało się odczytać: zanim to nadpiszemy, zostaje kopia.
      if (parseLibrary(raw, null).broken) localStorage.setItem(LIBRARY_KEY + ".backup", raw);
      localStorage.setItem(LIBRARY_KEY, serializeLibrary(items));
    }

    function saveDraft() {
      saveTimer = null;
      if (!textId.value) return;
      const item = currentText();
      if (fingerprint(item) === lastSaved) return;
      try {
        const items = readLibrary();
        const isNew = !items.some((t) => t.id === item.id);
        if (isNew && item.text.trim() === "" && item.title.trim() === "") return;
        writeLibrary(upsertText(items, item));
        lastSaved = fingerprint(item);
        savedAt.value = item.savedAt;
      } catch (err) {
        console.warn("Nie udało się zapisać tekstu", err);
        showToast("Nie udało się zapisać tekstu");
      }
    }

    function applyText(item) {
      flushDraft();
      restoring = true;
      text.value = item.text;
      restoring = false;
      lineTargets.value = item.lineTargets;
      alternates.value = item.alternates;
      bpm.value = item.bpm;
      metrum.value = item.metrum;
      metroSoundType.value = item.metroSoundType;
      matchMode.value = item.matchMode;
      openingGoal.value = item.openingGoal;
      mode.value = item.mode;
      title.value = item.title;
      form.value = item.form;
      scheme.value = item.scheme;
      savedAt.value = item.savedAt;
      textId.value = item.id;
      lastSaved = fingerprint(currentText());
    }

    texts.value = readLibrary();
    watch([text, lineTargets, alternates, bpm, metrum, metroSoundType, matchMode, openingGoal, mode, title, form, scheme], () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveDraft, 400);
    }, { deep: true });

    function flushDraft() {
      if (saveTimer === null) return;
      clearTimeout(saveTimer);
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
      const heading = title.value.trim();
      const value = heading ? heading + "\n\n" + text.value : text.value;
      let ok = false;
      try {
        await navigator.clipboard.writeText(value);
        ok = true;
      } catch (err) {
        ok = legacyCopy(value);
      }
      showToast(ok ? "Skopiowano tekst do schowka" : "Nie udało się skopiować tekstu");
    }

    onMounted(() => {
      loadSounds();
      initWorker();
      document.addEventListener("mousedown", closeOnOutsideClick);
      document.addEventListener("keydown", closeOnEscape);
    });
    onUnmounted(() => { clearTimeout(saveTimer); wrapObserver?.disconnect(); document.fonts?.removeEventListener("loadingdone", measureRows); document.removeEventListener("mousedown", closeOnOutsideClick); document.removeEventListener("keydown", closeOnEscape); if(timerID) cancelAnimationFrame(timerID); dictWorker?.terminate(); });

    return {
      startStep, texts, confirmDelete, START_GOALS, startNew, openText, goHome, deleteText, textLabel, textMeta,
      mode, title, form, scheme, isPoem, FORMS, SCHEMES, setMode, setForm, setScheme, formLabel, addSection, caesuraAt, wantedRhyme, openRhymesFor,
      letterFor, letterClass, showsCount,
      suggestOn, showSuggest, suggestFor, suggestWord, suggestPick, suggestions, suggestionFits, insertSuggestion,
      showLanding, text, lines, lineRows, mirror, syllableCounts, schemeInfo, playTone,
      letterTitle, savedLabel, toast, copyLyrics, alternates, currentAlt, currentAltCount, saveAlternate, swapAlternate, clearAlternate, countSyllablesInLine,
      lineTargets, cursorLine, updateCursor, noteInputType, currentCount, currentTarget, prevTarget, pinTarget, matchPreviousTarget, clearTarget,
      matchMode, setMatchMode, zoneTolerance, offTarget, shownTargets, targetState, showsJump, neighborTitle, lineHint, hintState,
      GOAL_PRESETS, showGoalPanel, goal, hasTargets, strictness, goalScope, setGoal, setCustomGoal, bpmCenter, applyBpmSuggestion,
      lineMenuTop, hasLineTools, canMatchPrevious, canSaveAlternate, toggleLineMenu, runLineTool,
      showMetronomePanel, toggleMetronomePanel, bpm, metrum, metroSoundType, isPlaying, togglePlay, currentBeat,
      showRhymePanel, toggleRhymePanel, rhymeInput, rhymeTab, currentRhymeList, findRhymes, insertRhyme, hasSearched, updateSelection, dictionaryCount, hasAnyResults,
      rhymeSyllables, sameSyllablesOnly, filteredOut
    };
  }
}).mount("#app");
