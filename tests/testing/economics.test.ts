import { Treasury } from '../economy/Treasury';
import { VaultRiskManager } from '../economy/VaultRiskManager';
import { ledger } from '../economy/Ledger';

jest.mock('../economy/Ledger', () => ({
  ledger: {
    db: {
      prepare: jest.fn().mockReturnThis(),
      get: jest.fn(),
      run: jest.fn()
    },
    reserveBudget: jest.fn(),
    reclaimStaleBudgets: jest.fn()
  }
}));

describe('Treasury - Economic Hardening', () => {
  let treasury: Treasury;

  beforeEach(() => {
    treasury = new Treasury();
    jest.clearAllMocks();
  });

  test('should reject reservation if expected profit is below minimum threshold', () => {
    // Expected revenue: 0.15, Estimated cost: 0.10 => Profit = 0.05
    // Minimum threshold is 0.10
    const success = treasury.reserve('req1', 0.15, 0.10);
    expect(success).toBe(false);
  });

  test('should accept reservation if expected profit is above minimum threshold', () => {
    // Expected revenue: 0.25, Estimated cost: 0.10 => Profit = 0.15
    // Threshold is 0.10
    (ledger as any).db.get.mockReturnValue({ minute_spent: 0, hourly_spent: 0, daily_spent: 0 });
    (ledger.reserveBudget as jest.Mock).mockReturnValue(true);

    const success = treasury.reserve('req2', 0.25, 0.10);
    expect(success).toBe(true);
    // Cost should be buffered by 1.25 multiplier (0.10 * 1.25 = 0.125)
    expect(ledger.reserveBudget).toHaveBeenCalledWith('req2', 0.125, expect.any(Number), 'Heart');
  });

  test('should reject if buffered cost exceeds MINUTE_BUDGET', () => {
    // MINUTE_BUDGET is 0.50
    // Recent spent is 0.40
    (ledger as any).db.get.mockReturnValue({ minute_spent: 0.40, hourly_spent: 0.40, daily_spent: 0.40 });
    
    // Cost 0.10 * 1.25 = 0.125
    // 0.40 + 0.125 = 0.525 > 0.50 => Reject
    const success = treasury.reserve('req3', 0.50, 0.10);
    expect(success).toBe(false);
  });
});

describe('VaultRiskManager - Invariant assertions', () => {
  let riskManager: VaultRiskManager;

  beforeEach(() => {
    riskManager = new VaultRiskManager();
    jest.clearAllMocks();
  });

  test('should pass if invariant holds', () => {
    riskManager.syncTotal(100);

    const dbPrepare = (ledger as any).db.prepare;
    dbPrepare.mockImplementation((query: string) => ({
      get: () => {
        if (query.includes('status IN')) return { total: 20 };
        if (query.includes('status = \'PENDING_BROADCAST\'')) return { count: 1000 }; // 1000 * 0.01 = 10
        if (query.includes('expires_at < ?')) return { total: 5 };
        if (query.includes('REVENUE')) return { total: 10 };
        if (query.includes('EXPENSE')) return { total: 5 };
        return { total: 0 };
      }
    }));

    expect(() => riskManager.getRiskProfile()).not.toThrow();
    
    const profile = riskManager.getRiskProfile();
    expect(profile.vault_total).toBe(100);
    expect(profile.reserved).toBe(20);
    expect(profile.pending).toBe(0);
    expect(profile.recoverable).toBe(5);
    expect(profile.unknown).toBe(95);
    expect(profile.available).toBe(-20); // 100 - 20 - 0 - 5 - 95 = -20
  });
});
