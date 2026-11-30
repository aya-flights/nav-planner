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
  { id: 'vor-bsa', icao: 'BSA', unit: 'Beer-Sheba VOR', callsign: 'Beer-Sheba VOR', service: 'VOR', frequency: '114.30', aipFrequency: '114.30', source: 'AIP' },
  { id: 'vor-bgn', icao: 'BGN', unit: 'Ben Gurion VOR', callsign: 'Ben Gurion VOR', service: 'VOR', frequency: '113.50', aipFrequency: '113.50', source: 'AIP' },
  { id: 'vor-lot', icao: 'LOT', unit: 'Bet-Meir DME', callsign: 'Bet-Meir VOR/DME', service: 'VOR', frequency: '112.00', aipFrequency: '112.00', source: 'AIP' },
  { id: 'hagav-north', icao: 'HAGAV_NORTH', unit: 'Hagav North', callsign: 'Hagav North', service: 'ATC', frequency: '128.35', aipFrequency: '128.35', source: 'AIP' },
  { id: 'hagav-south', icao: 'HAGAV_SOUTH', unit: 'Hagav South', callsign: 'Hagav South', service: 'ATC', frequency: '121.15', aipFrequency: '121.15', source: 'AIP' },
  { id: 'kkdem-sec', icao: 'KKDEM', unit: 'Kedem', callsign: 'KKDEM SEC', service: 'SEC', frequency: '118.35', aipFrequency: '118.35', source: 'AIP' },
  { id: 'kkdem-twr', icao: 'KKDEM', unit: 'Kedem', callsign: 'KKDEM TWR', service: 'TWR', frequency: '134.70', aipFrequency: '134.70', source: 'AIP' },
  { id: 'llar-twr', icao: 'LLAR', unit: 'Arad', callsign: 'LLAR TWR', service: 'TWR', frequency: '120.75', aipFrequency: '120.75', source: 'AIP' },
  { id: 'llbg-app', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG APP', service: 'APP', frequency: '120.50', aipFrequency: '120.50', source: 'AIP' },
  { id: 'llbg-app-2', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG APP SEC', service: 'APP', frequency: '131.10', aipFrequency: '131.10', source: 'AIP' },
  { id: 'llbg-atis-arr', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG ATIS Arr', service: 'ATIS', frequency: '132.50', aipFrequency: '132.50', source: 'AIP' },
  { id: 'llbg-atis-dep', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG ATIS Dep', service: 'ATIS', frequency: '132.80', aipFrequency: '132.80', source: 'AIP' },
  { id: 'llbg-cpt', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG CPT', service: 'CPT', frequency: '121.55', aipFrequency: '121.55', source: 'AIP' },
  { id: 'llbg-gnd-e', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG GND East', service: 'GND', frequency: '121.95', aipFrequency: '121.95', source: 'AIP' },
  { id: 'llbg-gnd-w', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG GND West', service: 'GND', frequency: '121.75', aipFrequency: '121.75', source: 'AIP' },
  { id: 'llbg-sec', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG SEC', service: 'SEC', frequency: '132.10', aipFrequency: '132.10', source: 'AIP' },
  { id: 'llbg-tma', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG TMA', service: 'TMA', frequency: '119.50', aipFrequency: '119.50', source: 'AIP' },
  { id: 'llbg-tma-2', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG TMA SEC', service: 'TMA', frequency: '133.60', aipFrequency: '133.60', source: 'AIP' },
  { id: 'llbg-twr', icao: 'LLBG', unit: 'Ben Gurion', callsign: 'LLBG TWR', service: 'TWR', frequency: '134.60', aipFrequency: '134.60', source: 'AIP' },
  { id: 'llbo-twr', icao: 'LLBO', unit: 'Habonim', callsign: 'LLBO TWR', service: 'TWR', frequency: '129.15', aipFrequency: '129.15', source: 'AIP' },
  { id: 'llbs-twr', icao: 'LLBS', unit: 'Teyman', callsign: 'LLBS TWR', service: 'TWR', frequency: '122.50', aipFrequency: '122.50', source: 'AIP' },
  { id: 'llek-sec', icao: 'LLEK', unit: 'Tel Nof', callsign: 'LLEK SEC', service: 'SEC', frequency: '134.30', aipFrequency: '134.30', source: 'AIP' },
  { id: 'llek-twr', icao: 'LLEK', unit: 'Tel Nof', callsign: 'LLEK TWR', service: 'TWR', frequency: '129.05', aipFrequency: '129.05', source: 'AIP' },
  { id: 'ller-atis', icao: 'LLER', unit: 'Ramon', callsign: 'LLER ATIS', service: 'ATIS', frequency: '132.55', aipFrequency: '132.55', source: 'AIP' },
  { id: 'ller-gnd', icao: 'LLER', unit: 'Ramon', callsign: 'LLER GND', service: 'GND', frequency: '121.70', aipFrequency: '121.70', source: 'AIP' },
  { id: 'ller-sec', icao: 'LLER', unit: 'Ramon', callsign: 'LLER SEC', service: 'SEC', frequency: '122.00', aipFrequency: '122.00', source: 'AIP' },
  { id: 'ller-twr', icao: 'LLER', unit: 'Ramon', callsign: 'LLER TWR', service: 'TWR', frequency: '119.00', aipFrequency: '119.00', source: 'AIP' },
  { id: 'llev-twr', icao: 'LLEV', unit: 'Ein Vered', callsign: 'LLEV TWR', service: 'TWR', frequency: '123.70', aipFrequency: '123.70', source: 'AIP' },
  { id: 'lley-twr', icao: 'LLEY', unit: 'Ein Yahav', callsign: 'LLEY TWR', service: 'TWR', frequency: '122.10', aipFrequency: '122.10', source: 'AIP' },
  { id: 'llfk-twr', icao: 'LLFK', unit: 'Pik', callsign: 'LLFK TWR', service: 'TWR', frequency: '122.55', aipFrequency: '122.55', source: 'AIP' },
  { id: 'llha-atis', icao: 'LLHA', unit: 'Haifa', callsign: 'LLHA ATIS', service: 'ATIS', frequency: '135.40', aipFrequency: '135.40', source: 'AIP' },
  { id: 'llha-cpt', icao: 'LLHA', unit: 'Haifa', callsign: 'LLHA CPT', service: 'CPT', frequency: '121.80', aipFrequency: '', source: 'NOTAM', notamNote: 'NOTAM A0897/26 (not published in AIP)' },
  { id: 'llha-sec', icao: 'LLHA', unit: 'Haifa', callsign: 'LLHA SEC', service: 'SEC', frequency: '127.80', aipFrequency: '127.80', source: 'AIP' },
  { id: 'llha-twr', icao: 'LLHA', unit: 'Haifa', callsign: 'LLHA TWR', service: 'TWR', frequency: '133.00', aipFrequency: '133.00', source: 'AIP' },
  { id: 'llhb-twr', icao: 'LLHB', unit: 'Hatzerim', callsign: 'LLHB TWR', service: 'TWR', frequency: '125.35', aipFrequency: '125.35', source: 'AIP' },
  { id: 'llhs-twr', icao: 'LLHS', unit: 'Hatzor', callsign: 'LLHS TWR', service: 'TWR', frequency: '133.20', aipFrequency: '133.20', source: 'AIP' },
  { id: 'llhz-cpt', icao: 'LLHZ', unit: 'Herzliya', callsign: 'LLHZ CPT', service: 'CPT', frequency: '118.55', aipFrequency: '121.70', source: 'NOTAM', notamNote: 'NOTAM C1858/26 (AIP: 121.70)' },
  { id: 'llhz-sec', icao: 'LLHZ', unit: 'Herzliya', callsign: 'LLHZ SEC', service: 'SEC', frequency: '129.40', aipFrequency: '129.40', source: 'AIP' },
  { id: 'llhz-twr', icao: 'LLHZ', unit: 'Herzliya', callsign: 'LLHZ TWR', service: 'TWR', frequency: '125.60', aipFrequency: '122.20', source: 'NOTAM', notamNote: 'NOTAM C1858/26 (AIP: 122.20)' },
  { id: 'llib-atis', icao: 'LLIB', unit: 'Rosh Pina', callsign: 'LLIB ATIS', service: 'ATIS', frequency: '132.45', aipFrequency: '132.45', source: 'AIP' },
  { id: 'llib-sec', icao: 'LLIB', unit: 'Rosh Pina', callsign: 'LLIB SEC', service: 'SEC', frequency: '119.65', aipFrequency: '119.65', source: 'AIP' },
  { id: 'llib-twr', icao: 'LLIB', unit: 'Rosh Pina', callsign: 'LLIB TWR', service: 'TWR', frequency: '118.45', aipFrequency: '118.45', source: 'AIP' },
  { id: 'llks-twr', icao: 'LLKS', unit: 'Kiryat Shmona', callsign: 'LLKS TWR', service: 'TWR', frequency: '126.90', aipFrequency: '126.90', source: 'AIP' },
  { id: 'llmg-sec', icao: 'LLMG', unit: 'Megiddo', callsign: 'LLMG SEC', service: 'SEC', frequency: '128.20', aipFrequency: '128.20', source: 'AIP' },
  { id: 'llmg-twr', icao: 'LLMG', unit: 'Megiddo', callsign: 'LLMG TWR', service: 'TWR', frequency: '124.40', aipFrequency: '124.40', source: 'AIP' },
  { id: 'llmz-twr', icao: 'LLMZ', unit: 'Masada', callsign: 'LLMZ TWR', service: 'TWR', frequency: '122.55', aipFrequency: '122.55', source: 'AIP' },
  { id: 'llnv-sec', icao: 'LLNV', unit: 'Nevatim', callsign: 'LLNV SEC', service: 'SEC', frequency: '127.80', aipFrequency: '127.80', source: 'AIP' },
  { id: 'llnv-twr', icao: 'LLNV', unit: 'Nevatim', callsign: 'LLNV TWR', service: 'TWR', frequency: '129.30', aipFrequency: '129.30', source: 'AIP' },
  { id: 'llov-twr', icao: 'LLOV', unit: 'Ovda', callsign: 'LLOV TWR', service: 'TWR', frequency: '129.90', aipFrequency: '129.90', source: 'AIP' },
  { id: 'llpl-atis', icao: 'LLPL', unit: 'Palmachim', callsign: 'LLPL ATIS', service: 'ATIS', frequency: '126.10', aipFrequency: '126.10', source: 'AIP' },
  { id: 'llpl-sec', icao: 'LLPL', unit: 'Palmachim', callsign: 'LLPL SEC', service: 'SEC', frequency: '118.25', aipFrequency: '118.25', source: 'AIP' },
  { id: 'llpl-twr', icao: 'LLPL', unit: 'Palmachim', callsign: 'LLPL TWR', service: 'TWR', frequency: '135.55', aipFrequency: '135.55', source: 'AIP' },
  { id: 'llrd-sec', icao: 'LLRD', unit: 'Ramat David', callsign: 'LLRD SEC', service: 'SEC', frequency: '119.80', aipFrequency: '119.80', source: 'AIP' },
  { id: 'llrd-twr', icao: 'LLRD', unit: 'Ramat David', callsign: 'LLRD TWR', service: 'TWR', frequency: '130.50', aipFrequency: '130.50', source: 'AIP' },
  { id: 'llrm-twr', icao: 'LLRM', unit: 'Ramon IAF', callsign: 'LLRM TWR', service: 'TWR', frequency: '124.60', aipFrequency: '124.60', source: 'AIP' },
  { id: 'llrs-sec', icao: 'LLRS', unit: 'Rishon LeZion', callsign: 'LLRS SEC', service: 'SEC', frequency: '120.00', aipFrequency: '120.00', source: 'AIP' },
  { id: 'llrs-twr', icao: 'LLRS', unit: 'Rishon LeZion', callsign: 'LLRS TWR', service: 'TWR', frequency: '126.90', aipFrequency: '126.90', source: 'AIP' },
  { id: 'vor-mzd', icao: 'MZD', unit: 'Metzada VOR', callsign: 'Metzada VOR', service: 'VOR', frequency: '115.00', aipFrequency: '115.00', source: 'AIP' },
  { id: 'vor-nat', icao: 'NAT', unit: 'Natania VOR', callsign: 'Natania VOR', service: 'VOR', frequency: '112.40', aipFrequency: '112.40', source: 'AIP' },
  { id: 'negev', icao: 'NEGEV', unit: 'Negev', callsign: 'Negev', service: 'ATC', frequency: '132.40', aipFrequency: '132.40', source: 'AIP' },
  { id: 'pluto-east', icao: 'PLUTO_EAST', unit: 'Pluto East', callsign: 'Pluto East', service: 'ATC', frequency: '123.85', aipFrequency: '123.85', source: 'AIP' },
  { id: 'pluto-west', icao: 'PLUTO_WEST', unit: 'Pluto West', callsign: 'Pluto West', service: 'ATC', frequency: '118.40', aipFrequency: '118.40', source: 'AIP' },
  { id: 'vor-ram', icao: 'RAM', unit: 'Ramon VOR', callsign: 'Ramon VOR', service: 'VOR', frequency: '113.85', aipFrequency: '113.85', source: 'AIP' },
  { id: 'vor-rop', icao: 'ROP', unit: 'Rosh Pina VOR', callsign: 'Rosh Pina VOR', service: 'VOR', frequency: '115.30', aipFrequency: '115.30', source: 'AIP' },
  { id: 'vor-zfr', icao: 'ZFR', unit: 'Zofar VOR', callsign: 'Zofar VOR', service: 'VOR', frequency: '115.60', aipFrequency: '115.60', source: 'AIP' },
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
