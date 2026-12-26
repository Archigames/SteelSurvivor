export class RunStats {
  time = 0;
  kills = 0;
  xp = 0;

  reset(): void {
    this.time = this.kills = this.xp = 0;
  }
}

export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
