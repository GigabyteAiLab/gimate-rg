import { ref } from 'vue'

export function useCharacterMovement() {
  const isWalkingEnabled = ref(true)
  const isWalking = ref(false)

  let walkingRafId = null
  let targetX = 0
  let targetY = 0
  let movementTimer = 0
  let currentMovementDuration = 0
  let lastMoveTime = 0

  const walkSpeedX = 1.5  // 左右移動速度 (降低)
  const walkSpeedY = 1.5  // 上下移動速度 (提高)
  const moveInterval = 16  // 約 60fps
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
    if (walkingRafId) return

    isWalking.value = true

    if (callbacks.onStart) callbacks.onStart()

    const screenInfo = await window.api.getScreenSize()
    const windowSize = await window.api.getWindowSize()

    // 生成初始目標
    const initialTarget = await generateNewTarget()
    targetX = initialTarget.x
    targetY = initialTarget.y

    // 使用 requestAnimationFrame 實現流暢移動
    const moveToTarget = async (timestamp) => {
      if (!isWalking.value) return

      // 控制更新頻率
      if (timestamp - lastMoveTime < moveInterval) {
        walkingRafId = requestAnimationFrame(moveToTarget)
        return
      }
      lastMoveTime = timestamp

      const currentPos = await window.api.getWindowPosition()
      const currentX = currentPos.x
      const currentY = currentPos.y

      movementTimer += moveInterval

      const reachedTarget = Math.abs(currentX - targetX) < walkSpeedX * 2 &&
                            Math.abs(currentY - targetY) < walkSpeedY * 2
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

      if (Math.abs(currentX - targetX) > walkSpeedX) {
        newX = currentX + (direction === 'right' ? walkSpeedX : -walkSpeedX)
      }

      if (Math.abs(currentY - targetY) > walkSpeedY) {
        const yDirection = targetY > currentY ? 1 : -1
        newY = currentY + (yDirection * walkSpeedY)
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

      // 繼續下一幀
      walkingRafId = requestAnimationFrame(moveToTarget)
    }

    // 啟動動畫循環
    lastMoveTime = performance.now()
    walkingRafId = requestAnimationFrame(moveToTarget)
  }

  // 停止角色移動
  const stopWalking = (callbacks = {}) => {
    if (walkingRafId) {
      cancelAnimationFrame(walkingRafId)
      walkingRafId = null
      isWalking.value = false
      movementTimer = 0
      currentMovementDuration = 0
      lastMoveTime = 0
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
