export interface AtcFrequencyEntry {
  id: string;
  icao: string;
  unit: string;
  callsign: string;
  service: string;
  frequency: string;
  aipFrequency: string;
  source: 'AIP' | 'NOTAM';
  notamNote?: string;
}

/**
 * Israel CAAI AIP ATS communication frequencies baseline (GEN 3.4 / ENR / AD).
 */
export const ISRAEL_AIP_ATC_FREQUENCIES: AtcFrequencyEntry[] = [
  { id: 'llll-acc-1', icao: 'LLLL', unit: 'Tel Aviv Control', callsign: 'Tel Aviv Control', service: 'ACC Primary', frequency: '121.400', aipFrequency: '121.400', source: 'AIP' },
  { id: 'llll-acc-2', icao: 'LLLL', unit: 'Tel Aviv Control', callsign: 'Tel Aviv Control', service: 'ACC Secondary', frequency: '132.050', aipFrequency: '132.050', source: 'AIP' },
  { id: 'llll-south', icao: 'LLLL', unit: 'Tel Aviv Control', callsign: 'Tel Aviv South', service: 'ACC South', frequency: '120.900', aipFrequency: '120.900', source: 'AIP' },
  { id: 'llll-id-1', icao: 'LLLL', unit: 'Tel Aviv Control', callsign: 'Tel Aviv ID', service: 'ACC Identification', frequency: '124.300', aipFrequency: '124.300', source: 'AIP' },
  { id: 'llll-info', icao: 'LLLL', unit: 'Tel Aviv Info', callsign: 'Tel Aviv Info', service: 'FIS', frequency: '123.050', aipFrequency: '123.050', source: 'AIP' },
  { id: 'pluto-1', icao: 'LLLL', unit: 'Pluto Control', callsign: 'Pluto Control', service: 'North Radar', frequency: '127.100', aipFrequency: '127.100', source: 'AIP' },
  { id: 'pluto-2', icao: 'LLLL', unit: 'Pluto Control', callsign: 'Pluto Control', service: 'North Sec', frequency: '135.625', aipFrequency: '135.625', source: 'AIP' },
  { id: 'hagav-1', icao: 'LLLL', unit: 'Hagav Control', callsign: 'Hagav Control', service: 'South Radar', frequency: '122.400', aipFrequency: '122.400', source: 'AIP' },
  { id: 'llbg-tma', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'Ben Gurion Approach', service: 'TMA / APP', frequency: '119.500', aipFrequency: '119.500', source: 'AIP' },
  { id: 'llbg-app-2', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'Ben Gurion Approach', service: 'APP Secondary', frequency: '120.500', aipFrequency: '120.500', source: 'AIP' },
  { id: 'llbg-twr', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'Ben Gurion Tower', service: 'TWR', frequency: '118.400', aipFrequency: '118.400', source: 'AIP' },
  { id: 'llbg-gnd', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'Ben Gurion Ground', service: 'GND', frequency: '121.700', aipFrequency: '121.700', source: 'AIP' },
  { id: 'llbg-atis', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'Ben Gurion ATIS', service: 'ATIS', frequency: '133.050', aipFrequency: '133.050', source: 'AIP' },
  { id: 'llhz-twr', icao: 'LLHZ', unit: 'Herzliya', callsign: 'Herzliya Tower', service: 'TWR', frequency: '125.600', aipFrequency: '125.600', source: 'AIP' },
  { id: 'llha-twr', icao: 'LLHA', unit: 'Haifa', callsign: 'Haifa Tower', service: 'TWR', frequency: '133.000', aipFrequency: '133.000', source: 'AIP' },
  { id: 'llha-twr-2', icao: 'LLHA', unit: 'Haifa', callsign: 'Haifa Tower', service: 'TWR Secondary', frequency: '127.800', aipFrequency: '127.800', source: 'AIP' },
  { id: 'llha-cpt', icao: 'LLHA', unit: 'Haifa', callsign: 'Haifa Clearance', service: 'CPT', frequency: '121.800', aipFrequency: '121.800', source: 'AIP' },
  { id: 'llha-atis', icao: 'LLHA', unit: 'Haifa', callsign: 'Haifa Information', service: 'ATIS', frequency: '135.400', aipFrequency: '135.400', source: 'AIP' },
  { id: 'llib-twr', icao: 'LLIB', unit: 'Rosh Pina', callsign: 'Rosh Pina Tower', service: 'TWR', frequency: '118.450', aipFrequency: '118.450', source: 'AIP' },
  { id: 'llmg-trf', icao: 'LLMG', unit: 'Megiddo', callsign: 'Megiddo Traffic', service: 'AFIS', frequency: '122.100', aipFrequency: '122.100', source: 'AIP' },
  { id: 'llbs-trf', icao: 'LLBS', unit: 'Beersheba', callsign: 'Beersheba Traffic', service: 'AFIS', frequency: '122.300', aipFrequency: '122.300', source: 'AIP' },
  { id: 'lley-trf', icao: 'LLEY', unit: 'Ein Yahav', callsign: 'Ein Yahav Traffic', service: 'AFIS', frequency: '122.500', aipFrequency: '122.500', source: 'AIP' },
  { id: 'ller-app', icao: 'LLER', unit: 'Ramon', callsign: 'Eilat Control', service: 'APP / TWR', frequency: '119.000', aipFrequency: '119.000', source: 'AIP' },
  { id: 'ller-twr-2', icao: 'LLER', unit: 'Ramon', callsign: 'Eilat Control', service: 'TWR Secondary', frequency: '122.000', aipFrequency: '122.000', source: 'AIP' },
  { id: 'ller-gnd', icao: 'LLER', unit: 'Ramon', callsign: 'Eilat Ground', service: 'GND', frequency: '121.700', aipFrequency: '121.700', source: 'AIP' },
  { id: 'ller-atis', icao: 'LLER', unit: 'Ramon', callsign: 'Eilat Information', service: 'ATIS', frequency: '132.550', aipFrequency: '132.550', source: 'AIP' },
  { id: 'emg-1215', icao: 'LLLL', unit: 'Emergency', callsign: 'International Distress', service: 'EMG', frequency: '121.500', aipFrequency: '121.500', source: 'AIP' },
];

/**
 * Parses raw ICAO NOTAM text for VHF frequency updates (118.000–136.975 MHz)
 * and marks matching AIP entries as updated by NOTAM.
 */
export function applyNotamTextUpdates(
  baseEntries: readonly AtcFrequencyEntry[],
  notamText: string,
): AtcFrequencyEntry[] {
  const entries: AtcFrequencyEntry[] = baseEntries.map((e) => ({
    ...e,
    frequency: e.aipFrequency,
    source: 'AIP',
    notamNote: undefined,
  }));

  const trimmed = notamText.trim();
  if (!trimmed) return entries;

  const blocks = trimmed
    .split(/\n\s*\n|(?=\b[A-Z]\d{4}\/\d{2}\b)/g)
    .map((b) => b.trim())
    .filter(Boolean);

  for (const block of blocks) {
    const upper = block.toUpperCase();
    // Look for frequency change patterns like "FREQ ... 125.600 ... CHANGED TO 126.100" or "TWR FREQ 126.100"
    const freqMatches = Array.from(upper.matchAll(/\b(1[1-3]\d\.\d{1,3})\b/g)).map((m) =>
      Number(m[1]).toFixed(3),
    );
    if (!freqMatches.length) continue;

    const newFreq = freqMatches[freqMatches.length - 1];
    const oldFreq = freqMatches.length >= 2 ? freqMatches[0] : null;

    for (const entry of entries) {
      const matchesIcao = upper.includes(entry.icao);
      const matchesUnit = upper.includes(entry.unit.toUpperCase()) || upper.includes(entry.callsign.toUpperCase());
      const matchesService =
        upper.includes(entry.service.split(' ')[0].toUpperCase()) ||
        (oldFreq !== null && oldFreq === entry.aipFrequency);

      if ((matchesIcao || matchesUnit) && matchesService && newFreq !== entry.aipFrequency) {
        entry.frequency = newFreq;
        entry.source = 'NOTAM';
        entry.notamNote = `NOTAM override (AIP: ${entry.aipFrequency})`;
      }
    }
  }

  return entries;
}

export interface NotamCheckResult {
  entries: AtcFrequencyEntry[];
  statusMessage: string;
  checkedAt: string;
}

/**
 * Checks a live NOTAM feed if available and falls back cleanly to the AIP baseline
 * when offline or blocked by CORS (Israel CAAI/IAA do not expose an open CORS JSON NOTAM API).
 */
export async function checkLiveNotamUpdates(
  baseEntries: readonly AtcFrequencyEntry[] = ISRAEL_AIP_ATC_FREQUENCIES,
  fetchFn: typeof fetch | undefined = typeof fetch !== 'undefined' ? fetch : undefined,
  feedUrl?: string,
): Promise<NotamCheckResult> {
  const checkedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  if (feedUrl && fetchFn) {
    try {
      const res = await fetchFn(feedUrl, { signal: AbortSignal.timeout?.(4000) });
      if (res.ok) {
        const text = await res.text();
        const updated = applyNotamTextUpdates(baseEntries, text);
        const changedCount = updated.filter((e) => e.source === 'NOTAM').length;
        return {
          entries: updated,
          statusMessage:
            changedCount > 0
              ? `NOTAM check (${checkedAt}): ${changedCount} frequency update${changedCount === 1 ? '' : 's'} applied`
              : `NOTAM check (${checkedAt}): All frequencies match AIP`,
          checkedAt,
        };
      }
    } catch {
      // Fall through to AIP baseline message below
    }
  }

  return {
    entries: baseEntries.map((e) => ({ ...e })),
    statusMessage: `AIP baseline loaded (${checkedAt}) · No public LLLL NOTAM JSON feed available; paste NOTAM text to check updates`,
    checkedAt,
  };
}
