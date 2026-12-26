const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
process.env.TZ = 'America/Denver';
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const { observationTime, changePeriod } = require('../lib/stationTime.ts');
const now = new Date('2026-12-26T21:00:00Z');

test('observation times use local time, include minutes, and omit only the current year', () => {
    assert.equal(observationTime('2026-12-26T21:00:00Z', now), 'Dec 26, 2:00 PM');
    assert.equal(observationTime('2025-12-26T21:09:00Z', now), 'Dec 26, 2025, 2:09 PM');
    assert.equal(observationTime(null, now), 'Unavailable');
    assert.equal(observationTime('invalid', now), 'Unavailable');
});
test('change periods retain nonzero minutes and distinguish years', () => {
    assert.equal(changePeriod('2026-12-25T21:00:00Z', '2026-12-26T21:00:00Z', now), 'Dec 25, 2 PM – Dec 26, 2 PM');
    assert.equal(changePeriod('2026-12-25T21:05:00Z', '2026-12-26T21:30:00Z', now), 'Dec 25, 2:05 PM – Dec 26, 2:30 PM');
    assert.equal(changePeriod('2025-12-31T23:00:00Z', '2026-01-01T08:00:00Z', now), 'Dec 31, 2025, 4 PM – Jan 1, 2026, 1 AM');
    assert.equal(changePeriod('2025-12-25T21:00:00Z', '2025-12-26T21:00:00Z', now), 'Dec 25, 2025, 2 PM – Dec 26, 2025, 2 PM');
    assert.equal(changePeriod(null, 'invalid', now), 'Unavailable – Unavailable');
});
