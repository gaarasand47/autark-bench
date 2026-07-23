import { SQLiteLedger } from '../economy/Ledger';
import { PaymentVerifier, setMockViemClient } from '../economy/PaymentVerifier';
import { nervousSystem } from '../nervous/NervousSystem';
import { emptyContext } from '../core/ExecutionContext';
import * as fs from 'fs';

async function runTest() {
  console.log('Starting LB-02 Test...');

  if (fs.existsSync('./test_payment.db')) {
    fs.unlinkSync('./test_payment.db');
  }
  process.env.DB_PATH = './test_payment.db';
  
  // Setup system
  const ledger = new SQLiteLedger();
  const verifier = new PaymentVerifier(); // Instantiating binds the listener to nervousSystem

  // Mock viem client
  const mockClient = {
    getTransactionReceipt: async ({ hash }: any) => {
      if (hash === 'valid_hash_1') {
        return {
          status: 'success',
          logs: [{
            address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
            data: '0x',
            topics: []
          }]
        };
      }
      return { status: 'failed' };
    },
    parseAbiItem: () => {},
    decodeEventLog: () => {
      return {
        args: {
          to: require('../genome/Vault').getVaultAddress(),
          value: 10000n // 0.01 USDC
        }
      };
    }
  };

  setMockViemClient(mockClient);

  // Monkey-patch viem for this process
  const mockViem = {
    createPublicClient: () => mockClient,
    http: () => {},
    parseAbiItem: () => {},
    decodeEventLog: ({ data, topics }: any) => {
      // Mock successful decode
      return {
        args: {
          to: require('../genome/Vault').getVaultAddress(),
          value: 10000n // 0.01 USDC
        }
      };
    }
  };
  const Module = require('module');
  const originalRequire = Module.prototype.require;
  Module.prototype.require = function(request: string) {
    if (request === 'viem') return mockViem;
    if (request === 'viem/chains') return { base: {} };
    return originalRequire.apply(this, arguments);
  };

  // Give NervousSystem time to start
  await new Promise(r => setTimeout(r, 100));

  // 1. Send valid txHash event
  console.log('Publishing Api.RequestReceived event...');
  nervousSystem.publish(
    'Api.RequestReceived',
    { txHash: 'valid_hash_1', input: 'test input' },
    'API',
    emptyContext()
  );

  // Give NervousSystem and async viem calls time to process
  await new Promise(r => setTimeout(r, 1000));

  // Verify Ledger saved it
  const db = (ledger as any).db;
  const count = db.prepare('SELECT COUNT(*) as count FROM ledger_entries WHERE request_id = ?').get('valid_hash_1').count;
  
  if (count === 1) {
    console.log('TEST PASSED: Payment correctly verified and saved to Ledger.');
  } else {
    console.error(`TEST FAILED: Expected 1 ledger entry, found ${count}.`);
    process.exit(1);
  }

  // 2. Test replay attack
  console.log('Testing replay attack (sending same txHash)...');
  nervousSystem.publish(
    'Api.RequestReceived',
    { txHash: 'valid_hash_1', input: 'test input 2' },
    'API',
    emptyContext()
  );

  await new Promise(r => setTimeout(r, 1000));

  const countAfterReplay = db.prepare('SELECT COUNT(*) as count FROM ledger_entries WHERE request_id = ?').get('valid_hash_1').count;
  if (countAfterReplay === 1) {
    console.log('TEST PASSED: Replay attack mitigated. Ledger rejected duplicate receipt.');
    process.exit(0);
  } else {
    console.error(`TEST FAILED: Ledger allowed replay attack! Count is ${countAfterReplay}`);
    process.exit(1);
  }
}

runTest().catch(e => {
  console.error(e);
  process.exit(1);
});
