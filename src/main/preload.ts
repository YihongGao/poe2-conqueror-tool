import { contextBridge, ipcRenderer } from 'electron';
import { CHANNEL, type Api, type ShowEvent } from '../shared/ipc';

const api: Api = {
  onShow: (cb) => ipcRenderer.on(CHANNEL.show, (_e, ev: ShowEvent) => cb(ev)),
  hide: () => ipcRenderer.send(CHANNEL.hide),
  setInteractive: (on) => ipcRenderer.send(CHANNEL.interactive, on),
  getSettings: () => ipcRenderer.invoke(CHANNEL.getSettings),
  saveSettings: (s) => ipcRenderer.invoke(CHANNEL.saveSettings, s),
  ready: () => ipcRenderer.send(CHANNEL.ready),
  rendered: () => ipcRenderer.send(CHANNEL.rendered),
};
contextBridge.exposeInMainWorld('api', api);
