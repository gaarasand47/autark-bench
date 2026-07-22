export interface OrganPerformanceBudget {
  maxLatencyMs: number;
  maxMemoryMb: number;
  maxCpuPercent: number;
  minThroughputOpsPerSec?: number;
}

export interface Gen1BudgetSet {
  schemaVersion: number;
  generation: string;
  heart: OrganPerformanceBudget;
  treasury: OrganPerformanceBudget;
  memory: OrganPerformanceBudget;
  workQueue: OrganPerformanceBudget;
  recovery: OrganPerformanceBudget;
  startup: OrganPerformanceBudget;
}

export const GEN1_PERFORMANCE_BUDGETS: Gen1BudgetSet = {
  schemaVersion: 1,
  generation: 'Gen1',
  heart: {
    maxLatencyMs: 15,
    maxMemoryMb: 200,
    maxCpuPercent: 5
  },
  treasury: {
    maxLatencyMs: 10,
    maxMemoryMb: 200,
    maxCpuPercent: 5
  },
  memory: {
    maxLatencyMs: 10,
    maxMemoryMb: 200,
    maxCpuPercent: 5
  },
  workQueue: {
    maxLatencyMs: 5,
    maxMemoryMb: 200,
    maxCpuPercent: 5,
    minThroughputOpsPerSec: 500
  },
  recovery: {
    maxLatencyMs: 100,
    maxMemoryMb: 200,
    maxCpuPercent: 10
  },
  startup: {
    maxLatencyMs: 200,
    maxMemoryMb: 200,
    maxCpuPercent: 15
  }
};
