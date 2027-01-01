const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame) {
    contextBridge.exposeInMainWorld('gameDisplays', {
        list: () => ipcRenderer.invoke('display:list'),
        preview: options => ipcRenderer.invoke('display:preview', options),
        revert: () => ipcRenderer.invoke('display:revert'),
        subscribe(callback) {
            const handler = (_, reason) => callback(reason);
            ipcRenderer.on('display:update', handler);
            return () => ipcRenderer.removeListener('display:update', handler);
        },
    });
}
