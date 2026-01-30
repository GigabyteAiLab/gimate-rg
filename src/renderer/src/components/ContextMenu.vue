<template>
  <div class="context-menu" @click="handleClick">
    <div class="menu-section">
      <div class="menu-item" @click="handleChatToggle">
        <span>{{ isChatOpen ? '❌ 關閉對話' : '💬 開啟對話' }}</span>
      </div>
    </div>

    <div class="menu-divider"></div>

    <!-- <div class="menu-section">
      <div class="menu-item dropdown-trigger" @click.stop="toggleCharacterDropdown">
        <span>切換角色</span>
        <span class="current-value">{{ menuData.currentCharacter || 'AG' }}</span>
        <span class="arrow" :class="{ open: showCharacterDropdown }">▼</span>
      </div>
      <div class="dropdown" :class="{ show: showCharacterDropdown }">
        <div v-if="!menuData.characters || menuData.characters.length === 0" class="dropdown-item disabled">
          載入中...
        </div>
        <div
          v-else
          v-for="character in menuData.characters"
          :key="character.name"
          class="dropdown-item"
          :class="{ active: character.name === menuData.currentCharacter }"
          @click.stop="handleSwitchCharacter(character)"
        >
          {{ character.name }}
        </div>
      </div>
    </div> -->

    <!-- <div class="menu-divider"></div>

    <div class="menu-section">
      <div class="menu-item dropdown-trigger" @click.stop="toggleIdleMotionDropdown">
        <span>切換待機動作</span>
        <span class="current-value">Idle {{ (menuData.currentIdleMotionIndex || 0) + 1 }}</span>
        <span class="arrow" :class="{ open: showIdleMotionDropdown }">▼</span>
      </div>
      <div class="dropdown" :class="{ show: showIdleMotionDropdown }">
        <template v-if="menuData.idleMotions && menuData.idleMotions.length > 0">
          <div
            v-for="motion in menuData.idleMotions"
            :key="`${motion.group}-${motion.index}`"
            class="dropdown-item"
            :class="{ active: motion.index === menuData.currentIdleMotionIndex }"
            @click="handleSwitchIdleMotion(motion)"
          >
            {{ motion.displayName }}
          </div>
        </template>
        <div v-else class="dropdown-item disabled">無可用待機動作</div>
      </div>
    </div> -->

    <div class="menu-divider"></div>

    <div class="menu-section">
      <div class="menu-item toggle-item" @click="handleWalkingToggle">
        <span>角色移動</span>
        <span class="toggle-switch" :class="{ active: isWalkingEnabled }">
          {{ isWalkingEnabled ? 'ON' : 'OFF' }}
        </span>
      </div>
    </div>

    <div class="menu-divider"></div>

    <div class="menu-section">
      <div class="menu-item" @click="handleMinimize">
        <span>最小化</span>
      </div>
      <div class="menu-item danger" @click="handleClose">
        <span>關閉GiMATE RG</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';

const showCharacterDropdown = ref(false);
const showIdleMotionDropdown = ref(false);
const isChatOpen = ref(false);
const isWalkingEnabled = ref(false);

const menuData = ref({
  characters: [],
  currentCharacter: null,
  idleMotions: [],
  currentIdleMotionIndex: 0,
  isWalkingEnabled: false
});

// 切換角色下拉選單
const toggleCharacterDropdown = () => {
  showCharacterDropdown.value = !showCharacterDropdown.value;
  showIdleMotionDropdown.value = false;
};

// 切換待機動作下拉選單
const toggleIdleMotionDropdown = () => {
  showIdleMotionDropdown.value = !showIdleMotionDropdown.value;
  showCharacterDropdown.value = false;
};

// 關閉所有下拉選單
const closeAllDropdowns = () => {
  showCharacterDropdown.value = false;
  showIdleMotionDropdown.value = false;
};

// 處理切換角色
const handleSwitchCharacter = (character) => {
  // 創建一個純淨的物件，只包含需要的屬性
  const cleanCharacter = {
    name: character.name,
    path: character.path
  };

  window.electron.ipcRenderer.send('context-menu-action', {
    type: 'switch-character',
    data: cleanCharacter
  });
  closeAllDropdowns();
};

// 處理切換待機動作
const handleSwitchIdleMotion = (motion) => {
  // 創建一個純淨的物件
  const cleanMotion = {
    group: motion.group,
    index: motion.index,
    name: motion.name,
    displayName: motion.displayName
  };

  window.electron.ipcRenderer.send('context-menu-action', {
    type: 'switch-idle-motion',
    data: cleanMotion
  });
  closeAllDropdowns();
};

// 處理切換對話視窗
const handleChatToggle = () => {
  window.electron.ipcRenderer.send('context-menu-action', { type: 'toggle-chat' });
};

// 處理切換角色移動
const handleWalkingToggle = () => {
  const newState = !isWalkingEnabled.value;
  isWalkingEnabled.value = newState;
  window.electron.ipcRenderer.send('context-menu-action', {
    type: 'toggle-walking',
    data: newState
  });
};

// 處理最小化
const handleMinimize = () => {
  window.electron.ipcRenderer.send('context-menu-action', { type: 'minimize' });
};

// 處理關閉
const handleClose = () => {
  window.electron.ipcRenderer.send('context-menu-action', { type: 'close' });
};

// 監聽選單資料更新
const handleMenuDataUpdate = (event, data) => {
  menuData.value = data;
  isChatOpen.value = data.isChatOpen || false;
  isWalkingEnabled.value = data.isWalkingEnabled || false;
};

// 監聽對話視窗狀態更新
const handleChatStateUpdate = (event, isOpen) => {
  isChatOpen.value = isOpen;
};

// 失去焦點時關閉視窗
const handleBlur = () => {
  window.electron.ipcRenderer.send('close-context-menu');
};

// 點擊事件處理
const handleClick = (event) => {
  // 如果點擊的是下拉項目或下拉觸發器，不要關閉
  if (event.target.closest('.dropdown-item') || event.target.closest('.dropdown-trigger')) {
    return;
  }

  // 否則關閉所有下拉選單
  closeAllDropdowns();
};

onMounted(() => {
  window.electron.ipcRenderer.on('update-menu-data', handleMenuDataUpdate);
  window.electron.ipcRenderer.on('update-chat-state', handleChatStateUpdate);
  window.addEventListener('blur', handleBlur);
});

onUnmounted(() => {
  window.electron.ipcRenderer.removeListener('update-menu-data', handleMenuDataUpdate);
  window.electron.ipcRenderer.removeListener('update-chat-state', handleChatStateUpdate);
  window.removeEventListener('blur', handleBlur);
});
</script>

<style scoped>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

.context-menu {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  background: rgba(30, 30, 30, 0.95);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  padding: 8px 0;
  min-width: 180px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
  cursor: default;
  color: white;
  font-size: 14px;
  user-select: none;
}

.menu-section {
  padding: 4px 0;
}

.menu-item {
  padding: 10px 16px;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.menu-item:hover {
  background: rgba(255, 255, 255, 0.1);
}

.menu-item.danger {
  color: #fc8181;
}

.menu-item.danger:hover {
  background: rgba(245, 101, 101, 0.2);
}

.menu-item.dropdown-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
}

.current-value {
  color: #4299e1;
  font-weight: 600;
  flex: 1;
  text-align: right;
}

.arrow {
  font-size: 10px;
  transition: transform 0.2s;
  color: rgba(255, 255, 255, 0.6);
}

.arrow.open {
  transform: rotate(180deg);
}

.dropdown {
  background: rgba(20, 20, 20, 0.95);
  border-radius: 6px;
  margin: 4px 8px 8px 8px;
  padding: 4px 0;
  max-height: 200px;
  overflow-y: auto;
  border: 1px solid rgba(255, 255, 255, 0.05);
  display: none;
  pointer-events: auto;
  position: relative;
  z-index: 100;
}

.dropdown.show {
  display: block;
}

.dropdown::-webkit-scrollbar {
  width: 6px;
}

.dropdown::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
}

.dropdown::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 3px;
}

.dropdown-item {
  padding: 8px 16px;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 13px;
  pointer-events: auto;
  position: relative;
  z-index: 10;
}

.dropdown-item:hover {
  background: rgba(255, 255, 255, 0.1);
}

.dropdown-item.active {
  background: rgba(66, 153, 225, 0.2);
  color: #4299e1;
  position: relative;
}

.toggle-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.toggle-switch {
  padding: 4px 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.5);
  font-size: 11px;
  font-weight: 600;
  transition: all 0.3s;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.toggle-switch.active {
  background: rgba(72, 187, 120, 0.3);
  color: #48bb78;
  border-color: rgba(72, 187, 120, 0.5);
}

.dropdown-item.active::after {
  content: '✓';
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
}

.dropdown-item.disabled {
  color: rgba(255, 255, 255, 0.4);
  cursor: not-allowed;
}

.dropdown-item.disabled:hover {
  background: transparent;
}

.menu-divider {
  height: 1px;
  background: rgba(255, 255, 255, 0.1);
  margin: 4px 8px;
}
</style>
