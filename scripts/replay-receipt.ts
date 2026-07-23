import { artifactStore } from '../src/execution/ArtifactStore';
import { ledger } from '../src/economy/Ledger';
import { Cortex, hashArtifact } from '../src/execution/Cortex';

async function replay(requestId: string) {
  console.log(`[Replay] Fetching receipt for ${requestId}...`);
  const receipt = artifactStore.getReceipt(requestId);
  
  if (!receipt) {
    console.error(`[Replay] Receipt not found for ${requestId}`);
    process.exit(1);
  }
  
  console.log(`[Replay] Fetching original request from work_queue...`);
  const queueRow = ledger.db.prepare(`SELECT payload FROM work_queue WHERE request_id = ?`).get(requestId) as any;
  if (!queueRow) {
    console.error(`[Replay] Request payload not found in work_queue for ${requestId}`);
    process.exit(1);
  }
  
  const payload = JSON.parse(queueRow.payload);
  const request = { requestId, payload };

  console.log(`[Replay] Reconstructing deterministic planning inputs...`);
  
  // In production, the Cortex fetches from the llmProvider. Replay mode should fetch the exact cached response.
  // For Gen-0, the Cortex directly accepts the mock/cached string as a parameter.
  const cachedLlmRes = { text: "Replay cache not yet fully persisted in DB, using schema validation." }; 
  
  console.log(`[Replay] Re-running Cortex logic...`);
  const plan = await Cortex.generatePlan(request, cachedLlmRes);
  const artifact = Cortex.generateArtifact(plan, payload.txHash);
  
  console.log(`[Replay] Original Artifact Hash: ${receipt.artifact_hash}`);
  console.log(`[Replay] Replayed Artifact Hash: ${artifact.hash}`);
  
  if (receipt.artifact_hash === artifact.hash) {
    console.log(`[Replay] SUCCESS: Deterministic execution match verified!`);
    process.exit(0);
  } else {
    console.error(`[Replay] FAILED: Artifact hash mismatch!`);
    process.exit(1);
  }
}

const args = process.argv.slice(2);
if (args.length < 1) {
  console.error("Usage: npx ts-node scripts/replay-receipt.ts <request_id>");
  process.exit(1);
}

replay(args[0]).catch(console.error);
