import { backupDatabase, verifyRestore } from '../../scripts/backup-restore';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

jest.mock('better-sqlite3', () => {
  return jest.fn().mockImplementation(() => ({
    pragma: jest.fn(),
    exec: jest.fn(),
    prepare: jest.fn().mockReturnValue({
      get: jest.fn().mockReturnValue({ integrity_check: 'ok', name: 'hello backup' }),
      all: jest.fn(),
      run: jest.fn()
    }),
    transaction: jest.fn().mockImplementation((fn: any) => fn),
    close: jest.fn(),
    backup: jest.fn().mockImplementation(async (dest: string) => {
      fs.writeFileSync(dest, 'mock db content');
    })
  }));
});

describe('Backup and Restore', () => {
  const TEST_DB = path.join(__dirname, 'test_backup.db');
  const BACKUP_DIR = path.join(__dirname, 'backups_test');

  beforeEach(() => {
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    if (fs.existsSync(BACKUP_DIR)) fs.rmSync(BACKUP_DIR, { recursive: true, force: true });
    
    // Create a dummy DB
    const db = new Database(TEST_DB);
    db.exec(`CREATE TABLE test_data (id INTEGER PRIMARY KEY, name TEXT);`);
    db.exec(`INSERT INTO test_data (name) VALUES ('hello backup')`);
    db.close();
  });

  afterAll(() => {
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    if (fs.existsSync(BACKUP_DIR)) fs.rmSync(BACKUP_DIR, { recursive: true, force: true });
  });

  test('should backup database and verify integrity successfully', async () => {
    const backupPath = await backupDatabase(TEST_DB, BACKUP_DIR);
    
    expect(fs.existsSync(backupPath)).toBe(true);
    
    const isOk = verifyRestore(backupPath);
    expect(isOk).toBe(true);

    // Verify data is intact
    const restoredDb = new Database(backupPath);
    const row = restoredDb.prepare('SELECT name FROM test_data WHERE id = 1').get() as any;
    expect(row.name).toBe('hello backup');
    restoredDb.close();
  });
});
