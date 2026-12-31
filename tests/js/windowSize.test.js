import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { restoreWindowSize } from '../../nativephp/electron/src/main/windowSize.js';
import { normalizeSettings } from '../../resources/js/game/RunState.js';

const screen = {
    getDisplayMatching: () => ({ workArea: { x: -1920, y: 0, width: 1920, height: 1040 } }),
};

function createWindow() {
    return Object.assign(new EventEmitter(), {
        maximized: false,
        isDestroyed: () => false,
        isFullScreen: () => false,
        isMaximized() { return this.maximized; },
        maximize() { this.maximized = true; },
        unmaximize() { this.maximized = false; },
        getBounds: () => ({ width: 1296, height: 760 }),
        getContentBounds: () => ({ width: 1280, height: 720 }),
        setBounds(bounds) { this.bounds = bounds; },
    });
}

test('old and invalid settings default to maximized', () => {
    for (const resolution of [undefined, '400x400', 'maximized']) {
        const window = createWindow();
        restoreWindowSize(window, screen, normalizeSettings({ resolution }).resolution);
        assert.equal(window.maximized, true);
    }
});

test('fixed viewport waits for unmaximize and centers on the current monitor', () => {
    const window = createWindow();
    window.maximize();
    const saved = normalizeSettings({ resolution: '1600x900', fullscreen: true });
    restoreWindowSize(window, screen, saved.resolution);
    assert.equal(window.bounds, undefined);
    window.emit('unmaximize');
    assert.deepEqual(window.bounds, { x: -1768, y: 50, width: 1616, height: 940 });
});

test('a resolution larger than the work area maximizes without changing the preference', () => {
    const window = createWindow();
    const saved = normalizeSettings({ resolution: '1920x1080' });
    restoreWindowSize(window, screen, saved.resolution);
    assert.equal(window.maximized, true);
    assert.equal(saved.resolution, '1920x1080');
});
