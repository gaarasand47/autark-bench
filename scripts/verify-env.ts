import { vault } from '../src/economy/VaultProvider';
import { SQLiteLedger } from '../src/economy/Ledger';
import { clock } from '../src/core/clock';
import * as dotenv from 'dotenv';
import fs from 'fs';

dotenv.config({ path: '../.env' });

async function verify() {
  console.log("Node version:", process.version);
  
  // Test DB
  const ledger = new SQLiteLedger(clock);
  console.log("better-sqlite3: OK");

  // Vault
  console.log("Vault address:", vault.address);

  // Reachability test
  try {
    const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'OPTIONS',
      headers: { Authorization: `Bearer ${process.env.NVIDIA_API_KEY}` }
    });
    console.log("NVIDIA NIM reachable:", res.status);
  } catch (e: any) {
    console.error("NVIDIA reachability error:", e.message);
  }
}

verify().catch(console.error);
