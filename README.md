# Autark Validation & Benchmarks (autark-bench)

This repository contains the deterministic testing harnesses, live chaos injectors, and shadow production run configurations for validating the Autark organism.

## Sub-Suites
- **Chaos**: Contains `live_chaos_runner.ts` for injecting mechanical faults (DB locks, LLM failures, SIGKILLs).
- **System**: Contains `deterministic_replay.ts` (ensuring 100% identically hashed execution state paths) and `shadow_production.ts` (endurance testing in strict Read-Only mode).

This suite is entirely decoupled from the production execution kernel.

## Gen-2 baseline evidence

Validated on `gen2-development` with engine commit
`dd32313733023adac7f8510435ea2251da30422e` and bench commit
`6e2b961a40e19c6f2fedfc301e4ce8125940dcca`:

- Docker build passed.
- Engine suite passed: 17 suites, 75 tests.
- Deterministic replay passed 3/3 runs using logical state signatures.
- Read-only shadow smoke passed for 10 seconds with an empty wallet key.

These are baseline smoke checks; full chaos and security campaigns remain
deferred.
