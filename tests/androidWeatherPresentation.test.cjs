// Exercise the Android layout functions with native views and independent child cards stubbed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');

require.extensions['.tsx'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, filename);

const pushed = [];
const load = Module._load;
let FullWeather, PreviewWeather;
try {
    Module._load = function (name, ...args) {
        if (name === 'react-native') return { View: 'View', Text: 'Text', TouchableOpacity: 'Button', StyleSheet: { create: styles => styles } };
        if (name === 'react-native-gesture-handler') return { ScrollView: 'ScrollView' };
        if (name === '@react-navigation/native') return { useTheme: () => ({ colors: {} }) };
        if (name === 'expo-router') return { router: { push: route => pushed.push(route) } };
        if (name === '@/context/ResortContext') return { useSelectedResort: () => ({ resort: { slug: 'brighton' } }) };
        if (name === '@/context/SubscriptionContext') return { useSubscription: () => ({ tier: 'standard' }) };
        if (name === '@/assets/styles/styles') return { default: () => ({}) };
        if (name.startsWith('@/components/')) return { default: name.split('/').pop() };
        return load.call(this, name, ...args);
    };
    FullWeather = require('../components/FullSubs/FullSubs.android.tsx').default;
    PreviewWeather = require('../components/PreviewSubs/PreviewSubs.android.tsx').default;
} finally { Module._load = load; }

function descendants(element) {
    if (!React.isValidElement(element)) return [];
    return [element, ...React.Children.toArray(element.props.children).flatMap(descendants)];
}
const forecast = { hourlyWeather: [{}], dailyWeather: [{}] };

test('radar precedes the full monitor and keeps both original destinations', () => {
    for (const allowed of [true, false]) {
        const nodes = descendants(FullWeather({ ...forecast, hasRadarAccess: allowed }));
        const radar = nodes.find(node => node.type === 'Button');
        const monitor = nodes.find(node => node.type === 'MonitoredWeatherCard');
        assert.equal(monitor.props.resortSlug, 'brighton');
        assert.ok(nodes.indexOf(radar) < nodes.indexOf(monitor));
        radar.props.onPress();
        assert.equal(pushed.at(-1), allowed ? '/tabs/radar' : '/tabs/rc_subscriptions');
    }
});

test('preview offers the existing subscription action and never mounts the data-fetching monitor', () => {
    let selections = 0;
    const nodes = descendants(PreviewWeather({ onPressSubscribe: () => selections++ }));
    assert.equal(nodes.some(node => node.type === 'MonitoredWeatherCard'), false);
    const buttons = nodes.filter(node => node.type === 'Button');
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].props.children.props.children, 'Subscribe for monitor details');
    buttons[0].props.onPress();
    assert.equal(selections, 1);
});

test('one additional banner separates populated hourly and daily sections', () => {
    const nodes = descendants(FullWeather(forecast));
    const types = nodes.map(node => node.type);
    const hourly = types.indexOf('FullHourlyForecastStrip');
    assert.deepEqual(types.slice(hourly, hourly + 3), ['FullHourlyForecastStrip', 'BannerHeaderAd', 'DailyForecastStrip']);
    assert.equal(types.filter(type => type === 'BannerHeaderAd').length, 3);
    for (const props of [{ ...forecast, hourlyWeather: [] }, { ...forecast, dailyWeather: undefined }]) {
        assert.equal(descendants(FullWeather(props)).filter(node => node.type === 'BannerHeaderAd').length, 2);
    }
});
