import type { SnowObservations } from "../lib/snowObservations";

// Synthetic data for Android development. These identities and readings are examples.
export const snowObservationsFixtures: Partial<Record<string, SnowObservations>> = {
    brighton: {
        resort_slug: "brighton",
        stations: [
            {
                name: "Example Lakeside Station", station_triplet: "EX1:UT:SNTL",
                location_description: "Upper basin", elevation_feet: 8700,
                series: [
                    { element_code: "SNWD", ordinal: 1, height_depth: null, duration: "HOURLY", period_ref: "END",
                        latest_observation: { observed_at: "2026-12-04T12:00:00Z", reportable: true, value_inches: 0, freshness: "unknown" } },
                    { element_code: "SNWD", ordinal: 2, height_depth: null, duration: "HOURLY", period_ref: "END",
                        latest_observation: { observed_at: "2026-12-03T12:00:00Z", reportable: true, value_inches: 18.5, freshness: "stale" } },
                ],
            },
            {
                name: "Example Ridge Station", station_triplet: "EX2:UT:SNTL",
                location_description: null, elevation_feet: null,
                series: [{ element_code: "SNWD", ordinal: 1, height_depth: null, duration: "HOURLY", period_ref: "START",
                    latest_observation: { observed_at: "2026-12-04T11:00:00Z", reportable: false, value_inches: null, freshness: "unknown" } }],
            },
        ],
    },
    solitude: { resort_slug: "solitude", stations: [] },
};
