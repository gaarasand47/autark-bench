import { treasury } from '../economy/Treasury';
import { healer } from '../nervous/Healer';
import { ledger } from '../economy/Ledger';
import { clock } from '../core/clock';
import { nervousSystem } from '../nervous/NervousSystem';

async function run() {
  console.log("=== LB-05: Crash Recovery Safety Test ===");
  
  // Clear tables
  (ledger as any).db.exec("DELETE FROM reservations");
  (ledger as any).db.exec("DELETE FROM ledger_entries");

  // 1. Simulate a request that was authorized (reserved budget) but crashed before execution finished
  const requestId = 'crash_req_01';
  treasury.reserve(requestId, 0.10, 100, 'TestOwner'); // 100ms TTL

  // Wait 150ms to ensure it's stale
  await new Promise(resolve => setTimeout(resolve, 150));

  let unknownEventFired = false;
  nervousSystem.subscribe('ExecutionFinished', async (env: any) => {
    if (env.payload.status === 'UNKNOWN' && env.context.requestId === requestId) {
      unknownEventFired = true;
    }
  });

  // 2. Run recovery cycle
  healer.runRecoveryCycle();

  // Wait briefly for events to process
  await new Promise(resolve => setTimeout(resolve, 50));

  // 3. Verify it was marked as UNKNOWN and released/reclaimed, and budget is freed.
  const stmt = (ledger as any).db.prepare(`SELECT status FROM reservations WHERE request_id = ?`);
  const row = stmt.get(requestId) as any;

  console.log(`Reservation status after recovery: ${row?.status}`);

  if (row?.status === 'RECLAIMED' || row?.status === 'UNKNOWN') {
    // 4. Ensure we can reserve again because budget is free
    const secondReserve = treasury.reserve('new_req_02', 0.50, 30000, 'TestOwner');
    console.log(`Second reserve success: ${secondReserve}`);
    
    if (secondReserve && unknownEventFired) {
      console.log("✅ test_crash_recovery PASSED (Properly recovered and marked UNKNOWN)");
      process.exit(0);
    } else {
      console.log(`❌ test_crash_recovery FAILED (Expected UNKNOWN event or second reserve failed). unknownEventFired: ${unknownEventFired}`);
      process.exit(1);
    }
  }
  
  console.log("❌ test_crash_recovery FAILED");
  process.exit(1);
}

run();
