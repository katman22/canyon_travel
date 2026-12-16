const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX }, fileName: filename
}).outputText, filename);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { create, act } = require('react-test-renderer');
const native = { View: 'View', Text: 'Text', TouchableOpacity: 'TouchableOpacity', ActivityIndicator: 'ActivityIndicator', StyleSheet: { create: x => x }, Platform: { OS: 'ios' } };
const load = Module._load;
Module._load = function (name, ...rest) { return name === 'react-native' ? native : load.call(this, name, ...rest); };
const Card = require('../components/MonitoredWeatherCard.tsx').default;
Module._load = load;
const { apiAuth } = require('../lib/apiAuth.ts');
const original = apiAuth._fetch;
const fixture = (slug = 'brighton') => ({ schema_version: 1, resort: { slug, name: slug }, availability: { state: 'available' }, monitoring: { last_evaluation_quality: 'complete', last_successful_evaluation_at: '2026-11-13T12:00:00Z' }, forecast: {
    recorded_at: '2026-11-13T12:00:00Z', source_updated_at: '2026-11-13T11:00:00Z',
    window: { start_at: '2026-11-13T12:00:00Z', end_at: '2026-11-18T12:00:00Z' },
    snowfall: { unit: 'mm', total: { state: 'complete', amount_mm: 106.68 }, buckets: [{ hours: [48,72], state: 'complete', amount_mm: null, lower_mm: 0, upper_mm: 53.34 }] },
    quality: { state: 'complete' }, freshness: { state: 'fresh', window_expired: false }, first_accumulating_snow: null
} });
const text = root => root.root.findAllByType('Text').map(node => node.children.filter(c => typeof c === 'string').join('')).join('\n');
const mount = async slug => { let root; await act(async () => { root = create(React.createElement(Card, { resortSlug: slug })); }); return root; };
test.afterEach(() => { apiAuth._fetch = original; });

test('shared native card renders exact and bounded evidence with accessible refresh on both host configurations', async () => {
    for (const platform of ['ios','android']) {
        native.Platform.OS = platform;
        apiAuth._fetch = async () => fixture();
        const root = await mount('brighton');
        try {
            assert.match(text(root), /4.2 in/);
            assert.match(text(root), /0–2.1 in \(bounded\)/);
            assert.match(text(root), /Hours from the saved forecast anchor/);
            assert.equal(root.root.findByType('TouchableOpacity').props.accessibilityRole, 'button');
            assert.equal(root.root.findByType('TouchableOpacity').props.style.minHeight, 44);
        } finally { await act(async () => root.unmount()); }
    }
});
test('failed fetch shows a retry and succeeds without replacing the rest of the Weather screen', async () => {
    let requests = 0;
    apiAuth._fetch = async () => { if (++requests === 1) throw new Error('PRIVATE TRANSPORT'); return fixture(); };
    const root = await mount('brighton');
    try {
        assert.match(text(root), /could not be loaded/);
        assert.doesNotMatch(text(root), /PRIVATE TRANSPORT/);
        await act(async () => root.root.findByType('TouchableOpacity').props.onPress());
        assert.match(text(root), /4.2 in/);
        assert.equal(requests, 2);
    } finally { await act(async () => root.unmount()); }
});
test('a rapid resort switch aborts the old request and ignores its late response', async () => {
    const pending = {};
    apiAuth._fetch = (path, options) => new Promise(resolve => {
        const slug = new URLSearchParams(path.split('?')[1]).get('resort_id');
        pending[slug] = { resolve, signal: options.signal };
    });
    const root = await mount('brighton');
    try {
        assert.equal(root.root.findAllByType('ActivityIndicator').length, 1);
        await act(async () => root.update(React.createElement(Card, { resortSlug: 'alta' })));
        assert.equal(pending.brighton.signal.aborted, true);
        await act(async () => pending.alta.resolve({ schema_version: 1, resort: { slug: 'alta' }, availability: { state: 'unavailable' }, monitoring: {}, forecast: null }));
        await act(async () => pending.brighton.resolve(fixture()));
        assert.match(text(root), /No monitored forecast/);
        assert.doesNotMatch(text(root), /4.2 in/);
    } finally { await act(async () => root.unmount()); }
});
test('stale, expired and partial evidence are labelled rather than made current or zero', async () => {
    const value = fixture();
    value.forecast.freshness = { state: 'stale', window_expired: true };
    value.forecast.quality = { state: 'partial' };
    value.forecast.snowfall.total = { state: 'partial', amount_mm: null, lower_mm: 0 };
    apiAuth._fetch = async () => value;
    const root = await mount('brighton');
    try {
        assert.match(text(root), /Historical forecast/);
        assert.match(text(root), /Unknown total · partial coverage/);
        assert.match(text(root), /Evidence quality: partial/);
    } finally { await act(async () => root.unmount()); }
});

test('an unavailable pilot snapshot renders without invented snowfall', async () => {
    apiAuth._fetch = async () => ({ schema_version: 1, resort: { slug: 'brighton', name: 'Brighton' }, availability: { state: 'unavailable', reason: 'no_snapshot' }, monitoring: {}, forecast: null });
    const root = await mount('brighton');
    try {
        assert.match(text(root), /No monitored forecast/);
        assert.doesNotMatch(text(root), /Recorded 120h total/);
        assert.equal(root.root.findByType('TouchableOpacity').props.disabled, false);
    } finally { await act(async () => root.unmount()); }
});
test('undeployed API HTTP 404 becomes an inline retry through the real authenticated transport', async () => {
    const previousFetch = global.fetch;
    apiAuth._fetch = original;
    const paths = [];
    global.fetch = async url => {
        paths.push(String(url));
        return new Response('Not Found', { status: 404 });
    };
    let root;
    try {
        root = await mount('brighton');
        assert.match(text(root), /Saved forecast could not be loaded/);
        assert.match(text(root), /Retry saved forecast/);
        assert.doesNotMatch(text(root), /Not Found|Recorded 120h total/);
        assert.equal(paths.length, 1);
        assert.ok(paths[0].endsWith('weather/monitor?resort_id=brighton'));
    } finally {
        if (root) await act(async () => root.unmount());
        global.fetch = previousFetch;
    }
});
