import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModes, groupModes, matchOutput } from '../../nativephp/electron/src/main/displayModes.js';
import { fits } from '../../nativephp/electron/src/main/windowSize.js';
import { normalizeSettings } from '../../resources/js/game/RunState.js';

test('GNOME rates retain precision and variable refresh duplicates collapse', () => {
    const [panel, external] = parseModes(`└──Monitor eDP-1 (Panel)
       ├──1920x1080@59.934
       ├──1920x1080@60.001+vrr
       └──1920x1080@60.001
└──Monitor HDMI-1 (Projector)
       └──1368x768@59.882`);
    assert.deepEqual(groupModes(panel.modes), { '1920x1080': [60.001, 59.934] });
    assert.equal(external.connector, 'HDMI-1');
    assert.equal(matchOutput({ label: 'HDMI-1' }, [panel, external], 2), external);
});

test('X11 separates outputs and recognizes current rate', () => {
    const [output] = parseModes(`HDMI-1 connected primary 1920x1080+0+0
   1920x1080  60.00*+ 59.94
   1280x720   60.00
DP-1 disconnected`);
    assert.equal(output.modes.find(mode => mode.current).rate, 60);
    assert.deepEqual(groupModes(output.modes)['1920x1080'], [60, 59.94]);
});

test('native helper output preserves modes even when rate is unknown', () => {
    const [display] = parseModes('DISPLAY 94\n3456x2234@0\n1920x1080@120');
    assert.deepEqual(groupModes(display.modes), { '3456x2234': [], '1920x1080': [120] });
});

test('work area includes frame cost and settings accept discovered sizes outside old presets', () => {
    const area = { width: 1400, height: 800 };
    assert(fits('1368x768', area));
    assert(!fits('1368x768', area, { width: 10, height: 40 }));
    const options = { resolution: '1368x768', fullResolution: '1680x1050', monitor: '94', refreshRate: 59.934 };
    const saved = normalizeSettings(options);
    for (const key in options) assert.equal(saved[key], options[key]);
    assert.equal(normalizeSettings({ resolution: 'NaNx0' }).resolution, 'maximized');
});
