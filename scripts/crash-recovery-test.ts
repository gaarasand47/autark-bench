import { WorkQueue } from '../src/execution/WorkQueue';
import { WorkerLoop } from '../src/kernel/WorkerLoop';
import { ledger } from '../src/economy/Ledger';
import { RequestState } from '../src/execution/StateValidator';
import { createProductionEnvironment } from '../src/system/ProductionEnvironment';

async function runCrashTest() {
  console.log(`\n[Chaos Test] Starting Crash Recovery Validation...`);
  
  const env = createProductionEnvironment();

  const queue = new WorkQueue();
  const worker = new WorkerLoop(env);
  
  const reqId = `crash-test-${Date.now()}`;
  queue.enqueue(reqId, {
    input: "A long running task that we will interrupt",
    amount: 10,
    currency: 'USD'
  }, `tx-crash-${reqId}`);

  console.log(`[Chaos Test] Enqueued ${reqId}. Starting worker...`);
  worker.start();

  // Wait 1 second and crash
  setTimeout(() => {
    console.log(`[Chaos Test] SIMULATING FATAL CRASH...`);
    // Check state before crash
    const row = ledger.db.prepare(`SELECT status FROM work_queue WHERE request_id = ?`).get(reqId) as any;
    console.log(`[Chaos Test] State before crash: ${row?.status}`);
    process.exit(0); // Exit successfully so docker script continues, but simulates crash
  }, 1000);
}

runCrashTest().catch(console.error);
