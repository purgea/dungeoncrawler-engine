import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const query = async (file, args) => (await run(file, args, {
    timeout: 4000, windowsHide: true, env: { ...process.env, LC_ALL: 'C.UTF-8' },
})).stdout;

export function parseModes(text) {
    const outputs = [];
    let output;
    for (const line of text.split(/\r?\n/)) {
        const header = line.match(/Monitor (\S+) \((.*)\)/) || line.match(/^(\S+) connected\b/) || line.match(/^DISPLAY (\S+)/);
        if (header) {
            output = { connector: header[1], label: header[2], modes: [] };
            outputs.push(output);
        } else if (/^\S+ disconnected/.test(line)) output = null;
        if (!output) continue;
        const mode = line.match(/(\d+x\d+)@([\d.]+)(\+vrr)?/);
        if (mode) {
            output.modes.push({ size: mode[1], rate: Number(mode[2]), id: mode[0] });
        } else {
            const row = line.match(/^\s+(\d+x\d+)\s+(.+)/);
            if (row) for (const token of row[2].split(/\s+/)) {
                const rate = parseFloat(token);
                if (rate) output.modes.push({ size: row[1], rate, id: token.replace(/[+*]/g, ''), current: token.includes('*') });
            }
        }
    }
    return outputs;
}

export function groupModes(modes) {
    const groups = {};
    for (const { size, rate } of modes) {
        const rates = groups[size] ??= [];
        if (rate > 0 && !rates.includes(rate)) rates.push(rate);
    }
    for (const rates of Object.values(groups)) rates.sort((a, b) => b - a);
    return groups;
}

// EnumDisplaySettingsW fills a DEVMODEW (220 bytes) for each attached display.
const windows = String.raw`
Add-Type -AssemblyName System.Windows.Forms
Add-Type 'using System.Runtime.InteropServices;
public class Modes {
    [DllImport("user32.dll", CharSet=CharSet.Unicode)]
    public static extern bool EnumDisplaySettingsW(string device, int index, [In,Out] byte[] mode);
}'
foreach ($screen in [System.Windows.Forms.Screen]::AllScreens) {
    "DISPLAY " + $screen.DeviceName + " " + $screen.Bounds.X + " " + $screen.Bounds.Y
    $mode = New-Object byte[] 220
    $mode[68] = 220
    for ($i=0; [Modes]::EnumDisplaySettingsW($screen.DeviceName,$i,$mode); $i++) {
        "{0}x{1}@{2}" -f [BitConverter]::ToInt32($mode,172),[BitConverter]::ToInt32($mode,176),[BitConverter]::ToInt32($mode,184)
    }
}`;

const mac = `
ObjC.import('AppKit');
ObjC.import('CoreGraphics');
const lines = [];
const screens = $.NSScreen.screens;
for (let i=0; i<screens.count; i++) {
    const id = screens.objectAtIndex(i).deviceDescription.objectForKey('NSScreenNumber').unsignedIntValue;
    lines.push('DISPLAY '+id);
    const modes = $.CGDisplayCopyAllDisplayModes(id, null);
    for (let j=0; j<$.CFArrayGetCount(modes); j++) {
        const m = $.CFArrayGetValueAtIndex(modes,j);
        lines.push($.CGDisplayModeGetWidth(m)+'x'+$.CGDisplayModeGetHeight(m)+'@'+$.CGDisplayModeGetRefreshRate(m));
    }
}
lines.join('\\n')`;

export async function discoverOutputs() {
    if (process.platform === 'win32') {
        const text = await query('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', windows]);
        return parseModes(text).map((output, i) => {
            const [, , x, y] = text.split(/\r?\n/).filter(line => line.startsWith('DISPLAY '))[i].split(' ');
            return { ...output, x: Number(x), y: Number(y) };
        });
    }
    if (process.platform === 'darwin') return parseModes(await query('osascript', ['-l', 'JavaScript', '-e', mac]));
    if (process.env.XDG_SESSION_TYPE === 'wayland') {
        const [text, current] = await Promise.all([query('gdctl', ['show', '--modes']), query('gdctl', ['show'])]);
        const outputs = parseModes(text);
        for (const segment of text.split('Logical monitor #').slice(1)) {
            const position = segment.match(/Position: \((-?\d+), (-?\d+)\)/);
            const output = outputs.find(o => segment.includes(o.connector + ' ('));
            if (!position || !output) continue;
            output.x = Number(position[1]);
            output.y = Number(position[2]);
            const scale = segment.match(/Scale: ([\d.]+)/)?.[1];
            const active = parseModes(current).find(o => o.connector === output.connector)?.modes[0];
            // Only reapply a simple single-output layout. Never replace a mirrored or extended setup.
            if (outputs.length === 1 && scale && active && segment.includes('Transform: normal') && !output.x && !output.y) {
                output.active = active;
                output.command = id => ['gdctl', ['set', '--logical-monitor', '--primary', '--scale', scale, '--monitor', output.connector, '--mode', id]];
            }
        }
        return outputs.filter(o => o.x !== undefined);
    }
    const text = await query('xrandr', ['--query']);
    const outputs = parseModes(text);
    for (const output of outputs) {
        const line = text.split('\n').find(l => l.startsWith(output.connector + ' connected'));
        const position = line?.match(/\d+x\d+\+(-?\d+)\+(-?\d+)/);
        if (!position) continue;
        output.x = Number(position[1]);
        output.y = Number(position[2]);
        output.active = output.modes.find(m => m.current);
        if (output.active) output.command = id => ['xrandr', ['--output', output.connector, '--mode', output.active.size, '--rate', id]];
    }
    return outputs.filter(o => o.x !== undefined);
}

export function matchOutput(display, outputs, count) {
    if (count === 1 && outputs.length === 1) return outputs[0];
    return outputs.find(o => o.connector === String(display.id) || o.connector === display.label)
        ?? outputs.find(o => o.x === display.bounds.x && o.y === display.bounds.y);
}
