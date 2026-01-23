const { createApp, ref, watch, onMounted, onUnmounted, computed } = Vue;

function countSyllablesInWord(rawWord) {
  // POPRAWKA: Dodano 'ć' do regexa
  const word = rawWord.toLowerCase().replace(/[^a-zqcąęćłńóśźż]/g, "");
  if (!word) return 0;
  const vowelsRegex = /[aąeęioóuy]/g;
  const vowels = word.match(vowelsRegex);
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
  const words = line.trim().split(/\s+/);
  return words.reduce((total, word) => total + countSyllablesInWord(word), 0);
}

createApp({
  setup() {
    /* --- SEKCJA DŹWIĘKU --- */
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

    /* --- SEKCJA RYMÓW (WORKER) --- */
    const showRhymePanel = ref(false);
    const rhymeInput = ref("");
    // Teraz trzymamy cały obiekt { deep: {...}, loose: {...} }
    const rhymeResultsRaw = ref({ deep: {}, loose: {} });
    const dictionaryCount = ref(0);
    const hasSearched = ref(false);
    
    // Nowy ref do zakładek
    const rhymeTab = ref("deep"); // 'deep' lub 'loose'

    let dictWorker = null;

    function initWorker() {
      dictWorker = new Worker("dict-worker.js");
      dictWorker.onmessage = (e) => {
        const { type, count, results } = e.data;
        if (type === "READY") {
          dictionaryCount.value = count;
        } else if (type === "RESULTS") {
          // Worker zwraca { deep: {...}, loose: {...} } lub null
          rhymeResultsRaw.value = results || { deep: {}, loose: {} };
          
          // Automatyczne przełączanie: jeśli nie ma dokładnych (deep), ale są luźne, przełącz na luźne
          const hasDeep = Object.keys(rhymeResultsRaw.value.deep).length > 0;
          const hasLoose = Object.keys(rhymeResultsRaw.value.loose).length > 0;
          
          if (!hasDeep && hasLoose) {
             rhymeTab.value = 'loose';
          } else {
             rhymeTab.value = 'deep';
          }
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
      if (dictWorker) dictWorker.postMessage({ type: "FIND", payload: { word: rhymeInput.value } });
    }

    // Computed property, które zwraca listę dla AKTUALNEJ zakładki
    const currentRhymeList = computed(() => {
      return rhymeResultsRaw.value[rhymeTab.value] || {};
    });

    // Helper sprawdzający czy są wyniki w AKTUALNEJ zakładce
    const hasAnyResults = computed(() => {
      return Object.keys(currentRhymeList.value).length > 0;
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

    /* --- SEKCJA METRONOMU --- */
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

    /* --- CORE --- */
    const showLanding = ref(true);
    const text = ref("");
    const syllableCounts = ref([]);
    function enterApp() { playIntroSound(); showLanding.value=false; }
    function updateCounts() { syllableCounts.value = text.value.split("\n").map(countSyllablesInLine); }
    watch(text, updateCounts);
    
    function syncScroll() {
      const ta = document.getElementById("text-editor");
      const sc = document.querySelector(".sylab-container");
      if(ta && sc) sc.scrollTop = ta.scrollTop;
    }
    watch(showLanding, v => { if(!v) setTimeout(() => document.getElementById("text-editor")?.addEventListener("scroll", syncScroll), 100); });

    onMounted(() => { loadSounds(); initWorker(); });
    onUnmounted(() => { if(timerID) cancelAnimationFrame(timerID); dictWorker?.terminate(); });

    return {
      showLanding, enterApp, text, syllableCounts, playTone,
      showMetronomePanel, toggleMetronomePanel, bpm, metrum, metroSoundType, isPlaying, togglePlay, currentBeat,
      showRhymePanel, toggleRhymePanel, rhymeInput, rhymeTab, currentRhymeList, findRhymes, insertRhyme, hasSearched, updateSelection, dictionaryCount, hasAnyResults
    };
  }
}).mount("#app");