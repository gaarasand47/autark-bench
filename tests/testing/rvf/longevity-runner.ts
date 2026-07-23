
import { WorkerLoop } from '../../kernel/WorkerLoop';
import { FaultProfile } from './ChaosLLMProvider';
import { ledger } from '../../economy/Ledger';
import { workQueue } from '../../execution/WorkQueue';
import { clock } from '../../core/clock';
import { fork } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const isWorker = process.env.IS_WORKER === '1';
const SEED = parseInt(process.env.RVF_SEED || '42', 10);
const RUN_DURATION_MS = parseInt(process.env.RUN_DURATION_MS || '600000', 10); // Default 10 min
const TARGET_RPS = parseFloat(process.env.TARGET_RPS || '0.5');

function createChaosEnvironment(profile: string, seed: number) {
  const { createProductionEnvironment } = require('../../system/ProductionEnvironment');
  const { ChaosRPCProvider } = require('./ChaosRPCProvider');
  const { ChaosLLMProvider } = require('./ChaosLLMProvider');
  
  const env = createProductionEnvironment();
  
  const mockLLM = {
    generateText: async () => ({ text: 'mocked text', usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUSD: 0 }, model: 'mock', latencyMs: 10 }),
    generateJSON: async () => ({ text: {}, usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUSD: 0 }, model: 'mock', latencyMs: 10 })
  };
  const mockRPC = {
    client: {},
    getBalance: async () => 1000n,
    getGasPrice: async () => 1n,
    waitForTransaction: async () => ({}),
    getLatestBlock: async () => 100,
    getTransactionReceipt: async () => ({}),
    sendTransaction: async () => '0xmocktx'
  };

  env.rpc = new ChaosRPCProvider(mockRPC, profile, seed);
  env.llm = new ChaosLLMProvider(mockLLM, profile, seed);
  return env;
}

if (isWorker) {
  // --- CHILD WORKER PROCESS ---
  console.log(`[Worker ${process.pid}] Starting up...`);
  const env = createChaosEnvironment('COMBINED_CHAOS', SEED + process.pid);
  const worker = new WorkerLoop(env);
  
  worker.start().catch(err => {
    console.error(`[Worker ${process.pid}] Fatal error: ${err.message}`);
    process.exit(1);
  });
} else {
  // --- MAIN SUPERVISOR PROCESS ---
  const startTime = Date.now();
  let injectedCount = 0;
  const workers: Map<number, ReturnType<typeof fork>> = new Map();
  const NUM_WORKERS = 3;

  function spawnWorker() {
    const child = fork(__filename, [], {
      env: { ...process.env, IS_WORKER: '1' }
    });
    console.log(`[Supervisor] Spawned worker PID ${child.pid}`);
    if (child.pid) {
      workers.set(child.pid, child);
    }

    child.on('exit', (code, signal) => {
      console.log(`[Supervisor] Worker PID ${child.pid} exited with code ${code}, signal ${signal}`);
      if (child.pid) workers.delete(child.pid);
      
      // Respawn unless we are shutting down
      if (Date.now() - startTime < RUN_DURATION_MS) {
        spawnWorker();
      }
    });
  }

  // Force initialize
  const { artifactStore } = require('../../execution/ArtifactStore');
  artifactStore.getReceipt('dummy'); // Trigger init

  // Clear for longevity run
  ledger.db.exec(`
    DELETE FROM work_queue;
    DELETE FROM artifact_receipts;
    DELETE FROM reservations;
    DELETE FROM ledger_entries;
    DELETE FROM state_history;
  `);

  // Spawn initial workers
  for (let i = 0; i < NUM_WORKERS; i++) {
    spawnWorker();
  }

  // Load Injection Loop
  const injectionInterval = setInterval(() => {
    if (Date.now() - startTime > RUN_DURATION_MS) {
      clearInterval(injectionInterval);
      return;
    }

    // Poisson-like distribution, but simple jitter for now
    if (Math.random() < TARGET_RPS) {
      const id = `long-${injectedCount++}-${Date.now()}`;
      workQueue.enqueue(id, { input: `longevity workload ${id}` }, `tx-${id}`);
      console.log(`[Supervisor] Injected request ${id}. Total injected: ${injectedCount}`);
    }
  }, 1000);

  // Chaos Monkey Loop (Kill a random worker every 15-30 seconds)
  const chaosInterval = setInterval(() => {
    if (Date.now() - startTime > RUN_DURATION_MS) {
      clearInterval(chaosInterval);
      return;
    }
    
    const workerPids = Array.from(workers.keys());
    if (workerPids.length > 0) {
      const targetPid = workerPids[Math.floor(Math.random() * workerPids.length)];
      console.log(`[Chaos Monkey] 💥 SIGKILL on worker ${targetPid}`);
      const workerProcess = workers.get(targetPid);
      if (workerProcess) {
        workerProcess.kill('SIGKILL');
      }
    }
  }, 20000 + (Math.random() * 10000));

  // Health Monitoring Loop
  const monitorInterval = setInterval(() => {
    const elapsed = (Date.now() - startTime) / 1000;
    const dbSize = fs.statSync(path.join(process.cwd(), 'organism.db')).size / 1024 / 1024;
    const memory = process.memoryUsage().rss / 1024 / 1024;
    
    // Check queue stats
    const qRows = ledger.db.prepare(`SELECT status, count(*) as count FROM work_queue GROUP BY status`).all();
    let qStats = '';
    for (const row of qRows as any[]) {
      qStats += `${row.status}:${row.count} `;
    }

    console.log(`[Monitor ${elapsed.toFixed(0)}s] Mem: ${memory.toFixed(1)}MB | DB: ${dbSize.toFixed(2)}MB | Active Workers: ${workers.size} | Q: ${qStats}`);
  }, 5000);

  // Shutdown sequence
  setTimeout(() => {
    console.log(`[Supervisor] Run duration reached (${RUN_DURATION_MS}ms). Shutting down...`);
    clearInterval(injectionInterval);
    clearInterval(chaosInterval);
    clearInterval(monitorInterval);

    for (const worker of workers.values()) {
      worker.kill('SIGTERM');
    }

    // Final Report
    setTimeout(() => {
      console.log(`\n=== LONGEVITY REPORT ===`);
      console.log(`Total Requests Injected: ${injectedCount}`);
      
      const states = ledger.db.prepare(`SELECT status, count(*) as count FROM work_queue GROUP BY status`).all();
      for (const row of states as any[]) {
        console.log(`  ${row.status}: ${row.count}`);
      }
      
      const dbSize = fs.statSync(path.join(process.cwd(), 'organism.db')).size / 1024 / 1024;
      console.log(`Final DB Size: ${dbSize.toFixed(2)} MB`);
      console.log(`=== END REPORT ===`);
      process.exit(0);
    }, 2000);
  }, RUN_DURATION_MS);
}
