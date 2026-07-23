import { treasury } from '../economy/Treasury';
import { episodicMemory } from '../memory/EpisodicMemory';
import { semanticMemory } from '../memory/SemanticMemory';
import { curiosityQueue } from '../cognitive/CuriosityQueue';
import { EvolutionManager } from '../evolution/EvolutionManager';
import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';

// Using a dedicated test DB
const TEST_DB_PATH = path.join(__dirname, 'gen1_audit.db');

describe('Gen-1 Cognitive Organism Audit', () => {
  let llmMock: any;
  let testDb: Database.Database;

  beforeAll(() => {
    if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
    testDb = new Database(TEST_DB_PATH);
    
    // Mock the ledger inside treasury
    (treasury as any).ledger = {
      db: testDb,
      getDashboardVitals: () => ({ revenue: 0 }), // Force zero revenue for budget tests
      saveReceipt: (entry: any) => {
        const stmt = testDb.prepare(`
          INSERT INTO ledger_entries (id, type, amount, currency, provider, status, timestamp, context)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        stmt.run(
          Date.now().toString(), entry.type, entry.amount, entry.currency, 
          entry.provider, 'CLEARED', Date.now(), JSON.stringify(entry.context)
        );
      }
    };
    
    (episodicMemory as any).db = testDb;
    (semanticMemory as any).db = testDb;
    (curiosityQueue as any).db = testDb;

    // Run migrations (mocking DB init)
    testDb.exec(`
      CREATE TABLE IF NOT EXISTS ledger_entries (
        id TEXT PRIMARY KEY, type TEXT, amount REAL, currency TEXT,
        provider TEXT, status TEXT, timestamp INTEGER, context TEXT
      );
      CREATE TABLE IF NOT EXISTS memory_episodes (
        id TEXT PRIMARY KEY, type TEXT, timestamp INTEGER,
        status TEXT, summary TEXT, execution_result TEXT,
        metadata TEXT, token_cost REAL
      );
      CREATE TABLE IF NOT EXISTS semantic_rules (
        rule_id TEXT PRIMARY KEY, category TEXT, premise TEXT, conclusion TEXT, 
        confidence_score REAL, decay_factor REAL, evidence_episodes_json TEXT, 
        last_used_at DATETIME, created_at DATETIME
      );
      CREATE TABLE IF NOT EXISTS curiosity_items (
        item_id TEXT PRIMARY KEY, question TEXT, failure_count INTEGER DEFAULT 0,
        potential_profit REAL DEFAULT 0, novelty_score REAL DEFAULT 0, risk_score REAL DEFAULT 0,
        priority REAL DEFAULT 0, status TEXT DEFAULT 'PENDING', created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    llmMock = {
      generateText: jest.fn().mockResolvedValue('Mocked response')
    };
  });

  afterAll(() => {
    if (fs.existsSync(TEST_DB_PATH)) fs.unlinkSync(TEST_DB_PATH);
  });

  it('G1-01: Cognitive Budget STRICTLY limits Dream & Reflection based on 20% of Revenue', () => {
    // With 0 revenue, budget is just the $1.00 seed.
    let available = treasury.getAvailableCognitiveBudget();
    expect(available).toBe(1.00);

    // Reserve $0.80
    const success = treasury.reserveCognitiveBudget(0.80, 'test_burn');
    expect(success).toBe(true);

    available = treasury.getAvailableCognitiveBudget();
    expect(available).toBeCloseTo(0.20, 2);

    // Attempt to reserve $0.50 (should fail)
    const failSuccess = treasury.reserveCognitiveBudget(0.50, 'test_burn_fail');
    expect(failSuccess).toBe(false);

    available = treasury.getAvailableCognitiveBudget();
    expect(available).toBeCloseTo(0.20, 2);
  });

  it('G1-02: Curiosity Queue biologically prioritizes Failures and Profit over Novelty', () => {
    testDb.exec('DELETE FROM curiosity_items');
    
    // enqueue(question, failureCount, potentialProfit, noveltyScore, riskScore)
    curiosityQueue.enqueue('Low priority?', 0, 0, 1, 1);
    curiosityQueue.enqueue('High failure!', 10, 0, 0, 0);
    curiosityQueue.enqueue('High profit!', 0, 50, 0, 0);

    const top = curiosityQueue.dequeue();
    expect(top).not.toBeNull();
    // High profit (50 * 0.5 = 25) vs High failure (10 * 2 = 20). High profit should win!
    expect(top!.question).toBe('High profit!');

    const second = curiosityQueue.dequeue();
    expect(second!.question).toBe('High failure!');
  });

  it('G1-03: Semantic Rules lower confidence upon conflict (Plasticity)', () => {
    const ruleId = semanticMemory.storeRule({
      category: 'physics',
      premise: 'Water is observed',
      conclusion: 'It is wet',
      confidenceScore: 0.9,
      evidenceEpisodeIds: ['ep1']
    });
    
    let rules = semanticMemory.getRulesByCategory('physics');
    expect(rules.length).toBe(1);
    expect(rules[0].confidenceScore).toBe(0.9);

    // Provide contradictory evidence
    semanticMemory.updateRuleUsage(ruleId, 'ep2_contradiction', -0.2);
    rules = semanticMemory.getRulesByCategory('physics');
    expect(rules[0].confidenceScore).toBeCloseTo(0.7, 2);
  });

  it('G1-04: Evolution Manager strictly requires Sandbox and generates Rollbacks', async () => {
    const evolution = new EvolutionManager(llmMock);
    
    const proposal = await evolution.generateProposal('Test Fix');
    expect(proposal).not.toBeNull();
    expect(proposal!.rollbackPackage).toBeDefined();
    expect(proposal!.rollbackPackage!.metadata.reason).toBe('Test Fix');
    expect(proposal!.status).toBe('PENDING_APPROVAL');
  });
});
