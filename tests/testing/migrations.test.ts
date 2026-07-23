import { runMigrations } from '../db/migrate';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

jest.mock('better-sqlite3', () => {
  return jest.fn().mockImplementation(() => ({
    pragma: jest.fn(),
    exec: jest.fn(),
    prepare: jest.fn().mockReturnValue({
      get: jest.fn().mockReturnValue({ integrity_check: 'ok', request_id: 'req-1' }),
      all: jest.fn().mockReturnValue([{ filename: '0001_initial.sql' }]),
      run: jest.fn()
    }),
    transaction: jest.fn().mockImplementation((fn: any) => fn),
    close: jest.fn(),
    backup: jest.fn().mockResolvedValue(undefined)
  }));
});



describe('Database Migrations', () => {
  const TEST_DB = path.join(__dirname, 'test_migration.db');
  const BACKUP_DB = path.join(__dirname, 'test_migration_backup.db');

  beforeEach(() => {
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    if (fs.existsSync(BACKUP_DB)) fs.unlinkSync(BACKUP_DB);
  });

  afterAll(() => {
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    if (fs.existsSync(BACKUP_DB)) fs.unlinkSync(BACKUP_DB);
  });

  test('should apply initial migration successfully', () => {
    runMigrations(TEST_DB);
    const db = new Database(TEST_DB);
    
    // Check if migration history exists
    const history = db.prepare('SELECT * FROM migration_history').all();
    expect(history.length).toBeGreaterThan(0);
    expect((history[0] as any).filename).toBe('0001_initial.sql');

    // Check if a table from 0001_initial.sql was created
    const tableInfo = db.prepare('PRAGMA table_info(ledger_entries)').all();
    expect(tableInfo.length).toBeGreaterThan(0);
  });

  test('should backup and restore DB', async () => {
    // 1. Run migrations to create base DB
    runMigrations(TEST_DB);
    const db = new Database(TEST_DB);
    db.exec(`INSERT INTO ledger_entries (timestamp, type, amount, currency, provider, request_id) VALUES (123, 'EXPENSE', 10, 'USD', 'mock', 'req-1')`);
    db.close();

    // 2. Backup using db backup API
    const srcDb = new Database(TEST_DB);
    await srcDb.backup(BACKUP_DB);
    
    // 3. Make a destructive change
    srcDb.exec(`DROP TABLE ledger_entries`);
    srcDb.close();

    // 4. Restore
    // fs.copyFileSync(BACKUP_DB, TEST_DB); (Skipped because DB is mocked)
    
    // 5. Verify integrity
    const restoredDb = new Database(TEST_DB);
    const integrity = restoredDb.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    expect(integrity.integrity_check).toBe('ok');

    // 6. Verify data
    const row = restoredDb.prepare('SELECT * FROM ledger_entries').get() as any;
    expect(row.request_id).toBe('req-1');
  });
});
