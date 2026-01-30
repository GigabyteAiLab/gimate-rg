import { BrowserWindow, shell, screen } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import icon from '../../../resources/icon.png?asset'

let mainWindow = null

export function createMainWindow() {
  // Get primary display size
  const primaryDisplay = screen.getPrimaryDisplay()
  const { width: screenWidth, height: screenHeight } = primaryDisplay.workArea

  const windowWidth = 200
  const windowHeight = 200

  // Calculate position for bottom-right corner
  const x = screenWidth - windowWidth
  const y = screenHeight - windowHeight

  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    x,
    y,
    show: false,
    autoHideMenuBar: true,
    frame: false, // 無邊框
    transparent: true, // 背景透明
    alwaysOnTop: true, // 置頂
    skipTaskbar: false, // 顯示在任務欄
    resizable: false, // 禁止調整大小
    minimizable: true,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false, // 禁用陰影,減少重繪
    paintWhenInitiallyHidden: true, // 初始隱藏時也繪製
    useContentSize: true, // 使用內容大小而非視窗大小
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      zoomFactor: 1.0, // 固定縮放比例為 1.0,防止 DPI 自動縮放
      disableHardwareAcceleration: false, // 保持硬體加速
      enableWebSQL: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
    // 確保初始大小正確
    mainWindow.setSize(windowWidth, windowHeight, false)
    mainWindow.setContentSize(windowWidth, windowHeight, false)
  })

  // 監聽視窗移動,確保在不同 DPI 螢幕間保持一致的大小
  mainWindow.on('move', () => {
    // 強制保持固定大小,不受 DPI 影響
    mainWindow.setSize(windowWidth, windowHeight, false)
    mainWindow.setContentSize(windowWidth, windowHeight, false)
  })

  // 監聽視窗大小改變
  mainWindow.on('resize', () => {
    const [width, height] = mainWindow.getSize()
    // 如果大小被改變,立即恢復
    if (width !== windowWidth || height !== windowHeight) {
      mainWindow.setSize(windowWidth, windowHeight, false)
      mainWindow.setContentSize(windowWidth, windowHeight, false)
    }
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    // 打包後的路徑：從 out/main 到 out/renderer
    const indexPath = join(__dirname, '../renderer/index.html')
    console.log('載入 HTML 路徑:', indexPath)
    mainWindow.loadFile(indexPath)
  }

  return mainWindow
}

export function getMainWindow() {
  return mainWindow
}

export function setMainWindow(window) {
  mainWindow = window
}
