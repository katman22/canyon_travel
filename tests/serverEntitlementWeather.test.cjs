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
const native = { Platform: { OS: 'ios' }, AppState: { addEventListener: () => ({ remove() {} }) }, View: 'View', ImageBackground: 'ImageBackground', Text: 'Text', TouchableOpacity: 'TouchableOpacity', StyleSheet: style, StatusBar: { currentHeight: 0 } };
const chain = { onBegin() { return this; }, onFinalize() { return this; } };
const mocks = {
    'react-native': native,
    'react-native-reanimated': { runOnJS: fn => fn },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ top: 0 }) },
    '@react-navigation/native': { useTheme: () => ({ colors: {} }) },
    'expo-router': { router: {} },
    '@/hooks/useRevenueCat': { useRevenueCat: () => rc },
    '@/lib/events': { PrefsEvents: { emit: () => {} }, EVENTS: {} },
    '@/lib/homeResorts': { fetchHomeResorts: homes, updateHomeResorts: async () => { mutations++; } },
    'react-native-purchases': {},
    '@/lib/apiAuth': { apiAuth },
    '@/assets/styles/styles': { default: () => ({ defaultBackground: {} }) },
    '@/hooks/UseRemoteService': {
        fetchAlerts: async () => ({}), fetchHourlyWeather: async () => ({ periods: [] }),
        fetchDailyWeather: async () => ({ forecasts: [] }), fetchSunriseSunSet: async () => ({}),
        fetchDiscussion: async () => ({ discussion: { short_term: '', long_range: '' } })
    },
    '@/context/ResortContext': { useSelectedResort: () => selection },
    '@/components/BrandedLoader': { default: 'BrandedLoader' },
    '@/components/FloatingSettingsButton': { default: 'FloatingSettingsButton' },
    '@/components/MonitoredWeatherCard': { default: 'MonitoredWeatherCard' },
    '@/lib/access': { effectiveAccess },
    '@gorhom/bottom-sheet': { default: 'BottomSheet', BottomSheetScrollView: 'BottomSheetScrollView' },
    '@/components/FullSubs': { default: 'FullSubs' },
    '@/components/PreviewSubs': { default: 'PreviewSubs' },
    'react-native-gesture-handler': { Gesture: { Native: () => chain } }
};
const load = Module._load;
Module._load = function (name, ...args) {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name === '@/lib/entitlements') return load.call(this, require.resolve('../lib/entitlements.ts'));
    if (name === '@/context/SubscriptionContext') return load.call(this, require.resolve('../context/SubscriptionContext.tsx'));
    // The source Weather route includes this asset; host tests need no PNG decoder.
    if (name.startsWith('@/assets/') && name.endsWith('.png')) return 1;
    return load.call(this, name, ...args);
};
let SubscriptionProvider, useSubscription, Weather;
try {
    ({ SubscriptionProvider, useSubscription } = require('../context/SubscriptionContext.tsx'));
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
test.beforeEach(() => {
    latest = undefined; requested = []; mutations = 0; subscribed = [];
    response = { version: 2, active: true, tier: 'pro', features: [], source_of_truth: 'override', sources: { override: { id: 'fixture-override' } } };
    apiAuth.get = async path => { requested.push(path); return response; };
});
test.afterEach(() => { apiAuth.get = originalGet; });
const mount = async () => { let root; await act(async () => { root = create(React.createElement(SubscriptionProvider, null, React.createElement(BootstrapAndObserve))); }); return root; };

test('server Pro override beats empty RevenueCat and grants subscribed Brighton full Weather and Monitor', async () => {
    subscribed = ['brighton'];
    const root = await mount();
    try {
        assert.equal(latest.tier, 'pro');
        assert.equal(latest.isSubscribed, true);
        assert.equal(latest.serverEntitlements.source_of_truth, 'override');
        assert.deepEqual(requested, ['entitlements/index']);
        assert.equal(root.root.findAllByType('FullSubs').length, 1);
        assert.equal(root.root.findAllByType('MonitoredWeatherCard').length, 1);
        assert.equal(root.root.findAllByType('PreviewSubs').length, 0);
        assert.equal(mutations, 0);
    } finally { await act(async () => root.unmount()); }
});
test('server Pro alone does not unlock a non-subscribed resort, while Premium does', async () => {
    const root = await mount();
    try {
        assert.equal(root.root.findAllByType('PreviewSubs').length, 1);
        assert.equal(root.root.findAllByType('MonitoredWeatherCard').length, 0);
        response = { ...response, tier: 'premium' };
        await act(async () => latest.refreshServerEntitlements());
        assert.equal(root.root.findAllByType('FullSubs').length, 1);
        assert.equal(root.root.findAllByType('MonitoredWeatherCard').length, 1);
        assert.equal(mutations, 0);
    } finally { await act(async () => root.unmount()); }
});
test('server free is not upgraded by a prior override response and explicit refresh consumes updated authority', async () => {
    response = { version: 2, active: false, tier: 'free', features: [] };
    const root = await mount();
    try {
        assert.equal(root.root.findAllByType('PreviewSubs').length, 1);
        assert.equal(latest.isSubscribed, false);
        response = { ...response, tier: 'premium', active: true, source_of_truth: 'override' };
        assert.equal(latest.tier, 'free'); // no response has been fetched yet
        await act(async () => latest.refreshServerEntitlements());
        assert.equal(latest.tier, 'premium');
        assert.equal(root.root.findAllByType('FullSubs').length, 1);
        assert.equal(requested.length, 2);
    } finally { await act(async () => root.unmount()); }
});
