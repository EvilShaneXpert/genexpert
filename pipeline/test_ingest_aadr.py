#!/usr/bin/env python3
"""
Checks for ingest_aadr.py: `python pipeline/test_ingest_aadr.py`

The point of these is the column matching. AADR renames headers between
releases, so the fixtures below use the real spellings from two of them. A
parser that only handles the release it was written against is the failure mode
worth guarding, because it fails silently -- an empty table, not an error.

No AADR download is needed; the fixtures are written to a temp directory.
"""

from __future__ import annotations

import os
import sqlite3
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from ingest_aadr import (  # noqa: E402
    PANEL_1240K_TARGETS,
    damage_treatment,
    ingest,
    library_type,
    resolve_columns,
)

PASS = 0
FAILED = False


def ok(name, fn):
    global PASS, FAILED
    try:
        fn()
        PASS += 1
        print(f"  ok   {name}")
    except AssertionError as e:
        FAILED = True
        print(f"  FAIL {name}\n       {e}")


def eq(got, want, what=""):
    assert got == want, f"{what} expected {want!r}, got {got!r}"


# --- header rows as they actually appear in these releases ------------------

V50 = [
    "Genetic ID", "Master ID", "Skeletal code", "Group ID",
    "Date mean in BP [OxCal mu for a direct radiocarbon date]",
    "Date standard deviation in BP [OxCal sigma]", "Full Date",
    "Lat.", "Long.", "Political Entity", "Locality",
    "SNPs hit on autosomal targets", "1240k coverage", "Data source",
    "No. Libraries", "Publication", "Molecular Sex", "Y haplogroup",
    "mtDNA haplogroup", "ASSESSMENT",
]

V62 = [
    "Genetic ID", "Master ID", "Group ID",
    "Date mean in BP in years before 1950 CE (OxCal mu for a direct radiocarbon "
    "date, and average of range for a contextual date)",
    "Date standard deviation in BP (OxCal sigma for a direct radiocarbon date)",
    "Full Date One of two formats", "GISLat", "GISLon", "Political Entity",
    "Locality", "SNPs hit on autosomal targets", "Coverage on autosomal targets",
    "Library type (minus=no.damage.correction, half=damage.retained)",
    "Data source", "No. Libraries", "Publication", "Molecular Sex",
    "Y haplogroup (manual curation in terminal mutation format)",
    "mtDNA haplogroup if >2x or published", "ASSESSMENT",
]

# A release that simply does not carry some of what we look for.
SPARSE = ["Genetic ID", "Group ID", "Lat.", "Long.", "SNPs hit on autosomal targets"]

ROWS_V62 = [
    ["I001", "M001", "Yamnaya_Samara", "4800", "40", "2900-2500 BCE", "51.5", "46.2",
     "Russia", "Ekaterinovka", "900000", "3.1", "minus", "1240K", "2",
     "Haak 2015", "M", "R1b1a", "W6", "PASS"],
    ["I002", "M002", "Yamnaya_Samara", "4700", "50", "2800-2400 BCE", "51.6", "46.3",
     "Russia", "Ekaterinovka", "1100000", "4.2", "half", "1240K", "1",
     "Haak 2015", "F", "n/a", "U5a", "PASS"],
    # Unknown date and coverage; in the .anno but absent from the .ind.
    ["I003", "M003", "Onge.DG", "..", "", "", "10.7", "92.5", "India",
     "Andaman", "1233013", "..", "", "Shotgun", "1", "Mallick 2016", "M",
     "D", "M31", "PASS"],
    # No Genetic ID: must be skipped, not stored under an empty key.
    ["", "M004", "Broken", "100", "5", "", "0", "0", "X", "Y", "5000",
     "0.1", "", "", "1", "", "U", "", "", "QUESTIONABLE"],
]

IND = ["I001 M Yamnaya_Samara", "I002 F Yamnaya_Samara"]


# --- helpers ----------------------------------------------------------------

def write_fixture(headers, rows, ind_lines):
    d = tempfile.mkdtemp()
    anno = os.path.join(d, "t.anno")
    ind = os.path.join(d, "t.ind")
    db = os.path.join(d, "t.db")
    with open(anno, "w", encoding="utf-8", newline="") as fh:
        if headers:
            fh.write("\t".join(headers) + "\n")
        for r in rows:
            fh.write("\t".join(r) + "\n")
    with open(ind, "w", encoding="utf-8") as fh:
        fh.write("\n".join(ind_lines) + "\n")
    return anno, ind, db


def ingest_fixture(headers, rows, ind_lines):
    anno, ind, db = write_fixture(headers, rows, ind_lines)
    meta = ingest(anno, ind, db, quiet=True)
    return db, meta


def load_rows():
    db, meta = ingest_fixture(V62, ROWS_V62, IND)
    con = sqlite3.connect(db)
    try:
        cur = con.execute(
            "SELECT genetic_id, group_id, ybp, ybp_lo, ybp_hi, lat, lon, "
            "snps_autosomal, panel_fraction, damage, in_ind_file, assessment "
            "FROM samples ORDER BY genetic_id"
        )
        cols = [c[0] for c in cur.description]
        return [dict(zip(cols, r)) for r in cur.fetchall()], meta
    finally:
        con.close()


def expect_error(fn, fragment):
    try:
        fn()
    except (ValueError, FileNotFoundError) as e:
        assert fragment in str(e), f"expected {fragment!r} in error, got: {e}"
        return
    raise AssertionError(f"expected an error mentioning {fragment!r}, none raised")


def check_core(headers):
    r = resolve_columns(headers)
    for field in ("genetic_id", "master_id", "group_id", "ybp", "lat", "lon",
                  "political_entity", "snps_autosomal", "publication"):
        assert field in r.index, f"{field} not matched"
    assert r.index["lat"] != r.index["lon"], "lat and lon resolved to one column"
    assert headers[r.index["lat"]].lower().startswith(("lat", "gislat"))
    assert headers[r.index["lon"]].lower().startswith(("long", "lon", "gislon"))


# --- column matching --------------------------------------------------------

print("\nColumn matching")

ok("finds the core fields in a v50 header", lambda: check_core(V50))
ok("finds them again after v62 renamed them", lambda: check_core(V62))


def sparse_reports_gaps():
    r = resolve_columns(SPARSE)
    assert "publication" in r.missing, f"publication should be missing: {r.missing}"
    assert "ybp" in r.missing, f"ybp should be missing: {r.missing}"
    assert "genetic_id" not in r.missing, "genetic_id should have been found"


ok("reports fields a release does not carry instead of inventing them", sparse_reports_gaps)


# --- library and damage -----------------------------------------------------

print("\nLibrary and damage")


def damage_reads():
    eq(damage_treatment("minus", None), "Minus")
    eq(damage_treatment("half", None), "Half")
    eq(damage_treatment("plus", None), "Plus")
    eq(damage_treatment(None, "I1234"), None, "no evidence")


def library_does_not_guess():
    # .DG means diploid genotype calls, not a double-stranded library.
    eq(library_type(None, "I1234.DG"), None, "suffix is not chemistry")
    eq(library_type("double-stranded", None), "DS")
    eq(library_type("single-stranded", None), "SS")


ok("reads UDG treatment where the release records it", damage_reads)
ok("does not guess library chemistry from a genotyping suffix", library_does_not_guess)


# --- ingest -----------------------------------------------------------------

print("\nIngest")


def stores_and_skips():
    rows, meta = load_rows()
    eq(len(rows), 3, "row count")
    eq(meta["skipped_rows"], "1", "skipped")
    eq([r["genetic_id"] for r in rows], ["I001", "I002", "I003"])


def date_range():
    rows, _ = load_rows()
    eq(rows[0]["ybp"], 4800.0)
    eq(rows[0]["ybp_lo"], 4760.0)
    eq(rows[0]["ybp_hi"], 4840.0)


def unknown_date_is_null():
    rows, _ = load_rows()
    eq(rows[2]["ybp"], None, "unknown date")
    eq(rows[2]["ybp_lo"], None, "unknown range")


def lat_lon_not_swapped():
    rows, _ = load_rows()
    eq(rows[2]["lat"], 10.7, "Onge latitude")
    eq(rows[2]["lon"], 92.5, "Onge longitude")


def coverage_fraction():
    rows, _ = load_rows()
    eq(rows[2]["snps_autosomal"], PANEL_1240K_TARGETS)
    eq(round(rows[2]["panel_fraction"], 6), 1.0, "full panel")
    want = 900000 / PANEL_1240K_TARGETS
    assert abs(rows[0]["panel_fraction"] - want) < 1e-9, rows[0]["panel_fraction"]


def genotype_flag():
    rows, meta = load_rows()
    eq([r["in_ind_file"] for r in rows], [1, 1, 0], "has genotypes")
    eq(meta["n_in_ind"], "2")


def v50_same_shape():
    db, meta = ingest_fixture(
        V50,
        [["I9", "M9", "sk1", "Loschbour", "8000", "30", "", "49.7", "6.3",
          "Luxembourg", "Loschbour", "1200000", "20.1", "Shotgun", "1",
          "Lazaridis 2014", "M", "I2a", "U5b", "PASS"]],
        ["I9 M Loschbour"],
    )
    eq(meta["n_samples"], "1")
    con = sqlite3.connect(db)
    try:
        got = con.execute("SELECT group_id, ybp, lat, lon FROM samples").fetchone()
    finally:
        con.close()
    eq(got, ("Loschbour", 8000.0, 49.7, 6.3))


ok("stores the samples and skips the row with no Genetic ID", stores_and_skips)
ok("turns a date and its sigma into a range", date_range)
ok("leaves an unknown date NULL rather than zero", unknown_date_is_null)
ok("keeps latitude and longitude the right way round", lat_lon_not_swapped)
ok("computes coverage against the 1240K panel", coverage_fraction)
ok("marks which samples actually have genotypes", genotype_flag)
ok("a v50 file lands in the same shape as a v62 one", v50_same_shape)


# --- errors -----------------------------------------------------------------

print("\nErrors")

ok(
    "refuses a file with no Group ID column rather than writing an empty table",
    lambda: expect_error(
        lambda: ingest_fixture(["Genetic ID", "Lat."], [["I1", "1.0"]], ["I1 M X"]),
        "group_id",
    ),
)
ok(
    "refuses an empty anno file",
    lambda: expect_error(lambda: ingest_fixture([], [], ["I1 M X"]), "empty"),
)
ok(
    "refuses a malformed .ind line instead of mis-parsing it",
    lambda: expect_error(
        lambda: ingest_fixture(V62, ROWS_V62, ["I001 M"]), "expected"
    ),
)
ok(
    "refuses a missing file",
    lambda: expect_error(
        lambda: ingest("no-such.anno", None, ":memory:", quiet=True), "not found"
    ),
)

print(f"\n{PASS} checks passed\n")
sys.exit(1 if FAILED else 0)
