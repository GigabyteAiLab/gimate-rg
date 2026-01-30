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

  // 如果是走路動作結束，且正在走路狀態，繼續播放走路動畫
  if (groupLower === 'walk' && isWalking.value) {
    console.log('✅ 走路動作結束，立即重新播放走路動畫')
    currentPlayingMotion.value = null
    setTimeout(() => {
      if (isWalking.value && currentDirection.value) {
        playWalkMotion(currentDirection.value)
      }
    }, 50)
    return
  }

  // 如果是走路動作結束但已停止走路，什麼都不做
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
    setTimeout(() => {
      if (isTalking.value) {
        playTalkingMotion()
      }
    }, 50)
  } else {
    console.log(`✅ 待機中，繼續循環播放 Idle ${currentIdleMotionIndex.value + 1}`)
    setTimeout(() => {
      if (!isTalking.value && !isWalking.value) {
        playIdleMotion(currentIdleMotionIndex.value)
      }
    }, 50)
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
  console.log('滑鼠進入角色區域')
  isMouseOver.value = true

  // 1. 停止走路並停止眨眼
  if (isWalking.value) {
    stopWalking({ onStop: () => stopBlinking(getModel()) })
  }

  // 2. 先重置角度
  disableMouseTracking()

  // 3. 立即強制播放 Idle 1 (使用高優先級中斷當前動作)
  playIdleMotion(0, true)  // 第二個參數 true 表示強制立即播放
  console.log('✅ 強制播放 Idle 1 (中斷走路動作)')

  // 4. 短暫延遲後啟用滑鼠追蹤 (讓 Idle 動畫先執行一幀)
  setTimeout(() => {
    enableMouseTracking()
  }, 100)
}

// 處理滑鼠離開角色區域
const handleMouseLeave = () => {
  console.log('滑鼠離開角色區域')
  isMouseOver.value = false

  // 1. 停用滑鼠追蹤並重置角度
  disableMouseTracking()

  // 2. 播放當前選擇的 Idle 動作
  setTimeout(() => {
    if (!isTalking.value) {
      playIdleMotion(currentIdleMotionIndex.value)
    }
  }, 50)

  // 3. 如果應該移動,重新開始走路
  if (shouldMove()) {
    setTimeout(() => {
      startWalking({
        onStart: () => startBlinking(getModel(), isWalking),
        onMove: (direction) => {
          if (!isTalking.value && isWalkingEnabled.value && isWalking.value) {
            playWalkMotion(direction)
          }
        }
      })
    }, 200)
  }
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
    console.log('右鍵選單關閉')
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
        window.api.toggleChatWindow()
        break
      case 'minimize':
        window.api.minimizeToTray()
        break
      case 'close':
        window.api.closeApp()
        break
    }

    if (action.type !== 'toggle-walking' && shouldMove()) {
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
    isChatWindowOpen.value = data.isOpen

    if (data.isOpen) {
      if (isWalking.value) {
        stopWalking({ onStop: () => stopBlinking(getModel()) })
      }
    } else {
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
