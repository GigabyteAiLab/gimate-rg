import { BrowserWindow, screen } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { getMainWindow } from './mainWindow.js'

let contextMenuWindow = null

export function createContextMenuWindow(x, y, menuData) {
  // 如果選單視窗已存在,先關閉它
  if (contextMenuWindow) {
    contextMenuWindow.close()
    contextMenuWindow = null
  }

  // 選單尺寸
  const menuWidth = 200
  const menuHeight = 400

  // 獲取游標所在螢幕的工作區域
  const cursorPoint = screen.getCursorScreenPoint()
  const currentDisplay = screen.getDisplayNearestPoint(cursorPoint)
  const { x: screenX, y: screenY, width: screenWidth, height: screenHeight } = currentDisplay.workArea

  // 計算選單位置，確保不超出螢幕邊界
  let menuX = x
  let menuY = y

  // 檢查右邊界 - 如果選單會超出右邊，則向左偏移
  if (menuX + menuWidth > screenX + screenWidth) {
    menuX = screenX + screenWidth - menuWidth - 10 // 留 10px 邊距
  }

  // 檢查左邊界 - 確保不會超出左邊
  if (menuX < screenX) {
    menuX = screenX + 10 // 留 10px 邊距
  }

  // 檢查下邊界 - 如果選單會超出下邊，則向上偏移
  if (menuY + menuHeight > screenY + screenHeight) {
    menuY = screenY + screenHeight - menuHeight - 10 // 留 10px 邊距
  }

  // 檢查上邊界 - 確保不會超出上邊
  if (menuY < screenY) {
    menuY = screenY + 10 // 留 10px 邊距
  }

  // 建立新的選單視窗
  contextMenuWindow = new BrowserWindow({
    width: menuWidth,
    height: menuHeight,
    x: Math.round(menuX),
    y: Math.round(menuY),
    show: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  // 載入選單 HTML - 根據開發/生產環境使用不同路徑
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    // 開發模式：使用開發伺服器
    contextMenuWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] + '/context-menu.html')
  } else {
    // 生產模式：使用本地檔案
    contextMenuWindow.loadFile(join(__dirname, '../renderer/context-menu.html'))
  }

  // 當選單準備好時顯示
  contextMenuWindow.once('ready-to-show', () => {
    // 傳送選單資料到視窗
    contextMenuWindow.webContents.send('update-menu-data', menuData)
    contextMenuWindow.show()
  })

  // 失去焦點時關閉選單
  contextMenuWindow.on('blur', () => {
    if (contextMenuWindow) {
      // 通知主視窗選單已關閉（沒有執行任何操作）
      const mainWindow = getMainWindow()
      if (mainWindow) {
        mainWindow.webContents.send('context-menu-action', { type: 'menu-closed' })
      }

      contextMenuWindow.close()
      contextMenuWindow = null
    }
  })

  // 選單關閉時清理
  contextMenuWindow.on('closed', () => {
    contextMenuWindow = null
  })

  return contextMenuWindow
}

export function getContextMenuWindow() {
  return contextMenuWindow
}

export function setContextMenuWindow(window) {
  contextMenuWindow = window
}
