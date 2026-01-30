import { ipcMain, app, screen } from 'electron'
import { exec } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { getMainWindow } from '../window/mainWindow.js'
import { getChatWindow, setChatWindow, createChatWindow, updateChatWindowPosition, setSessionAiMode, resetSessionAiMode } from '../window/chatWindow.js'
import { getContextMenuWindow, setContextMenuWindow, createContextMenuWindow } from '../window/contextMenuWindow.js'

export function setupIpcHandlers() {
  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  // 基本視窗操作
  setupWindowHandlers()

  // 選單相關
  setupMenuHandlers()

  // 對話視窗相關
  setupChatHandlers()

  // 角色控制相關
  setupCharacterControlHandlers()

  // Windows 語音輸入相關
  setupVoiceInputHandlers()
}

function setupWindowHandlers() {
  ipcMain.on('minimize-to-tray', () => {
    const mainWindow = getMainWindow()
    if (mainWindow) {
      mainWindow.hide()
    }
    // 同時關閉選單和對話視窗
    const contextMenuWindow = getContextMenuWindow()
    if (contextMenuWindow) {
      contextMenuWindow.close()
      setContextMenuWindow(null)
    }
    const chatWindow = getChatWindow()
    if (chatWindow) {
      chatWindow.close()
      setChatWindow(null)
    }
  })

  ipcMain.on('close-app', () => {
    // 重置會話 AI 模式
    resetSessionAiMode()

    // 在應用程式關閉前，通知對話視窗清除 sessionStorage
    const chatWindow = getChatWindow()
    if (chatWindow) {
      chatWindow.webContents.send('clear-session-storage')
      // 等待一小段時間讓清除操作完成
      setTimeout(() => {
        app.isQuiting = true
        app.quit()
      }, 100)
    } else {
      app.isQuiting = true
      app.quit()
    }
  })

  ipcMain.on('show-window', () => {
    const mainWindow = getMainWindow()
    if (mainWindow) {
      mainWindow.show()
    }
  })

  // 獲取視窗位置
  ipcMain.handle('get-window-position', () => {
    const mainWindow = getMainWindow()
    if (mainWindow) {
      const [x, y] = mainWindow.getPosition()
      return { x, y }
    }
    return { x: 0, y: 0 }
  })

  // 獲取視窗大小
  ipcMain.handle('get-window-size', () => {
    const mainWindow = getMainWindow()
    if (mainWindow) {
      const [width, height] = mainWindow.getSize()
      return { width, height }
    }
    return { width: 200, height: 200 }
  })

  // 獲取視窗當前所在的螢幕資訊
  ipcMain.handle('get-current-screen', () => {
    const mainWindow = getMainWindow()
    if (mainWindow) {
      const [x, y] = mainWindow.getPosition()
      const display = screen.getDisplayNearestPoint({ x, y })
      return {
        id: display.id,
        bounds: display.bounds,
        workArea: display.workArea,
        scaleFactor: display.scaleFactor
      }
    }
    const primaryDisplay = screen.getPrimaryDisplay()
    return {
      id: primaryDisplay.id,
      bounds: primaryDisplay.bounds,
      workArea: primaryDisplay.workArea,
      scaleFactor: primaryDisplay.scaleFactor
    }
  })

  // 獲取螢幕大小 - 支援多螢幕
  ipcMain.handle('get-screen-size', () => {
    // 獲取所有顯示器
    const displays = screen.getAllDisplays()

    // 計算所有螢幕的總邊界
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity

    displays.forEach(display => {
      const { x, y, width, height } = display.bounds
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x + width)
      maxY = Math.max(maxY, y + height)
    })

    const totalWidth = maxX - minX
    const totalHeight = maxY - minY

    return {
      width: totalWidth,
      height: totalHeight,
      minX,
      minY,
      displays: displays.map(d => ({
        id: d.id,
        bounds: d.bounds,
        workArea: d.workArea,
        scaleFactor: d.scaleFactor
      }))
    }
  })

  // 設定視窗位置 - 支援多螢幕和 DPI
  ipcMain.on('set-window-position', (event, { x, y }) => {
    const mainWindow = getMainWindow()
    if (mainWindow) {
      // 驗證座標值是否有效
      if (!isFinite(x) || !isFinite(y)) {
        console.warn('Invalid window position:', { x, y })
        return
      }

      const newX = Math.round(x)
      const newY = Math.round(y)

      // 再次驗證四捨五入後的值
      if (!isFinite(newX) || !isFinite(newY)) {
        console.warn('Invalid rounded position:', { newX, newY })
        return
      }

      try {
        // 固定視窗大小為 200x200
        const FIXED_WIDTH = 200
        const FIXED_HEIGHT = 200

        // 先設定大小再移動位置,避免 DPI 縮放
        mainWindow.setSize(FIXED_WIDTH, FIXED_HEIGHT, false)
        mainWindow.setPosition(newX, newY, false) // false = 不使用動畫

        // 再次確保大小正確(雙重保險)
        setTimeout(() => {
          const [currentWidth, currentHeight] = mainWindow.getSize()
          if (currentWidth !== FIXED_WIDTH || currentHeight !== FIXED_HEIGHT) {
            mainWindow.setSize(FIXED_WIDTH, FIXED_HEIGHT, false)
            mainWindow.setContentSize(FIXED_WIDTH, FIXED_HEIGHT, false)
          }
        }, 0)
      } catch (error) {
        console.error('Error setting window position:', error)
      }
    }
  })
}

function setupMenuHandlers() {
  // 顯示右鍵選單
  ipcMain.on('show-context-menu', (event, { x, y, menuData }) => {
    // 添加對話視窗狀態到選單資料
    menuData.isChatOpen = getChatWindow() !== null
    createContextMenuWindow(x, y, menuData)
  })

  // 關閉右鍵選單
  ipcMain.on('close-context-menu', () => {
    const contextMenuWindow = getContextMenuWindow()
    if (contextMenuWindow) {
      contextMenuWindow.close()
      setContextMenuWindow(null)
    }
  })

  // 處理右鍵選單的操作
  ipcMain.on('context-menu-action', (event, action) => {
    const mainWindow = getMainWindow()
    if (mainWindow) {
      mainWindow.webContents.send('context-menu-action', action)
    }

    // 處理完操作後關閉選單視窗（除了 toggle-chat，因為可能還要操作選單）
    if (action.type !== 'toggle-chat') {
      setTimeout(() => {
        const contextMenuWindow = getContextMenuWindow()
        if (contextMenuWindow) {
          contextMenuWindow.close()
          setContextMenuWindow(null)
        }
      }, 100) // 延遲100ms確保操作已處理
    }
  })
}

function setupChatHandlers() {
  // 切換對話視窗
  ipcMain.on('toggle-chat-window', () => {
    const mainWindow = getMainWindow()
    let chatWindow = getChatWindow()

    if (chatWindow) {
      // 如果對話視窗已存在，關閉它
      chatWindow.close()
      setChatWindow(null)
      // 通知主視窗對話視窗已關閉
      if (mainWindow) {
        mainWindow.webContents.send('chat-window-state-change', { isOpen: false })
      }
    } else {
      // 如果對話視窗不存在，創建它
      chatWindow = createChatWindow(mainWindow)
      // 通知主視窗對話視窗已開啟
      if (mainWindow) {
        mainWindow.webContents.send('chat-window-state-change', { isOpen: true })
      }
    }

    // 關閉右鍵選單
    const contextMenuWindow = getContextMenuWindow()
    if (contextMenuWindow) {
      contextMenuWindow.close()
      setContextMenuWindow(null)
    }
  })

  // 更新 AI 模式（從對話視窗接收）
  ipcMain.on('update-ai-mode', (event, { aiMode }) => {
    setSessionAiMode(aiMode)
    console.log('📡 收到 AI 模式更新:', aiMode)
  })

  // 關閉對話視窗
  ipcMain.on('close-chat-window', () => {
    const chatWindow = getChatWindow()
    const mainWindow = getMainWindow()
    const contextMenuWindow = getContextMenuWindow()

    if (chatWindow) {
      chatWindow.close()
      setChatWindow(null)
      // 通知主視窗對話視窗已關閉
      if (mainWindow) {
        mainWindow.webContents.send('chat-window-state-change', { isOpen: false })
      }
      // 更新選單狀態
      if (contextMenuWindow) {
        contextMenuWindow.webContents.send('update-chat-state', false)
      }
    }
  })

  // 切換對話視窗大小
  ipcMain.on('toggle-chat-window-size', (event, { isExpanded }) => {
    const chatWindow = getChatWindow()
    const mainWindow = getMainWindow()

    if (chatWindow && mainWindow) {
      const mainBounds = mainWindow.getBounds()
      const chatWidth = 350 // 寬度不變
      const normalHeight = 450
      const expandedHeight = 900 // 兩倍高度
      const chatHeight = isExpanded ? expandedHeight : normalHeight

      // 計算新位置（底部保持對齊）
      const x = mainBounds.x - chatWidth + 20
      const y = mainBounds.y + mainBounds.height - chatHeight

      chatWindow.setBounds({
        x: Math.max(0, x),
        y: y,
        width: chatWidth,
        height: chatHeight
      })
    }
  })
}

function setupCharacterControlHandlers() {
  // 控制角色嘴形開合
  ipcMain.on('control-mouth', (event, { isOpen }) => {
    const mainWindow = getMainWindow()
    if (mainWindow) {
      mainWindow.webContents.send('control-mouth', { isOpen })
    }
  })

  // 控制角色動作
  ipcMain.on('control-motion', (event, { isTalking }) => {
    const mainWindow = getMainWindow()
    if (mainWindow) {
      mainWindow.webContents.send('control-motion', { isTalking })
    }
  })

  // 轉發 idle 狀態更新到對話視窗
  ipcMain.on('idle-state-update', (event, { state }) => {
    const chatWindow = getChatWindow()
    if (chatWindow) {
      chatWindow.webContents.send('idle-state-update', { state })
    }
  })
}

function setupVoiceInputHandlers() {
  // 觸發 Windows 語音輸入（Win + H）
  ipcMain.on('trigger-windows-voice-input', () => {
    if (process.platform === 'win32') {
      try {
        const script = `Add-Type @"
using System;
using System.Runtime.InteropServices;
public class KeySender {
    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
[KeySender]::keybd_event(0x5B, 0, 0, [UIntPtr]::Zero)
[KeySender]::keybd_event(0x48, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 20
[KeySender]::keybd_event(0x48, 0, 0x0002, [UIntPtr]::Zero)
[KeySender]::keybd_event(0x5B, 0, 0x0002, [UIntPtr]::Zero)`

        const tempDir = os.tmpdir()
        const scriptPath = path.join(tempDir, 'trigger-voice.ps1')

        // 写入脚本文件
        fs.writeFileSync(scriptPath, script, 'utf8')

        // 执行脚本
        exec(`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`, (error) => {
          // 删除临时文件
          try {
            fs.unlinkSync(scriptPath)
          } catch (e) {
            // 忽略删除错误
          }

          if (error) {
            console.error('觸發語音輸入失敗:', error.message)
          } else {
            console.log('已觸發 Windows 語音輸入 (Win + H)')
          }
        })
      } catch (error) {
        console.error('觸發語音輸入失敗:', error)
      }
    } else {
      console.log('此功能僅支援 Windows 系統')
    }
  })

  // 關閉 Windows 語音輸入（發送 ESC 鍵）
  ipcMain.on('close-windows-voice-input', () => {
    if (process.platform === 'win32') {
      try {
        const script = `Add-Type @"
using System;
using System.Runtime.InteropServices;
public class KeySender {
    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
[KeySender]::keybd_event(0x1B, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 20
[KeySender]::keybd_event(0x1B, 0, 0x0002, [UIntPtr]::Zero)`

        const tempDir = os.tmpdir()
        const scriptPath = path.join(tempDir, 'close-voice.ps1')

        fs.writeFileSync(scriptPath, script, 'utf8')

        exec(`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "${scriptPath}"`, (error) => {
          try {
            fs.unlinkSync(scriptPath)
          } catch (e) {
            // 忽略删除错误
          }

          if (error) {
            console.error('關閉語音輸入失敗:', error.message)
          } else {
            console.log('已關閉 Windows 語音輸入 (ESC)')
          }
        })
      } catch (error) {
        console.error('關閉語音輸入失敗:', error)
      }
    }
  })
}
