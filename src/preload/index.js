import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  minimizeToTray: () => ipcRenderer.send('minimize-to-tray'),
  closeApp: () => ipcRenderer.send('close-app'),
  showWindow: () => ipcRenderer.send('show-window'),
  getWindowPosition: () => ipcRenderer.invoke('get-window-position'),
  getWindowSize: () => ipcRenderer.invoke('get-window-size'),
  getScreenSize: () => ipcRenderer.invoke('get-screen-size'),
  getCurrentScreen: () => ipcRenderer.invoke('get-current-screen'),
  setWindowPosition: (x, y) => ipcRenderer.send('set-window-position', { x, y }),
  showContextMenu: (x, y, menuData) => ipcRenderer.send('show-context-menu', { x, y, menuData }),
  onContextMenuAction: (callback) => {
    ipcRenderer.on('context-menu-action', (event, action) => callback(action))
  },
  toggleChatWindow: () => ipcRenderer.send('toggle-chat-window'),
  closeChatWindow: () => ipcRenderer.send('close-chat-window'),
  onControlMouth: (callback) => {
    ipcRenderer.on('control-mouth', (event, data) => callback(data))
  },
  onControlMotion: (callback) => {
    ipcRenderer.on('control-motion', (event, data) => callback(data))
  },
  sendIdleState: (state) => {
    ipcRenderer.send('idle-state-update', { state })
  },
  onIdleStateUpdate: (callback) => {
    ipcRenderer.on('idle-state-update', (event, data) => {
      console.log('Preload 收到 idle-state-update:', data);
      callback(data);
    })
  },
  onChatWindowStateChange: (callback) => {
    ipcRenderer.on('chat-window-state-change', (event, data) => callback(data))
  },
  triggerWindowsVoiceInput: () => ipcRenderer.send('trigger-windows-voice-input'),
  closeWindowsVoiceInput: () => ipcRenderer.send('close-windows-voice-input'),
  onClearSessionStorage: (callback) => {
    ipcRenderer.on('clear-session-storage', (event) => callback())
  },
  onRestoreAiMode: (callback) => {
    ipcRenderer.on('restore-ai-mode', (event, data) => callback(data))
  },
  updateAiMode: (aiMode) => ipcRenderer.send('update-ai-mode', { aiMode })
}

// Electron API wrapper with ipcRenderer
const electron = {
  ipcRenderer: {
    send: (channel, data) => {
      // 允許的發送頻道
      const validChannels = [
        'context-menu-action',
        'close-context-menu',
        'close-chat-window',
        'toggle-chat-window-size',
        'minimize-to-tray',
        'close-app',
        'toggle-chat-window',
        'control-mouth',
        'control-motion',
        'idle-state-update',
        'chat-window-state-change',
        'trigger-windows-voice-input',
        'close-windows-voice-input',
        'update-ai-mode'
      ]
      if (validChannels.includes(channel)) {
        ipcRenderer.send(channel, data)
      }
    },
    on: (channel, func) => {
      // 允許的接收頻道
      const validChannels = [
        'update-menu-data',
        'update-chat-state',
        'context-menu-action',
        'control-mouth',
        'control-motion',
        'idle-state-update',
        'chat-window-state-change',
        'clear-session-storage',
        'restore-ai-mode'
      ]
      if (validChannels.includes(channel)) {
        ipcRenderer.on(channel, (event, ...args) => func(event, ...args))
      }
    },
    removeListener: (channel, func) => {
      const validChannels = [
        'update-menu-data',
        'update-chat-state',
        'context-menu-action',
        'control-mouth',
        'control-motion',
        'idle-state-update',
        'chat-window-state-change',
        'clear-session-storage',
        'restore-ai-mode'
      ]
      if (validChannels.includes(channel)) {
        ipcRenderer.removeListener(channel, func)
      }
    }
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electron)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  window.electron = electron
  window.api = api
}
