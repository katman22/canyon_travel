import { apiAuth } from "./apiAuth";

export type ForecastAmount = {
    start_at: string | null; end_at: string | null;
    state: "complete" | "partial" | "unknown";
    amount_mm: number | null; lower_mm: number | null; upper_mm: number | null;
    coverage_seconds: number | null;
};
export type MonitoredForecast = {
    observation_id: number; recorded_at: string; source_updated_at: string;
    evaluation_at: string | null;
    window: { start_at: string; end_at: string };
    snowfall: { unit: "mm"; total: ForecastAmount; buckets: (ForecastAmount & { hours: number[] })[] };
    first_accumulating_snow: { start_at: string; end_at: string } | null;
    quality: { state: string; freshness_at_recording: string | null; snowfall_coverage_seconds: number | null; gaps: { start_at: string; end_at: string }[] };
    freshness: { state: "fresh" | "stale" | "future_source"; source_age_seconds: number; window_expired: boolean };
};
export type WeatherMonitorSummary = {
    schema_version: 1; generated_at: string;
    resort: { id: number; slug: string; name: string };
    availability: { state: "available" | "unavailable"; reason: string | null };
    monitoring: { last_successful_evaluation_at: string | null; last_evaluation_quality: string | null };
    forecast: MonitoredForecast | null;
};

export async function fetchWeatherMonitor(slug: string, signal?: AbortSignal): Promise<WeatherMonitorSummary> {
    const value = await apiAuth._fetch(`weather/monitor?${new URLSearchParams({ resort_id: slug })}`, { method: "GET", signal });
    if (!value || value.schema_version !== 1 || value.resort?.slug !== slug ||
        !["available", "unavailable"].includes(value.availability?.state) || !value.monitoring || typeof value.monitoring !== "object") {
        throw new Error("Unsupported monitored weather response");
    }
    if (value.availability.state === "available" && (!value.forecast || value.forecast.snowfall?.unit !== "mm" ||
        !Array.isArray(value.forecast.snowfall.buckets) || !value.forecast.window || !value.forecast.quality || !value.forecast.freshness)) {
        throw new Error("Incomplete monitored weather response");
    }
    if (value.availability.state === "unavailable" && value.forecast !== null) {
        throw new Error("Conflicting monitoring availability");
    }
    if (value.forecast && (typeof value.forecast.quality.state !== "string" ||
        !["fresh", "stale", "future_source"].includes(value.forecast.freshness.state) ||
        !value.forecast.snowfall.buckets.every((row: any) => row && Array.isArray(row.hours) &&
            row.hours.length === 2 && row.hours.every((hour: unknown) => typeof hour === "number" && Number.isFinite(hour))))) {
        throw new Error("Invalid monitored forecast evidence");
    }
    return value as WeatherMonitorSummary;
}
