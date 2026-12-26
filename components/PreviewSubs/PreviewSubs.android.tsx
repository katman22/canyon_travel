import React from "react";
import {
    View, Text, TouchableOpacity, StyleSheet,
} from "react-native";
import {
    Alerts, type ForecastPeriod,
} from "@/constants/types";
import BannerHeaderAd from "@/components/BannerHeaderAd";
import ObservedSnowpack from "@/components/ObservedSnowpack.android";
import {useSubscription} from "@/context/SubscriptionContext";
import Header from "@/components/Header";
import {ScrollView} from "react-native-gesture-handler";
import {useTheme} from "@react-navigation/native";
import getStyles from "@/assets/styles/styles";
import {useSelectedResort} from "@/context/ResortContext";
import WeatherSection from "@/components/WeatherSection";

type Props = {
    resort_name?: string;
    hourlyWeather?: ForecastPeriod[];
    discussionShortData?: string;
    fetchResortWeather: () => void;
    weatherAlerts: Alerts | null;
    onPressSubscribe: () => void;
};

export default function PreviewSubsAndroid({
                                            resort_name,
                                            hourlyWeather,
                                            weatherAlerts,
                                            discussionShortData,
                                            fetchResortWeather,
                                               onPressSubscribe
                                        }: Props) {
    const {resort} = useSelectedResort();
    const {tier} = useSubscription();
    const resortSlug = resort?.slug ?? resort?.resort_id;
    const {colors} = useTheme();
    const styles = getStyles(colors);

    return (
        <ScrollView
            contentContainerStyle={styles.cameraContainer}
            showsVerticalScrollIndicator={false}
            style={{ marginTop: 45 }}
        >
            <BannerHeaderAd  ios_id={"ca-app-pub-6336863096491370/3525040945"} android_id={"ca-app-pub-6336863096491370/7271412245"}/>
            <Header
                message="Weather:"
                onRefresh={fetchResortWeather}
                colors={colors}
                resort={resort_name}
                showRefresh={true}
            />
            <View style={monitorStyles.card}>
                <Text accessibilityRole="header" style={monitorStyles.heading}>Monitored snowfall outlook</Text>
                <Text>See the saved five-day snowfall outlook and forecast ranges for this resort.</Text>
                <TouchableOpacity accessibilityRole="button" onPress={onPressSubscribe} style={monitorStyles.button}>
                    <Text style={monitorStyles.buttonText}>Subscribe for monitor details</Text>
                </TouchableOpacity>
            </View>
            {tier !== "free" && resortSlug && <ObservedSnowpack key={resortSlug} slug={resortSlug} />}
            <View style={styles.travelInfoPanel} key="weather-preview">
                <WeatherSection
                    alerts={weatherAlerts?.alerts ?? []}
                    hourly={hourlyWeather}
                    summary={discussionShortData}
                    isSubscribed={false}
                    showAll={false}
                    onPressSubscribe={onPressSubscribe}
                    onPressSeeMore={onPressSubscribe}
                />
            </View>
            <BannerHeaderAd ios_id={"ca-app-pub-6336863096491370/4750492703"} android_id={"ca-app-pub-6336863096491370/1652254050"}/>
        </ScrollView>
    );
}


const monitorStyles = StyleSheet.create({
    card: { marginHorizontal: 16, marginVertical: 8, padding: 12, gap: 4, borderRadius: 12, backgroundColor: "#f2f8fc" },
    heading: { fontSize: 18, fontWeight: "700", color: "#164b70" },
    button: { minHeight: 48, alignSelf: "flex-start", justifyContent: "center" },
    buttonText: { fontWeight: "600", color: "#164b70" },
});
