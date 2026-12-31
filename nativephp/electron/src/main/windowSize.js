export const windowSizes = [
    '1024x576', '1152x648', '1280x720', '1280x800', '1366x768',
    '1440x900', '1600x900', '1920x1080', '1920x1200', '2560x1440', '3840x2160',
];

export function restoreWindowSize(window, screen, resolution) {
    if (window.isDestroyed() || window.isFullScreen()) return;
    if (!windowSizes.includes(resolution)) {
        window.maximize();
        return;
    }
    if (window.isMaximized()) {
        window.once('unmaximize', () => restoreWindowSize(window, screen, resolution));
        window.unmaximize();
        return;
    }

    const bounds = window.getBounds();
    const content = window.getContentBounds();
    const area = screen.getDisplayMatching(bounds).workArea;
    const [width, height] = resolution.split('x').map(Number);
    // The picker specifies the game viewport, excluding the title bar and frame.
    const outerWidth = width + bounds.width - content.width;
    const outerHeight = height + bounds.height - content.height;
    if (outerWidth > area.width || outerHeight > area.height) {
        window.maximize();
        return;
    }
    window.setBounds({
        x: area.x + Math.floor((area.width - outerWidth) / 2),
        y: area.y + Math.floor((area.height - outerHeight) / 2),
        width: outerWidth,
        height: outerHeight,
    });
}
