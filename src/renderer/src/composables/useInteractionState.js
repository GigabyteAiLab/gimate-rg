import { ref, computed } from 'vue'

export function useInteractionState() {
  const isMouseOver = ref(false)
  const isChatWindowOpen = ref(false)
  const isContextMenuOpen = ref(false)

  // 檢查是否應該移動
  const shouldMove = (isWalkingEnabled, isTalking) => {
    return isWalkingEnabled.value &&
           !isTalking.value &&
           !isMouseOver.value &&
           !isChatWindowOpen.value &&
           !isContextMenuOpen.value
  }

  return {
    isMouseOver,
    isChatWindowOpen,
    isContextMenuOpen,
    shouldMove
  }
}
