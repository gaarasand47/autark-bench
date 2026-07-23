import * as path from 'path';
import { runHeartLatencyMicrobench } from '../micro/heart_latency';
import { runLedgerWriteMicrobench } from '../micro/ledger_write';
import { runSqliteReadMicrobench } from '../micro/sqlite_read';
import { runStartupSystemBench } from './startup';
import { runHeartbeatSystemBench } from './heartbeat';
import { runRecoverySystemBench } from './recovery';
import { run100kEnduranceBench } from '../reliability/end00k_endurance';
import { runQueueStressBench } from '../reliability/queue_stress';
import { runDatabaseReliabilityBench } from '../reliability/db_reliability';
import { runResourceLeakBench } from '../reliability/resource_leak';
import { runCrashRecoveryStressBench } from '../reliability/crash_recovery_stress';
import { runEconomicReliabilityBench } from '../reliability/economic_reliability';
import { runDreamReliabilityBench } from '../reliability/dream_reliability';
import { runChaosInjectionBench } from '../chaos/chaos_injector';
import { ReportGenerator } from '../report_generator';
import { BenchmarkResult } from '../types';

console.log('🚀 Running Autark Gen-1 Benchmark & Reliability Suite (30 Iterations per benchmark)...');

const results: BenchmarkResult[] = [
  runHeartLatencyMicrobench(),
  runLedgerWriteMicrobench(),
  runSqliteReadMicrobench(),
  runStartupSystemBench(),
  runHeartbeatSystemBench(),
  runRecoverySystemBench(),
  run100kEnduranceBench(),
  runQueueStressBench(),
  runDatabaseReliabilityBench(),
  runResourceLeakBench(),
  runCrashRecoveryStressBench(),
  runEconomicReliabilityBench(),
  runDreamReliabilityBench(),
  runChaosInjectionBench()
];

let failed = false;
console.log('\n=================== BENCHMARK RESULTS SUMMARY ===================');
for (const res of results) {
  const icon = res.status === 'PASS' ? '🟢' : '🔴';
  console.log(`${icon} [${res.status}] ${res.name.padEnd(45)} | Mean: ${res.telemetry.latencyMs.mean}ms | P95: ${res.telemetry.latencyMs.p95}ms | P99: ${res.telemetry.latencyMs.p99}ms | Memory: ${res.telemetry.peakMemoryMb}MB`);
  if (res.status === 'FAIL') {
    failed = true;
    for (const reason of res.budgetComparison.failureReasons) {
      console.log(`   ❌ Violation: ${reason}`);
    }
  }
}
console.log('=================================================================\n');

// Save reports locally in autark-bench and copy to autark-brain
const targetBrainDir = path.resolve(__dirname, '../../../autark-brain/BENCHMARKS/Gen1');
ReportGenerator.saveReports(results, targetBrainDir);

console.log(`✅ Benchmark outputs archived to: ${targetBrainDir}`);

if (failed) {
  console.error('\n🔴 PERFORMANCE BUDGET VIOLATIONS DETECTED. EXITING WITH CODE 1.');
  process.exit(1);
} else {
  console.log('\n🟢 ALL PERFORMANCE BUDGETS SATISFIED CLEANLY.');
  process.exit(0);
}
