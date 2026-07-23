import { SecretManager } from '../system/SecretManager';
import fs from 'fs';
import path from 'path';

describe('SecretManager', () => {
  const TEST_SECRETS_DIR = path.join(__dirname, 'test_secrets');

  beforeEach(() => {
    if (!fs.existsSync(TEST_SECRETS_DIR)) {
      fs.mkdirSync(TEST_SECRETS_DIR, { recursive: true });
    }
    // Clear env vars
    delete process.env.TEST_ENV_KEY;
  });

  afterEach(() => {
    if (fs.existsSync(TEST_SECRETS_DIR)) {
      fs.rmSync(TEST_SECRETS_DIR, { recursive: true, force: true });
    }
  });

  test('should load secret from Environment Variable (Layer 1)', async () => {
    process.env.TEST_API_KEY = 'env-secret-value';
    const manager = new SecretManager({ dockerSecretsPath: TEST_SECRETS_DIR });
    
    const val = await manager.getSecret('TEST_API_KEY');
    expect(val).toBe('env-secret-value');
  });

  test('should load secret from Docker Secrets (Layer 2)', async () => {
    fs.writeFileSync(path.join(TEST_SECRETS_DIR, 'DOCKER_SECRET_KEY'), 'docker-secret-value');
    const manager = new SecretManager({ dockerSecretsPath: TEST_SECRETS_DIR });
    
    const val = await manager.getSecret('DOCKER_SECRET_KEY');
    expect(val).toBe('docker-secret-value');
  });

  test('should throw on requireSecret if missing', async () => {
    const manager = new SecretManager({ dockerSecretsPath: TEST_SECRETS_DIR });
    
    await expect(manager.requireSecret('MISSING_KEY')).rejects.toThrow('Missing required secret: MISSING_KEY');
  });
});
