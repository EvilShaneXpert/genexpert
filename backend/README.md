# Statistics backend

Blocked f-statistics and qpAdm over a cached [AADR](https://reich.hms.harvard.edu/allen-ancient-dna-resource-aadr-downloadable-genotypes-present-day-and-ancient-dna-data)
extraction, using [ADMIXTOOLS 2](https://uqrmaie1.github.io/admixtools/).

```
pipeline/ingest_aadr.py     .anno + .ind  ->  genexpert.db        (Python, stdlib only)
pipeline/precompute_f2.R    EIGENSTRAT    ->  f2cache/            (R, admixtools)
backend/handlers.R          the statistics; no HTTP                (R)
backend/api.R               REST transport over handlers.R         (R, plumber)
```

## Running it

```powershell
python pipeline/ingest_aadr.py --anno v62.anno --ind v62.ind --db genexpert.db
Rscript pipeline/precompute_f2.R --check
Rscript pipeline/precompute_f2.R --pref v62 --db genexpert.db --out f2cache
Rscript backend/api.R --f2 f2cache --db genexpert.db
```

`--no-transitions` rebuilds the cache on transversions only. Use it when the
populations mix UDG-minus libraries with UDG-treated ones, since ancient DNA
damage inflates transitions.

Extract only the populations you intend to model. With `maxmiss = 0` the SNP
count is the intersection across **every** cached population, so extracting
1,400 groups leaves far fewer SNPs than extracting 40.

## What has actually been run

Verified against **admixtools 2.0.10 on R 4.6.2**, on a synthetic EIGENSTRAT
dataset with a planted answer (`tools/make_synthetic.R`: target = 30% A + 70% B).

| | Status |
|---|---|
| `ingest_aadr.py` | 16 checks; v50 and v62 header spellings |
| `precompute_f2.R` | ran end to end, including `--check` and `--no-transitions` |
| `handlers.R` | 27 checks, on both a default and a transversions-only cache |
| qpAdm recovery | 0.301 ± 0.008 / 0.699 ± 0.008 against a planted 0.30 / 0.70 |
| exported R scripts | run unmodified in R; reproduce the API's numbers exactly |
| ingest to handlers | synthetic `.anno` through SQLite, damage and library warnings fire |

```powershell
Rscript backend/tools/make_synthetic.R syn
Rscript pipeline/precompute_f2.R --pref syn/syn --out syn/f2cache --pops A,B,X,D1,D2,O1,O2
python pipeline/ingest_aadr.py --anno syn/syn.anno --ind syn/syn.ind --db syn/syn.db
Rscript backend/test_handlers.R --f2 syn/f2cache --db syn/syn.db
```

## What has NOT been run

- **The HTTP transport (`api.R`).** `plumber` imports `httpuv`, which ships a DLL.
  On the machine this was developed on, Windows Application Control (Smart App
  Control) blocked that DLL whether prebuilt or compiled locally, so plumber
  could not load and `api.R` was never started. The function names it calls were
  checked against plumber's installed `NAMESPACE`; the routing and CORS wiring
  were not exercised. All the logic behind it, in `handlers.R`, was.
- **Real AADR data.** Nothing here has touched a real release. Column matching
  was tested against two header generations, not the file itself.
- **Scale.** The cache reads per request and only the populations asked for, so
  a large cache should not need to fit in memory, but this was tested at 7
  populations.

## Bugs that only running it found

Worth keeping, because each looked right on reading:

- `/f2-matrix` returned plain f2 labelled as FST: 0.026 where the true value was 0.087.
- `f4(afprod = TRUE)` on ordinary blocks silently changed nothing; afprod is a separate block set.
- `api.R` as first written never started when run as a script (annotation comments only work under `plumb()`).
- plumber serialises with `auto_unbox`, so a single warning or single-source model became a bare string instead of an array.
- The CORS filter allowed only a dev-server origin; the delivered app is a local file and sends `Origin: null`.
- `count_snps()` returns one number for the whole cache, not per pair, so the "pairs below 100,000" warning was wrong.
- The library-chemistry warning was nested inside the transitions condition.

## Security

The API binds to `127.0.0.1` and has no authentication. CORS allows `null` (a page
opened from disk) and local dev origins only, never `*`: a wildcard would let any
website you visit read the sample database through your browser. `null` is a weak
origin, which is tolerable only because the API is read-only and loopback-only.
