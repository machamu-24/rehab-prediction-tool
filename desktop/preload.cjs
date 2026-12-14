const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("rehabDesktopWindow", {
  watchFullScreen(callback) {
    const listener = (_event, fullScreen) => callback(fullScreen);
    ipcRenderer.on("rehab:full-screen-state", listener);
    ipcRenderer.send("rehab:window-action", "read-full-screen");
    return () => {
      ipcRenderer.removeListener("rehab:full-screen-state", listener);
    };
  },
  leaveFullScreen() {
    ipcRenderer.send("rehab:window-action", "leave-full-screen");
  },
  close() {
    ipcRenderer.send("rehab:window-action", "close");
  },
});
