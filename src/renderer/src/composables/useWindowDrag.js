import { ref } from 'vue'

export function useWindowDrag() {
  const isDragging = ref(false)

  let startX = 0
  let startY = 0
  let windowStartX = 0
  let windowStartY = 0

  // 開始拖拽視窗
  const startDrag = async (e) => {
    isDragging.value = true
    startX = e.screenX
    startY = e.screenY

    const position = await window.api.getWindowPosition()
    windowStartX = position.x
    windowStartY = position.y

    document.body.style.cursor = 'move'
  }

  // 拖拽視窗中
  const onDrag = (e) => {
    if (!isDragging.value) return

    const deltaX = e.screenX - startX
    const deltaY = e.screenY - startY

    const newX = windowStartX + deltaX
    const newY = windowStartY + deltaY

    window.api.setWindowPosition(newX, newY)
  }

  // 停止拖拽視窗
  const stopDrag = () => {
    isDragging.value = false
    document.body.style.cursor = 'default'
  }

  return {
    isDragging,
    startDrag,
    onDrag,
    stopDrag
  }
}
