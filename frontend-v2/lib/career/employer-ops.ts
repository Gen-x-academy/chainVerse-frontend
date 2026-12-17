// Employer dashboard, SLOs and load-test helpers (CAREER-117..119).

/** CAREER-117: summary cards for the employer hiring dashboard. */
export interface Posting { id: string; open: boolean; applicants: number; hires: number }

export function employerDashboard(postings: Posting[]) {
  const sum = (f: (p: Posting) => number) => postings.reduce((n, p) => n + f(p), 0);
  return [
    { label: "Open roles", value: postings.filter((p) => p.open).length },
    { label: "Applicants", value: sum((p) => p.applicants) },
    { label: "Hires", value: sum((p) => p.hires) },
  ];
}

/** CAREER-118: service-level objectives for career flows. */
export const CAREER_SLOS = {
  applicationSubmitP95Ms: 800,
  dashboardLoadP95Ms: 1500,
  availabilityPercent: 99.5,
} as const;

export function p95(samplesMs: number[]): number {
  if (samplesMs.length === 0) return 0;
  const sorted = [...samplesMs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
}

export function meetsSlo(samplesMs: number[], targetMs: number): boolean {
  return p95(samplesMs) <= targetMs;
}

/** CAREER-119: run tasks with a concurrency limit and collect latencies. */
export async function runConcurrent(tasks: Array<() => Promise<unknown>>, limit: number): Promise<number[]> {
  const latencies: number[] = [];
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const task = tasks[next++];
      const start = performance.now();
      await task();
      latencies.push(performance.now() - start);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, limit) }, worker));
  return latencies;
}
