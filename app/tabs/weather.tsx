import "react-native-reanimated";
import React, {useEffect, useMemo, useRef, useState} from "react";
import {View, ImageBackground, StyleSheet, StatusBar, TouchableOpacity, Text} from "react-native";
import {SafeAreaView, useSafeAreaInsets} from "react-native-safe-area-context";
import {useTheme} from "@react-navigation/native";
import {router} from "expo-router";
import getStyles from "@/assets/styles/styles";
import {
    fetchAlerts,
    fetchDiscussion,
    fetchHourlyWeather,
    fetchSunriseSunSet,
    fetchDailyWeather
} from "@/hooks/UseRemoteService";
import {useSelectedResort} from "@/context/ResortContext";
import {useSubscription} from "@/context/SubscriptionContext";
import {
    Alerts, DailyForecastPeriod, DailyForecastResponse,
    LocationHourlyForecast,
    SunriseSunset,
} from "@/constants/types";
import BrandedLoader from "@/components/BrandedLoader";
import FloatingSettingsButton from "@/components/FloatingSettingsButton";
import MonitoredWeatherCard from "@/components/MonitoredWeatherCard";

import {fetchHomeResorts, type HomeResortsResponse} from "@/lib/homeResorts";
import {effectiveAccess} from "@/lib/access";
import BottomSheet, {BottomSheetScrollView} from "@gorhom/bottom-sheet";
// @ts-ignore
import FullSubs from "@/components/FullSubs";
// @ts-ignore
import PreviewSubs from "@/components/PreviewSubs";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import {runOnJS} from "react-native-reanimated";

export default function WeatherScreen() {
    const [loading, setLoading] = useState(false);
    const {colors} = useTheme();
    const styles = getStyles(colors);
    const {resort, loading: resortLoading} = useSelectedResort();
    const {tier, ready} = useSubscription();
    const [discussionShortData, setShortTerm] = useState<string>();
    const [discussionLongData, setLongTerm] = useState<string>();
    const [hourlyWeather, setHourly] = useState<LocationHourlyForecast | null>(null);
    const [weatherAlerts, setAlerts] = useState<Alerts | null>(null);
    const [dailyWeather, setDaily] = useState<DailyForecastPeriod[] | null>(null);
    const [sunTimes, setSunTimes] = useState<SunriseSunset | null>(null);
    const sheetRef = useRef<BottomSheet>(null);
    const snapPoints = useMemo(() => ['30%', '95%'], []);
    const insets = useSafeAreaInsets();
    const topInset = Math.max(insets.top, StatusBar.currentHeight ?? 0, 16);
    const [homes, setHomes] = useState<HomeResortsResponse | undefined>(undefined);
    const goSubscribe = () => router.replace("/tabs/rc_subscriptions");
    const hasRadarAccess = tier === "pro" || tier === "premium";
    const combinedForecast =
        (discussionShortData ?? "") +
        (discussionLongData ?? "");
    const [mapIsInteracting, setMapIsInteracting] = useState(false);
    const withTimeout = <T,>(promise: Promise<T>, ms = 12000): Promise<T> =>
        Promise.race([
            promise,
            new Promise<T>((_, reject) =>
                setTimeout(() => reject(new Error("timeout")), ms)
            ),
        ]);
    // Maptiler needs
    const nativeMapGesture = useMemo(
        () =>
            Gesture.Native()
                .onBegin(() => {
                    runOnJS(setMapIsInteracting)(true);
                })
                .onFinalize(() => {
                    runOnJS(setMapIsInteracting)(false);
                }),
        []
    );

    const fetchResortWeather = async () => {
        if (!resort) return;

        setLoading(true);

        try {
            const [
                wa,
                hw,
                daily,
                disc,
                ss,
            ] = await Promise.allSettled([
                withTimeout(fetchAlerts(resort)),
                withTimeout(fetchHourlyWeather(resort)),
                withTimeout(fetchDailyWeather(resort)),
                withTimeout(fetchDiscussion(resort)),
                withTimeout(fetchSunriseSunSet(resort)),
            ]);

            if (wa.status === "fulfilled") setAlerts(wa.value);
            if (hw.status === "fulfilled") setHourly(hw.value);
            if (daily.status === "fulfilled") setDaily(daily.value.forecasts);

            if (disc.status === "fulfilled") {
                setShortTerm(disc.value.discussion.short_term);
                setLongTerm(disc.value.discussion.long_range);
            }

            if (ss.status === "fulfilled") setSunTimes(ss.value);

        } catch (e) {
            console.warn("fetchResortWeather error", e);
        } finally {
            setLoading(false); // ✅ GUARANTEED
        }
    };


    // Homes (server truth)
    useEffect(() => {
        let mounted = true;

        (async () => {
            if (!ready || !resort) return;
            try {
                const res = await fetchHomeResorts();
                console.log("home resorts result:", res, typeof res, Array.isArray(res));
                if (mounted) setHomes(res);
            } catch (e) {
                console.warn("fetchHomeResorts failed", e);
                if (mounted) setHomes(undefined);
            }
        })();

        return () => {
            mounted = false;
        };
    }, [ready, resort?.resort_id]);

    // ---- ACCESS from homes + tier (no weather for FREE homes) ----
    const access = homes
        ? effectiveAccess(resort, homes, tier)
        : { fullAccess: false, weatherAccess: true }; // ← allow preview weather

    const {fullAccess, weatherAccess} = access;

    useEffect(() => {
        if (!resortLoading && resort) {
            fetchResortWeather();
        }
    }, [resortLoading, resort]);

    if (resortLoading || loading){
        return (
            <SafeAreaView style={styles.defaultBackground}>
                <BrandedLoader message="Collecting NOAA Weather data…"/>
            </SafeAreaView>
        );
    }

    const fullForSubs = (
        <>
        {resort && <MonitoredWeatherCard key={resort.slug ?? resort.resort_id} resortSlug={resort.slug ?? resort.resort_id} />}
        <FullSubs
            resort_name={resort?.resort_name}
            discussionLongData={discussionLongData}
            discussionShortData={discussionShortData}
            combinedForecast={combinedForecast}
            fetchResortWeather={fetchResortWeather}
            weatherAlerts={weatherAlerts}
            sunTimes={sunTimes}
            hourlyWeather={hourlyWeather?.periods}
            dailyWeather={dailyWeather}
        />
        </>
    );

    const previewForNonSubs = (
        <PreviewSubs
            fetchResortWeather={fetchResortWeather}
            weatherAlerts={weatherAlerts}
            onPressSubscribe={goSubscribe}
            discussionShortData={discussionShortData}
            hourlyWeather={hourlyWeather?.periods}
            resort_name={resort?.resort_name}
        />
    );

    return (
        <SafeAreaView style={{flex: 1, backgroundColor: '#e6f3f8'}}>
            <ImageBackground
                source={require("@/assets/canyon_travellers_v6.png")}
                style={StyleSheet.absoluteFillObject}
                resizeMode="cover"
                imageStyle={{opacity: .75}}
            />

            <FloatingSettingsButton/>

            <View style={{flex: 1}}>

                <BottomSheet
                    ref={sheetRef}
                    index={1}
                    snapPoints={snapPoints}
                    topInset={topInset}
                    enablePanDownToClose={false}

                    enableHandlePanningGesture={!mapIsInteracting}
                    enableContentPanningGesture={true}

                    handleIndicatorStyle={{backgroundColor: colors.border || "#cfd8dc"}}
                    backgroundStyle={{backgroundColor: "#8ec88e"}}
                >
                    <BottomSheetScrollView
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{
                            flexGrow: 1,
                            paddingBottom: 40,
                            backgroundColor: "#fff",
                        }}
                    >
                        <TouchableOpacity
                            onPress={() => {
                                if (hasRadarAccess) {
                                    router.push("/tabs/radar");
                                } else {
                                    router.push("/tabs/rc_subscriptions");
                                }
                            }}
                            activeOpacity={hasRadarAccess ? 0.85 : 0.9}
                            style={{
                                marginHorizontal: 16,
                                marginTop: 12,
                                marginBottom: 8,
                                paddingVertical: 12,
                                borderRadius: 10,
                                backgroundColor: hasRadarAccess ? "#1e88e5" : "#b0bec5",
                                alignItems: "center",
                                justifyContent: "center",
                            }}
                        >
                            <Text
                                style={{
                                    color: "#fff",
                                    fontSize: 16,
                                    fontWeight: "600",
                                }}
                            >
                                {hasRadarAccess ? "🛰 View Live Radar" : "🔒 Upgrade to Pro for Radar"}
                            </Text>
                        </TouchableOpacity>

                        {fullAccess && weatherAccess ? fullForSubs : previewForNonSubs}
                    </BottomSheetScrollView>
                </BottomSheet>

            </View>
        </SafeAreaView>
    );
}
