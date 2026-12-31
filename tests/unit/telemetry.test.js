import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('client telemetry module', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        telemetryEnabled: true,
        announcement: { enabled: true, text: 'Hallo', tone: 'info' },
        overrides: [{ puzzleDate: '2026-12-28', gameId: 'river', level: 0, status: 'disabled', reason: 'Wartung' }],
      }),
    });
  });

  it('generates and persists a stable anonymous visitorId', async () => {
    const telemetry = await import('../../src/shell/telemetry.js');
    const id1 = telemetry.getVisitorId();
    const id2 = telemetry.getVisitorId();
    expect(id1).toMatch(/^[a-zA-Z0-9_-]{8,64}$/);
    expect(id2).toBe(id1);
    expect(localStorage.getItem('giemsa:anon_id')).toBe(id1);
  });

  it('loads site config, exposes announcement and overrides, and respects telemetryEnabled=false', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        telemetryEnabled: false,
        announcement: { enabled: true, text: 'Wartung', tone: 'warning' },
        overrides: [{ puzzleDate: '2026-12-28', gameId: 'river', level: 0, status: 'disabled', reason: 'Pause' }],
      }),
    });
    const telemetry = await import('../../src/shell/telemetry.js');
    await telemetry.loadSiteConfig();

    expect(telemetry.getAnnouncement()).toEqual({ enabled: true, text: 'Wartung', tone: 'warning' });
    expect(telemetry.getPuzzleOverride('2026-12-28', 'river', 0)?.status).toBe('disabled');
    expect(telemetry.getPuzzleOverride('2026-12-28', 'river', 1)).toBeNull();

    globalThis.fetch.mockClear();
    telemetry.trackStart('river', '2026-12-28', 0);
    telemetry.trackHint('river', '2026-12-28', 0, 'Regel');
    telemetry.reportClientError({ message: 'Boom' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('deduplicates visit, start, and solve events while sending hint, reset, and progress payloads', async () => {
    const telemetry = await import('../../src/shell/telemetry.js');
    telemetry.trackVisit('2026-12-28');
    telemetry.trackVisit('2026-12-28');
    telemetry.trackStart('tents', '2026-12-28', 0);
    telemetry.trackStart('tents', '2026-12-28', 0);
    telemetry.trackHint('tents', '2026-12-28', 0, 'Abstand');
    telemetry.trackProgress('tents', '2026-12-28', 0, { movesCount: 0, filledCount: 0, durationSec: 2 }); // skipped (<5s, 0 moves)
    telemetry.trackProgress('tents', '2026-12-28', 0, { movesCount: 4, filledCount: 3, durationSec: 20, hintsUsed: 1 });
    telemetry.trackProgress('tents', '2026-12-28', 0, { movesCount: 4, filledCount: 3, durationSec: 20, hintsUsed: 1 }); // duplicate fingerprint
    telemetry.trackReset('tents', '2026-12-28', 0, { movesCount: 4, filledCount: 3, durationSec: 25 });
    telemetry.trackSolve('tents', '2026-12-28', 0, 95, 1, { movesCount: 12, undoCount: 2 });
    telemetry.trackSolve('tents', '2026-12-28', 0, 95, 1);

    const payloads = globalThis.fetch.mock.calls.map(([, opts]) => JSON.parse(opts.body));
    const types = payloads.map(p => p.type);
    expect(types).toEqual(['visit', 'start', 'hint', 'progress', 'reset', 'solve']);
    expect(payloads[2]).toMatchObject({ type: 'hint', gameId: 'tents', hintRule: 'Abstand' });
    expect(payloads[5]).toMatchObject({ type: 'solve', durationSec: 95, hintsUsed: 1, movesCount: 12, undoCount: 2 });
  });

  it('persists sent start keys so reloading the module does not re-emit start for the same puzzle', async () => {
    const telemetry1 = await import('../../src/shell/telemetry.js');
    telemetry1.trackStart('river', '2026-12-28', 2);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);

    vi.resetModules();
    globalThis.fetch.mockClear();
    const telemetry2 = await import('../../src/shell/telemetry.js');
    telemetry2.trackStart('river', '2026-12-28', 2);
    expect(globalThis.fetch).not.toHaveBeenCalled();

    telemetry2.trackStart('river', '2026-12-28', 1);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });
});
