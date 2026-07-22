export type BenchmarkStatus = 'PASS' | 'FAIL' | 'SKIPPED' | 'INVALID' | 'CANCELLED' | 'INCOMPLETE';

export interface SystemMetadata {
  gitCommit: string;
  gitBranch: string;
  generation: string;
  os: string;
  nodeVersion: string;
  cpuModel: string;
  ramGb: number;
  sqliteVersion: string;
  timestamp: string;
}

export interface StatisticalSummary {
  iterations: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  p95: number;
  p99: number;
  stdDev: number;
}

export interface BenchmarkTelemetry {
  latencyMs: StatisticalSummary;
  peakMemoryMb: number;
  avgHeapMb: number;
  heapDeltaMb: number;
  cpuPercent: number;
  dbIoMs?: number;
  throughputOpsPerSec?: number;
}

export interface BenchmarkResult {
  schemaVersion: number;
  name: string;
  generation: string;
  status: BenchmarkStatus;
  metadata: SystemMetadata;
  telemetry: BenchmarkTelemetry;
  budgetComparison: {
    latencyPassed: boolean;
    memoryPassed: boolean;
    cpuPassed: boolean;
    throughputPassed: boolean;
    failureReasons: string[];
  };
  comparison?: {
    previousRunMs?: number;
    baselineMs?: number;
    bestHistoricalMs?: number;
    regressionVsBaselinePercent?: number;
  };
}
