import { execSync } from 'child_process';
import * as path from 'path';

const TIERS: Record<string, number> = {
  smoke: 30 * 60 * 1000,          // 30 mins
  stability: 6 * 60 * 60 * 1000,  // 6 hours
  endurance: 24 * 60 * 60 * 1000, // 24 hours
  soak: 72 * 60 * 60 * 1000       // 72 hours
};

const args = process.argv.slice(2);
const tierName = args[0]?.toLowerCase() || 'smoke';
const durationMs = TIERS[tierName];

if (!durationMs) {
  console.error(`Unknown tier: ${tierName}. Available tiers: ${Object.keys(TIERS).join(', ')}`);
  process.exit(1);
}

console.log(`[Injector] Starting Longevity Test: Tier = ${tierName.toUpperCase()}, Duration = ${durationMs / 1000}s`);

const runnerPath = path.join(__dirname, 'longevity-runner.ts');
const targetRps = tierName === 'soak' ? '0.1' : '0.5'; // Lower RPS for soak tests

try {
  execSync(`npx ts-node ${runnerPath}`, {
    stdio: 'inherit',
    env: {
      ...process.env,
      RUN_DURATION_MS: durationMs.toString(),
      TARGET_RPS: targetRps,
      RVF_SEED: '1337'
    }
  });
  console.log(`[Injector] Longevity run completed successfully.`);
} catch (e: any) {
  console.error(`[Injector] Longevity run failed!`, e.message);
  process.exit(1);
}
