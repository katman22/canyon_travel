const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX }, fileName: filename
}).outputText, filename);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { create, act } = require('react-test-renderer');
const opened = [];
const native = { View: 'View', Text: 'Text', TouchableOpacity: 'TouchableOpacity', StyleSheet: { create: x => x }, Linking: { openURL: url => opened.push(url) } };
const load = Module._load;
Module._load = function (name, parent, ...rest) {
    if (name === 'react-native') return native;
    if (name === './UpdateRequiredScreen.ios') return load.call(this, './UpdateRequiredScreen.ios.tsx', parent, ...rest);
    return load.call(this, name, parent, ...rest);
};
let Screen;
try { Screen = require('../context/UpdateRequiredScreen/index.ios.ts').default; }
finally { Module._load = load; }
const texts = root => root.root.findAllByType('Text').map(node => node.children.join('')).join(' ');

test('iOS platform entry exports the real update gate and preserves source message/store URL', async () => {
    opened.length = 0;
    let root;
    await act(async () => { root = create(React.createElement(Screen, { payload: { message: 'Version 5 is required', url: 'https://apps.apple.com/app/id6752226942?test=gate' } })); });
    try {
        assert.match(texts(root), /Update Required/);
        assert.match(texts(root), /Version 5 is required/);
        await act(async () => root.root.findByType('TouchableOpacity').props.onPress());
        assert.deepEqual(opened, ['https://apps.apple.com/app/id6752226942?test=gate']);
    } finally { await act(async () => root.unmount()); }
});
test('missing optional payload uses the existing iOS store destination and update instruction', async () => {
    opened.length = 0;
    let root;
    await act(async () => { root = create(React.createElement(Screen)); });
    try {
        assert.match(texts(root), /Please update Canyon Traveller to continue/);
        await act(async () => root.root.findByType('TouchableOpacity').props.onPress());
        assert.deepEqual(opened, ['https://apps.apple.com/app/id6752226942']);
    } finally { await act(async () => root.unmount()); }
});
test('root layout uses the platform default export and keeps the forced-update gate before navigation', () => {
    const source = fs.readFileSync(path.join(__dirname, '../app/_layout.tsx'), 'utf8');
    const ast = ts.createSourceFile('_layout.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const entry = ast.statements.find(node => ts.isImportDeclaration(node) && node.moduleSpecifier.text === '@/context/UpdateRequiredScreen');
    assert.equal(entry?.importClause?.name?.text, 'UpdateRequiredScreen');
    assert.equal(entry.importClause.namedBindings, undefined);
    assert.match(source, /await apiAuth.get\("version-check"\)/);
    assert.match(source, /setUpdateRequired\(err.forceUpdate\)/);
    assert.match(source, /if \(updateRequired\) \{\s*return <UpdateRequiredScreen payload=\{updateRequired\} \/>;/);
    assert.ok(source.indexOf('if (updateRequired)') < source.indexOf('<Slot />'));
});

function loadRoot(get, events) {
    const passthrough = ({ children }) => children;
    const refreshServerEntitlements = async () => { events.push('entitlements'); };
    const mocks = {
        'react-native-reanimated': {},
        'react-native': { ...native, Platform: { OS: 'ios' } },
        'react-native-gesture-handler': { GestureHandlerRootView: 'GestureHandlerRootView' },
        'expo-router': { Slot: 'Slot' },
        'expo-status-bar': { StatusBar: 'StatusBar' },
        'expo-splash-screen': { preventAutoHideAsync: async () => {}, hideAsync: async () => {} },
        '@react-navigation/native': { ThemeProvider: passthrough, useTheme: () => ({ colors: {}, dark: false }) },
        '@/context/FontAvailability': { FontAvailabilityProvider: passthrough },
        '@/constants/palette': { LightNavTheme: {} },
        'expo-navigation-bar': {},
        '@/hooks/useOrbitronFont': { useOrbitronFont: () => ({ orbitronAvailable: true }) },
        '@/context/SubscriptionContext': { SubscriptionProvider: passthrough, useSubscription: () => ({ refreshServerEntitlements }) },
        '@/utils/bootstrapAuth': { bootstrapAuth: async () => { events.push('authentication'); } },
        '@/components/BrandedLoader': { default: 'BrandedLoader' },
        '@/lib/apiAuth': { apiAuth: { get } },
        '@/context/UpdateRequiredScreen': { default: Screen }
    };
    const rootPath = require.resolve('../app/_layout.tsx');
    delete require.cache[rootPath];
    const previousLoad = Module._load;
    Module._load = function (name, ...args) { return Object.hasOwn(mocks, name) ? mocks[name] : previousLoad.call(this, name, ...args); };
    try { return require(rootPath).default; }
    finally { Module._load = previousLoad; }
}
test('root still bootstraps authentication/version/entitlements before rendering Router Slot', async () => {
    const events = [];
    const Root = loadRoot(async path => { assert.equal(path, 'version-check'); events.push('version'); }, events);
    let root;
    await act(async () => { root = create(React.createElement(Root)); });
    try {
        assert.equal(root.root.findAllByType('Slot').length, 1);
        assert.equal(root.root.findAllByType('BrandedLoader').length, 0);
        assert.deepEqual(events.slice(0, 3), ['authentication', 'version', 'entitlements']);
    } finally { await act(async () => root.unmount()); }
});
test('server forceUpdate response renders the restored screen instead of Router navigation', async () => {
    const events = [];
    const Root = loadRoot(async () => { throw { forceUpdate: { message: 'Install the required iOS release' } }; }, events);
    let root;
    await act(async () => { root = create(React.createElement(Root)); });
    try {
        assert.match(texts(root), /Install the required iOS release/);
        assert.equal(root.root.findAllByType('Slot').length, 0);
        assert.equal(events.includes('entitlements'), false);
    } finally { await act(async () => root.unmount()); }
});
