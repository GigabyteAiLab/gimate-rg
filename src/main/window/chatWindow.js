import { BrowserWindow } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'

let chatWindow = null
// 追蹤當前應用程式運行期間的 AI 模式（不隨視窗關閉而重置）
let currentSessionAiMode = null

export function createChatWindow(mainWindow) {
  // 如果對話視窗已存在,則顯示並聚焦
  if (chatWindow) {
    chatWindow.show()
    chatWindow.focus()
    return chatWindow
  }

  // 獲取主視窗的位置和大小
  const mainBounds = mainWindow.getBounds()
  const chatWidth = 350
  const chatHeight = 450 // 增加高度

  // 將對話視窗放在主視窗左邊，往右移動 20px，底部對齊
  const x = mainBounds.x - chatWidth + 20 // 往右移動 20px
  const y = mainBounds.y + mainBounds.height - chatHeight // 底部對齊

  // 建立對話視窗
  chatWindow = new BrowserWindow({
    width: chatWidth,
    height: chatHeight,
    x: Math.max(0, x), // 確保不會超出螢幕左邊界
    y: y,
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

  // 載入對話視窗 HTML
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    chatWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] + '/chat.html')
  } else {
    chatWindow.loadFile(join(__dirname, '../renderer/chat.html'))
  }

  // 當視窗準備好時顯示
  chatWindow.once('ready-to-show', () => {
    chatWindow.show()

    // 如果有當前會話的 AI 模式，發送給新創建的視窗
    if (currentSessionAiMode) {
      chatWindow.webContents.send('restore-ai-mode', { aiMode: currentSessionAiMode })
    }

    // 開啟開發者工具（用於調試）
    if (is.dev) {
      // chatWindow.webContents.openDevTools({ mode: 'detach' })
    }
  })

  // 監聽對話視窗移動，同步移動主視窗
  let isUpdatingPosition = false
  chatWindow.on('move', () => {
    if (isUpdatingPosition) return
    isUpdatingPosition = true
    updateMainWindowPosition(mainWindow)
    setTimeout(() => {
      isUpdatingPosition = false
    }, 10)
  })

  // 視窗關閉時清理
  chatWindow.on('closed', () => {
    chatWindow = null
  })

  return chatWindow
}

export function getChatWindow() {
  return chatWindow
}

export function setChatWindow(window) {
  chatWindow = window
}

// 更新對話視窗位置（跟隨主視窗）
let isUpdatingChatPosition = false
export function updateChatWindowPosition(mainWindow) {
  if (chatWindow && mainWindow && !isUpdatingChatPosition) {
    isUpdatingChatPosition = true
    const mainBounds = mainWindow.getBounds()
    const chatBounds = chatWindow.getBounds()
    const chatWidth = chatBounds.width
    const chatHeight = chatBounds.height
    const x = mainBounds.x - chatWidth + 20 // 往右移動 20px
    const y = mainBounds.y + mainBounds.height - chatHeight // 底部對齊
    chatWindow.setBounds({
      x: Math.max(0, x),
      y: y,
      width: chatWidth,
      height: chatHeight
    })
    setTimeout(() => {
      isUpdatingChatPosition = false
    }, 10)
  }
}

// 更新主視窗位置（跟隨對話視窗）
export function updateMainWindowPosition(mainWindow) {
  if (chatWindow && mainWindow) {
    const chatBounds = chatWindow.getBounds()
    const mainBounds = mainWindow.getBounds()
    const chatWidth = chatBounds.width
    const chatHeight = chatBounds.height
    const x = chatBounds.x + chatWidth - 20 // 對應往右移動 20px 的設定
    const y = chatBounds.y + chatHeight - mainBounds.height // 底部對齊
    mainWindow.setBounds({
      x: x,
      y: y,
      width: mainBounds.width,
      height: mainBounds.height
    })
  }
}

// 設置當前會話的 AI 模式（在對話視窗期間保持）
export function setSessionAiMode(mode) {
  currentSessionAiMode = mode
  console.log('💾 設置會話 AI 模式:', mode)
}

// 獲取當前會話的 AI 模式
export function getSessionAiMode() {
  return currentSessionAiMode
}

// 重置會話 AI 模式（應用程式關閉時調用）
export function resetSessionAiMode() {
  currentSessionAiMode = null
  console.log('🔄 重置會話 AI 模式')
}
