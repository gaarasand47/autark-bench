import { IClock } from '../../core/interfaces';
import { SeededRNG } from './SeededRNG';
import { FaultProfile } from './FaultProfiles';
import { faultRecorder } from './FaultRecorder';

export class ChaosClock implements IClock {
  private rng: SeededRNG;
  private timeOffset: number = 0;

  constructor(
    private realClock: IClock,
    private profile: FaultProfile,
    private seed: number
  ) {
    this.rng = new SeededRNG(seed);
  }

  private injectFault() {
    if (this.profile === FaultProfile.TIME_WARP || this.profile === FaultProfile.COMBINED_CHAOS) {
      if (this.rng.probability(0.05)) {
        // Jump forward 2 minutes
        this.timeOffset += 120000;
        faultRecorder.recordFault(null, this.profile, 'CLOCK_JUMP_FORWARD', this.seed, 'Clock', 'Clock jumped forward 2 minutes');
      } else if (this.rng.probability(0.05)) {
        // Jump backward 1 minute (could break leases)
        this.timeOffset -= 60000;
        faultRecorder.recordFault(null, this.profile, 'CLOCK_JUMP_BACKWARD', this.seed, 'Clock', 'Clock jumped backward 1 minute');
      }
    }
  }

  public now(): number {
    this.injectFault();
    return this.realClock.now() + this.timeOffset;
  }

  public setTimeout(callback: () => void, ms: number): any {
    return this.realClock.setTimeout(callback, ms);
  }

  public clearTimeout(timeoutId: any): void {
    return this.realClock.clearTimeout(timeoutId);
  }

  public setInterval(callback: () => void, ms: number): any {
    return this.realClock.setInterval(callback, ms);
  }

  public clearInterval(intervalId: any): void {
    return this.realClock.clearInterval(intervalId);
  }
}
