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
    if (name === '@/components/ObservedSnowpack.android') return load.call(this, require.resolve('../components/ObservedSnowpack.android.tsx'));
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
        const subscribe = root.root.findAllByType('TouchableOpacity').find(button => button.findByType('Text').props.children === 'Subscribe for monitor details');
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


const snowClient = require('../lib/snowObservations.ts');
const toggle = root => root.root.findByProps({ accessibilityLabel: 'Weather Stations' });
const words = root => root.root.findAllByType('Text').map(n => n.children.join('')).join('\n');
const reading = value => ({value, unit:'in', observed_at:'2026-12-26T21:00:00Z', quality:'validated_raw', value_status:'present'});
const series = (value, ordinal=1) => ({series:{ordinal,height_depth:null,duration:'HOURLY',period_ref:'END'},status:'available',latest:reading(value),last_reportable:null,change_12h:{value:0,unit:'in',from_at:'2026-12-26T09:00:00Z',to_at:'2026-12-26T21:00:00Z'},change_24h:{value:-2,unit:'in',from_at:'2026-12-25T21:00:00Z',to_at:'2026-12-26T21:00:00Z'}});
const sample = slug => ({schema_version:1,generated_at:'2026-12-26T22:00:00Z',resort:{slug,name:slug},stations:[{id:1,name:'Station A',location_description:'Upper basin',triplet:'366:UT:SNTL',elevation:{value:8790,unit:'ft'},source:'NRCS SNOTEL',snow_depth_series:[series(0),series(18.5,2)],snow_water_equivalent_series:[series(6.5)]},{id:2,name:'Station B',location_description:null,triplet:'1308:UT:SNTL',elevation:null,source:'NRCS SNOTEL',snow_depth_series:[],snow_water_equivalent_series:[]}]});
for (const tier of ['standard','premium']) test(`station observations load only on expansion for ${tier}`, async t => {
    response = {...response,tier};
    const fetchSnow = t.mock.method(snowClient,'fetchSnowObservations',async slug => sample(slug));
    const root=await mount();
    try {
        assert.equal(toggle(root).props.accessibilityState.expanded,false);
        assert.equal(fetchSnow.mock.callCount(),0);
        await act(async()=>toggle(root).props.onPress());
        assert.equal(fetchSnow.mock.callCount(),1);
        assert.equal(fetchSnow.mock.calls[0].arguments[0],'brighton');
        for (const part of ['Station A','Station B','Snow depth: 0.0 in','Snow depth: 18.5 in','12-hour snow depth change: 0.0 in','24-hour snow depth change: -2.0 in','Upper basin','Sensor 1','Sensor 2','NRCS SNOTEL']) assert.ok(words(root).includes(part),part);
        assert.doesNotMatch(words(root),/snowfall: -2|Snow water equivalent/);
    } finally {await act(async()=>root.unmount());}
});
test('resort switch ignores late response, retry handles error and empty result',async t=>{
    response = {...response, tier:'standard'};
    let finish; let attempts=0;
    t.mock.method(snowClient,'fetchSnowObservations',slug=>slug==='brighton'?new Promise(resolve=>{finish=resolve;}):++attempts===1?Promise.reject(Error('offline')):Promise.resolve({...sample(slug),stations:[]}));
    const root=await mount();
    try {
        await act(async()=>toggle(root).props.onPress());
        assert.match(words(root),/Loading station observations/);
        selection.resort={...resort,slug:'solitude',resort_id:'solitude'};
        await act(async()=>root.update(React.createElement(SubscriptionProvider,null,React.createElement(BootstrapAndObserve))));
        assert.equal(toggle(root).props.accessibilityState.expanded,false);
        await act(async()=>finish(sample('brighton')));
        assert.doesNotMatch(words(root),/Station A/);
        await act(async()=>toggle(root).props.onPress());
        assert.match(words(root),/could not be loaded/);
        const retry=root.root.findAllByType('TouchableOpacity').find(x=>x.findByType('Text').props.children==='Retry observations');
        await act(async()=>retry.props.onPress());
        assert.match(words(root),/No associated SNOTEL stations/);
    } finally {selection.resort=resort; await act(async()=>root.unmount());}
});
test('unreportable current reading and earlier reportable reading remain separate',async t=>{
    response = {...response, tier:'standard'};
    const data=sample('brighton'); const row=data.stations[0].snow_depth_series[0];
    row.status='current_unreportable'; row.latest=reading(null); row.latest.value_status='null'; row.last_reportable=reading(39); row.change_12h=null; row.change_24h=null;
    t.mock.method(snowClient,'fetchSnowObservations',async()=>data);
    const root=await mount(); try {await act(async()=>toggle(root).props.onPress()); const text=words(root); assert.match(text,/Snow depth: Unavailable/); assert.match(text,/Earlier reportable observation: 39.0 in/); assert.match(text,/12-hour snow depth change: Unavailable/); assert.match(text,/24-hour snow depth change: Unavailable/);} finally {await act(async()=>root.unmount());}
});
test('station client requests deployed authenticated route and rejects invalid responses',async()=>{
    let request;
    apiAuth._fetch=async(path,options)=>{request={path,options}; return sample('brighton');};
    assert.equal((await snowClient.fetchSnowObservations('brighton')).stations.length,2);
    assert.equal(request.path,'resorts/brighton/snow_observations'); assert.equal(request.options.method,'GET');
    apiAuth._fetch=async()=>({...sample('other')}); await assert.rejects(()=>snowClient.fetchSnowObservations('brighton'));
    apiAuth._fetch=async()=>({...sample('brighton'),schema_version:2}); await assert.rejects(()=>snowClient.fetchSnowObservations('brighton'));
});

 test('single sensor hides its identifier and blank station locations are hidden', async t => {
    response = {...response, tier:'standard'};
    const data=sample('brighton'); data.stations[0].snow_depth_series=[series(12)]; data.stations[0].location_description='  ';
    t.mock.method(snowClient,'fetchSnowObservations',async()=>data); const root=await mount();
    try { await act(async()=>toggle(root).props.onPress()); assert.doesNotMatch(words(root),/Sensor 1|Upper basin|Snow water equivalent/); assert.match(words(root),/Snow depth: 12.0 in/); } finally {await act(async()=>root.unmount());}
});

test('free users cannot open or request station observations', async t => {
    response = {...response, tier:'free'}; const fetchSnow=t.mock.method(snowClient,'fetchSnowObservations');
    const root=await mount(); try {assert.equal(root.root.findAllByProps({accessibilityLabel:'Weather Stations'}).length,0); assert.equal(fetchSnow.mock.callCount(),0);} finally {await act(async()=>root.unmount());}
});
test('signed 12-hour change preserves positive, negative, zero and unavailable', async t => {
    response = {...response,tier:'standard'}; const data=sample('brighton');
    data.stations[0].snow_depth_series=[1,-1,0,null].map((value,i)=>({...series(20,i+1),change_12h:value===null?null:{value,unit:'in',from_at:'2026-12-26T09:00:00Z',to_at:'2026-12-26T21:00:00Z'}}));
    t.mock.method(snowClient,'fetchSnowObservations',async()=>data); const root=await mount();
    try {await act(async()=>toggle(root).props.onPress()); for(const part of ['+1.0 in','-1.0 in','12-hour snow depth change: 0.0 in','12-hour snow depth change: Unavailable']) assert.ok(words(root).includes(part),part);} finally {await act(async()=>root.unmount());}
});
