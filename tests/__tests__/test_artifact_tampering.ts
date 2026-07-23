import { DeterministicLab } from '../execution/Lab';
import { hashArtifact } from '../utils/crypto';

async function run() {
  console.log("=== Artifact Integrity (Tampering) Validation ===");

  const originalArtifact = {
    id: 'req_123',
    goalId: 'req_123',
    generatedBy: 'ENGINEER',
    script: "console.log('Transferring $10');",
    metadata: {
      language: 'nodejs',
      estimatedCostUSD: 0.01,
      requiredCapabilities: [],
      timeoutMs: 5000
    },
    timestamp: new Date().toISOString(),
    hash: 'temp',
    cortexHash: 'p_hash',
    generatorHash: 'g_hash',
    authorizationHash: 'a_hash'
  };

  // 1. Generate canonical hash
  originalArtifact.hash = hashArtifact(originalArtifact);
  console.log(`Original Hash: ${originalArtifact.hash}`);

  // 2. Validate original
  const lab = new DeterministicLab();
  const res1 = lab.validateArtifact(originalArtifact as any);
  if (!res1.valid) {
    console.error(`❌ FAILED: Original artifact failed validation: ${res1.reason}`);
    process.exit(1);
  } else {
    console.log("✅ Original artifact passed validation.");
  }

  // 3. Tamper with artifact
  console.log("Simulating artifact tampering in transit...");
  const tamperedArtifact = { ...originalArtifact, script: "console.log('Transferring $10000');" };

  // 4. Validate tampered
  const res2 = lab.validateArtifact(tamperedArtifact as any);
  if (!res2.valid && res2.reason?.includes('Artifact hash mismatch')) {
    console.log("✅ test_artifact_tampering PASSED (Tampered artifact correctly rejected)");
  } else {
    console.error(`❌ FAILED: Tampered artifact bypassed security! res:`, res2);
    process.exit(1);
  }
}

run().catch(console.error);
