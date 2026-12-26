import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { fetchSnowObservations, type SnowObservations, type SnowDepthSeries } from "../lib/snowObservations";

function Reading({ series }: { series: SnowDepthSeries }) {
    const reading = series.latest_observation;
    const depth = reading?.value_inches;
    const time = reading?.observed_at;
    return <View style={styles.reading}>
        <Text>SNWD · Sensor {series.ordinal} · Height/depth {series.height_depth ?? "unspecified"} · Hourly ({series.period_ref.toLowerCase()})</Text>
        {reading ? <>
            <Text>{!reading.reportable ? "Latest reading is unreportable" :
                typeof depth === "number" && Number.isFinite(depth) && depth >= 0 ? `Observed depth: ${depth} in` : "Snow depth unavailable"}</Text>
            <Text>Measured: {time && Number.isFinite(Date.parse(time)) ? new Date(time).toLocaleString() : "Unknown"}</Text>
            <Text>Freshness: {reading.freshness ?? "unknown"}</Text>
        </> : <Text>No observation recorded</Text>}
    </View>;
}

function Observations({ slug }: { slug: string }) {
    const [result, setResult] = useState<SnowObservations | null>();
    const [error, setError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        fetchSnowObservations(slug).then(value => {
            if (value && value.resort_slug !== slug) throw new Error("Unexpected resort");
            if (active) setResult(value);
        }).catch(() => { if (active) setError(true); });
        return () => { active = false; };
    }, [slug, attempt]);
    if (error) return <View><Text>Station observations could not be loaded.</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => {
            setError(false);
            setAttempt(value => value + 1);
        }}><Text>Retry observations</Text></TouchableOpacity></View>;
    if (result === undefined) return <View><ActivityIndicator /><Text>Loading station observations…</Text></View>;
    if (result === null) return <Text>Station observations are not available for this resort yet.</Text>;
    return <View style={styles.details}>
        {__DEV__ && <Text>Development sample observations</Text>}
        {result.stations.length === 0 && <Text>No associated SNOTEL stations.</Text>}
        {result.stations.map(station => <View key={station.station_triplet} style={styles.details}>
            <Text style={styles.station}>{station.name || station.station_triplet}</Text>
            {station.location_description && <Text>{station.location_description}</Text>}
            <Text>Elevation: {station.elevation_feet == null ? "Unknown" : `${station.elevation_feet.toLocaleString()} ft`}</Text>
            {station.series.length === 0 && <Text>No hourly snow depth series recorded.</Text>}
            {station.series.map(series => <Reading key={JSON.stringify([series.ordinal, series.height_depth, series.period_ref])} series={series} />)}
        </View>)}
        <Text>Source: USDA NRCS SNOTEL</Text>
    </View>;
}

export default function ObservedSnowpack({ slug }: { slug: string }) {
    const [expanded, setExpanded] = useState(false);
    return <View style={styles.card}>
        <TouchableOpacity style={styles.button} accessibilityRole="button" accessibilityLabel="Observed Snowpack"
            accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)}>
            <Text style={styles.title}>Observed Snowpack {expanded ? "▴" : "▾"}</Text>
        </TouchableOpacity>
        {expanded && <Observations slug={slug} />}
    </View>;
}

const styles = StyleSheet.create({
    card: { marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 16, borderRadius: 12, backgroundColor: "#f2f8fc" },
    button: { minHeight: 48, justifyContent: "center" },
    title: { color: "#164b70", fontWeight: "700", fontSize: 18 },
    details: { gap: 6, paddingBottom: 10 },
    station: { fontSize: 16, fontWeight: "600" },
    reading: { borderLeftWidth: 2, borderColor: "#b9d4df", paddingLeft: 8, gap: 3 },
});
