import path from 'path';
import { spawn } from 'child_process';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const DURATION_MS = process.env.SHADOW_DURATION_MS ? parseInt(process.env.SHADOW_DURATION_MS) : SIX_HOURS_MS;
let shutdownRequested = false;

console.log(`=========================================`);
console.log(`STAGE 13: SHADOW PRODUCTION VALIDATION`);
console.log(`=========================================`);
console.log(`Duration: ${DURATION_MS / 1000} seconds`);
console.log(`Mode: HARD READ-ONLY`);

// We spawn the autark index.ts but with READ_ONLY_MODE=true
const autarkDir = path.resolve(__dirname, '../../../autark');

const child = spawn(/^win/.test(process.platform) ? 'npm.cmd' : 'npm', ['run', 'dev'], {
  cwd: autarkDir,
  env: {
    ...process.env,
    READ_ONLY_MODE: 'true',
    // We enforce an empty private key so signing is physically impossible at the provider level too
    WALLET_PRIVATE_KEY: '' 
  },
  stdio: 'inherit',
  shell: true
});

child.on('error', (err) => {
  console.error("Failed to start shadow production:", err);
  process.exit(1);
});

child.on('exit', (code) => {
  if (shutdownRequested) {
    return;
  }
  if (code !== 0) {
    console.error(`❌ Shadow Production crashed with code ${code}`);
    process.exit(1);
  }
});

// Run for the duration, then gracefully terminate
setTimeout(() => {
  shutdownRequested = true;
  console.log(`\n=========================================`);
  console.log(`✅ Shadow Production Endurance Run Complete.`);
  console.log(`Shutting down organism...`);
  
  if (/^win/.test(process.platform)) {
    // Windows doesn't handle SIGTERM gracefully on child processes in the same way, but we try
    spawn('taskkill', ['/pid', child.pid!.toString(), '/f', '/t']);
  } else {
    child.kill('SIGTERM');
  }
  
  setTimeout(() => {
    process.exit(0);
  }, 2000); // Give it 2 seconds to flush WAL and exit
}, DURATION_MS);
