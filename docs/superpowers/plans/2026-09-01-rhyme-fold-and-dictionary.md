# Rhyme fold + nowy słownik — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zostawić dwa klucze rymu (Dokładne / Luźne), ale złożyć prawdziwszy fold fonetyczny, uciąć gramatyczny flood i podmienić `static/slownik.txt` na 200k czystych form z PoliMorfu uszeregowanych częstością z obecnej listy.

**Architecture:** Logika fonetyczna, POS i rodziny końcówek wychodzi do `rhyme-core.js` (Worker ładuje przez `importScripts`, testy Node przez `module.exports`). Worker tylko ładuje TSV, buduje indeks `Map` klucz→indeksy i zwraca wyniki. Słownik buduje jednorazowo `tools/build-slownik.py` (PoliMorf.tab.gz × ranga z obecnego `slownik.txt`).

**Tech Stack:** Vanilla JS (Web Worker), Node wbudowane `node --test`, Python 3.13 (już na maszynie), gzip/urllib.

## Global Constraints

- Matcher zostaje dyskretny: deep key XOR loose key; bez edit distance i bez nowej zakładki.
- Strefa rymu: od ostatniej akcentowanej samogłoski do końca (po foldzie).
- Akcent domyślny: **norma użytkowa** = paroksyton (przedostatnia), także `-ika/-yka` i `-liśmy`.
- Rozwinięcie ą/ę **nie** dodaje jądra sylaby (poślizg nosowy to `~`, nie `u`/`o` jako druga samogłoska).
- Payload: `static/slownik.txt`, TSV `spelling<TAB>pos`, posortowany malejącą częstością, **200_000** form, długość ≥ 2.
- UI copy (Dokładne / Luźne / ⭐ Rymy Szlachetne) bez zmian, chyba że task mówi inaczej.
- Bez backendu. Bez araxne (GPL-3). Bez SUBTLEX-PL jako pliku źródłowego (404).
- Licencja nie blokuje (projekt prywatny), ale kręgosłup to i tak PoliMorf, bo ma tagi NKJP.

## Wybrany słownik (decyzja)

**Spine (formy + POS):** PoliMorf, zrzut **2026-08-23**

- URL: `https://download.sgjp.pl/morfeusz/20260823/polimorf-20260823.tab.gz` (45 MB gzip)
- Indeks katalogu: `https://download.sgjp.pl/morfeusz/` (najnowszy folder `YYYYMMDD`)
- Format linii (5 kolumn, UTF-8): `forma \t lemat \t tag \t typ_nazwy \t extra`
- Przykład: `Aalborgach\tAalborg\tsubst:pl:loc:m3\tnazwa_geograficzna\tzwykle_lp`
- Tag to NKJP flexeme (`subst`, `ger`, `pact`, `ppas`, `praet`, `fin`, `cond`, `depr`, …) — tego obecny plik nie ma (`verb` to alias, `ger` wpadało do `inne`).

**Ranga (częstość):** obecny `static/slownik.txt` (~987 911 wierszy, kolejność = ranga). Nie ściągamy NKJPNGrams (download na ZIL jest pusty). Przy joinie: `ranga = numer linii po nagłówku`; forma z PoliMorfu bez trafienia w starą listę idzie na koniec i prawie na pewno wypada przy cieciu 200k.

**Cięcie:** 200 000 unikalnych form (środek pasma 150–300k). Nazwy własne tylko jeśli mają rangę w starym pliku.

**Odrzucone na kręgosłup:**

| Źródło | Dlaczego nie |
|--------|----------------|
| Sam obecny `slownik.txt` | `napisy24`, `b?dzie`, `ign`/`tsym`/`xxx`, brak `ger`/`pact` |
| SUBTLEX-PL oficjalny | `crr.ugent.be/subtlex-pl` → 404; i tak 449k bez nazw |
| SJP odmiany `https://sjp.pl/slownik/odmiany/sjp-odm-20260901.zip` | formy bez POS |
| `sgjp-20260823.tab.gz` | węższy niż PoliMorf (PoliMorf = SGJP + Morfologik) |
| wordfreq / Wiktionary | brak POS albo ShareAlike jako spine — niepotrzebne, skoro ranga już leży w repo |

## File map

- Create: `rhyme-core.js` — fold, profil rymu, POS, rodziny końcówek
- Create: `tests/rhyme-core.test.js` — `node --test`
- Create: `tools/build-slownik.py` — join PoliMorf × ranga
- Modify: `dict-worker.js` — `importScripts`, indeks, Szlachetne + rym gramatyczny, sort po kolejności pliku (= ranga)
- Modify: `static/slownik.txt` — wygenerowany payload (nie ręcznie)
- Unchanged: `app.js`, `index.html` (nadal `LOAD static/slownik.txt`)

---

### Task 1: `rhyme-core.js` + testy foldu ą/ę i wygłosu

**Files:**
- Create: `rhyme-core.js`
- Create: `tests/rhyme-core.test.js`

**Interfaces:**
- Consumes: nic
- Produces: `toPhonetic(word: string): string`, `getRhymeProfile(rawWord: string): { deep: string, loose: string }`, plus później `mapPosToCategory`, `suffixFamily`. Eksport: globałe na `self` (Worker) i `module.exports` (Node).

- [ ] **Step 1: Napisz failing test**

```javascript
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { toPhonetic, getRhymeProfile } = require("../rhyme-core.js");

test("ó ch rz x i wygłos", () => {
  assert.equal(toPhonetic("lód"), "lut");
  assert.equal(toPhonetic("kod"), "kot");
  assert.equal(toPhonetic("chleb"), "hlep");
  assert.equal(toPhonetic("góra"), "gura");
  assert.equal(toPhonetic("rzeka"), "żeka");
  assert.equal(toPhonetic("extra"), "ekstra");
});

test("ą/ę: kontekstowa realizacja, jedno jądro", () => {
  assert.equal(toPhonetic("kąt"), "kont");
  assert.equal(toPhonetic("ząb"), "zomp");
  assert.equal(toPhonetic("idę"), "ide");
  assert.equal(toPhonetic("idą"), "ido~");
  assert.equal(toPhonetic("wzięli"), "wzieli");
  assert.equal(toPhonetic("zaczął"), "zaczoł");
  assert.equal(toPhonetic("wąż"), "wo~sz");
  assert.equal(getRhymeProfile("kąt").deep, getRhymeProfile("front").deep); // ont
  assert.equal(getRhymeProfile("idę").deep.includes("ę"), false);
  assert.equal(getRhymeProfile("idą").deep.includes("ą"), false);
  assert.notEqual(getRhymeProfile("idę").deep, getRhymeProfile("idą").deep);
});
```

- [ ] **Step 2: Uruchom test — ma paść**

Run: `node --test tests/rhyme-core.test.js`
Expected: FAIL (`Cannot find module` albo `toPhonetic is not a function`)

- [ ] **Step 3: Minimalna implementacja `rhyme-core.js`**

```javascript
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
```

Uwaga: `~` i `ŋ` **nie** są w `VOWELS`, więc `idą` → `ido~` ma jedno jądro `o`.

Jeśli `kąt` vs `front` nie zgrają się przez `f` na początku — deep key to od akcentu: oba `ont`. Test zostaje.

- [ ] **Step 4: Uruchom testy**

Run: `node --test tests/rhyme-core.test.js`
Expected: PASS. Jeśli `wąż` nie przejdzie (ż po ekspansji vs `finalDevoice` ż→sz), popraw kolejność: `expandNasals` widzi `ż` jako frykatywę **przed** ubezdźwięcznieniem — `wąż` → `wo~ż` → `finalDevoice` → `wo~sz`. Zostaw test `wo~sz`.

- [ ] **Step 5: Commit**

```bash
git add rhyme-core.js tests/rhyme-core.test.js
git commit -m "test: extract rhyme core and cover nasal expansion"
```

---

### Task 2: Upodobnienie wewnątrzwyrazowe

**Files:**
- Modify: `rhyme-core.js` (`toPhonetic`)
- Modify: `tests/rhyme-core.test.js`

**Interfaces:**
- Consumes: `toPhonetic` z Task 1
- Produces: to samo API; *ławka* i *trawka* mają identyczny deep key

- [ ] **Step 1: Failing test**

```javascript
test("wewnętrzne ubezdźwięcznienie: ławka = trawka", () => {
  assert.equal(toPhonetic("ławka"), toPhonetic("trawka"));
  assert.match(toPhonetic("ławka"), /afka$/);
  assert.match(toPhonetic("prośba"), /proźba$/);
  assert.equal(getRhymeProfile("ławka").deep, getRhymeProfile("trawka").deep);
});
```

- [ ] **Step 2: Run**

Run: `node --test tests/rhyme-core.test.js`
Expected: FAIL na `ławka` (zostaje `awka` vs `afka`)

- [ ] **Step 3: Tokenizacja obstruentów + regresywne udźwięcznienie/ubezdźwięcznienie, potem wygłos**

Wstaw **przed** `finalDevoice`. Digrafy od najdłuższych: `dż dź dz sz cz`. Pary:

```javascript
const DIGRAPHS = ["dż", "dź", "dz", "sz", "cz"];
const VOICE = {
  b: "p", d: "t", g: "k", w: "f", z: "s", ź: "ś", ż: "sz",
  dz: "c", dź: "ć", dż: "cz",
  p: "b", t: "d", k: "g", f: "w", s: "z", ś: "ź", sz: "ż",
  c: "dz", ć: "dź", cz: "dż"
};
const VOICED = new Set(["b","d","g","w","z","ź","ż","dz","dź","dż"]);
const VOICELESS = new Set(["p","t","k","f","s","ś","sz","c","ć","cz"]);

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

function assimilate(w) {
  const t = tokenize(w);
  for (let i = t.length - 2; i >= 0; i--) {
    if (!isObstruent(t[i]) || !isObstruent(t[i + 1])) continue;
    t[i] = forceVoicing(t[i], VOICED.has(t[i + 1]));
  }
  return t.join("");
}
```

`toPhonetic`: `expandNasals` → `assimilate` → `finalDevoice`.

- [ ] **Step 4: Run**

Run: `node --test tests/rhyme-core.test.js`
Expected: PASS (w tym stare testy ą/ę)

- [ ] **Step 5: Commit**

```bash
git add rhyme-core.js tests/rhyme-core.test.js
git commit -m "fix: assimilate obstruent voicing inside the word"
```

---

### Task 3: Akcent użytkowy (bez daktyli z końcówki)

**Files:**
- Modify: `rhyme-core.js` — **nie** dodawaj `isProparoxytone`
- Modify: `tests/rhyme-core.test.js`

**Interfaces:**
- Consumes: `getRhymeProfile` (już paroksyton z Task 1)
- Produces: `matematyka` i `muzyka` dzielą żeński deep key `yka` (nie daktyl `atyka` vs `yka`)

- [ ] **Step 1: Test**

```javascript
test("użytkowy paroksyton: -ika/-yka i -liśmy jak żeńskie", () => {
  assert.equal(getRhymeProfile("matematyka").deep, getRhymeProfile("muzyka").deep);
  assert.equal(getRhymeProfile("polityce").deep.endsWith("tyce"), true);
  assert.equal(getRhymeProfile("byliśmy").deep, getRhymeProfile("robiliśmy").deep);
});
```

- [ ] **Step 2: Run**

Run: `node --test tests/rhyme-core.test.js`
Expected: PASS już teraz, jeśli Task 1 nie wniósł `isProparoxytone`. Jeśli ktoś skopiował stary worker — FAIL, wtedy usuń offset 3.

- [ ] **Step 3:** Upewnij się, że w `rhyme-core.js` **nie ma** `isProparoxytone`. Dla ≥2 sylab zawsze `offsetFromEnd = 2`.

- [ ] **Step 4: Run** — PASS

- [ ] **Step 5: Commit**

```bash
git add rhyme-core.js tests/rhyme-core.test.js
git commit -m "fix: use spoken penult stress for rhyme keys"
```

---

### Task 4: POS NKJP + rodziny końcówek

**Files:**
- Modify: `rhyme-core.js`
- Modify: `tests/rhyme-core.test.js`

**Interfaces:**
- Consumes: tag surowy (`subst:sg:nom:m3` albo `verb`)
- Produces: `mapPosToCategory(rawTag: string): string`, `suffixFamily(word: string): string | null`

- [ ] **Step 1: Test**

```javascript
const { mapPosToCategory, suffixFamily } = require("../rhyme-core.js");

test("NKJP flexemes", () => {
  assert.equal(mapPosToCategory("ger:sg:nom:n:perf:aff"), "rzeczownik");
  assert.equal(mapPosToCategory("pact:sg:nom:m1:imperf:aff"), "przymiotnik");
  assert.equal(mapPosToCategory("ppas:sg:nom:n:perf"), "przymiotnik");
  assert.equal(mapPosToCategory("praet:sg:m1:perf"), "czasownik");
  assert.equal(mapPosToCategory("cond:sg:m1:imperf"), "czasownik");
  assert.equal(mapPosToCategory("fin:sg:ter:imperf"), "czasownik");
  assert.equal(mapPosToCategory("verb"), "czasownik");
  assert.equal(mapPosToCategory("numcol"), "liczebnik");
  assert.equal(mapPosToCategory("tsym"), "inne");
});

test("suffix families", () => {
  assert.equal(suffixFamily("kochanie"), "anie");
  assert.equal(suffixFamily("śpiewanie"), "anie");
  assert.equal(suffixFamily("kochali"), "ali");
  assert.equal(suffixFamily("miłego"), "ego");
  assert.equal(suffixFamily("miłość"), "osc");
  assert.equal(suffixFamily("woda"), null);
});
```

- [ ] **Step 2: Run** — FAIL (brak eksportów)

- [ ] **Step 3: Dopisz do `api` i implementacji**

```javascript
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
  if (/ość$/.test(w)) return "osc";
  return null;
}
```

Dodaj obie funkcje do obiektu `api`.

- [ ] **Step 4: Run** — PASS

- [ ] **Step 5: Commit**

```bash
git add rhyme-core.js tests/rhyme-core.test.js
git commit -m "feat: map NKJP flexemes and grammatical suffix families"
```

---

### Task 5: Skrypt budowy `slownik.txt`

**Files:**
- Create: `tools/build-slownik.py`

**Interfaces:**
- Consumes: `static/slownik.txt` (stara ranga), URL PoliMorfu
- Produces: nadpisuje `static/slownik.txt` nagłówkiem `spelling\tdom.pos` i 200 000 wierszy `forma\tklasa`

- [ ] **Step 1: Test skryptu „na sucho” nie ma sensu bez sieci — zamiast tego: minimalny unit na dominant POS w samym pliku.** Dopisz na dole `tools/build-slownik.py` funkcje czyste i sprawdź je:

```python
# fragment testowany ręcznie: python -c "from tools..." nie zadziała (moduł).
# Osadź funkcje na górze i uruchom: python tools/build-slownik.py --self-test
```

Self-test w `main`:

```python
assert dominant_pos(["subst:sg", "subst:pl", "adj:sg"]) == "subst"
assert clean_form("Kochanie!") == "kochanie"
assert clean_form("w") == ""  # za krótkie
print("self-test ok")
```

- [ ] **Step 2: Uruchom self-test przed downloadem**

Run: `python tools/build-slownik.py --self-test`
Expected: FAIL (plik nie istnieje)

- [ ] **Step 3: Pełny skrypt**

```python
#!/usr/bin/env python3
"""Zbuduj static/slownik.txt: PoliMorf formy+POS × ranga ze starego slownik.txt."""
from __future__ import annotations

import argparse
import gzip
import io
import sys
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OLD_DICT = ROOT / "static" / "slownik.txt"
OUT_DICT = ROOT / "static" / "slownik.txt"
POLIMORF_URL = "https://download.sgjp.pl/morfeusz/20260823/polimorf-20260823.tab.gz"
CUT = 200_000
POS_PRIORITY = [
    "subst", "ger", "adj", "pact", "ppas", "praet", "fin", "inf",
    "cond", "adv", "num",
]

def clean_form(raw: str) -> str:
    w = raw.strip().lower()
    out = []
    for ch in w:
        if ("a" <= ch <= "z") or ch in "ąćęłńóśźżq":
            out.append(ch)
    s = "".join(out)
    return s if len(s) >= 2 else ""

def coarse(tag: str) -> str:
    return tag.split(":")[0].lower() if tag else ""

def dominant_pos(tags: list[str]) -> str:
    c = Counter(coarse(t) for t in tags if t)
    if not c:
        return "xxx"
    best_n = max(c.values())
    cands = {k for k, n in c.items() if n == best_n}
    for p in POS_PRIORITY:
        if p in cands:
            return p
    return next(iter(cands))

def load_ranks(path: Path) -> dict[str, int]:
    ranks: dict[str, int] = {}
    with path.open(encoding="utf-8") as f:
        header = f.readline()
        n = 0
        for line in f:
            n += 1
            parts = line.rstrip("\n").split("\t")
            if not parts:
                continue
            w = clean_form(parts[0])
            if w and w not in ranks:
                ranks[w] = n
    return ranks

def iter_polimorf(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": "SyllabaeBuilder/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        with gzip.GzipFile(fileobj=resp) as z:
            for raw in z:
                line = raw.decode("utf-8").rstrip("\n")
                if not line or line.startswith("#") or "\t" not in line:
                    continue
                parts = line.split("\t")
                if len(parts) < 3:
                    continue
                yield parts[0], parts[2], parts[3] if len(parts) > 3 else ""

def build(url: str, old: Path, cut: int) -> list[tuple[str, str]]:
    ranks = load_ranks(old)
    tags_by_form: dict[str, list[str]] = defaultdict(list)
    for form, tag, _name in iter_polimorf(url):
        w = clean_form(form)
        if not w:
            continue
        tags_by_form[w].append(tag)
    rows = []
    missing = 10_000_000
    for w, tags in tags_by_form.items():
        pos = dominant_pos(tags)
        if pos in {"ign", "xxx", "tsym", "tnum", "interp", "brev"}:
            continue
        rank = ranks.get(w, missing)
        rows.append((rank, w, pos))
    rows.sort(key=lambda r: (r[0], r[1]))
    seen = set()
    out = []
    for rank, w, pos in rows:
        if w in seen:
            continue
        seen.add(w)
        out.append((w, pos))
        if len(out) >= cut:
            break
    return out

def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--self-test", action="store_true")
    p.add_argument("--url", default=POLIMORF_URL)
    p.add_argument("--cut", type=int, default=CUT)
    args = p.parse_args()
    if args.self_test:
        assert dominant_pos(["subst:sg", "subst:pl", "adj:sg"]) == "subst"
        assert clean_form("Kochanie!") == "kochanie"
        assert clean_form("w") == ""
        print("self-test ok")
        return
    if not OLD_DICT.exists():
        sys.exit(f"brak {OLD_DICT}")
    print("join PoliMorf × ranga (to chwilę potrwa, ~45MB)...")
    rows = build(args.url, OLD_DICT, args.cut)
    tmp = OUT_DICT.with_suffix(".txt.tmp")
    with tmp.open("w", encoding="utf-8", newline="\n") as f:
        f.write("spelling\tdom.pos\n")
        for w, pos in rows:
            f.write(f"{w}\t{pos}\n")
    tmp.replace(OUT_DICT)
    print(f"zapisano {len(rows)} form → {OUT_DICT}")

if __name__ == "__main__":
    main()
```

Nazwy własne: **nie filtrujemy kolumny 4**. Forma wpada, jeśli jest w PoliMorfie; ranga ze starej listy i tak wycina ogon (`szeriemietjewa`, `napisy24` nie są w PoliMorfie albo mają rangę ~1e6).

- [ ] **Step 4: Self-test**

Run: `python tools/build-slownik.py --self-test`
Expected: `self-test ok`

- [ ] **Step 5: Commit skryptu (jeszcze bez nowego TSV)**

```bash
git add tools/build-slownik.py
git commit -m "feat: add PoliMorf frequency-cut dictionary builder"
```

---

### Task 6: Wygeneruj nowy `static/slownik.txt`

**Files:**
- Modify: `static/slownik.txt` (wyjście skryptu)

**Interfaces:**
- Consumes: Task 5, sieć do `download.sgjp.pl`
- Produces: ~200 001 linii (nagłówek + 200k); pierwsze wiersze to częste polskie formy z tagiem `subst`/`qub` nie — qub może nie być w POS_PRIORITY, ale `part`/`conj` zostaną jako swój coarse tag; worker zmapuje je na `inne`. To OK (krótkie funkcjowce i tak odpadają filtrem długości ≥ 2, `nie` zostanie).

- [ ] **Step 1:** Uruchom build (kopia zapasowa niepotrzebna — git trzyma stary plik)

Run: `python tools/build-slownik.py`
Expected: `zapisano 200000 form → ...\static\slownik.txt` po 1–3 min.

- [ ] **Step 2: Sanity**

Run:

```bash
python -c "from pathlib import Path
p=Path('static/slownik.txt')
lines=p.read_text(encoding='utf-8').splitlines()
print('n', len(lines)-1, 'bytes', p.stat().st_size)
print('head', lines[:6])
print('has napisy24', any(l.startswith('napisy24') for l in lines))
print('has sie ign', any(l.startswith('sie\t') for l in lines))
"
```

Expected: `n 200000`, brak `napisy24`, rozmiar wyraźnie < 16 MB (orientacyjnie 3–6 MB). `się` może być jako forma PoliMorfu (nie `sie\tign`).

- [ ] **Step 3:** Jeśli `n != 200000`, nie tnij ręcznie — popraw `CUT` / filtr w skrypcie i odpal ponownie.

- [ ] **Step 4: Commit payloadu**

```bash
git add static/slownik.txt
git commit -m "chore: replace word list with 200k PoliMorf forms"
```

---

### Task 7: Worker — `importScripts`, indeks, gramatyczny bucket

**Files:**
- Modify: `dict-worker.js` (cała logika fonetyczna wychodzi; zostaje LOAD/FIND)

**Interfaces:**
- Consumes: `toPhonetic`, `getRhymeProfile`, `mapPosToCategory`, `suffixFamily` z `rhyme-core.js`
- Produces: te same komunikaty `{ type: "READY", count }` i `{ type: "RESULTS", results: { deep, loose } }`
- `dictData[i] = { word, cat, deepKey, looseKey, family }`
- `deepIndex: Map<string, number[]>`, `looseIndex: Map<string, number[]>` — tablice w kolejności pliku = ranga
- `wordIndex: Map<string, number>` — POS celu O(1)

- [ ] **Step 1:** Na górze `dict-worker.js` zaraz po `let dictData = []`:

```javascript
importScripts("rhyme-core.js");

const deepIndex = new Map();
const looseIndex = new Map();
const wordIndex = new Map();

function indexPush(map, key, i) {
  let arr = map.get(key);
  if (!arr) {
    arr = [];
    map.set(key, arr);
  }
  arr.push(i);
}
```

Usuń lokalne `toPhonetic`, `isProparoxytone`, `getRhymeProfile`, `mapPosToCategory` (są w core). Zostaw `DEMO_WORDS` / `DEMO_POS` i `onmessage`.

- [ ] **Step 2: `processData` buduje indeks**

```javascript
function processData(words, posTags) {
  dictData = [];
  deepIndex.clear();
  looseIndex.clear();
  wordIndex.clear();
  const seen = new Set();
  for (let i = 0; i < words.length; i++) {
    const word = words[i].trim().toLowerCase().replace(/[^a-zqcąęćłńóśźż]/g, "");
    if (!word || word.length < 2 || seen.has(word)) continue;
    seen.add(word);
    const profile = getRhymeProfile(word);
    const cat = mapPosToCategory(posTags[i]);
    const idx = dictData.length;
    dictData.push({
      word,
      cat,
      deepKey: profile.deep,
      looseKey: profile.loose,
      family: suffixFamily(word)
    });
    wordIndex.set(word, idx);
    indexPush(deepIndex, profile.deep, idx);
    indexPush(looseIndex, profile.loose, idx);
  }
}
```

- [ ] **Step 3: `findRhymes` po indeksie + demotion**

```javascript
function pushCapped(bucket, key, word, limit) {
  if (!bucket[key]) bucket[key] = [];
  if (bucket[key].length < limit) bucket[key].push(word);
}

function findRhymes(rawTarget) {
  const target = rawTarget.toLowerCase().trim().replace(/[^a-zqcąęćłńóśźż]/g, "");
  if (!target) {
    self.postMessage({ type: "RESULTS", results: null });
    return;
  }
  const targetProfile = getRhymeProfile(target);
  let targetCat = null;
  if (wordIndex.has(target)) targetCat = dictData[wordIndex.get(target)].cat;
  const targetFam = suffixFamily(target);

  const deepResults = { "⭐ Rymy Szlachetne": [], "rym gramatyczny": [] };
  const looseResults = {};
  const LIMIT_PER_CAT = 40;
  const NOBLE_LIMIT = 60;
  const GRAM_LIMIT = 20;

  const deepIds = deepIndex.get(targetProfile.deep) || [];
  for (let k = 0; k < deepIds.length; k++) {
    const entry = dictData[deepIds[k]];
    if (entry.word === target) continue;
    const isNoble =
      targetCat &&
      entry.cat !== "inne" &&
      targetCat !== "inne" &&
      entry.cat !== targetCat;
    if (isNoble) {
      pushCapped(deepResults, "⭐ Rymy Szlachetne", entry.word, NOBLE_LIMIT);
      continue;
    }
    const gram = entry.family && entry.family === targetFam;
    if (gram) {
      pushCapped(deepResults, "rym gramatyczny", entry.word, GRAM_LIMIT);
    } else {
      pushCapped(deepResults, entry.cat, entry.word, LIMIT_PER_CAT);
    }
  }

  const looseIds = looseIndex.get(targetProfile.loose) || [];
  for (let k = 0; k < looseIds.length; k++) {
    const entry = dictData[looseIds[k]];
    if (entry.word === target) continue;
    if (entry.deepKey === targetProfile.deep) continue;
    pushCapped(looseResults, entry.cat, entry.word, LIMIT_PER_CAT);
  }

  if (deepResults["⭐ Rymy Szlachetne"].length === 0) delete deepResults["⭐ Rymy Szlachetne"];
  if (deepResults["rym gramatyczny"].length === 0) delete deepResults["rym gramatyczny"];

  self.postMessage({ type: "RESULTS", results: { deep: deepResults, loose: looseResults } });
}
```

Luźne nadal XOR-owane z dokładnym (`deepKey ===` skip). Kolejność w `deepIds` = kolejność w pliku = częstość.

- [ ] **Step 4: Parser LOAD bez zmian funkcjonalnych** (nadal `parts[0]` słowo, `parts[1]` POS). Demo fallback zostaje.

- [ ] **Step 5: Commit**

```bash
git add dict-worker.js
git commit -m "feat: index rhyme keys and demote grammatical suffix rhymes"
```

---

### Task 8: Weryfikacja w przeglądarce (nie zrzut ekranu)

**Files:** none (ręcznie + serwer)

Worker + `fetch` nie działają na `file://`.

- [ ] **Step 1:** Serwer

Run: `python -m http.server 8080`
Expected: `Serving HTTP on :: port 8080`

- [ ] **Step 2:** Otwórz `http://localhost:8080/`, wejdź do edytora, panel rymów. Placeholder ma pokazać `Baza: 200.0k słów` (nie demo).

- [ ] **Step 3: Przypadki z briefu**

| Target | Oczekiwanie |
|--------|-------------|
| `kąt` | Dokładne zawierają rzeczy na [ont], nie tylko pisane *ąt* |
| `ławka` | Dokładne zawierają `trawka` (albo odwrotnie) |
| `idę` | nie ta sama deep grupa co `idą` |
| `lód` | `cud` / `brud` (już było) |
| `kochanie` | `śpiewanie` w **rym gramatyczny**, nie na górze rzeczowników |
| `woda` | `uroda` / `pogoda` w rzeczownik, posortowane częstością |
| `matematyka` | trafia się `muzyka` w Dokładnych (żeński `-yka`) |
| `napisy24` jako zapytanie | brak / pusto, nie śmieci w bazie |

Konsola workera: `Przetworzono 200000 słów` (liczba z READY).

- [ ] **Step 4:** Jeśli FIND > ~100 ms na 200k po indeksie — OK. Jeśli nadal skan liniowy, sprawdź czy `importScripts` się udał (`getRhymeProfile is not defined` = zła ścieżka: Worker musi stać obok `rhyme-core.js` w katalogu głównym repo).

- [ ] **Step 5: Commit** tylko jeśli w Step 3 poprawiałeś kod; w przeciwnym razie nic.

---

## Coverage vs brief

| Wymaganie | Task |
|-----------|------|
| Dwa dyskretne klucze | 1, 7 (bez zmiany predykatu) |
| ą/ę | 1 |
| Voicing wewnątrz | 2 |
| Użytkowy penult | 3 |
| POS ger/pact/ppas/verbals | 4, 5 |
| Suffix demotion | 4, 7 |
| Nowy słownik 150–300k | 5, 6 |
| Częstość, nie kolejność przypadku | 5 (sort rangi) + 7 (indeks w tej kolejności) |
| Indeks zamiast O(N) | 7 |
| Nie shipować śmieci / SUBTLEX | 5, 6 |
| Palatale ci↔ć, wzorcowy toggle, araxne | poza planem (§9/§10) |

## Placeholder scan

Brak TBD. URL PoliMorfu jest pinowany do `20260823`; nowszy zrzut = zmień `POLIMORF_URL` w skrypcie (katalog `https://download.sgjp.pl/morfeusz/`).
