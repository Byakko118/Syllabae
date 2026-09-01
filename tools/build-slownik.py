#!/usr/bin/env python3
"""Zbuduj static/slownik.txt: PoliMorf formy+POS × ranga ze starego slownik.txt."""
from __future__ import annotations

import argparse
import gzip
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
        f.readline()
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
