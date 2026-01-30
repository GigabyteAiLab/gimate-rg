import { Tray, Menu, app } from 'electron'
import icon from '../../../resources/icon.png?asset'

let tray = null

export function createTray(mainWindow) {
  tray = new Tray(icon)

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '顯示角色',
      click: () => {
        if (mainWindow) {
          mainWindow.show()
        }
      }
    },
    {
      label: '退出',
      click: () => {
        app.isQuiting = true
        app.quit()
      }
    }
  ])

  tray.setToolTip('Live2D 桌面寵物')
  tray.setContextMenu(contextMenu)

  // 單擊托盤圖標顯示窗口
  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.hide()
      } else {
        mainWindow.show()
      }
    }
  })

  return tray
}

export function getTray() {
  return tray
}
