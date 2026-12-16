import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { fetchWeatherMonitor, type WeatherMonitorSummary } from "../lib/weatherMonitor";
import { outlookNotice, savedTime, snowLabel } from "../lib/weatherMonitorPresentation";

type State = { slug: string; status: "loading" | "ready" | "error"; summary: WeatherMonitorSummary | null };

export default function MonitoredWeatherCard({ resortSlug }: { resortSlug: string }) {
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState<State>({ slug: resortSlug, status: "loading", summary: null });
    useEffect(() => {
        let active = true;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        setState({ slug: resortSlug, status: "loading", summary: null });
        fetchWeatherMonitor(resortSlug, controller.signal).then(summary => {
            if (active) setState({ slug: resortSlug, status: "ready", summary });
        }).catch(() => {
            if (active) setState({ slug: resortSlug, status: "error", summary: null });
        }).finally(() => clearTimeout(timer));
        return () => { active = false; controller.abort(); clearTimeout(timer); };
    }, [resortSlug, attempt]);

    // A newly selected resort must never briefly display the previous resort's evidence.
    const current = state.slug === resortSlug ? state : { status: "loading", summary: null };
    const summary = current.summary;
    const forecast = summary?.forecast;
    return (
        <View style={styles.card} accessibilityLabel="Monitored snowfall outlook">
            <Text style={styles.heading} accessibilityRole="header">Monitored snowfall outlook</Text>
            {current.status === "loading" && <View style={styles.loading}><ActivityIndicator color="#164b70" /><Text>Loading saved forecast…</Text></View>}
            {current.status === "error" && <Text accessibilityLiveRegion="polite">Saved forecast could not be loaded. Your existing weather remains available.</Text>}
            {summary && <>
                <Text style={styles.subheading}>{summary.resort.name}</Text>
                <Text style={styles.notice}>{outlookNotice(summary)}</Text>
                {forecast && <>
                    <Text style={styles.total}>Recorded 120h total: {snowLabel(forecast.snowfall.total)}</Text>
                    <Text>Forecast period: {savedTime(forecast.window.start_at)} – {savedTime(forecast.window.end_at)}</Text>
                    <Text>Saved: {savedTime(forecast.recorded_at)}</Text>
                    <Text>NOAA updated: {savedTime(forecast.source_updated_at)}</Text>
                    <Text>Source freshness: {forecast.freshness.state.replace(/_/g, " ")}</Text>
                    <Text>Evidence quality: {forecast.quality.state}</Text>
                    <Text>Latest evaluation quality: {summary.monitoring.last_evaluation_quality ?? "Not recorded"}</Text>
                    <Text>Last successful evaluation: {savedTime(summary.monitoring.last_successful_evaluation_at)}</Text>
                    <Text style={styles.subheading}>Hours from the saved forecast anchor</Text>
                    {forecast.snowfall.buckets.map((bucket, index) => <View key={index} style={styles.bucket}>
                        <Text>{Array.isArray(bucket.hours) ? bucket.hours.join("–") : "Unknown"}h</Text>
                        <Text style={styles.amount}>{snowLabel(bucket)}</Text>
                    </View>)}
                    <Text style={styles.notice}>Bounded ranges preserve six-hour snow blocks; they are not midpoint estimates or confidence intervals. Adjacent bounds must not be added.</Text>
                    <Text>First accumulating snow block: {forecast.first_accumulating_snow
                        ? `${savedTime(forecast.first_accumulating_snow.start_at)} – ${savedTime(forecast.first_accumulating_snow.end_at)}`
                        : "Not established"}</Text>
                </>}
            </>}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Refresh saved forecast" disabled={current.status === "loading"}
                style={styles.button} onPress={() => setAttempt(value => value + 1)}>
                <Text style={styles.buttonText}>{current.status === "error" ? "Retry saved forecast" : "Refresh saved forecast"}</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    card: { margin: 16, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: "#b9d4df", backgroundColor: "#f2f8fc", gap: 10 },
    heading: { fontSize: 20, fontWeight: "700", color: "#164b70", flexShrink: 1 },
    total: { fontSize: 18, fontWeight: "600", flexShrink: 1 },
    subheading: { fontWeight: "600", marginTop: 8 },
    notice: { color: "#384e59", lineHeight: 21 },
    loading: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
    bucket: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, borderBottomWidth: 1, borderColor: "#d4e2e9", paddingVertical: 8 },
    amount: { flexShrink: 1 },
    button: { minHeight: 44, justifyContent: "center", alignItems: "center", padding: 10, borderRadius: 8, borderWidth: 1, borderColor: "#164b70" },
    buttonText: { color: "#164b70", fontWeight: "600" },
});
