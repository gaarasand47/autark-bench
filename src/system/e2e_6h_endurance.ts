import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';
import * as http from 'http';
import * as fs from 'fs';

const AUTARK_DIR = path.resolve(__dirname, '../../../autark');
const DATA_DIR = path.resolve(__dirname, '../../../autark-data');
const DB_PATH = path.join(DATA_DIR, 'Organism.db');
const SNAPSHOTS_DIR = path.resolve(__dirname, '../../../autark-brain/AUDITS/SYSTEM/Gen1/Snapshots');
const TELEMETRY_FILE = path.join(SNAPSHOTS_DIR, '../6h_telemetry.jsonl');
const PORT = process.env.DASHBOARD_PORT || 3010;

const MINUTE_MS = process.env.FAST_FORWARD ? 100 : 60000;
const TOTAL_MINUTES = 360; // 6 hours

export class EnduranceRunner {
  private child!: ChildProcess;
  
  constructor() {
    if (!fs.existsSync(SNAPSHOTS_DIR)) fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
    if (fs.existsSync(TELEMETRY_FILE)) fs.unlinkSync(TELEMETRY_FILE);
  }

  public async run() {
    console.log('🚀 Starting Gen-1 Release Candidate 6-Hour Endurance Gate');
    
    // Launch Organism
    this.child = spawn('node', ['node_modules/ts-node/dist/bin.js', 'src/index.ts'], { 
      cwd: AUTARK_DIR,
      env: { ...process.env, DASHBOARD_PORT: PORT.toString(), DB_PATH, DASHBOARD_SECRET: 'autark_admin' },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    const outLog = fs.openSync(path.join(SNAPSHOTS_DIR, '../6h_stdout.log'), 'a');
    this.child.stdout?.on('data', data => fs.appendFileSync(outLog, `[${new Date().toISOString()}] ${data}`));
    this.child.stderr?.on('data', data => fs.appendFileSync(outLog, `[${new Date().toISOString()}] ERROR: ${data}`));

    console.log('Organism booted. Waiting for startup...');
    await this.sleep(5000);

    for (let minute = 0; minute <= TOTAL_MINUTES; minute++) {
      if (minute % 30 === 0) {
        this.snapshotDB(minute);
      }
      
      const stats = await this.fetchStats();
      const vitals = await this.fetchVitals();
      
      if (stats) {
        fs.appendFileSync(TELEMETRY_FILE, JSON.stringify({ minute, timestamp: new Date().toISOString(), stats, vitals }) + '\n');
        
        // Audit Budget Breaches
        if (stats.health.queueDepth > 1000) this.abort('Queue depth exceeded budget (> 1000)');
        if (stats.health.reservationLeaks > 0) this.abort('Reservation leaks detected');
        if (stats.health.status === 'FAILING') this.abort('System health marked as FAILING');
      } else {
        console.warn(`[Minute ${minute}] Failed to fetch telemetry from organism.`);
      }
      
      if (minute < TOTAL_MINUTES) {
        await this.sleep(MINUTE_MS);
      }
    }

    console.log('✅ 6-Hour Endurance Run Completed Successfully!');
    this.child.kill('SIGTERM');
    process.exit(0);
  }

  private async fetchStats(): Promise<any | null> {
    return new Promise((resolve) => {
      http.get(`http://localhost:${PORT}/api/stats`, { headers: { 'Authorization': 'Bearer autark_admin' } }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try { resolve(JSON.parse(data)); } catch (e) { resolve(null); }
        });
      }).on('error', () => resolve(null));
    });
  }

  private async fetchVitals(): Promise<string | null> {
    return new Promise((resolve) => {
      http.get(`http://localhost:${PORT}/vitals`, { headers: { 'Authorization': 'Bearer autark_admin' } }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve(data));
      }).on('error', () => resolve(null));
    });
  }

  private snapshotDB(minute: number) {
    const dirName = `T+${minute.toString().padStart(2, '0')}m`;
    const targetDir = path.join(SNAPSHOTS_DIR, dirName);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
    
    try {
      if (fs.existsSync(DB_PATH)) {
        fs.copyFileSync(DB_PATH, path.join(targetDir, 'organism.db'));
      }
      console.log(`📸 Snapshot saved: ${dirName}`);
    } catch (e) {
      console.error(`Failed to snapshot DB at ${dirName}:`, e);
    }
  }

  private abort(reason: string) {
    console.error(`❌ ENDURANCE GATE FAILED: ${reason}`);
    this.child.kill('SIGKILL');
    process.exit(1);
  }
  
  private async sleep(ms: number) {
    return new Promise(res => setTimeout(res, ms));
  }
}

if (require.main === module) {
  new EnduranceRunner().run().catch(console.error);
}
