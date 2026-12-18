export class UpstreamRestriction extends Error {
  constructor(readonly status: 401 | 403 | 429, readonly retryAfter: string | null) {
    super(`Speech service returned HTTP ${status}`);
  }

  resumeAt(now: number): number | null {
    if (this.status !== 429) return null;
    const value = this.retryAfter?.trim() ?? "";
    const seconds = /^\d+$/u.test(value) ? Number(value) : Math.ceil(Date.parse(value) / 1000) - now;
    return now + (Number.isSafeInteger(now + seconds) ? Math.max(seconds, 1) : 60);
  }
}
