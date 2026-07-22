import * as fs from 'fs';
import * as path from 'path';
import { BenchmarkResult } from './types';

export class ReportGenerator {
  public static calculateStats(samples: number[]) {
    if (samples.length === 0) {
      return { iterations: 0, mean: 0, median: 0, min: 0, max: 0, p95: 0, p99: 0, stdDev: 0 };
    }
    const sorted = [...samples].sort((a, b) => a - b);
    const sum = sorted.reduce((a, b) => a + b, 0);
    const mean = sum / sorted.length;
    const median = sorted[Math.floor(sorted.length / 2)];
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const p95 = sorted[Math.floor(sorted.length * 0.95)] || max;
    const p99 = sorted[Math.floor(sorted.length * 0.99)] || max;
    
    const variance = sorted.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / sorted.length;
    const stdDev = Math.sqrt(variance);

    return {
      iterations: samples.length,
      mean: Number(mean.toFixed(3)),
      median: Number(median.toFixed(3)),
      min: Number(min.toFixed(3)),
      max: Number(max.toFixed(3)),
      p95: Number(p95.toFixed(3)),
      p99: Number(p99.toFixed(3)),
      stdDev: Number(stdDev.toFixed(3))
    };
  }

  public static generateMarkdownReport(results: BenchmarkResult[]): string {
    const lines: string[] = [];
    lines.push(`# Autark Gen-1 Performance & Reliability Benchmark Report`);
    lines.push(``);
    lines.push(`**Date:** ${new Date().toISOString()}`);
    lines.push(`**Engine Schema:** v1`);
    lines.push(``);
    lines.push(`| Benchmark Name | Status | Mean Latency | P95 Latency | P99 Latency | Peak Memory | Ops/Sec | Result |`);
    lines.push(`|---|---|---|---|---|---|---|---|`);

    for (const res of results) {
      lines.push(
        `| ${res.name} | ${res.status} | ${res.telemetry.latencyMs.mean}ms | ${res.telemetry.latencyMs.p95}ms | ${res.telemetry.latencyMs.p99}ms | ${res.telemetry.peakMemoryMb}MB | ${res.telemetry.throughputOpsPerSec || 'N/A'} | ${res.status === 'PASS' ? '🟢 PASS' : '🔴 FAIL'} |`
      );
    }

    lines.push(``);
    lines.push(`## Budget Violations & Failure Reasons`);
    let failuresFound = false;
    for (const res of results) {
      if (res.budgetComparison.failureReasons.length > 0) {
        failuresFound = true;
        lines.push(`- **${res.name}:** ${res.budgetComparison.failureReasons.join(', ')}`);
      }
    }
    if (!failuresFound) {
      lines.push(`None. All benchmarks satisfied Gen-1 budget targets.`);
    }

    return lines.join('\n');
  }

  public static saveReports(results: BenchmarkResult[], targetDir: string): void {
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const summaryPath = path.join(targetDir, 'summary.json');
    fs.writeFileSync(summaryPath, JSON.stringify(results, null, 2), 'utf-8');

    const mdReport = this.generateMarkdownReport(results);
    const mdPath = path.join(targetDir, 'performance_report.md');
    fs.writeFileSync(mdPath, mdReport, 'utf-8');

    // Create baseline if not existing
    const baselinePath = path.join(targetDir, 'baseline.json');
    if (!fs.existsSync(baselinePath)) {
      fs.writeFileSync(baselinePath, JSON.stringify(results, null, 2), 'utf-8');
    }
  }
}
