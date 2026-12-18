#!/usr/bin/env python3
"""
Load an AADR release into a local SQLite database.

Usage:
    python ingest_aadr.py --anno v62.anno --ind v62.ind --db genexpert.db
    python ingest_aadr.py --db genexpert.db --report

The Allen Ancient DNA Resource ships a tab-separated `.anno` file of sample
metadata and an EIGENSTRAT `.ind` file naming the individuals in the genotype
matrix. This turns both into one indexed table the API can query.

Why the column matching is fuzzy
--------------------------------
AADR renames columns between releases. "Date mean in BP" became "Date mean in
BP in years before 1950 CE (OxCal mu for a direct radiocarbon date, and average
of range for a contextual date)". Latitude has been "Lat.", "GISLat" and
"Lat". Matching on exact strings means a parser that works on v54 and silently
produces an empty table on v62, which is worse than failing. So each field is
found by normalised substring match against a list of candidates, and anything
unmatched is reported loudly rather than filled with a guess.

Nothing here invents values. A field the file does not carry stays NULL, and
--report tells you which ones those were.
"""

from __future__ import annotations

import argparse
import csv
import os
import re
import sqlite3
import sys
from dataclasses import dataclass

# The 1240K capture panel's full target count, used to turn a raw SNP count
# into a coverage fraction.
PANEL_1240K_TARGETS = 1_233_013

# Values AADR uses for "we do not know". Treated as NULL, never as zero: a
# sample with unknown coverage is not a sample with no coverage.
NULL_TOKENS = {
    "",
    "..",
    "...",
    "n/a",
    "na",
    "nan",
    "none",
    "null",
    "unknown",
    "not applicable",
    "not available",
    "no data",
    "-",
}


def _norm(s: str) -> str:
    """Lowercase, strip punctuation and collapse spaces, for header matching."""
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


# field -> candidate header fragments, most specific first. A candidate matches
# if it is a substring of the normalised header, or the header of it.
COLUMNS: dict[str, list[str]] = {
    "genetic_id": ["genetic id", "instance id", "version id"],
    "master_id": ["master id"],
    "group_id": ["group id", "population id"],
    "ybp": [
        "date mean in bp in years before 1950",
        "date mean in bp",
        "mean date bp",
        "ybp",
    ],
    "ysd": ["date standard deviation in bp", "date sd", "standard deviation"],
    "full_date": ["full date", "date in calbp", "calibrated date"],
    "lat": ["gislat", "lat"],
    "lon": ["gislon", "long", "lon"],
    "political_entity": ["political entity", "country"],
    "locality": ["locality"],
    "snps_autosomal": [
        "snps hit on autosomal targets",
        "snps hit on autosomal",
        "autosomal snps",
        "snps hit",
    ],
    "coverage_1240k": ["1240k coverage", "coverage on 1240k", "mean coverage"],
    "data_source": ["data source", "pulldown strategy", "library type"],
    "damage": ["damage", "udg"],
    "n_libraries": ["no libraries", "number of libraries", "libraries"],
    "publication": ["publication", "citation", "paper"],
    "molecular_sex": ["molecular sex", "genetic sex", "sex"],
    "y_haplogroup": ["y haplogroup"],
    "mt_haplogroup": ["mtdna haplogroup", "mt haplogroup"],
    "assessment": ["assessment", "qc"],
}

# Without these there is no usable record at all.
REQUIRED = ("genetic_id", "group_id")


@dataclass
class Resolved:
    """Which spreadsheet column each field came from."""

    index: dict[str, int]
    missing: list[str]
    headers: list[str]


def resolve_columns(headers: list[str]) -> Resolved:
    """Map our field names onto this file's actual headers."""
    norm = [_norm(h) for h in headers]
    index: dict[str, int] = {}

    for field, candidates in COLUMNS.items():
        best: tuple[int, int] | None = None  # (candidate rank, column index)
        for rank, cand in enumerate(candidates):
            for col, h in enumerate(norm):
                if not h:
                    continue
                # Exact beats prefix beats containment, and an earlier
                # candidate beats a later one.
                if h == cand:
                    score = (rank, 0)
                elif h.startswith(cand) or cand.startswith(h):
                    score = (rank, 1)
                elif cand in h:
                    score = (rank, 2)
                else:
                    continue
                key = (score[0] * 10 + score[1], col)
                if best is None or key[0] < best[0]:
                    best = (key[0], col)
        if best is not None:
            index[field] = best[1]

    # "lon" must not steal the column "lat" already took: several AADR headers
    # normalise to overlapping text ("Long." vs "Lat.").
    if index.get("lon") == index.get("lat") and "lat" in index:
        for col, h in enumerate(norm):
            if col != index["lat"] and (h.startswith("long") or h == "lon" or "gislon" in h):
                index["lon"] = col
                break
        else:
            index.pop("lon", None)

    missing = [f for f in COLUMNS if f not in index]
    return Resolved(index=index, missing=missing, headers=headers)


def _cell(row: list[str], idx: int | None) -> str | None:
    if idx is None or idx >= len(row):
        return None
    v = row[idx].strip()
    return None if v.lower() in NULL_TOKENS else v


def _num(row: list[str], idx: int | None) -> float | None:
    v = _cell(row, idx)
    if v is None:
        return None
    # AADR writes things like "1,234", "2500 +/- 30", ">10000".
    m = re.search(r"-?\d[\d,]*\.?\d*", v.replace(",", ""))
    if not m:
        return None
    try:
        return float(m.group(0))
    except ValueError:
        return None


def library_type(data_source: str | None, genetic_id: str | None) -> str | None:
    """
    DS (double-stranded) or SS (single-stranded) where the file says so.

    AADR does not carry this as its own column in every release; where it is
    absent this returns None rather than guessing from the ID suffix, which
    encodes the genotyping method (.DG/.SG/.HO), not the library chemistry.
    """
    for src in (data_source, genetic_id):
        if not src:
            continue
        s = src.lower()
        if "ss" in re.split(r"[^a-z]+", s):
            return "SS"
        if "ds" in re.split(r"[^a-z]+", s):
            return "DS"
        if "single strand" in s or "single-strand" in s:
            return "SS"
        if "double strand" in s or "double-strand" in s:
            return "DS"
    return None


def damage_treatment(damage: str | None, genetic_id: str | None) -> str | None:
    """
    Minus / Half / Plus UDG treatment.

    This decides whether transitions are trustworthy, so it matters for f-stats.
    Returns None when the release does not record it.
    """
    for src in (damage, genetic_id):
        if not src:
            continue
        s = src.lower()
        if "minus" in s or s.endswith("_nudg") or "no udg" in s:
            return "Minus"
        if "half" in s or "partial" in s:
            return "Half"
        if "plus" in s or "full" in s:
            return "Plus"
    return None


SCHEMA = """
CREATE TABLE IF NOT EXISTS samples (
    genetic_id        TEXT PRIMARY KEY,
    master_id         TEXT,
    group_id          TEXT NOT NULL,
    ybp               REAL,
    ysd               REAL,
    ybp_lo            REAL,
    ybp_hi            REAL,
    full_date         TEXT,
    lat               REAL,
    lon               REAL,
    political_entity  TEXT,
    locality          TEXT,
    snps_autosomal    INTEGER,
    coverage_1240k    REAL,
    panel_fraction    REAL,
    data_source       TEXT,
    library_type      TEXT,
    damage            TEXT,
    n_libraries       INTEGER,
    publication       TEXT,
    molecular_sex     TEXT,
    y_haplogroup      TEXT,
    mt_haplogroup     TEXT,
    assessment        TEXT,
    in_ind_file       INTEGER NOT NULL DEFAULT 0,
    ind_sex           TEXT,
    ind_group         TEXT
);
CREATE INDEX IF NOT EXISTS idx_group   ON samples(group_id);
CREATE INDEX IF NOT EXISTS idx_master  ON samples(master_id);
CREATE INDEX IF NOT EXISTS idx_ybp     ON samples(ybp);
CREATE INDEX IF NOT EXISTS idx_country ON samples(political_entity);
CREATE INDEX IF NOT EXISTS idx_snps    ON samples(snps_autosomal);
CREATE INDEX IF NOT EXISTS idx_inind   ON samples(in_ind_file);

CREATE TABLE IF NOT EXISTS ingest_meta (
    key   TEXT PRIMARY KEY,
    value TEXT
);
"""


def read_ind(path: str) -> dict[str, tuple[str, str]]:
    """EIGENSTRAT .ind: whitespace-separated id, sex, group."""
    out: dict[str, tuple[str, str]] = {}
    with open(path, encoding="utf-8", errors="replace") as fh:
        for lineno, line in enumerate(fh, 1):
            parts = line.split()
            if not parts:
                continue
            if len(parts) < 3:
                raise ValueError(
                    f"{path}:{lineno}: expected 'id sex group', got {line.rstrip()!r}"
                )
            out[parts[0]] = (parts[1], parts[2])
    if not out:
        raise ValueError(f"{path}: no individuals found")
    return out


def ingest(anno: str, ind: str | None, db_path: str, *, quiet: bool = False) -> dict:
    if not os.path.exists(anno):
        raise FileNotFoundError(f"anno file not found: {anno}")
    if ind and not os.path.exists(ind):
        raise FileNotFoundError(f"ind file not found: {ind}")

    individuals = read_ind(ind) if ind else {}

    with open(anno, encoding="utf-8", errors="replace", newline="") as fh:
        reader = csv.reader(fh, delimiter="\t")
        try:
            headers = next(reader)
        except StopIteration:
            raise ValueError(f"{anno}: file is empty") from None

        resolved = resolve_columns(headers)
        for field in REQUIRED:
            if field not in resolved.index:
                raise ValueError(
                    f"{anno}: could not find a column for {field!r}.\n"
                    f"Headers seen: {headers[:12]}{'...' if len(headers) > 12 else ''}\n"
                    "If this is a new AADR release, add its header to COLUMNS."
                )

        idx = resolved.index
        rows: list[tuple] = []
        skipped = 0

        for lineno, row in enumerate(reader, 2):
            if not any(c.strip() for c in row):
                continue
            gid = _cell(row, idx.get("genetic_id"))
            grp = _cell(row, idx.get("group_id"))
            if not gid or not grp:
                skipped += 1
                continue

            ybp = _num(row, idx.get("ybp"))
            ysd = _num(row, idx.get("ysd"))
            snps = _num(row, idx.get("snps_autosomal"))
            ind_hit = individuals.get(gid)

            rows.append(
                (
                    gid,
                    _cell(row, idx.get("master_id")),
                    grp,
                    ybp,
                    ysd,
                    (ybp - ysd) if (ybp is not None and ysd is not None) else None,
                    (ybp + ysd) if (ybp is not None and ysd is not None) else None,
                    _cell(row, idx.get("full_date")),
                    _num(row, idx.get("lat")),
                    _num(row, idx.get("lon")),
                    _cell(row, idx.get("political_entity")),
                    _cell(row, idx.get("locality")),
                    int(snps) if snps is not None else None,
                    _num(row, idx.get("coverage_1240k")),
                    (snps / PANEL_1240K_TARGETS) if snps is not None else None,
                    _cell(row, idx.get("data_source")),
                    library_type(_cell(row, idx.get("data_source")), gid),
                    damage_treatment(_cell(row, idx.get("damage")), gid),
                    int(_num(row, idx.get("n_libraries")) or 0) or None,
                    _cell(row, idx.get("publication")),
                    _cell(row, idx.get("molecular_sex")),
                    _cell(row, idx.get("y_haplogroup")),
                    _cell(row, idx.get("mt_haplogroup")),
                    _cell(row, idx.get("assessment")),
                    1 if ind_hit else 0,
                    ind_hit[0] if ind_hit else None,
                    ind_hit[1] if ind_hit else None,
                )
            )

    if not rows:
        raise ValueError(f"{anno}: parsed 0 usable rows (skipped {skipped})")

    con = sqlite3.connect(db_path)
    try:
        con.executescript(SCHEMA)
        con.execute("DELETE FROM samples")
        con.executemany(
            "INSERT OR REPLACE INTO samples VALUES (" + ",".join(["?"] * 27) + ")", rows
        )
        meta = {
            "anno_file": os.path.basename(anno),
            "ind_file": os.path.basename(ind) if ind else "",
            "n_samples": str(len(rows)),
            "n_in_ind": str(sum(r[24] for r in rows)),
            "skipped_rows": str(skipped),
            "unmatched_fields": ",".join(resolved.missing),
            "panel_targets": str(PANEL_1240K_TARGETS),
        }
        con.executemany(
            "INSERT OR REPLACE INTO ingest_meta VALUES (?,?)", list(meta.items())
        )
        con.commit()
    finally:
        con.close()

    # Genotypes live in the .geno matrix, which this does not read; a sample in
    # the .anno but not the .ind cannot be used in any f-statistic.
    orphans = len(rows) - int(meta["n_in_ind"]) if ind else 0
    if not quiet:
        print(f"  parsed      {len(rows)} samples from {os.path.basename(anno)}")
        if ind:
            print(f"  in .ind     {meta['n_in_ind']} (usable for f-stats)")
            if orphans:
                print(f"  NOT in .ind {orphans} (metadata only, no genotypes)")
        if skipped:
            print(f"  skipped     {skipped} rows with no Genetic ID or Group ID")
        if resolved.missing:
            print(f"  no column for: {', '.join(resolved.missing)} (stored as NULL)")
        print(f"  wrote       {db_path}")

    return meta


def report(db_path: str) -> None:
    if not os.path.exists(db_path):
        raise FileNotFoundError(f"database not found: {db_path}")
    con = sqlite3.connect(db_path)
    try:
        meta = dict(con.execute("SELECT key, value FROM ingest_meta").fetchall())
        print(f"source: {meta.get('anno_file', '?')} / {meta.get('ind_file') or 'no .ind'}")
        print(f"samples: {meta.get('n_samples')}  with genotypes: {meta.get('n_in_ind')}")
        if meta.get("unmatched_fields"):
            print(f"columns absent from this release: {meta['unmatched_fields']}")
        print("\nlargest groups with genotypes and >=10k autosomal SNPs:")
        for grp, n, med in con.execute(
            """
            SELECT group_id, COUNT(*) n, CAST(AVG(snps_autosomal) AS INT)
            FROM samples
            WHERE in_ind_file = 1 AND snps_autosomal >= 10000
            GROUP BY group_id ORDER BY n DESC LIMIT 15
            """
        ):
            print(f"  {n:>5}  {med:>8,} mean SNPs  {grp}")
    finally:
        con.close()


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--anno", help="AADR .anno file (tab separated)")
    ap.add_argument("--ind", help="EIGENSTRAT .ind file naming genotyped individuals")
    ap.add_argument("--db", default="genexpert.db", help="output SQLite database")
    ap.add_argument("--report", action="store_true", help="summarise an existing database")
    args = ap.parse_args(argv)

    try:
        if args.report:
            report(args.db)
        else:
            if not args.anno:
                ap.error("--anno is required unless --report is given")
            ingest(args.anno, args.ind, args.db)
    except (FileNotFoundError, ValueError, sqlite3.Error) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
