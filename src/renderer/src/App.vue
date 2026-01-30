<script setup>
import { onMounted, ref } from 'vue'
import * as PIXI from 'pixi.js'
import { useLive2DModel } from './composables/useLive2DModel'
import { useCharacterMovement } from './composables/useCharacterMovement'
import { useCharacterAnimation } from './composables/useCharacterAnimation'
import { useWindowDrag } from './composables/useWindowDrag'
import { useInteractionState } from './composables/useInteractionState'
import { showContextMenu } from './utils/contextMenu'

window.PIXI = PIXI

const liveCanvas = ref(null)

// 使用組合式函數
const {
  characters,
  currentCharacter,
  availableMotions,
  currentIdleMotionIndex,
  isTalking,
  currentPlayingMotion,
  currentDirection,
  loadModel,
  switchCharacter,
  switchIdleMotion,
  playIdleMotion,
  playTalkingMotion,
  playWalkMotion,
  updateModelPosition,
  enableMouseTracking,
  disableMouseTracking,
  initApp,
  destroy,
  getModel,
  getApp
} = useLive2DModel()

const {
  isWalkingEnabled,
  isWalking,
  startWalking,
  stopWalking,
  toggleWalking
} = useCharacterMovement()

const {
  startBlinking,
  stopBlinking,
  controlMouth
} = useCharacterAnimation()

const {
  isDragging,
  startDrag,
  onDrag,
  stopDrag
} = useWindowDrag()

const {
  isMouseOver,
  isChatWindowOpen,
  isContextMenuOpen,
  shouldMove: shouldMoveCheck
} = useInteractionState()


// 檢查是否應該移動
const shouldMove = () => {
  return shouldMoveCheck(isWalkingEnabled, isTalking)
}

// 處理動作結束事件
const handleMotionFinish = (group) => {
  console.log(`=== 動作結束 ===`)
  console.log(`動作組原始值: "${group}"`)
  console.log(`當前講話狀態: ${isTalking.value}`)
  console.log(`當前移動狀態: ${isWalking.value}`)

  const groupLower = String(group || '').toLowerCase()

  // 如果是走路動作結束，且正在走路狀態，立即無縫重新播放走路動畫
  if (groupLower === 'walk' && isWalking.value) {
    console.log('✅ 走路動作結束，立即重新播放走路動畫')
    currentPlayingMotion.value = null

    // 使用 requestAnimationFrame 確保在下一幀立即播放，無縫連接
    requestAnimationFrame(() => {
      if (isWalking.value && currentDirection.value) {
        playWalkMotion(currentDirection.value)
      }
    })
    return
  }

  // 如果是走路動作結束但已停止走路，清除狀態即可
  if (groupLower === 'walk' && !isWalking.value) {
    console.log('✅ 走路動作結束，已停止走路')
    currentPlayingMotion.value = null
    return
  }

  // 如果正在走路狀態，不播放 Idle
  if (isWalking.value) {
    console.log('✅ 正在走路中，不播放 Idle')
    return
  }

  // 根據當前講話狀態決定下一個動作
  if (isTalking.value) {
    console.log('✅ 講話中，繼續循環播放 TapBody')
    // 使用 requestAnimationFrame 確保流暢循環
    requestAnimationFrame(() => {
      if (isTalking.value) {
        playTalkingMotion()
      }
    })
  } else {
    console.log(`✅ 待機中，繼續循環播放 Idle ${currentIdleMotionIndex.value + 1}`)
    // 使用 requestAnimationFrame 確保流暢循環
    requestAnimationFrame(() => {
      if (!isTalking.value && !isWalking.value) {
        playIdleMotion(currentIdleMotionIndex.value)
      }
    })
  }
}

// 控制角色動作狀態
const controlMotion = (talking) => {
  console.log('🎯 controlMotion 被調用')
  console.log('  talking:', talking)
  console.log('  之前的 isTalking:', isTalking.value)

  isTalking.value = talking

  if (talking) {
    console.log('🎤 開始說話，播放 TapBody 1')
    if (isWalking.value) {
      stopWalking({ onStop: () => stopBlinking(getModel()) })
    }
    playTalkingMotion()
    window.api.sendIdleState?.('talking')
  } else {
    console.log(`💤 結束說話，播放 Idle ${currentIdleMotionIndex.value + 1}`)
    playIdleMotion(currentIdleMotionIndex.value)

    if (shouldMove()) {
      startWalking({
        onStart: () => startBlinking(getModel(), isWalking),
        onMove: (direction) => {
          if (!isTalking.value && isWalkingEnabled.value && isWalking.value) {
            playWalkMotion(direction)
          }
        }
      })
    }

    window.api.sendIdleState?.('idle')
  }
}

// 處理滑鼠進入角色區域
const handleMouseEnter = () => {
  // 拖拽時不觸發滑鼠進入事件
  if (isDragging.value) return

  console.log('滑鼠進入角色區域')
  isMouseOver.value = true

  // 1. 立即停止走路
  if (isWalking.value) {
    stopWalking({ onStop: () => stopBlinking(getModel()) })
  }

  // 2. 立即停用滑鼠追蹤並重置角度
  disableMouseTracking()

  // 3. 使用 requestAnimationFrame 確保在下一幀執行，讓停止操作完成
  requestAnimationFrame(() => {
    // 4. 強制播放 Idle 1 (高優先級中斷當前動作)
    playIdleMotion(0, true)
    console.log('✅ 強制播放 Idle 1 (中斷走路動作)')

    // 5. 等待一小段時間後啟用滑鼠追蹤（讓 Idle 動畫先穩定）
    requestAnimationFrame(() => {
      setTimeout(() => {
        enableMouseTracking()
      }, 80)
    })
  })
}

// 處理滑鼠離開角色區域
const handleMouseLeave = () => {
  // 拖拽時不觸發滑鼠離開事件
  if (isDragging.value) return

  console.log('滑鼠離開角色區域')
  isMouseOver.value = false

  // 1. 立即停用滑鼠追蹤並重置角度
  disableMouseTracking()

  // 2. 使用 requestAnimationFrame 確保重置完成
  requestAnimationFrame(() => {
    // 3. 如果應該移動，立即開始走路（不播放 Idle）
    if (shouldMove()) {
      console.log('✅ 滑鼠離開，立即開始走路')
      startWalking({
        onStart: () => {
          startBlinking(getModel(), isWalking)
          // 立即播放走路動畫
          const currentPos = window.api.getWindowPosition()
          // 預設向右走
          playWalkMotion('right')
        },
        onMove: (direction) => {
          if (!isTalking.value && isWalkingEnabled.value && isWalking.value) {
            playWalkMotion(direction)
          }
        }
      })
    } else if (!isTalking.value) {
      // 4. 如果不需要移動，才播放當前選擇的 Idle 動作
      playIdleMotion(currentIdleMotionIndex.value)
    }
  })
}

// 顯示右鍵選單
const handleContextMenu = async (e) => {
  console.log('右鍵選單開啟')
  isContextMenuOpen.value = true

  if (isWalking.value) {
    stopWalking({ onStop: () => stopBlinking(getModel()) })
  }

  await showContextMenu(
    e,
    availableMotions,
    characters,
    currentCharacter,
    currentIdleMotionIndex,
    isWalkingEnabled
  )
}


// 初始化
const init = async () => {
  const app = initApp(liveCanvas.value)
  await loadModel(currentCharacter.value.path, handleMotionFinish)
  window.addEventListener('resize', () => updateModelPosition())
}

onMounted(async () => {
  destroy()
  await init()

  console.log('初始化完成，檢查是否應該開始移動')
  console.log('isWalkingEnabled:', isWalkingEnabled.value)
  console.log('shouldMove():', shouldMove())

  if (shouldMove()) {
    console.log('✅ 自動開始角色移動')
    setTimeout(() => {
      if (shouldMove()) {
        startWalking({
          onStart: () => startBlinking(getModel(), isWalking),
          onMove: (direction) => {
            if (!isTalking.value && isWalkingEnabled.value && isWalking.value) {
              playWalkMotion(direction)
            }
          }
        })
      }
    }, 1000)
  }

  // 監聽選單操作
  window.api.onContextMenuAction((action) => {
    console.log('右鍵選單關閉，動作:', action.type)
    isContextMenuOpen.value = false

    switch (action.type) {
      case 'switch-character':
        switchCharacter(action.data, handleMotionFinish)
        break
      case 'switch-idle-motion':
        switchIdleMotion(action.data.index)
        break
      case 'toggle-walking':
        const needsStart = toggleWalking(action.data, shouldMove)
        if (needsStart) {
          startWalking({
            onStart: () => startBlinking(getModel(), isWalking),
            onMove: (direction) => {
              if (!isTalking.value && isWalkingEnabled.value && isWalking.value) {
                playWalkMotion(direction)
              }
            }
          })
        }
        break
      case 'toggle-chat':
        // 打開對話視窗時，先標記對話視窗將要打開
        console.log('✅ 即將打開對話視窗，不重新開始走路')
        isChatWindowOpen.value = true  // 提前設置狀態，防止重新開始走路
        window.api.toggleChatWindow()
        break
      case 'minimize':
        window.api.minimizeToTray()
        break
      case 'close':
        window.api.closeApp()
        break
      case 'menu-closed':
        // 選單關閉但沒有執行任何操作
        console.log('✅ 選單關閉(無操作)，檢查是否重新開始走路')
        break
    }

    // 只有在不是打開對話視窗、不是切換走路、且應該移動的情況下才重新開始走路
    if (action.type !== 'toggle-walking' &&
        action.type !== 'toggle-chat' &&
        shouldMove()) {
      console.log('✅ 選單關閉後重新開始走路')
      startWalking({
        onStart: () => startBlinking(getModel(), isWalking),
        onMove: (direction) => {
          if (!isTalking.value && isWalkingEnabled.value && isWalking.value) {
            playWalkMotion(direction)
          }
        }
      })
    }
  })

  // 監聽嘴形控制
  window.api.onControlMouth((data) => {
    console.log('收到嘴形控制信號:', data)
    controlMouth(getModel(), data.isOpen)
  })

  // 監聽動作控制
  window.api.onControlMotion((data) => {
    console.log('收到動作控制信號:', data)
    controlMotion(data.isTalking)
  })

  // 監聽對話視窗狀態變化
  window.api.onChatWindowStateChange?.((data) => {
    console.log('對話視窗狀態變化:', data)

    // 更新對話視窗狀態
    isChatWindowOpen.value = data.isOpen

    if (data.isOpen) {
      // 對話視窗打開時，確保停止走路
      console.log('✅ 對話視窗已打開，停止走路')
      if (isWalking.value) {
        stopWalking({ onStop: () => stopBlinking(getModel()) })
      }
    } else {
      // 對話視窗關閉時，如果應該移動則重新開始走路
      console.log('✅ 對話視窗已關閉，檢查是否重新開始走路')
      if (shouldMove()) {
        startWalking({
          onStart: () => startBlinking(getModel(), isWalking),
          onMove: (direction) => {
            if (!isTalking.value && isWalkingEnabled.value && isWalking.value) {
              playWalkMotion(direction)
            }
          }
        })
      }
    }
  })
})
</script>

<template>
  <div
    @contextmenu="handleContextMenu"
    @mousedown="startDrag"
    @mousemove="onDrag"
    @mouseup="stopDrag"
    @mouseleave="stopDrag"
    class="drag-area"
  >
    <canvas
      ref="liveCanvas"
      @mouseenter="handleMouseEnter"
      @mouseleave="handleMouseLeave"
    ></canvas>
  </div>
</template>

<style scoped>
.drag-area {
  -webkit-app-region: no-drag;
}

canvas {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 100dvw;
  height: 100dvh;
  pointer-events: auto;
  border-radius: 60px;
}
</style>
