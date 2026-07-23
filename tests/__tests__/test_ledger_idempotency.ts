import { SQLiteLedger } from '../economy/Ledger';
import * as fs from 'fs';
import { emptyContext } from '../core/ExecutionContext';

async function runTest() {
  console.log('Starting LB-04 Test...');
  
  // Clean up any old test db
  if (fs.existsSync('./test_ledger.db')) {
    fs.unlinkSync('./test_ledger.db');
  }

  process.env.DB_PATH = './test_ledger.db';
  const ledger = new SQLiteLedger();

  const mockReceipt = {
    type: 'REVENUE' as const,
    amount: 0.01,
    currency: 'USDC',
    provider: 'api-service',
    context: { ...emptyContext(), requestId: 'req_123' }, // Same requestId
  };

  try {
    // Insert first time
    console.log('Inserting receipt 1...');
    (ledger as any).saveReceipt(mockReceipt);
    
    // Insert exact same request ID again
    console.log('Inserting receipt 2 with same ID...');
    (ledger as any).saveReceipt(mockReceipt);
    
    // If we reach here, the DB allowed duplicate request IDs.
    const db = (ledger as any).db;
    const count = db.prepare('SELECT COUNT(*) as count FROM ledger_entries WHERE request_id = ?').get('req_123').count;
    
    if (count > 1) {
      console.error('TEST FAILED (Bug exists!): Ledger allowed duplicate request_ids (count: ' + count + ')');
      process.exit(1);
    } else {
      console.log('TEST PASSED: Ledger successfully rejected duplicate request_id.');
      process.exit(0);
    }
  } catch (err: any) {
    if (err.message.includes('UNIQUE constraint failed')) {
      console.log('TEST PASSED: Ledger successfully rejected duplicate request_id.');
      process.exit(0);
    }
    console.error('Unexpected error:', err.message);
    process.exit(1);
  }
}

runTest().catch(e => {
  console.error(e);
  process.exit(1);
});
