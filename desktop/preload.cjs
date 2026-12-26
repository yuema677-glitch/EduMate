const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("edu", {
  call: (op, data = {}) => ipcRenderer.invoke("edu", { ...data, op }),
  listen: (f) => ipcRenderer.on("event", (_, v) => f(v)),
});
