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

function stableDatabaseDump(db: any): string {
  const tables = (db.prepare(`
    SELECT name FROM sqlite_schema
    WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
    ORDER BY name
  `).all() as Array<{ name: string }>).map(row => row.name);

  return JSON.stringify(tables.map(table => {
    const quotedTable = `"${table.replace(/"/g, '""')}"`;
    const columns = (db.prepare(`PRAGMA table_info(${quotedTable})`).all() as Array<{ name: string }>)
      .map(column => column.name);
    const orderBy = columns.length
      ? ` ORDER BY ${columns.map(column => `"${column.replace(/"/g, '""')}"`).join(', ')}`
      : '';
    return {
      table,
      rows: (db.prepare(`SELECT * FROM ${quotedTable}${orderBy}`).all() as Array<Record<string, unknown>>)
        .map(row => Object.fromEntries(
          Object.entries(row).map(([key, value]) => [
            key,
            /(^timestamp$|_at$)/i.test(key) ? '<wall-clock-normalized>' : value
          ])
        ))
    };
  }));
}

function stableVitalsDump(registry: any): string {
  const hostDependentGauges = new Set([
    'heap_used_mb',
    'heap_total_mb',
    'external_memory_mb',
    'process_memory_rss_mb',
    'process_cpu_usage_percent',
    'sqlite_wal_size_kb',
    'sqlite_page_count',
    'sqlite_db_size_kb',
    'checkpoint_duration_ms',
    'busy_retries'
  ]);
  const gauges = Object.fromEntries(
    Object.entries(registry.gauges)
      .filter(([key]) => !hostDependentGauges.has(key))
      .sort(([left], [right]) => left.localeCompare(right))
  );
  const counters = Object.fromEntries(
    Object.entries(registry.counters).sort(([left], [right]) => left.localeCompare(right))
  );
  return JSON.stringify({ counters, gauges });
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

  const runs = 3;
  const runSignatures: string[] = [];
  const databaseDumps: string[] = [];
  const logDumps: string[] = [];

  for (let i = 0; i < runs; i++) {
    applyDeterminism();
    const testDbPath = path.join(process.cwd(), `test_deterministic_${i}.db`);
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
    if (fs.existsSync(testDbPath + '-wal')) fs.unlinkSync(testDbPath + '-wal');
    if (fs.existsSync(testDbPath + '-shm')) fs.unlinkSync(testDbPath + '-shm');

    process.env.DB_PATH = testDbPath;
    process.env.OPENAI_API_KEY = 'mock_key';
    process.env.NODE_ENV = 'test';
    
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
    const loggerModule = require('../../../autark/src/utils/logger');
    const replayEvents = new Set(['WORKER', 'STATE_TRANSITION', 'BOOT_STARTED', 'INSTINCT_SYSTEM', 'OBSERVE']);
    const captureLog = (level: string, event: string, message: string) => {
      if (replayEvents.has(event)) {
        const normalizedMessage = message.replace(/pulse_[a-z0-9]+/gi, 'pulse_<deterministic-id>');
        capturedLogs.push(`[${currentVirtualTime}] ${level} ${event}: ${normalizedMessage}`);
      }
    };
    loggerModule.StructuredLogger.prototype.info = (event: string, message: string) => captureLog('INFO', event, message);
    loggerModule.StructuredLogger.prototype.warn = (event: string, message: string) => captureLog('WARN', event, message);
    loggerModule.StructuredLogger.prototype.error = (event: string, message: string) => captureLog('ERROR', event, message);
    loggerModule.StructuredLogger.prototype.debug = (event: string, message: string) => captureLog('DEBUG', event, message);
    
    const { runMigrations } = require('../../../autark/src/db/migrations');
    const db = new Database(testDbPath);
    runMigrations(db);
    db.close();

    const { createProductionEnvironment } = require('../../../autark/src/system/ProductionEnvironment');
    const { WorkerLoop } = require('../../../autark/src/kernel/WorkerLoop');
    const { vitalsRegistry } = require('../../../autark/src/utils/Vitals');
    
    const env = createProductionEnvironment();
    const worker = new WorkerLoop(env);

    for (let t = 0; t < 2; t++) {
      advanceTime(10000);
      await (worker as any).tick();
    }

    const signatureDb = new Database(testDbPath, { readonly: true });
    const databaseDump = stableDatabaseDump(signatureDb);
    databaseDumps.push(databaseDump);
    const dbHash = crypto.createHash('sha256').update(databaseDump).digest('hex');
    signatureDb.close();
    const logDump = capturedLogs.join('\n');
    logDumps.push(logDump);
    const logsHash = crypto.createHash('sha256').update(logDump).digest('hex');
    const metricsDump = stableVitalsDump(vitalsRegistry);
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
      if (databaseDumps[i] !== databaseDumps[0]) {
        const expectedTables = JSON.parse(databaseDumps[0]);
        const actualTables = JSON.parse(databaseDumps[i]);
        for (let tableIndex = 0; tableIndex < expectedTables.length; tableIndex++) {
          if (JSON.stringify(expectedTables[tableIndex]) !== JSON.stringify(actualTables[tableIndex])) {
            console.error(`First database divergence is table: ${expectedTables[tableIndex].table}`);
            console.error(`Expected rows: ${JSON.stringify(expectedTables[tableIndex].rows)}`);
            console.error(`Got rows:      ${JSON.stringify(actualTables[tableIndex].rows)}`);
            break;
          }
        }
      }
      if (logDumps[i] !== logDumps[0]) {
        const expectedLogs = logDumps[0].split('\n');
        const actualLogs = logDumps[i].split('\n');
        const differingIndex = expectedLogs.findIndex((entry, index) => entry !== actualLogs[index]);
        console.error(`First log divergence at entry ${differingIndex}.`);
        console.error(`Expected log: ${expectedLogs[differingIndex]}`);
        console.error(`Got log:      ${actualLogs[differingIndex]}`);
      }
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
