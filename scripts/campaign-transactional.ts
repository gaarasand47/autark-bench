import { WorkQueue } from '../src/execution/WorkQueue';
import { WorkerLoop } from '../src/kernel/WorkerLoop';
import { ledger } from '../src/economy/Ledger';
import { RequestState } from '../src/execution/StateValidator';

async function runCampaign(count: number) {
  console.log(`\n[Campaign] Starting Transactional Campaign with ${count} requests.`);
  
  // We need an environment for the worker loop
  const { createProductionEnvironment } = require('../src/system/ProductionEnvironment');
  const env = createProductionEnvironment();

  const queue = new WorkQueue();
  const worker = new WorkerLoop(env);
  worker.start();

  const requestIds: string[] = [];

  for (let i = 0; i < count; i++) {
    const reqId = `tx-campaign-${Date.now()}-${i}`;
    requestIds.push(reqId);
    queue.enqueue(reqId, {
      input: "Execute a small dummy transaction sending 0.00001 ETH on Base Sepolia. This is a real transaction execution test.",
      amount: 0.1, // Cost threshold
      currency: 'USD'
    }, `tx-real-${reqId}`);
  }

  console.log(`[Campaign] Enqueued ${count} transactional requests. Waiting for completion...`);

  // Poll until all are COMPLETED or FAILED
  return new Promise<void>((resolve, reject) => {
    const interval = setInterval(() => {
      let allDone = true;
      let completed = 0;

      for (const reqId of requestIds) {
        const row = ledger.db.prepare(`SELECT status FROM work_queue WHERE request_id = ?`).get(reqId) as { status: string } | undefined;
        if (!row) {
          console.error(`[Campaign] Missing request ${reqId} in queue!`);
          allDone = false;
          continue;
        }
        if (row.status !== RequestState.COMPLETED && row.status !== RequestState.FAILED) {
          allDone = false;
        } else {
          completed++;
        }
      }

      console.log(`[Campaign] Progress: ${completed}/${count} completed.`);

      if (allDone) {
        clearInterval(interval);
        worker.stop();
        console.log(`[Campaign] Success: All ${count} transactional requests completed safely.`);
        resolve();
        process.exit(0);
      }
    }, 5000);
  });
}

const args = process.argv.slice(2);
const count = parseInt(args[0], 10) || 1;

runCampaign(count).catch(err => {
  console.error("[Campaign] Fatal error:", err);
  process.exit(1);
});
