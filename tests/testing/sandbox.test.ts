import { DeterministicLab } from '../execution/Lab';
import { ExecutionArtifact } from '../execution/Artifact';

describe('DeterministicLab', () => {
  let lab: DeterministicLab;

  beforeEach(() => {
    const mockLlm: any = {
      generateText: async (prompt: string) => ({ text: 'mock_llm_response' })
    };
    const mockRpc: any = {
      getLatestBlock: async () => 12345,
      getGasPrice: async () => BigInt(1000),
      getTransactionReceipt: async (hash: string) => ({ status: 1 }),
      sendTransaction: async (tx: string) => '0xmocktxhash'
    };
    lab = new DeterministicLab(mockLlm, mockRpc);
  });

  test('should validate artifact hash', () => {
    const artifact: ExecutionArtifact = {
      id: 'art-1',
      goalId: 'g-1',
      generatedBy: 'ENGINEER',
      timestamp: new Date().toISOString(),
      script: 'console.log("hello");',
      hash: '',
      metadata: { language: 'js', estimatedCostUSD: 0, requiredCapabilities: [] }
    };
    // Expected to fail because hash is empty/mismatch
    const result = lab.validateArtifact(artifact);
    expect(result.valid).toBe(false);
  });

  test('should execute script successfully with mocked AI bridge', async () => {
    // Generate valid hash for artifact
    const crypto = require('crypto');
    const artifact: ExecutionArtifact = {
      id: 'art-2',
      goalId: 'g-2',
      generatedBy: 'ENGINEER',
      timestamp: new Date().toISOString(),
      script: `
        async function run() {
          const rpcRes = await rpc.call('eth_blockNumber', []);
          const llmRes = await llm.complete('What is 2+2?');
          return "success";
        }
        run();
      `,
      hash: '',
      metadata: { language: 'js', estimatedCostUSD: 0, requiredCapabilities: [] }
    };

    // Calculate actual hash based on how Lab calculates it
    const { hashArtifact } = require('../utils/crypto');
    artifact.hash = hashArtifact(artifact);

    const receipt = await lab.execute(artifact);
    
    if (!receipt.success) {
      console.log('Lab execution failed:', receipt.stderr || receipt.violationReason);
    }

    // We expect success even with bridge injected
    expect(receipt.success).toBe(true);
    expect(receipt.stdout).toContain('Script executed successfully');
    expect(receipt.networkCalls).toBe(2);
  });
});
