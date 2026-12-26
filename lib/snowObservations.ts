// Provisional mobile response, based on the Rails SNWD station summary.
export type SnowDepthSeries = {
    element_code: "SNWD";
    ordinal: number;
    height_depth: number | null;
    duration: "HOURLY";
    period_ref: "START" | "END";
    latest_observation: {
        observed_at: string | null;
        reportable: boolean;
        value_inches: number | null;
        freshness: "fresh" | "stale" | "unknown";
    } | null;
};

export type SnowStation = {
    station_triplet: string;
    name: string;
    location_description: string | null;
    elevation_feet: number | null;
    series: SnowDepthSeries[];
};

export type SnowObservations = { resort_slug: string; stations: SnowStation[] };

export async function fetchSnowObservations(slug: string): Promise<SnowObservations | null> {
    // Enable authenticated apiAuth transport only after the mobile endpoint is deployed.
    if (!__DEV__) return null;
    const { snowObservationsFixtures } = require("../fixtures/snowObservations.android") as
        typeof import("../fixtures/snowObservations.android");
    return snowObservationsFixtures[slug] ?? null;
}
