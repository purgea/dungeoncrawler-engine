export function validSize(value) {
    return typeof value === 'string' && /^\d{3,5}x\d{3,5}$/.test(value)
        && value.split('x').every(n => Number(n) >= 480 && Number(n) <= 32768);
}

export function fits(size, area, frame = { width: 0, height: 0 }) {
    if (!validSize(size)) return false;
    const [width, height] = size.split('x').map(Number);
    return width + frame.width <= area.width && height + frame.height <= area.height;
}

export function restoreWindowSize(window, screen, resolution, target) {
    if (window.isDestroyed() || window.isFullScreen()) return;
    const current = screen.getDisplayMatching(window.getBounds());
    const area = (target ?? current).workArea;
    const moving = target && target.id !== current.id;
    if (!validSize(resolution) && !moving) {
        window.maximize();
        return;
    }
    if (window.isMaximized()) {
        window.once('unmaximize', () => restoreWindowSize(window, screen, resolution, target));
        window.unmaximize();
        return;
    }

    const bounds = window.getBounds();
    const content = window.getContentBounds();
    if (moving && !validSize(resolution)) {
        window.setBounds({ x: area.x, y: area.y, width: Math.floor(area.width * 0.9), height: Math.floor(area.height * 0.9) });
        window.maximize();
        return;
    }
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
