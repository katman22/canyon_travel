import type { ForecastAmount, WeatherMonitorSummary } from "./weatherMonitor";

const known = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const inches = (mm: number): string => {
    const value = mm / 25.4;
    return value > 0 && value < 0.1 ? "<0.1" : value.toFixed(1).replace(/\.0$/, "");
};

export function snowLabel(amount?: ForecastAmount | null): string {
    if (!amount || amount.state === "unknown") return "Unknown";
    if (amount.state === "partial") {
        return known(amount.lower_mm) && amount.lower_mm > 0
            ? `At least ${inches(amount.lower_mm)} in · partial coverage`
            : "Unknown total · partial coverage";
    }
    if (amount.state !== "complete") return "Unknown";
    if (known(amount.amount_mm)) return `${inches(amount.amount_mm)} in`;
    if (known(amount.lower_mm) && known(amount.upper_mm) && amount.upper_mm >= amount.lower_mm) {
        return `${inches(amount.lower_mm)}–${inches(amount.upper_mm)} in (bounded)`;
    }
    return "Unknown";
}

export function savedTime(value?: string | null): string {
    if (!value || !Number.isFinite(Date.parse(value))) return "Not recorded";
    return new Date(value).toLocaleString();
}

export function outlookNotice(value: WeatherMonitorSummary): string {
    if (value.availability.state !== "available" || !value.forecast) return "No monitored forecast is available for this resort yet.";
    if (value.forecast.freshness.window_expired) return "Historical forecast: this saved forecast period has ended.";
    if (value.forecast.freshness.state === "future_source") return "Source timestamp is in the future; treat this evidence cautiously.";
    if (value.forecast.freshness.state === "stale") return "Stale source: these values are retained forecast evidence, not a refreshed outlook.";
    if (value.forecast.quality.state !== "complete") return "Incomplete evidence: unknown snowfall is not zero snowfall.";
    return "Saved NOAA forecast, not observed snowfall.";
}
