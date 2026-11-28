import type { HeadState } from "@avatarz/types";

interface Timing {
  toward: readonly [number, number];
  away: readonly [number, number];
}

const timing: Record<HeadState, Timing> = {
  idle: { toward: [1.8, 3.2], away: [0.7, 1.15] },
  active: { toward: [2.2, 3.4], away: [0.55, 0.95] },
  listening: { toward: [2.2, 3.4], away: [0.55, 0.95] },
  thinking: { toward: [0.9, 1.7], away: [1, 1.8] },
  speaking: { toward: [1.15, 2.3], away: [0.6, 1.1] },
};

export class PortraitGaze {
  readonly pose = { eyeX: 0, eyeY: 0, headX: 0, headY: 0 };
  private state?: HeadState;
  private lastTime = 0;
  private nextShift = 0;
  private lastSpeechEnd = -Infinity;
  private away = false;
  private targetX = 0;
  private targetY = 0;

  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  private duration([min, max]: readonly [number, number]): number {
    return min + (max - min) * this.random();
  }

  update(state: HeadState, seconds: number): void {
    const dt = Math.min(0.05, seconds - this.lastTime);
    this.lastTime = seconds;

    if (state !== this.state) {
      if (this.state === "speaking") this.lastSpeechEnd = seconds;
      this.state = state;

      if (state === "thinking") {
        this.lookAway(seconds, timing.thinking.away);
      } else if (state === "speaking" && seconds - this.lastSpeechEnd > 0.8) {
        this.lookAway(seconds, [0.6, 0.8]);
      } else {
        this.lookToward(state, seconds);
      }
    } else if (seconds >= this.nextShift) {
      if (this.away) this.lookToward(state, seconds);
      else this.lookAway(seconds, timing[state].away);
    }

    // 視線を先に動かし、顔は小さな動きで少し遅れて追従させる。
    const eyeSpeed = 1 - Math.exp(-23 * dt);
    const headSpeed = 1 - Math.exp(-6 * dt);
    this.pose.eyeX += (this.targetX - this.pose.eyeX) * eyeSpeed;
    this.pose.eyeY += (this.targetY - this.pose.eyeY) * eyeSpeed;
    this.pose.headX += (this.targetX * 0.58 - this.pose.headX) * headSpeed;
    this.pose.headY += (this.targetY * 0.52 - this.pose.headY) * headSpeed;
  }

  private lookToward(state: HeadState, seconds: number): void {
    this.away = false;
    this.targetX = 0;
    this.targetY = 0;
    this.nextShift = seconds + this.duration(timing[state].toward);
  }

  private lookAway(seconds: number, range: readonly [number, number]): void {
    const thinking = this.state === "thinking";
    if (!this.away) {
      this.targetX =
        (this.random() < 0.5 ? -1 : 1) * this.duration([0.63, 0.92]);
      const upwards = this.random() < (thinking ? 0.45 : 0.18);
      this.targetY =
        (upwards ? -1 : 1) *
        this.duration(thinking ? [0.35, 0.65] : [0.12, 0.4]);
    }
    this.away = true;
    this.nextShift = seconds + this.duration(range);
  }
}
