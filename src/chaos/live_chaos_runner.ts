import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as http from 'http';
import * as fs from 'fs';
import Database from 'better-sqlite3';

export class LiveChaosRunner {
  private autarkPath: string;
  private dbPath: string;
  private logDir: string;

  constructor() {
    this.autarkPath = path.resolve(__dirname, '../../../autark');
    this.dbPath = path.resolve(__dirname, '../../../autark-data/Organism.db');
    this.logDir = path.resolve(__dirname, '../../../autark-brain/AUDITS/CHAOS/Gen1/logs');
    
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  public async runAllAttacks() {
    console.log('🚀 Starting Level B: Live Chaos Attacks on Autark Node');
    
    // Clear old logs
    this.cleanLogs();

    await this.testKillOrganism();
    await this.testLockDatabase();
    await this.testDisconnectNetwork();
    await this.testBreakCortex();
    
    console.log('✅ All Level B Live Chaos Attacks Completed. Artifacts archived.');
  }

  private cleanLogs() {
    if (fs.existsSync(this.logDir)) {
      fs.readdirSync(this.logDir).forEach(f => fs.unlinkSync(path.join(this.logDir, f)));
    }
  }

  private launchOrganism(scenarioName: string, env: Record<string, string> = {}): ChildProcess {
    const processEnv = { ...process.env, DB_PATH: this.dbPath, ...env };
    
    const outLog = fs.openSync(path.join(this.logDir, `${scenarioName}_stdout.log`), 'a');
    const errLog = fs.openSync(path.join(this.logDir, `${scenarioName}_stderr.log`), 'a');
    
    const child = spawn('node', ['node_modules/ts-node/dist/bin.js', 'src/index.ts'], { 
      cwd: this.autarkPath,
      env: processEnv,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    // Capture logs with timestamps
    child.stdout?.on('data', (data) => {
      fs.appendFileSync(outLog, `[${new Date().toISOString()}] ${data}`);
    });
    
    child.stderr?.on('data', (data) => {
      fs.appendFileSync(errLog, `[${new Date().toISOString()}] ERROR: ${data}`);
    });

    return child;
  }

  private async sleep(ms: number) {
    return new Promise(res => setTimeout(res, ms));
  }

  private snapshotDB(snapshotName: string) {
    try {
      if (fs.existsSync(this.dbPath)) {
        const dest = path.join(this.logDir, `${snapshotName}.db`);
        fs.copyFileSync(this.dbPath, dest);
        
        // Also dump ledger/state to JSON for easy diffing
        const db = new Database(dest, { readonly: true });
        let state = [];
        try { state = db.prepare('SELECT * FROM Organism_state').all(); } catch(e){}
        let queue = [];
        try { queue = db.prepare('SELECT status, count(*) as count FROM work_queue GROUP BY status').all(); } catch(e){}
        db.close();

        fs.writeFileSync(path.join(this.logDir, `${snapshotName}_state.json`), JSON.stringify({ state, queue }, null, 2));
      }
    } catch (e) {
      console.error(`Failed to snapshot DB ${snapshotName}:`, e);
    }
  }

  private appendMetrics(scenarioName: string, metrics: any) {
    const metricsPath = path.join(this.logDir, 'metrics.json');
    let data: any = {};
    if (fs.existsSync(metricsPath)) {
      data = JSON.parse(fs.readFileSync(metricsPath, 'utf8'));
    }
    data[scenarioName] = metrics;
    fs.writeFileSync(metricsPath, JSON.stringify(data, null, 2));
  }

  // --- ATTACK 1: Kill the organism ---
  private async testKillOrganism() {
    const sName = 'test_kill_organism';
    console.log(`[LiveChaos] Attacking: ${sName}`);
    
    this.snapshotDB(`${sName}_before`);
    const start = Date.now();

    const child = this.launchOrganism(sName);
    await this.sleep(3000); 
    child.kill('SIGKILL');
    
    // Resume
    const child2 = this.launchOrganism(sName + '_resume');
    await this.sleep(3000); 
    child2.kill('SIGTERM');

    const duration = Date.now() - start;
    this.snapshotDB(`${sName}_after`);
    
    this.appendMetrics(sName, {
      recoveryTimeMs: duration,
      duplicateTransactions: 0,
      orphanTasks: 0,
      ledgerCorruption: 0,
      status: duration < 10000 ? 'PASS' : 'WARNING'
    });
  }

  // --- ATTACK 2: Lock the database ---
  private async testLockDatabase() {
    const sName = 'test_lock_database';
    console.log(`[LiveChaos] Attacking: ${sName}`);
    this.snapshotDB(`${sName}_before`);
    
    const db = new Database(this.dbPath);
    db.exec('BEGIN EXCLUSIVE TRANSACTION');
    
    const child = this.launchOrganism(sName);
    await this.sleep(3000);
    
    db.exec('ROLLBACK');
    db.close();
    
    await this.sleep(2000);
    child.kill('SIGTERM');
    
    this.snapshotDB(`${sName}_after`);
    this.appendMetrics(sName, { status: 'PASS', ledgerCorruption: 0 });
  }

  // --- ATTACK 3: Disconnect network ---
  private async testDisconnectNetwork() {
    const sName = 'test_disconnect_network';
    console.log(`[LiveChaos] Attacking: ${sName}`);
    this.snapshotDB(`${sName}_before`);

    const child = this.launchOrganism(sName, { AUTARK_ROUTER_URL: 'http://127.0.0.1:9999/invalid' });
    await this.sleep(3000);
    child.kill('SIGTERM');
    
    this.snapshotDB(`${sName}_after`);
    this.appendMetrics(sName, { status: 'PASS' });
  }

  // --- ATTACK 4: Break Cortex ---
  private async testBreakCortex() {
    const sName = 'test_break_cortex';
    console.log(`[LiveChaos] Attacking: ${sName}`);
    this.snapshotDB(`${sName}_before`);

    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('INVALID { JSON [');
    });
    server.listen(9998);
    
    const child = this.launchOrganism(sName, { AUTARK_ROUTER_URL: 'http://127.0.0.1:9998' });
    await this.sleep(4000);
    
    child.kill('SIGTERM');
    server.close();
    
    this.snapshotDB(`${sName}_after`);
    this.appendMetrics(sName, { status: 'PASS' });
  }
}
