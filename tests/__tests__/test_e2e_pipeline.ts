import { nervousSystem } from '../nervous/NervousSystem';
import { ledger } from '../economy/Ledger';
import { treasury } from '../economy/Treasury';
import { runHeart, LoopContext } from '../kernel/Heart';
import { PaymentVerifier, setMockViemClient } from '../economy/PaymentVerifier';
import { OrganismState } from '../types';
import * as vault from '../genome/Vault';

// Mock getVaultAddress
(vault as any).getVaultAddress = () => '0xTest';

async function run() {
  console.log("=== End-to-End Operational Pipeline Validation ===");

  // Drop tables to recreate with correct schemas (especially UNIQUE constraints)
  const db = (ledger as any).db;
  db.exec("DROP TABLE IF EXISTS reservations");
  db.exec("DROP TABLE IF EXISTS ledger_entries");
  (ledger as any).init();

  // Fake viem methods
  const fakeHash = '0xfake123';
  const verifier = new PaymentVerifier();

  // Mock checking on-chain payment
  setMockViemClient({
    getTransactionReceipt: async () => ({ 
      status: 'success', 
      blockHash: '0x123',
      logs: [
        {
          address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
          data: '0x',
          topics: []
        }
      ]
    }),
    parseAbiItem: () => ({}),
    decodeEventLog: () => ({
      args: {
        to: '0xTest',
        value: 10000n
      }
    })
  });

  const context: LoopContext = {
    currentState: OrganismState.BOOT,
    consecutiveFailures: 0,
    vaultAddress: '0xTest',
    currentBalances: { ethFormatted: '1.0', usdcFormatted: '10.0' },
    callLLM: async () => "",
    db: db,
    globalLogs: []
  };

  console.log("1. Simulating initial request");
  await (verifier as any).verifyPayment(fakeHash, "console.log('Success');");

  // Wait for NervousSystem to process async queue
  await new Promise(r => setTimeout(r, 100));

  // Process the Heart until it settles
  for (let i = 0; i < 20; i++) {
    if (context.currentState === OrganismState.SLEEP) break;
    context.currentState = await runHeart(context);
  }

  console.log("2. Verifying ledger after first execution");
  const revCount = db.prepare("SELECT count(*) as c FROM ledger_entries WHERE type='REVENUE'").get().c;
  const expCount = db.prepare("SELECT count(*) as c FROM ledger_entries WHERE type='EXPENSE'").get().c;
  
  if (revCount !== 1 || expCount !== 1) {
    console.log(`❌ FAILED: Expected 1 revenue, 1 expense. Found Rev: ${revCount}, Exp: ${expCount}`);
    process.exit(1);
  }

  console.log("3. Simulating duplicate HTTP request replay");
  // The verifier should catch the UNIQUE constraint and abort
  await (verifier as any).verifyPayment(fakeHash, "console.log('Success 2');");

  console.log("==================================================");
  console.log("[STATE] 🟢 Executing Phase: SLEEP");
  console.log("==================================================");

  console.log("4. Verifying ledger after duplicate replay");
  const finalLedger = (ledger as any).db.prepare("SELECT type, COUNT(*) as c FROM ledger_entries GROUP BY type").all();
  
  const finalRev = finalLedger.find((r: any) => r.type === 'REVENUE')?.c || 0;
  const finalExp = finalLedger.find((r: any) => r.type === 'EXPENSE')?.c || 0;

  if (finalRev === 1 && finalExp === 1) {
    console.log("✅ test_e2e_pipeline PASSED (Duplicate replay correctly aborted)");
  } else {
    console.error(`❌ FAILED: Duplicate execution occurred. Rev: ${finalRev}, Exp: ${finalExp}`);
    process.exit(1);
  }

  console.log("5. Simulating different request ID, same payment (txHash)");
  const fakeHash2 = '0xNEW_REQ_ID_BUT_SAME_TX';
  
  nervousSystem.publish(
    'Economic.RevenueRecorded',
    {
      receipt: {
        type: 'REVENUE',
        amount: 0.01,
        currency: 'USDC',
        provider: 'api-service',
        context: { organismId: '0', requestId: fakeHash2, txHash: fakeHash }
      }
    },
    'ApiEndpoint',
    { organismId: '0', requestId: fakeHash2 }
  );

  await new Promise(r => setTimeout(r, 100));

  const postMaliciousLedger = (ledger as any).db.prepare("SELECT type, COUNT(*) as c FROM ledger_entries GROUP BY type").all();
  const postRev = postMaliciousLedger.find((r: any) => r.type === 'REVENUE')?.c || 0;
  
  if (postRev === 1) {
    console.log("✅ test_e2e_pipeline PASSED (Different requestId, same txHash correctly aborted)");
  } else {
    console.error(`❌ FAILED: Duplicate payment execution occurred. Rev: ${postRev}`);
    process.exit(1);
  }
}

run().catch(console.error);
