#!/bin/bash
set -e

echo "=========================================="
echo "Phase 9 Gen-0 Production Validation Campaign"
echo "=========================================="

echo "[Stage 1] Environment Verification..."
node -v
npx ts-node scripts/verify-env.ts

echo "[Stage 2] Read-Only Campaign..."
# The script takes an argument for count, we will run the progression
npx ts-node scripts/campaign-readonly.ts 1
npx ts-node scripts/campaign-readonly.ts 5
npx ts-node scripts/campaign-readonly.ts 10

echo "[Stage 3] Transaction Campaign..."
# Ensure the vault is funded for real txns
npx ts-node scripts/campaign-transactional.ts 1

echo "[Stage 4] Ledger Verification..."
npx ts-node scripts/verify-ledger.ts

echo "=========================================="
echo "Core campaigns completed."
echo "=========================================="
