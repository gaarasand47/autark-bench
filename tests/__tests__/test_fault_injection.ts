import { expect } from 'chai';
import { runHeart, LoopContext, OrganismState } from '../kernel/Heart';
import { treasury } from '../economy/Treasury';
import { ledger } from '../economy/Ledger';
import { lab } from '../execution/Lab';
import { workQueue } from '../execution/WorkQueue';
import { clock } from '../core/clock';
import * as crypto from 'crypto';

describe('Fault Injection & External Dependency Failure', () => {
  beforeEach(() => {
    // Reset database state for clean test
    ledger.db.exec('DELETE FROM reservations');
    ledger.db.exec('DELETE FROM ledger_entries');
    ledger.db.exec('DELETE FROM work_queue');
  });

  it('handles lab execution timeouts (simulating LLM / RPC failure)', async () => {
    const requestId = crypto.randomUUID();
    const txHash = crypto.randomUUID();

    // Mock the lab to simulate a timeout or network failure
    const originalExecute = lab.execute;
    lab.execute = async () => {
      return { success: false, stdout: '', stderr: 'Network timeout during execution', durationMs: 5000 };
    };

    workQueue.enqueue(requestId, { txHash, payload: 'test' }, txHash);

    const ctx: LoopContext = {
      currentState: OrganismState.OBSERVE,
      consecutiveFailures: 0,
      vaultAddress: '0xTest',
      currentBalances: { eth: 1n, usdc: 1000000n, ethFormatted: '1.0', usdcFormatted: '1.0' },
      callLLM: async () => '',
      db: ledger.db,
      globalLogs: []
    };

    // Run the pipeline
    // OBSERVE -> DETECT_OPPORTUNITIES
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.DETECT_OPPORTUNITIES);
    
    // DETECT_OPPORTUNITIES -> SELECT_GOAL
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.SELECT_GOAL);
    
    // SELECT_GOAL -> PLAN
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.PLAN);
    
    // PLAN -> VALIDATE
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.VALIDATE);

    // VALIDATE -> GOVERNANCE
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.GOVERNANCE);

    // GOVERNANCE -> AUTHORIZE
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.AUTHORIZE);

    // AUTHORIZE -> GENERATE
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.GENERATE);

    // GENERATE -> ARTIFACT
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.ARTIFACT);

    // ARTIFACT -> SANDBOX
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.SANDBOX);

    // SANDBOX -> EXECUTE
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.EXECUTE);

    // EXECUTE -> SETTLE
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.SETTLE);

    // SETTLE -> SLEEP (Execution failed internally due to our mock)
    ctx.currentState = await runHeart(ctx);
    expect(ctx.currentState).to.equal(OrganismState.SLEEP);

    // Verify budget reservation was released
    const reservation = ledger.db.prepare('SELECT * FROM reservations WHERE request_id = ?').get(requestId) as any;
    expect(reservation.status).to.equal('FAILED'); // Failure releases the lock

    // Verify ledger did NOT record an expense for the failed operation
    const entries = ledger.db.prepare('SELECT * FROM ledger_entries WHERE request_id = ?').all(requestId);
    expect(entries.length).to.equal(0); // No expense recorded because execution failed cleanly

    // Restore mock
    lab.execute = originalExecute;
  });
});
