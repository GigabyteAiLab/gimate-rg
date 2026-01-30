import { app, BrowserWindow } from 'electron'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { setupSingleInstance } from './app/singleInstance.js'
import { createMainWindow, getMainWindow } from './window/mainWindow.js'
import { updateChatWindowPosition } from './window/chatWindow.js'
import { createTray } from './tray/tray.js'
import { setupIpcHandlers } from './ipc/ipcHandlers.js'

// 禁用 DPI 感知,避免視窗在不同螢幕上自動縮放
if (process.platform === 'win32') {
  app.commandLine.appendSwitch('high-dpi-support', '1')
  app.commandLine.appendSwitch('force-device-scale-factor', '1')
}

// 單例鎖定處理
const hasLock = setupSingleInstance((event, commandLine, workingDirectory) => {
  const mainWindow = getMainWindow()
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    if (!mainWindow.isVisible()) mainWindow.show()
    mainWindow.focus()
  }
})

if (!hasLock) {
  // 如果沒有獲得鎖，程序已經退出
  process.exit(0)
}

// 創建主視窗並設置事件監聽
function initializeMainWindow() {
  const mainWindow = createMainWindow()

  // 監聽主視窗移動，同步移動對話視窗
  mainWindow.on('move', () => {
    updateChatWindowPosition(mainWindow)
  })

  // 監聽主視窗調整大小，同步調整對話視窗
  mainWindow.on('resize', () => {
    updateChatWindowPosition(mainWindow)
  })

  // 防止窗口被關閉,改為隱藏
  mainWindow.on('close', (event) => {
    if (!app.isQuiting) {
      event.preventDefault()
      mainWindow.hide()
      return false
    }
  })

  return mainWindow
}


// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.live2d-electron-demo')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // 設置 IPC 處理器
  setupIpcHandlers()

  // 創建主視窗和系統托盤
  const mainWindow = initializeMainWindow()
  createTray(mainWindow)

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) {
      initializeMainWindow()
    }
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

