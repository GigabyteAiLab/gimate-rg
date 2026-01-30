// 顯示右鍵選單
export const showContextMenu = async (e, availableMotions, characters, currentCharacter, currentIdleMotionIndex, isWalkingEnabled) => {
  e.preventDefault()

  const x = e.screenX
  const y = e.screenY

  // 只篩選 Idle 動作
  const idleMotions = availableMotions.value.filter(motion => {
    const groupLower = motion.group.toLowerCase()
    return groupLower === 'idle'
  })

  const menuData = {
    characters: characters.map(char => ({
      name: char.name,
      path: char.path
    })),
    currentCharacter: currentCharacter.value.name,
    idleMotions: idleMotions.map(motion => ({
      group: motion.group,
      index: motion.index,
      name: motion.name,
      displayName: motion.displayName
    })),
    currentIdleMotionIndex: currentIdleMotionIndex.value,
    isWalkingEnabled: isWalkingEnabled.value
  }

  console.log('發送選單資料:', menuData)
  window.api.showContextMenu(x, y, menuData)

  return true // 返回選單已開啟
}
