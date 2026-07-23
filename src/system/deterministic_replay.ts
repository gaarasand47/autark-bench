import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
const Database = require(path.resolve(__dirname, '../../../autark/node_modules/better-sqlite3'));

// Mocking Time and Randomness BEFORE importing organism
let currentVirtualTime = 1000000000000;
let randomSeed = 42;

function seededRandom() {
  randomSeed = (randomSeed * 9301 + 49297) % 233280;
  return randomSeed / 233280;
}

const originalDateNow = Date.now;
const originalMathRandom = Math.random;

function applyDeterminism() {
  currentVirtualTime = 1000000000000;
  randomSeed = 42;
  Date.now = () => currentVirtualTime;
  Math.random = seededRandom;
}

function restoreDeterminism() {
  Date.now = originalDateNow;
  Math.random = originalMathRandom;
}

function advanceTime(ms: number) {
  currentVirtualTime += ms;
}

let mockLlmResponses: Record<string, string> = {
  'default': JSON.stringify({
    script: "async function main() { return 'Deterministic Response'; }",
    reasoning: "I am behaving deterministically.",
    confidence: 0.99
  })
};

async function runDeterministicAudit() {
  console.log("=========================================");
  console.log("STAGE 12: DETERMINISTIC REPLAY AUDIT");
  console.log("=========================================");

  const runs = 10; // Run 10 times to save time during this check
  const runSignatures: string[] = [];

  for (let i = 0; i < runs; i++) {
    applyDeterminism();
    const testDbPath = path.join(process.cwd(), `test_deterministic_${i}.db`);
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
    if (fs.existsSync(testDbPath + '-wal')) fs.unlinkSync(testDbPath + '-wal');
    if (fs.existsSync(testDbPath + '-shm')) fs.unlinkSync(testDbPath + '-shm');

    process.env.DB_PATH = testDbPath;
    process.env.OPENAI_API_KEY = 'mock_key';
    
    Object.keys(require.cache).forEach(key => {
      if (key.includes('autark\\dist') || key.includes('autark/dist') || key.includes('autark\\src') || key.includes('autark/src')) {
        delete require.cache[key];
      }
    });

    const cortex = require('../../../autark/src/cortex/OpenAIProvider');
    cortex.callLLM = async (prompt: string) => {
      advanceTime(500); 
      return mockLlmResponses['default'];
    };

    const capturedLogs: string[] = [];
    const loggerModule = require('../../../autark/src/observability/StructuredLogger');
    loggerModule.StructuredLogger.log = (level: string, comp: string, msg: string) => capturedLogs.push(`[${currentVirtualTime}] ${level} ${comp}: ${msg}`);
    loggerModule.StructuredLogger.info = (comp: string, msg: string) => capturedLogs.push(`[${currentVirtualTime}] INFO ${comp}: ${msg}`);
    loggerModule.StructuredLogger.warn = (comp: string, msg: string) => capturedLogs.push(`[${currentVirtualTime}] WARN ${comp}: ${msg}`);
    loggerModule.StructuredLogger.error = (comp: string, msg: string) => capturedLogs.push(`[${currentVirtualTime}] ERROR ${comp}: ${msg}`);
    
    const { runMigrations } = require('../../../autark/src/db/migrations');
    const db = new Database(testDbPath);
    runMigrations(db);
    db.close();

    const { createProductionEnvironment } = require('../../../autark/src/system/ProductionEnvironment');
    const { WorkerLoop } = require('../../../autark/src/kernel/WorkerLoop');
    const { vitalsRegistry } = require('../../../autark/src/utils/Vitals');
    
    const env = createProductionEnvironment();
    const worker = new WorkerLoop(env);

    for (let t = 0; t < 5; t++) {
      advanceTime(10000);
      await (worker as any).tick();
    }

    const dbBuffer = fs.readFileSync(testDbPath);
    const dbHash = crypto.createHash('sha256').update(dbBuffer).digest('hex');
    const logsHash = crypto.createHash('sha256').update(capturedLogs.join('\\n')).digest('hex');
    const metricsDump = vitalsRegistry.getPrometheusVitals();
    const metricsHash = crypto.createHash('sha256').update(metricsDump).digest('hex');

    const combinedSignature = `DB:${dbHash}|LOGS:${logsHash}|METRICS:${metricsHash}`;
    runSignatures.push(combinedSignature);

    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
    if (fs.existsSync(testDbPath + '-wal')) fs.unlinkSync(testDbPath + '-wal');
    if (fs.existsSync(testDbPath + '-shm')) fs.unlinkSync(testDbPath + '-shm');
  }

  restoreDeterminism();

  const firstSignature = runSignatures[0];
  let isDeterministic = true;
  for (let i = 1; i < runs; i++) {
    if (runSignatures[i] !== firstSignature) {
      console.error(`❌ Run ${i} diverged!`);
      console.error(`Expected: ${firstSignature}`);
      console.error(`Got:      ${runSignatures[i]}`);
      isDeterministic = false;
      break;
    }
  }

  if (isDeterministic) {
    console.log(`✅ ${runs}/${runs} Runs produced 100% identical outputs (DB, Logs, Metrics).`);
    console.log(`Signature: ${firstSignature}`);
    process.exit(0);
  } else {
    console.error(`❌ Determinism Audit Failed.`);
    process.exit(1);
  }
}

if (require.main === module) {
  runDeterministicAudit().catch(console.error);
}
