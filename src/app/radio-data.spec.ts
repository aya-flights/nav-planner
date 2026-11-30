import { describe, expect, it, vi } from 'vitest';
import {
  ISRAEL_AIP_ATC_FREQUENCIES,
  applyNotamTextUpdates,
  checkLiveNotamUpdates,
} from './radio-data';

describe('radio-data', () => {
  it('provides Israel AIP ATC frequencies with source AIP', () => {
    expect(ISRAEL_AIP_ATC_FREQUENCIES.length).toBeGreaterThan(10);
    expect(ISRAEL_AIP_ATC_FREQUENCIES.every((e) => e.source === 'AIP' && e.frequency === e.aipFrequency)).toBe(true);
    expect(ISRAEL_AIP_ATC_FREQUENCIES.some((e) => e.icao === 'LLHZ' && e.frequency === '125.600')).toBe(true);
    expect(ISRAEL_AIP_ATC_FREQUENCIES.some((e) => e.callsign === 'Pluto Control')).toBe(true);
    expect(ISRAEL_AIP_ATC_FREQUENCIES.some((e) => e.callsign === 'Hagav Control')).toBe(true);
  });

  it('marks frequencies updated by NOTAM text as NOTAM while preserving others as AIP', () => {
    const notam = 'A1234/26 LLHZ TWR FREQ 125.600 CHANGED TO 126.150 MHZ DUE TO MAINT';
    const updated = applyNotamTextUpdates(ISRAEL_AIP_ATC_FREQUENCIES, notam);
    const llhz = updated.find((e) => e.id === 'llhz-twr');
    const llha = updated.find((e) => e.id === 'llha-twr');

    expect(llhz?.frequency).toBe('126.150');
    expect(llhz?.source).toBe('NOTAM');
    expect(llhz?.notamNote).toContain('125.600');
    expect(llha?.source).toBe('AIP');
    expect(llha?.frequency).toBe('133.000');
  });

  it('handles live NOTAM fetch and falls back cleanly when unavailable', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => 'B0010/26 LLHA TWR FREQ 133.000 CHANGED TO 133.250 MHZ',
    } as Response);

    const okResult = await checkLiveNotamUpdates(ISRAEL_AIP_ATC_FREQUENCIES, mockFetch as unknown as typeof fetch, 'https://example.test/notams');
    expect(okResult.entries.find((e) => e.id === 'llha-twr')?.source).toBe('NOTAM');
    expect(okResult.entries.find((e) => e.id === 'llha-twr')?.frequency).toBe('133.250');

    const fallback = await checkLiveNotamUpdates(ISRAEL_AIP_ATC_FREQUENCIES);
    expect(fallback.entries.every((e) => e.source === 'AIP')).toBe(true);
    expect(fallback.statusMessage).toContain('AIP baseline loaded');
  });
});
