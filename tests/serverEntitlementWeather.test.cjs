const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX }, fileName: filename
}).outputText, filename);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.__DEV__ = false;
const React = require('react');
const { create, act } = require('react-test-renderer');
const { apiAuth } = require('../lib/apiAuth.ts');
const { effectiveAccess } = require('../lib/access.ts');
let response;
let subscribed = [];
let latest;
let requested;
let mutations;
const resort = { slug: 'brighton', resort_id: 'brighton', resort_name: 'Brighton' };
const selection = { resort, loading: false };
const refresh = async () => {};
const rc = { hasLoadedInfo: true, info: { entitlements: { active: {}, all: {} } }, activeEntitlements: [], refresh, restore: refresh };
const homes = async () => ({ subscribed_ids: subscribed, free_ids: [], limits: {}, remaining: {} });
const style = { create: x => x, absoluteFillObject: {} };
const native = { Platform: { OS: 'android', select: options => options.android ?? options.native ?? options.default }, AppState: { addEventListener: () => ({ remove() {} }) }, ActivityIndicator: 'ActivityIndicator', View: 'View', ImageBackground: 'ImageBackground', Text: 'Text', TouchableOpacity: 'TouchableOpacity', StyleSheet: style, StatusBar: { currentHeight: 0 } };
let hourlyAvailable = true;
const pushed = [];
const replaced = [];
const monitorRequests = [];
const mocks = {
    'react-native': native,
    'react-native-reanimated': { runOnJS: fn => fn },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 0 }) },
    '@react-navigation/native': { useTheme: () => ({ colors: {} }) },
    'expo-router': { router: { push: path => pushed.push(path), replace: path => replaced.push(path) } },
    '@/hooks/useRevenueCat': { useRevenueCat: () => rc },
    '@/lib/events': { PrefsEvents: { emit: () => {} }, EVENTS: {} },
    '@/lib/homeResorts': { fetchHomeResorts: homes, updateHomeResorts: async () => { mutations++; } },
    'react-native-purchases': {},
    '@/lib/apiAuth': { apiAuth },
    '@/assets/styles/styles': { default: () => ({ defaultBackground: {} }) },
    '@/hooks/UseRemoteService': {
        fetchAlerts: async () => ({}), fetchHourlyWeather: async () => { if (!hourlyAvailable) throw new Error('hourly unavailable'); return { periods: [] }; },
        fetchDailyWeather: async () => ({ forecasts: [] }), fetchSunriseSunSet: async () => ({}),
        fetchDiscussion: async () => ({ discussion: { short_term: '', long_range: '' } })
    },
    '@/context/ResortContext': { useSelectedResort: () => selection },
    '@/components/BrandedLoader': { default: 'BrandedLoader' },
    '@/components/FloatingSettingsButton': { default: 'FloatingSettingsButton' },
    '@/lib/access': { effectiveAccess },
    '@gorhom/bottom-sheet': { default: 'BottomSheet', BottomSheetScrollView: 'BottomSheetScrollView' },
    '@/components/TopPillbackground': { default: 'TopPillBackground' },
    '@/components/WeatherSection': { default: 'WeatherSection' },
    'react-native-gesture-handler': { ScrollView: 'ScrollView' }
};
const load = Module._load;
Module._load = function (name, ...args) {
    if (name === '@/components/PreviewSubs' || name === '@/components/FullSubs') {
        return load.call(this, require.resolve('../' + name.slice(2) + '/index.android.ts'));
    }
    if (name === '@/components/MonitoredWeatherCard') return load.call(this, require.resolve('../components/MonitoredWeatherCard.tsx'));
    if (['BannerHeaderAd', 'Header', 'FullWeatherAlerts', 'CurrentForecastCard', 'FullHourlyForecastStrip',
        'FullForecastSummary', 'DailyForecastStrip'].some(component => name === '@/components/' + component)) {
        return { default: name.split('/').pop() };
    }
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name === '@/lib/entitlements') return load.call(this, require.resolve('../lib/entitlements.ts'));
    if (name === '@/context/SubscriptionContext') return load.call(this, require.resolve('../context/SubscriptionContext.tsx'));
    // The source Weather route includes this asset; host tests need no PNG decoder.
    if (name.startsWith('@/assets/') && name.endsWith('.png')) return 1;
    return load.call(this, name, ...args);
};
let SubscriptionProvider, useSubscription, Weather, MonitorCard;
try {
    ({ SubscriptionProvider, useSubscription } = require('../context/SubscriptionContext.tsx'));
    MonitorCard = require('../components/MonitoredWeatherCard.tsx').default;
    Weather = require('../app/tabs/weather.tsx').default;
} finally { Module._load = load; }
// Weather loads its background asset while rendering, after static imports.
Module._load = function (name, ...args) {
    if (name.startsWith('@/assets/') && name.endsWith('.png')) return 1;
    return load.call(this, name, ...args);
};
test.after(() => { Module._load = load; });
function BootstrapAndObserve() {
    latest = useSubscription();
    React.useEffect(() => { latest.refreshServerEntitlements(); }, []);
    return React.createElement(Weather);
}
const originalGet = apiAuth.get;
const originalFetch = apiAuth._fetch;
test.beforeEach(() => {
    replaced.length = 0;
    monitorRequests.length = 0;
    apiAuth._fetch = async path => {
        monitorRequests.push(path);
        return { schema_version: 1, resort: { slug: 'brighton', name: 'Brighton' },
            availability: { state: 'unavailable', reason: 'no_snapshot' }, monitoring: {}, forecast: null };
    };
    hourlyAvailable = true; pushed.length = 0; latest = undefined; requested = []; mutations = 0; subscribed = [];
    response = { version: 2, active: true, tier: 'pro', features: [], source_of_truth: 'override', sources: { override: { id: 'fixture-override' } } };
    apiAuth.get = async path => { requested.push(path); return response; };
});
test.afterEach(() => { apiAuth.get = originalGet; apiAuth._fetch = originalFetch; });
const mount = async () => { let root; await act(async () => { root = create(React.createElement(SubscriptionProvider, null, React.createElement(BootstrapAndObserve))); }); return root; };

test('server Pro override beats empty RevenueCat and grants subscribed Brighton full Weather and Monitor', async () => {
    subscribed = ['brighton'];
    const root = await mount();
    try {
        assert.equal(latest.tier, 'pro');
        assert.equal(latest.isSubscribed, true);
        assert.equal(latest.serverEntitlements.source_of_truth, 'override');
        assert.deepEqual(requested, ['entitlements/index']);
        assert.equal(root.root.findAllByType('ScrollView').length, 1);
        assert.equal(root.root.findAllByType(MonitorCard).length, 1);
        assert.equal(root.root.findAllByType('WeatherSection').length, 0);
        assert.equal(mutations, 0);
    } finally { await act(async () => root.unmount()); }
});
test('server Pro alone does not unlock a non-subscribed resort, while Premium does', async () => {
    const root = await mount();
    try {
        assert.equal(root.root.findAllByType('WeatherSection').length, 1);
        assert.equal(root.root.findAllByType(MonitorCard).length, 0);
        const subscribe = root.root.findByType('TouchableOpacity');
        assert.equal(subscribe.findByType('Text').props.children, 'Subscribe for monitor details');
        await act(async () => subscribe.props.onPress());
        assert.deepEqual(replaced, ['/tabs/rc_subscriptions']);
        assert.deepEqual(monitorRequests, []);
        response = { ...response, tier: 'premium' };
        await act(async () => latest.refreshServerEntitlements());
        assert.equal(root.root.findAllByType('ScrollView').length, 1);
        assert.equal(root.root.findAllByType(MonitorCard).length, 1);
        const monitor = root.root.findByType(MonitorCard);
        const refreshButton = monitor.findByType('TouchableOpacity');
        assert.equal(refreshButton.props.accessibilityLabel, 'Refresh saved forecast');
        assert.deepEqual(monitorRequests, ['weather/monitor?resort_id=brighton']);
        await act(async () => refreshButton.props.onPress());
        assert.deepEqual(monitorRequests, Array(2).fill('weather/monitor?resort_id=brighton'));
        assert.equal(mutations, 0);
    } finally { await act(async () => root.unmount()); }
});
test('server free is not upgraded by a prior override response and explicit refresh consumes updated authority', async () => {
    response = { version: 2, active: false, tier: 'free', features: [] };
    const root = await mount();
    try {
        assert.equal(root.root.findAllByType('WeatherSection').length, 1);
        assert.equal(latest.isSubscribed, false);
        response = { ...response, tier: 'premium', active: true, source_of_truth: 'override' };
        assert.equal(latest.tier, 'free'); // no response has been fetched yet
        await act(async () => latest.refreshServerEntitlements());
        assert.equal(latest.tier, 'premium');
        assert.equal(root.root.findAllByType('ScrollView').length, 1);
        assert.equal(requested.length, 2);
    } finally { await act(async () => root.unmount()); }
});

test('Android places the selected resort monitor in the full Weather scroll even when hourly data fails', async () => {
    hourlyAvailable = false;
    subscribed = ['brighton'];
    const root = await mount();
    try {
        const scroll = root.root.findByType('ScrollView');
        const monitor = scroll.findByType(MonitorCard);
        assert.equal(monitor.props.resortSlug, 'brighton');
        assert.equal(scroll.findAllByType('FullHourlyForecastStrip').length, 0);
        assert.equal(scroll.findAllByType('Header').length, 1);
    } finally { await act(async () => root.unmount()); }
});

test('Android retains Weather radar navigation beside the monitor', async () => {
    subscribed = ['brighton'];
    const root = await mount();
    try {
        const scroll = root.root.findByType('ScrollView');
        const radar = scroll.findAllByType('TouchableOpacity').find(button => button.findByType('Text').props.children === '🛰 View Live Radar');
        await act(async () => radar.props.onPress());
        assert.deepEqual(pushed, ['/tabs/radar']);
    } finally { await act(async () => root.unmount()); }
});
