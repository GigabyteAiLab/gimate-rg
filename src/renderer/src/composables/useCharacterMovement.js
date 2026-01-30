import { ref } from 'vue'

export function useCharacterMovement() {
  const isWalkingEnabled = ref(true)
  const isWalking = ref(false)

  let walkingInterval = null
  let targetX = 0
  let targetY = 0
  let movementTimer = 0
  let currentMovementDuration = 0

  const walkSpeed = 2
  const walkInterval = 100
  const minMovementTime = 3000
  const maxMovementTime = 8000

  // 生成隨機目標位置
  const generateNewTarget = async () => {
    const currentPos = await window.api.getWindowPosition()
    const screenInfo = await window.api.getScreenSize()
    const windowSize = await window.api.getWindowSize()

    // 支援多螢幕 - 使用螢幕的最小座標
    const offsetX = screenInfo.minX || 0
    const offsetY = screenInfo.minY || 0

    const minX = offsetX
    const maxX = offsetX + screenInfo.width - windowSize.width
    const minY = offsetY + Math.floor(screenInfo.height * 0.2)
    const maxY = offsetY + Math.floor(screenInfo.height * 0.8) - windowSize.height

    let newX, newY
    do {
      newX = Math.floor(Math.random() * (maxX - minX + 1)) + minX
      newY = Math.floor(Math.random() * (maxY - minY + 1)) + minY
    } while (
      Math.abs(newX - currentPos.x) < 150 &&
      Math.abs(newY - currentPos.y) < 50
    )

    currentMovementDuration = minMovementTime + Math.random() * (maxMovementTime - minMovementTime)
    movementTimer = 0

    console.log(`生成新目標位置: (${newX}, ${newY}), 持續時間: ${(currentMovementDuration/1000).toFixed(1)}秒`)

    return { x: newX, y: newY }
  }

  // 開始角色移動
  const startWalking = async (callbacks = {}) => {
    if (walkingInterval) return

    console.log('開始角色移動')
    isWalking.value = true

    if (callbacks.onStart) callbacks.onStart()

    const screenInfo = await window.api.getScreenSize()
    const windowSize = await window.api.getWindowSize()

    // 顯示多螢幕資訊
    console.log('螢幕資訊:', {
      總寬度: screenInfo.width,
      總高度: screenInfo.height,
      最小X: screenInfo.minX,
      最小Y: screenInfo.minY,
      螢幕數量: screenInfo.displays?.length || 1
    })

    if (screenInfo.displays) {
      screenInfo.displays.forEach((display, index) => {
        console.log(`  螢幕 ${index + 1}:`, {
          範圍: `X(${display.bounds.x} ~ ${display.bounds.x + display.bounds.width}), Y(${display.bounds.y} ~ ${display.bounds.y + display.bounds.height})`,
          尺寸: `${display.bounds.width}x${display.bounds.height}`,
          縮放: display.scaleFactor
        })
      })
    }

    // 移動邏輯
    const moveToTarget = async () => {
      const currentPos = await window.api.getWindowPosition()
      const currentX = currentPos.x
      const currentY = currentPos.y

      movementTimer += walkInterval

      const reachedTarget = Math.abs(currentX - targetX) < walkSpeed * 2 &&
                            Math.abs(currentY - targetY) < walkSpeed * 2
      const timeToChange = movementTimer >= currentMovementDuration

      if (reachedTarget || timeToChange) {
        const newTarget = await generateNewTarget()
        targetX = newTarget.x
        targetY = newTarget.y

        if (callbacks.onDirectionChange) {
          const newDirection = targetX > currentX ? 'right' : 'left'
          callbacks.onDirectionChange(newDirection)
        }
      }

      const direction = targetX > currentX ? 'right' : 'left'

      let newX = currentX
      let newY = currentY

      if (Math.abs(currentX - targetX) > walkSpeed) {
        newX = currentX + (direction === 'right' ? walkSpeed : -walkSpeed)
      }

      if (Math.abs(currentY - targetY) > walkSpeed * 0.5) {
        const yDirection = targetY > currentY ? 1 : -1
        newY = currentY + (yDirection * walkSpeed * 0.5)
      }

      // 支援多螢幕 - 使用螢幕的實際範圍
      const offsetX = screenInfo.minX || 0
      const offsetY = screenInfo.minY || 0

      const minX = offsetX
      const maxX = offsetX + screenInfo.width - windowSize.width
      const minY = offsetY
      const maxY = offsetY + screenInfo.height - windowSize.height

      newX = Math.max(minX, Math.min(maxX, newX))
      newY = Math.max(minY, Math.min(maxY, newY))

      if (callbacks.onMove) {
        callbacks.onMove(direction)
      }

      window.api.setWindowPosition(newX, newY)
    }

    const initialTarget = await generateNewTarget()
    targetX = initialTarget.x
    targetY = initialTarget.y

    walkingInterval = setInterval(moveToTarget, walkInterval)
  }

  // 停止角色移動
  const stopWalking = (callbacks = {}) => {
    if (walkingInterval) {
      clearInterval(walkingInterval)
      walkingInterval = null
      isWalking.value = false
      movementTimer = 0
      currentMovementDuration = 0
      console.log('停止角色移動')

      if (callbacks.onStop) callbacks.onStop()
    }
  }

  // 切換角色移動
  const toggleWalking = (enabled, shouldMove) => {
    console.log('切換角色移動:', enabled)
    isWalkingEnabled.value = enabled

    if (enabled) {
      if (shouldMove && shouldMove()) {
        return true // 需要開始移動
      }
    } else {
      stopWalking()
    }
    return false
  }

  return {
    isWalkingEnabled,
    isWalking,
    startWalking,
    stopWalking,
    toggleWalking
  }
}
