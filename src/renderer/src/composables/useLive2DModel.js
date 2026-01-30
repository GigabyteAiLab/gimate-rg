import { ref } from 'vue'
import * as PIXI from 'pixi.js'
import { Live2DModel } from 'pixi-live2d-display/cubism4'

// 獲取資源基礎路徑
const getBasePath = () => {
  // public 目錄的內容會被複製到 renderer 目錄
  // 開發環境：dev server 的根路徑
  // 打包環境：相對於 HTML 檔案的路徑
  const basePath = import.meta.env.DEV ? '/live2dModel/' : './live2dModel/'
  console.log('getBasePath:', basePath, 'DEV:', import.meta.env.DEV)
  return basePath
}

// 可用的角色列表
const getCharacters = () => {
  const basePath = getBasePath()
  const characters = [
    { name: 'AG', path: `${basePath}AG/AG.model3.json` }
  ]
  console.log('getCharacters:', characters)
  return characters
}

export function useLive2DModel() {
  const characters = getCharacters()
  const currentCharacter = ref(characters[0])
  const availableMotions = ref([])
  const currentMotion = ref(null)
  const currentIdleMotionIndex = ref(0)
  const isTalking = ref(false)
  const currentPlayingMotion = ref(null)
  const currentDirection = ref(null)

  let model = null
  let app = null

  // 自適應縮放模型
  const autoScaleModel = () => {
    if (!model || !app) return

    const canvasWidth = app.renderer.width
    const canvasHeight = app.renderer.height
    const modelWidth = model.width
    const modelHeight = model.height

    // 計算適合的縮放比例（留 10% 邊距）
    let scaleX = (canvasWidth * 0.9) / modelWidth
    let scaleY = (canvasHeight * 0.9) / modelHeight
    let scale = Math.min(scaleX, scaleY)

    model.scale.set(scale)
    console.log('模型縮放比例:', scale)
  }

  // 將模型定位在左右置中、垂直置底
  const updateModelPosition = () => {
    if (!model || !app) return
    const canvasWidth = app.renderer.width
    const canvasHeight = app.renderer.height
    model.anchor.set(0.5, 1)
    model.x = canvasWidth / 2
    model.y = canvasHeight
  }

  // 獲取可用的動作列表
  const loadAvailableMotions = () => {
    if (!model || !model.internalModel || !model.internalModel.motionManager) {
      availableMotions.value = []
      return
    }

    const motions = []
    const definitions = model.internalModel.motionManager.definitions

    if (definitions) {
      Object.keys(definitions).forEach(groupName => {
        const group = definitions[groupName]
        if (Array.isArray(group)) {
          group.forEach((motion, index) => {
            const groupLower = groupName.toLowerCase()
            motions.push({
              group: groupName,
              index: index,
              name: `${groupName} ${index + 1}`,
              displayName: groupLower === 'idle' ? `Idle ${index + 1}` :
                          groupLower === 'tapbody' || groupLower === 'tap_body' ? `TapBody ${index + 1}` :
                          `${groupName} ${index + 1}`
            })
          })
        }
      })
    }

    availableMotions.value = motions
    console.log('可用動作:', motions)
  }

  // 播放指定動作
  const playMotion = (motion) => {
    if (!model) return
    console.log('手動播放動作:', motion)
    currentMotion.value = motion
    model.motion(motion.group, motion.index, 3)
  }

  // 播放 idle 動作
  const playIdleMotion = (idleIndex = 0, forceImmediate = false) => {
    if (!model) return

    try {
      const possibleNames = ['Idle', 'idle', 'IDLE']
      let success = false

      for (const name of possibleNames) {
        try {
          // 如果是強制立即播放,使用優先級 3 強制中斷當前動作
          const priority = forceImmediate ? 3 : 2
          const result = model.motion(name, idleIndex, priority)
          console.log(`播放 ${name} ${idleIndex + 1} (優先級: ${priority})`, result)
          success = true
          break
        } catch (e) {
          console.log(`嘗試 ${name} 失敗:`, e)
        }
      }

      if (!success) {
        console.warn('播放 idle 動作失敗: 找不到對應的動作組')
      }
    } catch (error) {
      console.warn('播放 idle 動作失敗:', error)
    }
  }

  // 播放講話動作（TapBody 1）
  const playTalkingMotion = () => {
    if (!model || !model.internalModel) {
      console.warn('playTalkingMotion: 模型尚未載入')
      return
    }

    try {
      const possibleNames = ['TapBody', 'tap_body', 'Tap', 'tap']
      let success = false

      for (const name of possibleNames) {
        try {
          const result = model.motion(name, 0, 3)
          console.log(`播放 ${name} 1（講話動作）`, result)
          if (result !== false) {
            success = true
            break
          }
        } catch (e) {
          console.log(`嘗試 ${name} 失敗:`, e)
        }
      }

      if (!success) {
        console.error('播放 TapBody 動作失敗: 找不到對應的動作組')
      }
    } catch (error) {
      console.error('播放 TapBody 動作失敗:', error)
    }
  }

  // 播放走路動作
  const playWalkMotion = (direction) => {
    if (!model) return

    const motionIndex = direction === 'left' ? 0 : 1

    // 檢查是否已經在播放相同的走路動畫
    if (currentPlayingMotion.value &&
        currentPlayingMotion.value.group.toLowerCase() === 'walk' &&
        currentPlayingMotion.value.index === motionIndex) {
      return
    }

    try {
      const possibleNames = ['Walk', 'walk', 'WALK']
      let success = false

      for (const name of possibleNames) {
        try {
          const priority = currentDirection.value === direction ? 2 : 3
          const result = model.motion(name, motionIndex, priority)
          console.log(`播放 ${name} ${direction} (${motionIndex}), 優先級: ${priority}`)
          success = true
          currentDirection.value = direction
          break
        } catch (e) {
          console.log(`嘗試 ${name} 失敗:`, e)
        }
      }

      if (!success) {
        console.warn(`播放 Walk ${direction} 動作失敗: 找不到對應的動作組`)
      }
    } catch (error) {
      console.warn(`播放 Walk ${direction} 動作失敗:`, error)
    }
  }

  // 載入模型
  const loadModel = async (modelPath, onMotionFinish) => {
    console.log('=== loadModel 開始 ===')
    console.log('modelPath:', modelPath)
    console.log('當前 URL:', window.location.href)
    console.log('import.meta.env.DEV:', import.meta.env.DEV)
    console.log('import.meta.env.PROD:', import.meta.env.PROD)

    try {
      // 清理舊模型
      if (model) {
        console.log('清理舊模型')
        app.stage.removeChild(model)
        model.destroy()
        model = null
      }

      console.log('開始載入新模型,完整路徑:', modelPath)

      // 嘗試載入模型 - 完全啟用互動,我們稍後手動控制
      model = await Live2DModel.from(modelPath, {
        autoInteract: true  // 先啟用互動系統
      })
      console.log('✓ 模型載入成功')

      // 關閉自動隨機動作
      if (model.internalModel && model.internalModel.motionManager) {
        model.internalModel.motionManager.autoIdle = false
      }

      app.stage.addChild(model)
      updateModelPosition()
      autoScaleModel()
      loadAvailableMotions()

      console.log('模型的動作定義:', model.internalModel.motionManager.definitions)
      console.log('模型的 trackers:', model.trackers)
      console.log('focusController:', model.internalModel.focusController)

      // 初始化後立即停用滑鼠追蹤
      setTimeout(() => {
        disableMouseTracking()
      }, 100)

      // 初始播放當前選擇的待機動作
      setTimeout(() => {
        playIdleMotion(currentIdleMotionIndex.value)
      }, 500)

      // 監聽動作開始事件
      model.internalModel.motionManager.on('motionStart', (group, index) => {
        console.log(`動作開始: ${group} ${index}`)
        currentPlayingMotion.value = { group, index }
      })

      // 監聽動作結束事件
      model.internalModel.motionManager.on('motionFinish', (group) => {
        if (onMotionFinish) {
          onMotionFinish(group)
        }
      })

      // interaction - 點擊身體時播放 tap_body
      model.on('hit', (hitAreas) => {
        if (hitAreas.includes('body') && !isTalking.value) {
          const possibleNames = ['TapBody', 'tap_body', 'Tap']
          for (const name of possibleNames) {
            try {
              model.motion(name, 0, 2)
              break
            } catch (e) {
              // 繼續嘗試
            }
          }
        }
      })

      console.log('模型設置完成')
    } catch (error) {
      console.error('載入模型時發生錯誤:', error)
      throw error
    }
  }

  // 切換角色
  const switchCharacter = async (character, onMotionFinish) => {
    try {
      if (!character || !character.name) {
        console.error('無效的角色資料:', character)
        return
      }

      let targetCharacter = character
      if (!character.path) {
        targetCharacter = characters.find(c => c.name === character.name)
      }

      if (!targetCharacter || !targetCharacter.path) {
        console.error('找不到角色或路徑:', targetCharacter)
        return
      }

      currentCharacter.value = targetCharacter
      await loadModel(targetCharacter.path, onMotionFinish)
    } catch (error) {
      console.error('切換角色失敗:', error)
    }
  }

  // 切換待機動作
  const switchIdleMotion = (idleIndex) => {
    console.log(`切換待機動作到 Idle ${idleIndex + 1}`)
    currentIdleMotionIndex.value = idleIndex

    if (!isTalking.value) {
      playIdleMotion(idleIndex)
    }
  }

  // 初始化 PIXI 應用
  const initApp = (canvas) => {
    app = new PIXI.Application({
      view: canvas,
      autoStart: true,
      backgroundAlpha: 0,
      resizeTo: canvas
    })
    return app
  }

  // 啟用滑鼠追蹤
  const enableMouseTracking = () => {
    if (!model) {
      console.warn('⚠️ 無法啟用滑鼠追蹤: 模型未載入')
      return
    }

    console.log('✅ 啟用 Live2D 滑鼠追蹤')

    // 先重置角度到中心位置
    if (model.internalModel && model.internalModel.focusController) {
      model.internalModel.focusController.focus(0, 0)
      console.log('✓ 啟用前先重置焦點到中心 (0, 0)')
    }

    // 重置所有角度參數
    if (model.internalModel && model.internalModel.coreModel) {
      try {
        const paramAngleX = model.internalModel.coreModel.getParamIndex('ParamAngleX')
        const paramAngleY = model.internalModel.coreModel.getParamIndex('ParamAngleY')
        const paramAngleZ = model.internalModel.coreModel.getParamIndex('ParamAngleZ')
        const paramBodyAngleX = model.internalModel.coreModel.getParamIndex('ParamBodyAngleX')
        const paramBodyAngleY = model.internalModel.coreModel.getParamIndex('ParamBodyAngleY')
        const paramBodyAngleZ = model.internalModel.coreModel.getParamIndex('ParamBodyAngleZ')

        if (paramAngleX >= 0) model.internalModel.coreModel.setParamFloat(paramAngleX, 0)
        if (paramAngleY >= 0) model.internalModel.coreModel.setParamFloat(paramAngleY, 0)
        if (paramAngleZ >= 0) model.internalModel.coreModel.setParamFloat(paramAngleZ, 0)
        if (paramBodyAngleX >= 0) model.internalModel.coreModel.setParamFloat(paramBodyAngleX, 0)
        if (paramBodyAngleY >= 0) model.internalModel.coreModel.setParamFloat(paramBodyAngleY, 0)
        if (paramBodyAngleZ >= 0) model.internalModel.coreModel.setParamFloat(paramBodyAngleZ, 0)

        console.log('✓ 啟用前重置角度參數到 0')
      } catch (error) {
        console.log('重置角度參數時出錯:', error)
      }
    }

    // 啟用 focusController
    if (model.internalModel && model.internalModel.focusController) {
      model.internalModel.focusController.enabled = true
      console.log('✓ focusController.enabled = true')
    }

    // 設置滑鼠追蹤目標
    if (model.trackers && model.trackers.mouse && app) {
      model.trackers.mouse.target = app.renderer.plugins.interaction
      console.log('✓ 設置 mouse.target')
    }

    // 啟用 PIXI 互動
    model.buttonMode = true
    model.interactive = true
    console.log('✓ interactive = true, buttonMode = true')
  }

  // 停用滑鼠追蹤
  const disableMouseTracking = () => {
    if (!model) {
      console.warn('⚠️ 無法停用滑鼠追蹤: 模型未載入')
      return
    }

    console.log('❌ 停用 Live2D 滑鼠追蹤並重置角度')

    // 方法1: 使用 focusController
    if (model.internalModel && model.internalModel.focusController) {
      model.internalModel.focusController.enabled = false
      console.log('✓ focusController.enabled = false')

      // 重置焦點位置到中心 (0, 0)
      model.internalModel.focusController.focus(0, 0)
      console.log('✓ 重置焦點位置到中心 (0, 0)')
    }

    // 方法2: 重置 Live2D 內部模型的角度參數
    if (model.internalModel && model.internalModel.coreModel) {
      try {
        // 重置角度相關的參數
        const paramAngleX = model.internalModel.coreModel.getParamIndex('ParamAngleX')
        const paramAngleY = model.internalModel.coreModel.getParamIndex('ParamAngleY')
        const paramAngleZ = model.internalModel.coreModel.getParamIndex('ParamAngleZ')
        const paramBodyAngleX = model.internalModel.coreModel.getParamIndex('ParamBodyAngleX')
        const paramBodyAngleY = model.internalModel.coreModel.getParamIndex('ParamBodyAngleY')
        const paramBodyAngleZ = model.internalModel.coreModel.getParamIndex('ParamBodyAngleZ')

        if (paramAngleX >= 0) model.internalModel.coreModel.setParamFloat(paramAngleX, 0)
        if (paramAngleY >= 0) model.internalModel.coreModel.setParamFloat(paramAngleY, 0)
        if (paramAngleZ >= 0) model.internalModel.coreModel.setParamFloat(paramAngleZ, 0)
        if (paramBodyAngleX >= 0) model.internalModel.coreModel.setParamFloat(paramBodyAngleX, 0)
        if (paramBodyAngleY >= 0) model.internalModel.coreModel.setParamFloat(paramBodyAngleY, 0)
        if (paramBodyAngleZ >= 0) model.internalModel.coreModel.setParamFloat(paramBodyAngleZ, 0)

        console.log('✓ 重置角度參數到 0')
      } catch (error) {
        console.log('重置角度參數時出錯:', error)
      }
    }

    // 方法3: 清除滑鼠追蹤目標
    if (model.trackers && model.trackers.mouse) {
      model.trackers.mouse.target = null
      console.log('✓ mouse.target = null')
    }

    // 方法4: 停用 PIXI 互動(但保留點擊功能)
    model.buttonMode = false
    console.log('✓ buttonMode = false')
  }

  // 清理資源
  const destroy = () => {
    model?.destroy()
    app?.destroy()
  }

  return {
    // 狀態
    characters,
    currentCharacter,
    availableMotions,
    currentMotion,
    currentIdleMotionIndex,
    isTalking,
    currentPlayingMotion,
    currentDirection,

    // 方法
    loadModel,
    switchCharacter,
    switchIdleMotion,
    playIdleMotion,
    playTalkingMotion,
    playWalkMotion,
    playMotion,
    updateModelPosition,
    enableMouseTracking,
    disableMouseTracking,
    initApp,
    destroy,

    // 獲取實例
    getModel: () => model,
    getApp: () => app
  }
}
