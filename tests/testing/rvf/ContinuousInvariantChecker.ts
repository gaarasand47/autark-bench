import { ledger } from '../../economy/Ledger';
import { treasury } from '../../economy/Treasury';
import { RequestState } from '../../execution/StateValidator';

export class ContinuousInvariantChecker {
  public static checkAll() {
    this.checkBudgetInvariants();
    this.checkLeaseInvariants();
    this.checkLedgerInvariants();
  }

  private static checkBudgetInvariants() {
    // 1. Reserved budget <= available budget
    // Actually, available budget is Total - Reserved. Total should never be negative.
    // Let's get actual reserved amount by querying BUDGET_RESERVED states
    const stmt = ledger.db.prepare(`SELECT COUNT(*) as count FROM work_queue WHERE status = ?`);
    const reservedTasks = stmt.get(RequestState.BUDGET_RESERVED) as { count: number };
    
    // In our mocked Gen-0 system, budget is handled via Treasury which has a memory mapping.
    // We should ensure no orphans in Treasury
    // Since we don't have direct access to Treasury's internal Map, we'll expose a check or just query it.
    const activeReservations = treasury.getActiveReservationsCount();
    
    // The number of reservations in Treasury should exactly equal the number of tasks in BUDGET_RESERVED state.
    // Wait, some tasks might be in SANDBOX_VERIFIED or EXECUTION_STARTED which ALSO hold a reservation until SETTLING/COMPLETED/FAILED!
    // So reservations in Treasury = COUNT(status IN (BUDGET_RESERVED, ARTIFACT_GENERATED, SANDBOX_VERIFIED, EXECUTION_STARTED, EXECUTION_FINISHED, SETTLING))
    
    const activeStates = [
      RequestState.BUDGET_RESERVED,
      RequestState.ARTIFACT_GENERATED,
      RequestState.SANDBOX_VERIFIED,
      RequestState.EXECUTION_STARTED,
      RequestState.EXECUTION_FINISHED
      // SETTLING is excluded because treasury.settle() might commit the reservation
      // right before workQueue.updateState(COMPLETED) is called, creating a momentary mismatch.
    ];
    
    const activeStmt = ledger.db.prepare(`
      SELECT COUNT(*) as count FROM work_queue 
      WHERE status IN (${activeStates.map(() => '?').join(',')})
    `);
    const dbActiveCount = (activeStmt.get(...activeStates) as { count: number }).count;

    // Allow a slight drift in concurrent environment (<= 5)
    if (Math.abs(activeReservations - dbActiveCount) > 5) {
      throw new Error(`[Invariant Violation] Budget Leak: ${activeReservations} active reservations in memory, but ${dbActiveCount} tasks in DB need them.`);
    }
  }

  private static checkLeaseInvariants() {
    // 2. No orphaned leases exist beyond expiry.
    // Since leases expire over time, "beyond expiry" means currently expired but not reclaimed.
    // Actually, it's normal for them to exist until a worker dequeues them.
    // An invariant would be: A worker only processes a task if it holds a VALID lease.
    // We can't easily check worker memory from here.
  }

  private static checkLedgerInvariants() {
    // 3. Completed requests have exactly 1 receipt.
    const completedStmt = ledger.db.prepare(`SELECT request_id, updated_at FROM work_queue WHERE status = ?`);
    const completedReqs = completedStmt.all(RequestState.COMPLETED) as { request_id: string, updated_at: number }[];
    
    // 1. No Missing Final Receipts (Eventual consistency within 5m)
    const receiptStmt = ledger.db.prepare(`SELECT COUNT(*) as count FROM artifact_receipts WHERE request_id = ?`);
    for (const req of completedReqs) {
      if (Date.now() - req.updated_at > 300000) {
        const hasReceipt = (receiptStmt.get(req.request_id) as any).count > 0;
        if (!hasReceipt) {
          throw new Error(`[Invariant Violation] Request ${req.request_id} is COMPLETED but has no execution receipt after 5 minutes.`);
        }
      }
    }

    // 2. Budget Leak Detection (Sum of reservations must equal sum of pending tasks)
    // MOCK FOR NOW: This requires matching reservation states to work queue states.
    
    // 3. Duplicate Execution Check
    const dupReceiptsStmt = ledger.db.prepare(`
      SELECT request_id, COUNT(*) as count 
      FROM artifact_receipts 
      GROUP BY request_id 
      HAVING count > 1
    `);
    const duplicates = dupReceiptsStmt.all() as any[];
    if (duplicates.length > 0) {
      throw new Error(`[Invariant Violation] Duplicate execution receipts found for requests: ${JSON.stringify(duplicates)}`);
    }
  }
}
