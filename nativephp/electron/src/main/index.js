import NativePHP from '#plugin';
import state from '../../electron-plugin/dist/server/state.js';
import { app, screen } from 'electron';
import { restoreWindowSize } from './windowSize.js';
import path from 'path';

// Inherit User's PATH in Process & ChildProcess
import fixPath from 'fix-path';
fixPath();

const buildPath = path.resolve(import.meta.dirname, import.meta.env.MAIN_VITE_NATIVEPHP_BUILD_PATH);
const defaultIcon = path.join(buildPath, 'icon.png');
const certificate = path.join(buildPath, 'cacert.pem');

const executable = process.platform === 'win32' ? 'php.exe' : 'php';
const phpBinary = path.join(buildPath, 'php', executable);
const appPath = path.join(buildPath, 'app');

// NativePHP shows the main window after the first page loads.
app.on('browser-window-created', (_, window) => {
    const restore = () => {
        if (window === state.windows.main) {
            restoreWindowSize(window, screen, state.store.get('gamePreferences')?.resolution);
        }
    };
    window.webContents.once('did-finish-load', restore);
    window.on('leave-full-screen', restore);
});

state.store.onDidChange('gamePreferences', (preferences, previous) => {
    const window = state.windows.main;
    if (!window || window.isDestroyed() || !preferences) return;
    if (window.isFullScreen() !== preferences.fullscreen) {
        // Wait for leave-full-screen before resizing the restored window.
        window.setFullScreen(preferences.fullscreen === true);
    } else if (!preferences.fullscreen && preferences.resolution !== previous?.resolution) {
        restoreWindowSize(window, screen, preferences.resolution);
    }
});

NativePHP.bootstrap(app, defaultIcon, phpBinary, certificate, appPath);
