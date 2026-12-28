import type { MeasurementSite } from './schemas.js';
import { measurementSiteSchema } from './schemas.js';

/** Every site, in the order they are shown: torso top to bottom, then limbs left/right. */
export const MEASUREMENT_SITES: readonly MeasurementSite[] = measurementSiteSchema.options;

export interface MeasurementRow {
  logged_on: string;
  site: MeasurementSite;
  value_cm: number;
}

export interface SiteReading {
  logged_on: string;
  value_cm: number;
}

export interface SiteSummary {
  site: MeasurementSite;
  /** Most recent reading of this site. */
  latest: SiteReading;
  /** The reading before `latest`, or null when the site has been measured once. */
  previous: SiteReading | null;
  /** The earliest reading, so progress over the whole history is one subtraction. */
  first: SiteReading;
}

export interface MeasurementDay {
  logged_on: string;
  /** cm by site; a site not measured that day is absent, never zero. */
  values: Partial<Record<MeasurementSite, number>>;
}

export interface MeasurementSummary {
  /** Only sites measured at least once, in MEASUREMENT_SITES order. */
  sites: SiteSummary[];
  /** Newest first. */
  days: MeasurementDay[];
}

/**
 * Per-site latest, previous and first reading, plus the history grouped by day.
 *
 * Each site keeps its own previous reading rather than "the previous day": arms measured
 * every fortnight and waist every week should each compare against their own last reading,
 * not against a day on which that site was skipped.
 */
export function summarizeMeasurements(rows: readonly MeasurementRow[]): MeasurementSummary {
  const sorted = [...rows].sort((a, b) => a.logged_on.localeCompare(b.logged_on));

  const bySite = new Map<MeasurementSite, SiteReading[]>();
  const byDay = new Map<string, MeasurementDay>();
  for (const r of sorted) {
    const reading = { logged_on: r.logged_on, value_cm: r.value_cm };
    bySite.set(r.site, [...(bySite.get(r.site) ?? []), reading]);
    const day = byDay.get(r.logged_on) ?? { logged_on: r.logged_on, values: {} };
    day.values[r.site] = r.value_cm;
    byDay.set(r.logged_on, day);
  }

  const sites: SiteSummary[] = [];
  for (const site of MEASUREMENT_SITES) {
    const readings = bySite.get(site);
    if (!readings?.length) continue;
    sites.push({
      site,
      latest: readings[readings.length - 1] as SiteReading,
      previous: readings.length > 1 ? (readings[readings.length - 2] as SiteReading) : null,
      first: readings[0] as SiteReading,
    });
  }

  return { sites, days: [...byDay.values()].reverse() };
}
