const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, fileName: filename
}).outputText, filename);
const { snowLabel, outlookNotice, savedTime } = require('../lib/weatherMonitorPresentation.ts');
const { fetchWeatherMonitor } = require('../lib/weatherMonitor.ts');
const { apiAuth } = require('../lib/apiAuth.ts');
const amount = (extra = {}) => ({ state: 'complete', amount_mm: null, lower_mm: null, upper_mm: null, ...extra });
test('explicit zero is distinct from null, unknown and partial', () => {
    assert.equal(snowLabel(amount({ amount_mm: 0 })), '0 in');
    assert.equal(snowLabel(amount()), 'Unknown');
    assert.equal(snowLabel(amount({ state: 'unknown', amount_mm: 0 })), 'Unknown');
    assert.equal(snowLabel(amount({ state: 'partial', lower_mm: 0 })), 'Unknown total · partial coverage');
    assert.equal(snowLabel(null), 'Unknown');
});
test('six-hour allocation bounds are retained, never averaged', () => {
    assert.equal(snowLabel(amount({ lower_mm: 0, upper_mm: 53.34 })), '0–2.1 in (bounded)');
    assert.equal(snowLabel(amount({ state: 'partial', lower_mm: 25.4 })), 'At least 1 in · partial coverage');
    assert.equal(snowLabel(amount({ amount_mm: 106.68 })), '4.2 in');
});
test('bad numeric evidence never becomes zero', () => {
    for (const value of ['0', NaN, Infinity, -1, undefined]) assert.equal(snowLabel(amount({ amount_mm: value })), 'Unknown');
});
test('freshness and expiry label saved evidence, not a new rolling forecast', () => {
    const summary = { availability: { state: 'available' }, forecast: { freshness: { state: 'fresh', window_expired: false }, quality: { state: 'complete' } } };
    assert.match(outlookNotice(summary), /not observed/);
    summary.forecast.freshness.state = 'stale';
    assert.match(outlookNotice(summary), /Stale source/);
    summary.forecast.freshness.window_expired = true;
    assert.match(outlookNotice(summary), /Historical forecast/);
    assert.match(outlookNotice({ availability: { state: 'unavailable' }, monitoring: {}, forecast: null }), /No monitored forecast/);
    assert.equal(savedTime('bad'), 'Not recorded');
});
test('client reuses authenticated transport, resort slug and cancellation signal', async () => {
    const original = apiAuth._fetch;
    const signal = new AbortController().signal;
    apiAuth._fetch = async (path, options) => {
        assert.equal(path, 'weather/monitor?resort_id=brighton');
        assert.equal(options.signal, signal);
        assert.equal(options.method, 'GET');
        return { schema_version: 1, resort: { slug: 'brighton' }, availability: { state: 'unavailable' }, monitoring: {}, forecast: null };
    };
    try { assert.equal((await fetchWeatherMonitor('brighton', signal)).forecast, null); } finally { apiAuth._fetch = original; }
});
test('wrong resort, incompatible version and incomplete payloads are rejected', async () => {
    const original = apiAuth._fetch;
    try {
        for (const value of [null, { schema_version: 2 }, { schema_version: 1, resort: { slug: 'brighton' }, availability: { state: 'unavailable' }, forecast: {} }, { schema_version: 1, resort: { slug: 'alta' } },
            { schema_version: 1, resort: { slug: 'brighton' }, availability: { state: 'available' }, forecast: {} }]) {
            apiAuth._fetch = async () => value;
            await assert.rejects(fetchWeatherMonitor('brighton'));
        }
    } finally { apiAuth._fetch = original; }
});

test('authenticated Android client preserves the Rails Brighton summary and all four saved buckets', async () => {
    // Values asserted by Api::V1::WeatherMonitorsControllerTest in the API reference.
    const buckets = [[0, 24], [24, 48], [48, 72], [72, 120]].map(hours => ({
        ...amount({ state: 'unknown' }), hours,
    }));
    buckets[2] = { ...amount({ lower_mm: 0, upper_mm: 53.34 }), hours: [48, 72] };
    const snapshot = {
        schema_version: 1, resort: { slug: 'brighton', name: 'Brighton' },
        availability: { state: 'available', reason: null }, monitoring: {},
        forecast: {
            window: { start_at: '2026-11-13T12:00:00Z', end_at: '2026-11-18T12:00:00Z' },
            snowfall: { unit: 'mm', total: amount({ amount_mm: 106.68 }), buckets },
            quality: { state: 'complete' }, freshness: { state: 'fresh', window_expired: false },
        },
    };
    const originalFetch = global.fetch;
    apiAuth.setToken('android-test-session');
    try {
        global.fetch = async (url, init) => {
            assert.ok(String(url).endsWith('weather/monitor?resort_id=brighton'));
            assert.equal(init.headers.Authorization, 'Bearer android-test-session');
            return Response.json(snapshot);
        };
        const { forecast } = await fetchWeatherMonitor('brighton');
        assert.deepEqual(forecast.snowfall.buckets.map(row => row.hours), [[0, 24], [24, 48], [48, 72], [72, 120]]);
        assert.equal(snowLabel(forecast.snowfall.total), '4.2 in');
        assert.equal(snowLabel(forecast.snowfall.buckets[2]), '0–2.1 in (bounded)');
        assert.deepEqual(forecast.window, snapshot.forecast.window);
    } finally {
        apiAuth.setToken(undefined);
        global.fetch = originalFetch;
    }
});
