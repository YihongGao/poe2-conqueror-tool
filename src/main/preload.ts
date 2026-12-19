import { contextBridge, ipcRenderer } from 'electron';
import { CHANNEL, type Api, type ShowEvent, type UpdateStatus } from '../shared/ipc';

const api: Api = {
  onShow: (cb) => ipcRenderer.on(CHANNEL.show, (_e, ev: ShowEvent) => cb(ev)),
  hide: () => ipcRenderer.send(CHANNEL.hide),
  setInteractive: (on) => ipcRenderer.send(CHANNEL.interactive, on),
  getSettings: () => ipcRenderer.invoke(CHANNEL.getSettings),
  saveSettings: (s) => ipcRenderer.invoke(CHANNEL.saveSettings, s),
  ready: () => ipcRenderer.send(CHANNEL.ready),
  rendered: () => ipcRenderer.send(CHANNEL.rendered),
  appInfo: () => ipcRenderer.invoke(CHANNEL.appInfo),
  checkUpdate: () => ipcRenderer.invoke(CHANNEL.checkUpdate),
  applyUpdate: () => ipcRenderer.send(CHANNEL.applyUpdate),
  onUpdate: (cb) => ipcRenderer.on(CHANNEL.update, (_e, s: UpdateStatus) => cb(s)),
  analyze: () => ipcRenderer.send(CHANNEL.analyze),
  clearRoster: () => ipcRenderer.invoke(CHANNEL.clearRoster),
  startFrame: () => ipcRenderer.send(CHANNEL.startFrame),
  framed: (box) => ipcRenderer.send(CHANNEL.framed, box),
};
contextBridge.exposeInMainWorld('api', api);
