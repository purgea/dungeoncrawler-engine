import { app, ipcMain, screen, session } from 'electron';
import { execFileSync } from 'node:child_process';
import bridge from './displayBridge.cjs?asset';
import { discoverOutputs, groupModes, matchOutput } from './displayModes.js';
import { fits, restoreWindowSize } from './windowSize.js';

export function installDisplays(state) {
    session.defaultSession.registerPreloadScript({ type: 'frame', filePath: bridge });
    const main = () => state.windows.main;
    const saved = () => state.store.get('gamePreferences') ?? {};
    let catalog = [], pending, previousDisplay, originalRate, refreshTimer, generation = 0;
    let frame = { width: 0, height: 0 }, placement = 0;
    const notify = reason => {
        if (main() && !main().isDestroyed()) main().webContents.send('display:update', reason);
    };

    async function scan() {
        const ticket = ++generation;
        const outputs = await discoverOutputs().catch(() => []);
        if (ticket !== generation || !main() || main().isDestroyed()) return;
        const displays = screen.getAllDisplays();
        const bounds = main().getBounds();
        const content = main().getContentBounds();
        if (!main().isMaximized() && !main().isFullScreen()) {
            frame = { width: bounds.width - content.width, height: bounds.height - content.height };
        }
        catalog = displays.map((display, i) => {
            const output = matchOutput(display, outputs, displays.length);
            const { width, height } = display.size;
            const scale = display.scaleFactor;
            const native = output?.active?.size ?? Math.round(width * scale) + 'x' + Math.round(height * scale);
            const modes = groupModes(output?.modes ?? []);
            const rate = output?.active?.rate || display.displayFrequency;
            modes[native] ??= rate ? [rate] : [];
            if (output?.command) {
                modes[native] = modes[native].filter(rate => output.modes.some(m => m.size === native && m.rate === rate &&
                    m.id.endsWith('+vrr') === output.active.id.endsWith('+vrr')));
            }
            const sizes = Object.keys(modes).filter(size => fits(size, display.workArea, frame));
            return { display, output, info: {
                id: String(display.id), label: output?.label || display.label || 'Display ' + (i + 1),
                native, modes, sizes, rate, canChangeRate: Boolean(output?.command),
                current: screen.getDisplayMatching(bounds).id === display.id,
            } };
        });
    }

    function setRate(command) {
        const [file, args] = command;
        execFileSync(file, args, { timeout: 3000, stdio: 'ignore' });
    }
    function resetRate() {
        if (!originalRate) return;
        // A stored single-panel GNOME layout must never replace a new multi-monitor layout.
        const [file] = originalRate.command;
        if (file === 'gdctl' && (screen.getAllDisplays().length !== 1 ||
            !catalog.some(d => d.output?.connector === originalRate.connector && d.output.command))) {
            originalRate = null;
            return;
        }
        try { setRate(originalRate.command); }
        catch (error) { console.warn('Display no longer available for rate restoration', error.message); }
        originalRate = null;
    }
    function applyRate(entry, options) {
        const { output, info } = entry;
        const rate = options.fullscreen && options.fullResolution === 'native' && options.refreshRate;
        if (!rate || !output?.command) return resetRate();
        const mode = output.modes.find(m => m.size === info.native && m.rate === rate &&
            m.id.endsWith('+vrr') === output.active.id.endsWith('+vrr'));
        if (!mode) return resetRate();
        if (originalRate && originalRate.connector !== output.connector) resetRate();
        if (originalRate?.applied === mode.id) return;
        const restore = output.command(output.active.id);
        setRate(output.command(mode.id));
        originalRate = { connector: output.connector, command: originalRate?.command ?? restore, applied: mode.id };
    }

    function apply(options) {
        const window = main();
        if (!window || window.isDestroyed()) return;
        const entry = catalog.find(d => d.info.id === options.monitor) ?? catalog.find(d => d.info.current) ?? catalog[0];
        if (!entry) return;
        if (options.monitor && options.monitor !== entry.info.id) {
            options = { ...options, resolution: 'maximized', refreshRate: 0 };
        }
        const { display, info } = entry;
        const size = info.sizes.includes(options.resolution) ? options.resolution : 'maximized';
        const moving = screen.getDisplayMatching(window.getBounds()).id !== display.id;
        const fullscreen = options.fullscreen === true;
        applyRate(entry, options);
        const token = ++placement;
        const position = () => {
            if (window.isDestroyed() || token !== placement) return;
            if (fullscreen) {
                if (moving) window.setBounds(display.bounds);
                window.setFullScreen(true);
            } else restoreWindowSize(window, screen, size, display);
        };
        // Wayland emits the state event before restoring the frame and bounds.
        const afterRestore = () => setTimeout(position, 180);
        if (window.isFullScreen()) {
            if (fullscreen && !moving) return;
            window.once('leave-full-screen', afterRestore);
            window.setFullScreen(false);
        } else if (window.isMaximized() && (moving || (!fullscreen && size !== 'maximized'))) {
            window.once('unmaximize', afterRestore);
            window.unmaximize();
        } else position();
    }

    function restoreSaved(options = saved()) {
        try { apply(options); }
        catch (error) {
            console.warn('Falling back to desktop timing', error.message);
            apply({ ...options, refreshRate: 0 });
        }
    }

    function revert() {
        if (!pending) return;
        clearTimeout(pending);
        pending = null;
        try {
            resetRate();
            restoreSaved(previousDisplay);
        } finally { notify('reverted'); }
    }

    function handle(name, callback) {
        ipcMain.handle('display:' + name, (event, ...args) => {
            const origin = new URL(event.senderFrame.url).origin;
            if (event.sender !== main()?.webContents || event.senderFrame !== event.sender.mainFrame ||
                !['http://127.0.0.1:' + state.phpPort, 'http://localhost:' + state.phpPort].includes(origin)) {
                throw new Error('Only the game window can change displays');
            }
            return callback(...args);
        });
    }
    handle('list', async () => {
        await scan();
        return catalog.map(d => d.info);
    });
    handle('preview', options => {
        if (pending || !catalog.some(d => d.info.id === options.monitor)) throw new Error('Display unavailable');
        previousDisplay = { ...saved(), monitor: String(screen.getDisplayMatching(main().getBounds()).id) };
        pending = setTimeout(revert, 15000);
        const deadline = Date.now() + 15000;
        try { apply(options); } catch (error) { revert(); throw error; }
        return deadline;
    });
    handle('revert', revert);
    state.store.onDidChange('gamePreferences', () => {
        clearTimeout(pending);
        pending = null;
    });
    app.on('browser-window-created', (_, window) => {
        window.webContents.once('did-finish-load', async () => {
            if (window !== main()) return;
            await scan();
            if (!pending) restoreSaved();
        });
    });
    const refresh = () => {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(async () => {
            await scan();
            if (pending) revert();
            if (saved().monitor && !catalog.some(d => d.info.id === saved().monitor)) {
                apply({ ...saved(), resolution: 'maximized', refreshRate: 0 });
            }
            notify('changed');
        }, 300);
    };
    screen.on('display-added', refresh);
    screen.on('display-removed', refresh);
    screen.on('display-metrics-changed', (_, display, changes) => {
        if (changes.some(key => ['bounds', 'scaleFactor', 'rotation'].includes(key))) refresh();
    });
    app.on('before-quit', resetRate);
    app.on('window-all-closed', resetRate);
}
