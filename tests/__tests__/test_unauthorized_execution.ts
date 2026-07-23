import { spawn, ChildProcess } from 'child_process';
import * as http from 'http';

async function runTest() {
  console.log('Starting LB-01 Test...');
  const PORT = 3055;
  let serverProcess: ChildProcess;

  // Boot the server in a child process
  serverProcess = spawn('node', ['-r', 'ts-node/register', 'src/index.ts'], {
    env: { ...process.env, DASHBOARD_PORT: PORT.toString(), DB_PATH: './test_unauth.db' },
  });

  await new Promise<void>((resolve) => {
    serverProcess.stdout?.on('data', (data) => {
      if (data.toString().includes(`http://localhost:${PORT}`)) {
        resolve();
      }
    });
  });

  console.log('Server started. Sending request...');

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

  serverProcess.kill('SIGINT');

  console.log('Response status:', responseData.status);
  console.log('Response body:', responseData.body);

  // Vulnerability is verified if it bypasses Authorization Engine and tries to run on-chain validation directly.
  if (responseData.body.includes('Transaction failed on-chain')) {
    console.error('TEST FAILED (Bug exists!): /api/execute is verifying transactions directly instead of using NervousSystem');
    process.exit(1);
  }

  if (responseData.status === 202) {
    console.log('TEST PASSED: Request securely delegated to Heart via NervousSystem.');
    process.exit(0);
  } else {
    console.error('TEST FAILED: Unexpected state');
    process.exit(1);
  }
}

runTest().catch(e => {
  console.error(e);
  process.exit(1);
});
