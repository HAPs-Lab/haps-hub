/** Countries and time zones: which zone a place is in, and whether that fits its country. */
import { COUNTRIES, type Country } from './countries';

export type ZoneLookup = (latitude: number, longitude: number) => string;

/** The lookup table (30 KB) is loaded only by the form and the import. */
export async function loadZoneLookup(): Promise<ZoneLookup> {
  return (await import('@photostructure/tz-lookup')).default;
}

const BY_NAME = new Map(COUNTRIES.flatMap((c) => [c.name, c.iso2, c.iso3].map((key) => [key.toLowerCase(), c])));

/** By English name or either ISO code. */
export function findCountry(text: string): Country | undefined {
  return BY_NAME.get(text.trim().toLowerCase());
}

export interface ZoneGuess {
  zone: string;
  /** The zone the map gave, when it belongs to a neighbouring country and was not used. */
  instead?: string;
}

/**
 * The time zone of a place. Near borders and at sea the lookup can give the neighbour's
 * zone; then the closest zone of the site's own country is used, and the guess says so.
 */
export function guessZone(lookup: ZoneLookup, latitude: number, longitude: number, country?: Country): ZoneGuess {
  const found = lookup(latitude, longitude);
  if (!country?.zones.length || country.zones.includes(found)) return { zone: found };
  // Rings around the place, wider each time (in degrees).
  for (const distance of [0.1, 0.25, 0.5, 1, 2, 4, 8, 16]) {
    for (let step = 0; step < 16; step++) {
      const angle = (step * Math.PI) / 8;
      const lat = latitude + distance * Math.sin(angle);
      if (Math.abs(lat) > 90) continue;
      const stretch = Math.max(0.1, Math.cos((latitude * Math.PI) / 180));
      const lon = ((longitude + (distance * Math.cos(angle)) / stretch + 540) % 360) - 180;
      const near = lookup(lat, lon);
      if (country.zones.includes(near)) return { zone: near, instead: found };
    }
  }
  return { zone: country.zones[0]!, instead: found };
}

/** Zones to pick from: the country's own first. */
export function zoneOptions(country?: Country): { own: string[]; others: string[] } {
  const own = country?.zones ?? [];
  const others = [...new Set(COUNTRIES.flatMap((c) => c.zones))].filter((z) => !own.includes(z)).sort();
  return { own, others };
}

/** The time at a site now: "14:32". Null if this browser does not know the zone. */
export function localTime(zone: string, now = new Date()): string | null {
  try {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(now);
  } catch {
    return null;
  }
}
