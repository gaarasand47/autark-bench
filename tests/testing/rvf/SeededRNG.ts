export class SeededRNG {
  private m_w: number;
  private m_z: number;

  constructor(seed: number) {
    this.m_w = (123456789 + seed) & 0xffffffff;
    this.m_z = (987654321 - seed) & 0xffffffff;
  }

  // Returns a number between 0 and 1
  public random(): number {
    this.m_z = (36969 * (this.m_z & 65535) + (this.m_z >> 16)) & 0xffffffff;
    this.m_w = (18000 * (this.m_w & 65535) + (this.m_w >> 16)) & 0xffffffff;
    let result = ((this.m_z << 16) + this.m_w) & 0xffffffff;
    result /= 4294967296;
    return result + 0.5;
  }

  public randomInt(min: number, max: number): number {
    return Math.floor(this.random() * (max - min + 1)) + min;
  }

  public randomChoice<T>(array: T[]): T {
    return array[this.randomInt(0, array.length - 1)];
  }

  public probability(percent: number): boolean {
    return this.random() < percent;
  }
}
