import { treasury } from '../economy/Treasury';
import { ledger } from '../economy/Ledger';
import { clock } from '../core/clock';

async function run() {
  console.log("=== LB-03: Concurrent Budget Test ===");
  
  // Clear tables
  (ledger as any).db.exec("DELETE FROM reservations");
  (ledger as any).db.exec("DELETE FROM ledger_entries");

  // Fire 10 simultaneous reservations of $0.10 each. Minute budget is $0.50.
  // We expect exactly 5 to succeed.
  const promises = [];
  for (let i = 0; i < 100; i++) {
    promises.push(new Promise(resolve => {
      // Simulate concurrency by using setImmediate
      setImmediate(() => {
        const success = treasury.reserve(`req_${i}`, 0.10, 30000, 'Test');
        resolve({ i, success });
      });
    }));
  }

  const results = await Promise.all(promises);
  const approved = results.filter((r: any) => r.success).length;
  const rejected = results.filter((r: any) => !r.success).length;

  console.log(`Successes: ${approved}`);
  console.log(`Failures: ${rejected}`);

  if (approved === 5 && rejected === 95) {
    console.log("✅ test_concurrent_budget PASSED (Deterministic budget limit respected)");
  } else {
    console.error(`❌ FAILED: Expected 5 approved, got ${approved}. Expected 95 rejected, got ${rejected}.`);
    process.exit(1);
  }

  console.log("3. Simulating stale reservations...");
  // Let's manually expire one of the approved reservations
  const db = (ledger as any).db;
  const pending = db.prepare("SELECT request_id FROM reservations WHERE status = 'PENDING' LIMIT 1").get();
  if (pending) {
    // Force expire
    db.prepare("UPDATE reservations SET expires_at = ? WHERE request_id = ?").run(clock.now() - 1000, pending.request_id);
    console.log(`Forced expiration of reservation ${pending.request_id}`);
    
    const reclaimed = treasury.reclaimStale();
    console.log(`Reclaimed ${reclaimed} stale reservations`);
    
    if (reclaimed === 1) {
      console.log("✅ test_concurrent_budget (stale cleanup) PASSED");
    } else {
      console.error(`❌ FAILED: Expected 1 reclaimed reservation, got ${reclaimed}.`);
      process.exit(1);
    }
  }

  process.exit(0);
}

run();
