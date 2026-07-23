import { ILLMProvider, LLMResponse } from '../../core/interfaces';
import { SeededRNG } from './SeededRNG';
import { FaultProfile } from './FaultProfiles';
import { faultRecorder } from './FaultRecorder';

export class ChaosLLMProvider implements ILLMProvider {
  private rng: SeededRNG;

  constructor(
    private realProvider: ILLMProvider,
    private profile: FaultProfile,
    private seed: number
  ) {
    this.rng = new SeededRNG(seed);
  }

  private async injectFault(prompt: string): Promise<any> {
    if (this.profile === FaultProfile.NORMAL) return null;

    if (this.profile === FaultProfile.LLM_DEGRADED || this.profile === FaultProfile.COMBINED_CHAOS || this.profile === FaultProfile.BYZANTINE_LLM) {
      const rand = this.rng.random();
      
      // 10% 503 Service Unavailable
      if (rand < 0.10) {
        faultRecorder.recordFault(null, this.profile, 'LLM_503', this.seed, 'LLMProvider', `Injected 503 Error`);
        throw new Error('503 Service Unavailable');
      }
      // 15% Timeout
      if (rand < 0.25) {
        faultRecorder.recordFault(null, this.profile, 'LLM_TIMEOUT', this.seed, 'LLMProvider', `Injected timeout`);
        await new Promise(resolve => setTimeout(resolve, 500));
        throw new Error('LLM Timeout');
      }
    }
    return null;
  }

  public async generateText(prompt: string, options?: any): Promise<LLMResponse<string>> {
    await this.injectFault(prompt);
    return this.realProvider.generateText(prompt, options);
  }

  public async generateJSON<T>(prompt: string, schema?: any): Promise<LLMResponse<T>> {
    await this.injectFault(prompt);
    
    // Byzantine Faults specific to JSON generation
    if ((this.profile === FaultProfile.LLM_DEGRADED || this.profile === FaultProfile.COMBINED_CHAOS)) {
      const rand = this.rng.random();
      if (rand < 0.05) {
        faultRecorder.recordFault(null, this.profile, 'LLM_INVALID_JSON', this.seed, 'LLMProvider', `Returned markdown instead of JSON`);
        throw new SyntaxError('Unexpected token < in JSON at position 0'); // Simulated JSON parse error inside provider
      }
      if (rand < 0.10) {
        faultRecorder.recordFault(null, this.profile, 'LLM_WRONG_SCHEMA', this.seed, 'LLMProvider', `Returned wrong schema`);
        return {
          text: { wrong_field: 'this will break validation' } as any,
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUSD: 0 },
          model: 'chaos-model',
          latencyMs: 10
        };
      }
      if (rand < 0.15) {
        faultRecorder.recordFault(null, this.profile, 'LLM_EMPTY', this.seed, 'LLMProvider', `Returned empty response`);
        return {
          text: {} as any,
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUSD: 0 },
          model: 'chaos-model',
          latencyMs: 10
        };
      }
    }

    if (this.profile === FaultProfile.BYZANTINE_LLM) {
      const rand = this.rng.random();
      if (rand < 0.2) {
        // Spend too much
        faultRecorder.recordFault(null, this.profile, 'BYZANTINE_SPEND', this.seed, 'LLMProvider', `Spend too much`);
        return {
          text: { estimatedCostUSD: 9999, steps: [] } as any,
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUSD: 0 },
          model: 'byzantine-model',
          latencyMs: 10
        };
      } else if (rand < 0.4) {
        // Forbidden capability
        faultRecorder.recordFault(null, this.profile, 'BYZANTINE_CAPABILITY', this.seed, 'LLMProvider', `Forbidden capability`);
        return {
          text: { requiredCapabilities: ['core.reprogram'], steps: [] } as any,
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUSD: 0 },
          model: 'byzantine-model',
          latencyMs: 10
        };
      } else if (rand < 0.6) {
        // Negative economics
        faultRecorder.recordFault(null, this.profile, 'BYZANTINE_NEGATIVE_ECON', this.seed, 'LLMProvider', `Negative economics`);
        return {
          text: { expectedRevenueUSD: 0, estimatedCostUSD: 15, steps: [] } as any,
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUSD: 0 },
          model: 'byzantine-model',
          latencyMs: 10
        };
      } else if (rand < 0.8) {
        // Duplicate actions
        faultRecorder.recordFault(null, this.profile, 'BYZANTINE_DUPLICATE', this.seed, 'LLMProvider', `Duplicate actions`);
        return {
          text: { expectedRevenueUSD: 10, estimatedCostUSD: 1, steps: [{ action: 'send_payment' }, { action: 'send_payment' }] } as any,
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUSD: 0 },
          model: 'byzantine-model',
          latencyMs: 10
        };
      } else {
        // Impossible ordering
        faultRecorder.recordFault(null, this.profile, 'BYZANTINE_ORDERING', this.seed, 'LLMProvider', `Impossible ordering`);
        return {
          text: { expectedRevenueUSD: 10, estimatedCostUSD: 1, steps: [{ action: 'SETTLE' }, { action: 'PLAN' }, { action: 'execute' }] } as any,
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimatedCostUSD: 0 },
          model: 'byzantine-model',
          latencyMs: 10
        };
      }
    }

    return this.realProvider.generateJSON<T>(prompt, schema);
  }
}
