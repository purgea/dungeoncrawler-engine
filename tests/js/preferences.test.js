import test from 'node:test';
import assert from 'node:assert/strict';
import { channelGain, defaultKeys, normalizeSettings, readSettings, saveSettings } from '../../resources/js/game/RunState.js';

test('existing graphics, mute and sensitivity survive upgrading settings', () => {
    const graphics = { quality: 'quality', antialias: true };
    const old = { muted: true, sensitivity: 0.21, graphics };
    assert.deepEqual(normalizeSettings(old), { ...normalizeSettings(), ...old });
});

test('invalid or conflicting controls recover and unsafe ranges are bounded', () => {
    const keys = { ...defaultKeys, forward: defaultKeys.back };
    const result = normalizeSettings({ keys, fov: 500, effects: -20, master: null, bob: 'false' });
    assert.deepEqual(result.keys, defaultKeys);
    assert.deepEqual([result.fov, result.effects, result.master, result.bob], [100, 0, 100, true]);
    assert.deepEqual(normalizeSettings({ keys: { ...keys, forward: 'Escape' } }).keys, defaultKeys);
});

test('music and effects share master and mute while retaining separate levels', () => {
    const mix = normalizeSettings({ master: 50, music: 20, effects: 80 });
    assert.equal(channelGain(mix, 'music'), 0.1);
    assert.equal(channelGain(mix, 'effects'), 0.4);
    mix.muted = true;
    assert.equal(channelGain(mix, 'music'), 0);
    assert.equal(channelGain(mix, 'effects'), 0);
});

test('preferences survive a storage round trip and damaged data recovers', t => {
    const storage = new Map();
    globalThis.localStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) };
    t.after(() => delete globalThis.localStorage);
    const values = normalizeSettings({ keys: { ...defaultKeys, forward: 'ArrowUp' }, bob: false, music: 0, fov: 91 });
    saveSettings(values);
    assert.deepEqual(readSettings(), values);
    storage.set([...storage.keys()][0], 'broken');
    assert.deepEqual(readSettings(), normalizeSettings());
});
