import { ledger } from '../../economy/Ledger';
import { clock } from '../../core/clock';

export class FaultRecorder {
  constructor() {
    this.init();
  }

  private init() {
    ledger.db.exec(`
      CREATE TABLE IF NOT EXISTS fault_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp INTEGER NOT NULL,
        request_id TEXT,
        fault_profile TEXT NOT NULL,
        fault_type TEXT NOT NULL,
        seed INTEGER NOT NULL,
        component TEXT NOT NULL,
        description TEXT NOT NULL
      );
    `);
  }

  public recordFault(
    requestId: string | null,
    profile: string,
    faultType: string,
    seed: number,
    component: string,
    description: string
  ) {
    const stmt = ledger.db.prepare(`
      INSERT INTO fault_events (timestamp, request_id, fault_profile, fault_type, seed, component, description)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(clock.now(), requestId || null, profile, faultType, seed, component, description);
  }
}

export const faultRecorder = new FaultRecorder();
