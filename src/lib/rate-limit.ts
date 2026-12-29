// Fixed-window limiter keyed by client IP. Process-local: fine for one instance;
// use a shared store (Redis) when running replicas.
export class RateLimiter {
  private hits = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Returns 0 when allowed, otherwise milliseconds until the window resets. */
  check(key: string): number {
    if (this.limit <= 0) return 0;
    const t = this.now();
    const entry = this.hits.get(key);
    if (!entry || t - entry.start >= this.windowMs) {
      this.hits.set(key, { start: t, count: 1 });
      if (this.hits.size > 10_000) this.prune(t);
      return 0;
    }
    if (entry.count >= this.limit) return this.windowMs - (t - entry.start);
    entry.count += 1;
    return 0;
  }

  private prune(t: number) {
    for (const [k, v] of this.hits) if (t - v.start >= this.windowMs) this.hits.delete(k);
  }
}
