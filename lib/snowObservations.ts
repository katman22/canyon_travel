import { apiAuth } from './apiAuth';

export type Reading = { value: number | null; unit: 'in'; observed_at: string | null; quality: string | null; value_status: string | null };
export type SnowChange = { value: number; unit: 'in'; from_at: string; to_at: string };
export type SnowSeries = {
    series: { ordinal: number; height_depth: number | null; duration: 'HOURLY'; period_ref: 'START' | 'END' };
    status: 'available' | 'current_unreportable';
    latest: Reading;
    last_reportable: Reading | null;
    change_12h?: SnowChange | null;
    change_24h?: SnowChange | null;
};
export type SnowStation = { id: number; name: string | null; location_description?: string | null; triplet: string; elevation: { value: number; unit: 'ft' } | null; source: string; snow_depth_series: SnowSeries[]; snow_water_equivalent_series: SnowSeries[] };
export type SnowObservations = { schema_version: 1; generated_at: string; resort: { slug: string; name: string }; stations: SnowStation[] };

function validReading(r: any): boolean {
    return !!r && r.unit === 'in' && (r.value === null || (typeof r.value === 'number' && Number.isFinite(r.value))) && (r.observed_at === null || typeof r.observed_at === 'string');
}
function validSeries(s: any, depth: boolean): boolean {
    return !!s && !!s.series && Number.isInteger(s.series.ordinal) && s.series.ordinal > 0 &&
        (s.series.height_depth === null || Number.isInteger(s.series.height_depth)) && s.series.duration === 'HOURLY' &&
        ['START', 'END'].includes(s.series.period_ref) && ['available', 'current_unreportable'].includes(s.status) &&
        validReading(s.latest) && (s.status === 'available' ? s.latest.value !== null : s.latest.value === null) &&
        (s.last_reportable === null || (validReading(s.last_reportable) && s.last_reportable.value !== null)) &&
        (!depth || [s.change_12h, s.change_24h].every((change: any) => change == null || (s.status === 'available' && change.unit === 'in' && typeof change.value === 'number' && Number.isFinite(change.value) && typeof change.from_at === 'string' && typeof change.to_at === 'string')));
}
export async function fetchSnowObservations(slug: string, signal?: AbortSignal): Promise<SnowObservations> {
    const value = await apiAuth._fetch(`resorts/${encodeURIComponent(slug)}/snow_observations`, { method: 'GET', signal });
    if (!value || value.schema_version !== 1 || value.resort?.slug !== slug || typeof value.resort?.name !== 'string' || typeof value.generated_at !== 'string' || !Array.isArray(value.stations) ||
        !value.stations.every((s: any) => s && Number.isInteger(s.id) && (s.name === null || typeof s.name === 'string') && (s.location_description == null || typeof s.location_description === 'string') && typeof s.triplet === 'string' && typeof s.source === 'string' &&
            (s.elevation === null || (s.elevation?.unit === 'ft' && typeof s.elevation.value === 'number' && Number.isFinite(s.elevation.value))) &&
            Array.isArray(s.snow_depth_series) && s.snow_depth_series.every((x: any) => validSeries(x, true)) && Array.isArray(s.snow_water_equivalent_series) && s.snow_water_equivalent_series.every((x: any) => validSeries(x, false)))) {
        throw new Error('Unsupported station observations response');
    }
    return value as SnowObservations;
}
