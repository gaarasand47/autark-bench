import { spawn, ChildProcess } from 'child_process';
import * as http from 'http';

describe('LB-01: Unauthorized Execution Paths', () => {
  let serverProcess: ChildProcess;
  const PORT = 3055;

  beforeAll((done) => {
    // Boot the server in a child process
    serverProcess = spawn(process.execPath, ['-r', 'ts-node/register', 'src/index.ts'], {
      env: { ...process.env, DASHBOARD_PORT: PORT.toString(), DB_PATH: './test_unauth.db' },
    });

    serverProcess.stdout?.on('data', (data) => {
      if (data.toString().includes(`http://localhost:${PORT}`)) {
        done();
      }
    });

    serverProcess.stderr?.on('data', (data) => {
      console.error(data.toString());
    });
  }, 15000);

  afterAll(() => {
    if (serverProcess) {
      serverProcess.kill('SIGINT');
    }
  });

  it('fails if the API allows execution bypassing the OS Heart', async () => {
    // We send a POST request to /api/execute. 
    // In the current broken implementation, this reaches runInIsolate directly.
    const payload = JSON.stringify({
      txHash: '0xfake_hash',
      input: 'console.log("hacked");'
    });

    const options = {
      hostname: 'localhost',
      port: PORT,
      path: '/api/execute',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    };

    const responseData = await new Promise<{ status: number, body: string }>((resolve, reject) => {
      const req = http.request(options, (res) => {
        let body = '';
        res.on('data', (chunk) => body += chunk);
        res.on('end', () => resolve({ status: res.statusCode || 0, body }));
      });
      req.on('error', reject);
      req.write(payload);
      req.end();
    });

    // The vulnerability exists if it processes the request directly without Heart auth.
    // Right now, it fails with "No active service running" or tries to verify txHash.
    // If we get an error about "Transaction failed on-chain" from viem, it means it hit the direct endpoint logic!
    // If it routed through the Heart, it would respond with "Request submitted" or similar async ack.
    
    // We expect this test to FAIL initially (because it hits the direct viem logic in index.ts)
    // Once fixed, this endpoint should just queue an event and not directly do viem checks and runInIsolate.
    expect(responseData.body).not.toContain('Transaction failed on-chain');
    // We removed the synchronous execution route entirely, so it must return 404.
    expect(responseData.status).toBe(404);
  });
});
