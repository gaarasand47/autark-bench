# Autark Validation & Benchmarks (autark-bench)

This repository contains the deterministic testing harnesses, live chaos injectors, and shadow production run configurations for validating the Autark organism.

## Sub-Suites
- **Chaos**: Contains `live_chaos_runner.ts` for injecting mechanical faults (DB locks, LLM failures, SIGKILLs).
- **System**: Contains `deterministic_replay.ts` (ensuring 100% identically hashed execution state paths) and `shadow_production.ts` (endurance testing in strict Read-Only mode).

This suite is entirely decoupled from the production execution kernel.
