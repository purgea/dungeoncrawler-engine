import NativePHP from '#plugin';
import state from '../../electron-plugin/dist/server/state.js';
import { app } from 'electron';
import { installDisplays } from './displays.js';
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

app.whenReady().then(() => installDisplays(state));
NativePHP.bootstrap(app, defaultIcon, phpBinary, certificate, appPath);
