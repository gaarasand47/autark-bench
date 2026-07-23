import { IRPCProvider } from '../../core/interfaces';
import { SeededRNG } from './SeededRNG';
import { FaultProfile } from './FaultProfiles';
import { faultRecorder } from './FaultRecorder';

export class ChaosRPCProvider implements IRPCProvider {
  private rng: SeededRNG;
  public client: any = {}; // Mock client

  constructor(
    private realProvider: IRPCProvider,
    private profile: FaultProfile,
    private seed: number
  ) {
    this.rng = new SeededRNG(seed);
  }

  public async getBalance(address: string): Promise<bigint> {
    await this.injectFault('getBalance');
    return this.realProvider.getBalance ? this.realProvider.getBalance(address) : 1000000000000000000n;
  }

  public async getGasPrice(): Promise<bigint> {
    await this.injectFault('getGasPrice');
    return this.realProvider.getGasPrice ? this.realProvider.getGasPrice() : 20000000000n;
  }

  public async waitForTransaction(hash: string): Promise<any> {
    await this.injectFault('waitForTransaction', hash);
    return this.realProvider.waitForTransaction ? this.realProvider.waitForTransaction(hash) : { status: 'success' };
  }

  private async injectFault(method: string, txHash?: string): Promise<any> {
    if (this.profile === FaultProfile.NORMAL) return null;

    if (this.profile === FaultProfile.RPC_UNSTABLE || this.profile === FaultProfile.COMBINED_CHAOS) {
      const rand = this.rng.random();
      
      // 10% 500 Error
      if (rand < 0.10) {
        faultRecorder.recordFault(txHash || null, this.profile, 'RPC_500', this.seed, 'RPCProvider', `Injected 500 Error on ${method}`);
        throw new Error('500 Internal Server Error');
      }
      // 15% Network timeout
      if (rand < 0.25) {
        faultRecorder.recordFault(null, this.profile, 'RPC_TIMEOUT', this.seed, 'RPCProvider', `Injected network timeout`);
        await new Promise(resolve => setTimeout(resolve, 500));
        throw new Error('RPC Timeout');
      }
      // 5% Malformed JSON
      if (rand < 0.30) {
        faultRecorder.recordFault(txHash || null, this.profile, 'RPC_MALFORMED', this.seed, 'RPCProvider', `Injected malformed JSON on ${method}`);
        throw new SyntaxError('Unexpected end of JSON input'); // Simulate fetch json parse error
      }
      // 10% Slow response (30s but successful)
      if (rand < 0.40) {
        faultRecorder.recordFault(txHash || null, this.profile, 'RPC_SLOW', this.seed, 'RPCProvider', `Injected slow response on ${method}`);
        await new Promise(resolve => setTimeout(resolve, 500)); // Sleep 0.5s then proceed normally
      }
    }
    return null; // Proceed to real provider
  }

  public async getLatestBlock(): Promise<number> {
    await this.injectFault('getLatestBlock');
    return this.realProvider.getLatestBlock();
  }

  public async getTransactionReceipt(txHash: string): Promise<any> {
    await this.injectFault('getTransactionReceipt', txHash);
    
    // Additional fault: Wrong schema (return empty receipt)
    if ((this.profile === FaultProfile.RPC_UNSTABLE || this.profile === FaultProfile.COMBINED_CHAOS) && this.rng.probability(0.05)) {
      faultRecorder.recordFault(txHash, this.profile, 'RPC_WRONG_SCHEMA', this.seed, 'RPCProvider', `Returned empty receipt for ${txHash}`);
      return { status: 'success', logs: [] }; 
    }

    return this.realProvider.getTransactionReceipt(txHash);
  }

  public async sendTransaction(signedTx: string): Promise<string> {
    await this.injectFault('sendTransaction');
    return this.realProvider.sendTransaction(signedTx);
  }
}
