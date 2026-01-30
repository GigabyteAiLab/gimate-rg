import { app } from 'electron'

export function setupSingleInstance(onSecondInstance) {
  // 單例鎖定：防止應用程式多開
  const gotTheLock = app.requestSingleInstanceLock()

  if (!gotTheLock) {
    // 如果沒有獲得鎖，說明已經有一個實例在運行，直接退出
    app.quit()
    return false
  } else {
    // 當嘗試運行第二個實例時，將焦點放到主窗口
    app.on('second-instance', onSecondInstance)
    return true
  }
}
