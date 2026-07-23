import { LiveChaosRunner } from './live_chaos_runner';

const runner = new LiveChaosRunner();
runner.runAllAttacks().catch(console.error);
