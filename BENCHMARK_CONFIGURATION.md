# Benchmark Configuration & Environment Specs

**Benchmark Engine Version:** 1.0.0
**Schema Version:** 1

## Standard Execution Environment
- **Node.js Target:** >= 20.14.0
- **Iterations Per Benchmark:** 30 runs
- **Warmup Runs:** 3 iterations
- **Random Seed:** 0xAUTARK_GEN1_SEED
- **CPU Power Mode:** High Performance / Unthrottled
- **Database Engine:** SQLite 3 (better-sqlite3) with WAL mode enabled
- **GC Policy:** Explicit `global.gc()` called between iterations when `--expose-gc` is present.

## Validity & Classification Rules
Every benchmark run produces a validity state:
- `PASS`: All performance budgets met; statistically valid sample.
- `FAIL`: Budget violation or severe regression detected.
- `SKIPPED`: Environment prerequisite missing.
- `INVALID`: External interference detected (e.g. system CPU load spike > 80%).
- `CANCELLED`: Execution aborted before 30 iterations completed.
- `INCOMPLETE`: Error during sample collection.
