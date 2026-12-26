import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { fetchSnowObservations, type SnowObservations, type SnowSeries, type Reading } from '../lib/snowObservations';
import { observationTime, changePeriod } from '../lib/stationTime';

function amount(value: number | null | undefined, signed = false): string {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 'Unavailable';
    const rounded = Number(value.toFixed(1));
    return `${signed && rounded > 0 ? '+' : ''}${Object.is(rounded, -0) ? '0.0' : rounded.toFixed(1)} in`;
}
function Detail({ label, reading }: { label: string; reading: Reading }) {
    return <View><Text style={styles.text}>{label}: {amount(reading.value)}</Text>
        <Text style={styles.text}>Observed: {observationTime(reading.observed_at)}</Text>
</View>;
}
function Series({ series, showSensor }: { series: SnowSeries; showSensor: boolean }) {
    return <View style={styles.reading}>
        {showSensor && <Text style={styles.text}>Sensor {series.series.ordinal} · {series.series.period_ref.toLowerCase()} of hour{series.series.height_depth == null ? '' : ` · height/depth ${series.series.height_depth}`}</Text>}
        <Detail label="Snow depth" reading={series.latest} />
        {series.status === 'current_unreportable' && <Text style={styles.text}>Latest observation is not reportable.</Text>}
        <Text style={styles.text}>12-hour snow depth change: {amount(series.change_12h?.value, true)}</Text>
        {series.change_12h && <Text style={styles.text}>12-hour period: {changePeriod(series.change_12h.from_at, series.change_12h.to_at)}</Text>}
        <Text style={styles.text}>24-hour snow depth change: {amount(series.change_24h?.value, true)}</Text>
        {series.change_24h && <Text style={styles.text}>24-hour period: {changePeriod(series.change_24h.from_at, series.change_24h.to_at)}</Text>}
        {series.last_reportable && <Detail label="Earlier reportable observation" reading={series.last_reportable} />}
    </View>;
}
function Observations({ slug }: { slug: string }) {
    const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; result?: SnowObservations }>({ status: 'loading' });
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let active = true;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        setState({ status: 'loading' });
        fetchSnowObservations(slug, controller.signal).then(result => { if (active) setState({ status: 'ready', result }); })
            .catch(() => { if (active) setState({ status: 'error' }); }).finally(() => clearTimeout(timer));
        return () => { active = false; clearTimeout(timer); controller.abort(); };
    }, [slug, attempt]);
    if (state.status === 'loading') return <View><ActivityIndicator color="#164b70"/><Text style={styles.text}>Loading station observations…</Text></View>;
    if (state.status === 'error') return <View><Text style={styles.text} accessibilityLiveRegion="polite">Station observations could not be loaded.</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => setAttempt(n => n + 1)}><Text style={styles.title}>Retry observations</Text></TouchableOpacity></View>;
    return <View style={styles.details}>
        {state.result!.stations.length === 0 && <Text style={styles.text}>No associated SNOTEL stations.</Text>}
        {state.result!.stations.map(station => <View key={station.id} style={styles.details}>
            <Text style={styles.station}>{station.name || station.triplet}</Text>
            {!!station.location_description?.trim() && <Text style={styles.text}>{station.location_description.trim()}</Text>}
            <Text style={styles.text}>Elevation: {station.elevation ? `${station.elevation.value.toLocaleString()} ft` : 'Unavailable'}</Text>
            <Text style={styles.text}>Source: {station.source}</Text>
            {station.snow_depth_series.length === 0 && <Text style={styles.text}>Snow depth unavailable.</Text>}
            {station.snow_depth_series.map(s => <Series key={JSON.stringify(s.series)} series={s} showSensor={station.snow_depth_series.length > 1} />)}
        </View>)}
    </View>;
}
export default function ObservedSnowpack({ slug }: { slug: string }) {
    const [expanded, setExpanded] = useState(false);
    return <View style={styles.card}><TouchableOpacity style={styles.button} accessibilityRole="button" accessibilityLabel="Weather Stations"
        accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)}><Text style={styles.title}>Weather Stations {expanded ? '▴' : '▾'}</Text></TouchableOpacity>
        {expanded && <Observations slug={slug} />}</View>;
}
const styles = StyleSheet.create({
    card: { marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#f2f8fc' },
    button: { minHeight: 48, justifyContent: 'center' }, title: { color: '#164b70', fontWeight: '700', fontSize: 18 },
    text: { color: '#172d38' }, details: { gap: 6, paddingBottom: 10 }, station: { color: '#172d38', fontSize: 16, fontWeight: '600' },
    reading: { borderLeftWidth: 2, borderColor: '#b9d4df', paddingLeft: 8, gap: 3 },
});
