export interface FrameReport {
  averageFps: number;
  onePercentLowFps: number;
  worstFrameMs: number;
  averageWorkMs: number;
  frames: number;
}

/** Records frame gaps and the CPU time spent inside each frame. */
export class FrameRecorder {
  private gaps: number[] = [];
  private work = 0;

  start(): void {
    this.gaps = [];
    this.work = 0;
  }

  push(gapMs: number, workMs: number): void {
    this.gaps.push(gapMs);
    this.work += workMs;
  }

  report(): FrameReport {
    const sorted = [...this.gaps].sort((a, b) => b - a);
    const n = Math.max(1, sorted.length);
    const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
    const worst = sorted.slice(0, Math.max(1, Math.ceil(n / 100)));
    return {
      averageFps: 1000 / (mean(sorted) || 1),
      onePercentLowFps: 1000 / (mean(worst) || 1),
      worstFrameMs: sorted[0] ?? 0,
      averageWorkMs: this.work / n,
      frames: sorted.length,
    };
  }
}
