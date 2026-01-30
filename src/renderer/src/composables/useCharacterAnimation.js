import { ref } from 'vue'

export function useCharacterAnimation() {
  let blinkInterval = null
  let mouthAnimationFrame = null
  let mouthOpenValue = 0

  const blinkSpeed = 0.15
  const blinkDuration = 150
  const blinkFrequency = 3000

  // 設定眼睛參數
  const setEyeParameter = (model, value) => {
    if (!model || !model.internalModel) return

    try {
      const eyeParams = [
        'ParamEyeLOpen',
        'ParamEyeROpen',
        'PARAM_EYE_L_OPEN',
        'PARAM_EYE_R_OPEN',
        'EyeLOpen',
        'EyeROpen'
      ]

      eyeParams.forEach(paramName => {
        try {
          model.internalModel.coreModel.setParameterValueById(paramName, value)
        } catch (e) {
          // 忽略不存在的參數
        }
      })
    } catch (error) {
      console.warn('設定眼睛參數失敗:', error)
    }
  }

  // 執行一次眨眼動作
  const performBlink = (model) => {
    if (!model || !model.internalModel) return

    let currentValue = 1
    let isClosing = true

    const blinkAnimation = setInterval(() => {
      if (isClosing) {
        currentValue -= blinkSpeed
        if (currentValue <= 0) {
          currentValue = 0
          isClosing = false
        }
      } else {
        currentValue += blinkSpeed
        if (currentValue >= 1) {
          currentValue = 1
          clearInterval(blinkAnimation)
        }
      }
      setEyeParameter(model, currentValue)
    }, 16)
  }

  // 開始眨眼循環
  const startBlinking = (model, isWalking) => {
    if (blinkInterval) return

    console.log('開始眨眼循環')
    performBlink(model)

    blinkInterval = setInterval(() => {
      const randomDelay = Math.random() * 1000
      setTimeout(() => {
        if (isWalking.value) {
          performBlink(model)
        }
      }, randomDelay)
    }, blinkFrequency)
  }

  // 停止眨眼循環
  const stopBlinking = (model) => {
    if (blinkInterval) {
      clearInterval(blinkInterval)
      blinkInterval = null
      console.log('停止眨眼循環')
      setEyeParameter(model, 1)
    }
  }

  // 設定嘴形參數
  const setMouthParameter = (model, value) => {
    if (!model || !model.internalModel) return

    try {
      const mouthParams = [
        'ParamMouthOpenY',
        'PARAM_MOUTH_OPEN_Y',
        'MouthOpenY',
        'ParamMouthForm',
        'PARAM_MOUTH_FORM'
      ]

      mouthParams.forEach(paramName => {
        try {
          model.internalModel.coreModel.setParameterValueById(paramName, value)
        } catch (e) {
          // 忽略不存在的參數
        }
      })
    } catch (error) {
      console.warn('設定嘴形參數失敗:', error)
    }
  }

  // 控制嘴形
  const controlMouth = (model, isOpen) => {
    if (!model || !model.internalModel) return

    const targetValue = isOpen ? 0 : 1

    if (mouthAnimationFrame) {
      cancelAnimationFrame(mouthAnimationFrame)
    }

    const animate = () => {
      const diff = targetValue - mouthOpenValue
      if (Math.abs(diff) < 0.01) {
        mouthOpenValue = targetValue
        setMouthParameter(model, mouthOpenValue)
        return
      }

      mouthOpenValue += diff * 0.3
      setMouthParameter(model, mouthOpenValue)
      mouthAnimationFrame = requestAnimationFrame(animate)
    }

    animate()
  }

  return {
    startBlinking,
    stopBlinking,
    controlMouth
  }
}
