import { describe, expect, it, vi } from 'vitest';
import {
  ISRAEL_AIP_ATC_FREQUENCIES,
  applyNotamTextUpdates,
  checkLiveNotamUpdates,
} from './radio-data';

describe('radio-data', () => {
  it('provides Israel AIP and NOTAM ATC frequencies including Pluto and Hagav', () => {
    expect(ISRAEL_AIP_ATC_FREQUENCIES.length).toBeGreaterThan(50);
    expect(ISRAEL_AIP_ATC_FREQUENCIES.some((e) => e.source === 'AIP')).toBe(true);
    expect(ISRAEL_AIP_ATC_FREQUENCIES.some((e) => e.icao === 'LLHZ' && e.frequency === '125.60' && e.source === 'NOTAM')).toBe(true);
    expect(ISRAEL_AIP_ATC_FREQUENCIES.some((e) => e.callsign === 'Pluto East')).toBe(true);
    expect(ISRAEL_AIP_ATC_FREQUENCIES.some((e) => e.callsign === 'Hagav South')).toBe(true);
  });

  it('marks frequencies updated by NOTAM text as NOTAM while preserving others as AIP', () => {
    const notam = 'A1234/26 LLHA TWR FREQ 133.00 CHANGED TO 133.250 MHZ DUE TO MAINT';
    const updated = applyNotamTextUpdates(ISRAEL_AIP_ATC_FREQUENCIES, notam);
    const llha = updated.find((e) => e.id === 'llha-twr');
    const llar = updated.find((e) => e.id === 'llar-twr');

    expect(llha?.frequency).toBe('133.250');
    expect(llha?.source).toBe('NOTAM');
    expect(llha?.notamNote).toContain('133.00');
    expect(llar?.source).toBe('AIP');
    expect(llar?.frequency).toBe('120.75');
  });

  it('handles live NOTAM fetch and falls back cleanly when unavailable', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => 'B0010/26 LLHA TWR FREQ 133.00 CHANGED TO 133.250 MHZ',
    } as Response);

    const okResult = await checkLiveNotamUpdates(ISRAEL_AIP_ATC_FREQUENCIES, mockFetch as unknown as typeof fetch, 'https://example.test/notams');
    expect(okResult.entries.find((e) => e.id === 'llha-twr')?.source).toBe('NOTAM');
    expect(okResult.entries.find((e) => e.id === 'llha-twr')?.frequency).toBe('133.250');

    const fallback = await checkLiveNotamUpdates(ISRAEL_AIP_ATC_FREQUENCIES);
    expect(fallback.entries.length).toBe(ISRAEL_AIP_ATC_FREQUENCIES.length);
    expect(fallback.statusMessage).toContain('AIP baseline loaded');
  });
});
