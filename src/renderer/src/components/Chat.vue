

<script setup>
import { ref, nextTick, onMounted, onUnmounted } from 'vue';
import { GoogleGenAI } from "@google/genai";
import { marked } from 'marked';

const chatContainerRef = ref(null);
const textInputRef = ref(null);
const inputText = ref('');
const messages = ref([]);
const isTyping = ref(false);
const isRecording = ref(false);
const isWaitingResponse = ref(false); // 是否正在等待 AI 回應
const isExpanded = ref(false); // 視窗是否已放大
const currentIdleState = ref('idle1'); // 當前 idle 狀態
const showSettings = ref(false); // 是否顯示設定頁面
let recognition = null;
let previousInputLength = 0; // 記錄上一次的輸入長度
let voiceInputTimer = null; // 語音輸入計時器
let shouldStopResponse = false; // 是否應該停止回應

let ai = null;

// 設定相關
const aiMode = ref('local'); // 'cloud' 或 'local' - 預設使用地端
const cloudProvider = ref('gemini'); // 'gemini', 'openai', 'claude' 等
const cloudModel = ref('gemini-3-flash-preview');
const apiKey = ref('');
const localEndpoint = ref('http://localhost:5000/llm_inference'); // 預設地端 AI 完整路徑
const localResponseMode = ref('streaming'); // 'streaming' 或 'normal' - 預設串流模式

// 為每個 AI 供應商儲存的 API Key
const apiKeys = ref({
  gemini: '',
  openai: '',
  claude: ''
});

// AI 提供商選項
const cloudProviders = [
  { value: 'gemini', label: 'Google Gemini' },
  // { value: 'openai', label: 'OpenAI' },
  // { value: 'claude', label: 'Anthropic Claude' }
];

// 模型選項（根據提供商動態變化）
const modelOptions = {
  gemini: [
    { value: 'gemini-3-flash-preview', label: 'Gemini 3.0 Flash Preview' },
    // { value: 'gemini-2.0-flash-exp', label: 'Gemini 2.0 Flash Experimental' },
    // { value: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro' },
    // { value: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash' }
  ],
  openai: [
    { value: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
    { value: 'gpt-4', label: 'GPT-4' },
    { value: 'gpt-4o', label: 'GPT-4o' },
    { value: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo' }
  ],
  claude: [
    { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet' },
    { value: 'claude-3-opus-20240229', label: 'Claude 3 Opus' },
    { value: 'claude-3-sonnet-20240229', label: 'Claude 3 Sonnet' },
    { value: 'claude-3-haiku-20240307', label: 'Claude 3 Haiku' }
  ]
};

// 初始化 AI
const initAI = () => {
  try {
    if (aiMode.value === 'local') {
      console.log('✅ 使用地端 AI 模式');
      return;
    }

    if (!apiKey.value) {
      console.warn('⚠️ API Key 未設定');
      return;
    }

    if (cloudProvider.value === 'gemini') {
      ai = new GoogleGenAI({ apiKey: apiKey.value });
      console.log('✅ Gemini AI 初始化成功');
    } else if (cloudProvider.value === 'openai') {
      // OpenAI 不需要特別初始化，直接在 sendMessage 中使用 fetch
      console.log('✅ OpenAI 設定完成');
    } else if (cloudProvider.value === 'claude') {
      // Claude 不需要特別初始化，直接在 sendMessage 中使用 fetch
      console.log('✅ Claude 設定完成');
    } else {
      console.warn('⚠️ 未知的 AI 提供商');
    }
  } catch (error) {
    console.error('❌ AI 初始化失敗:', error);
  }
};

// 切換設定頁面
const toggleSettings = () => {
  showSettings.value = !showSettings.value;
};

// 當切換 AI 提供商時，自動選擇該提供商的第一個模型並載入對應的 API Key
const handleProviderChange = () => {
  const models = modelOptions[cloudProvider.value];
  if (models && models.length > 0) {
    cloudModel.value = models[0].value;
  }

  // 載入該提供商對應的 API Key
  apiKey.value = apiKeys.value[cloudProvider.value] || '';
};

// 儲存設定
const saveSettings = () => {
  // 儲存當前供應商的 API Key
  if (cloudProvider.value && apiKey.value) {
    apiKeys.value[cloudProvider.value] = apiKey.value;
  }

  // 將設定儲存到 localStorage
  const settings = {
    aiMode: aiMode.value,
    cloudProvider: cloudProvider.value,
    cloudModel: cloudModel.value,
    apiKeys: apiKeys.value, // 儲存所有供應商的 API Keys
    localEndpoint: localEndpoint.value,
    localResponseMode: localResponseMode.value // 儲存地端回傳模式
  };
  localStorage.setItem('chatSettings', JSON.stringify(settings));

  // 通知主程序更新當前會話的 AI 模式
  if (window.api && window.api.updateAiMode) {
    window.api.updateAiMode(aiMode.value);
  }

  // 重新初始化 AI
  initAI();

  // 添加 AI 設定變更的系統訊息（如果不是第一次打開）
  if (messages.value.length > 0) {
    addAIConfigMessage();
  }

  // 關閉設定頁面
  showSettings.value = false;

  console.log('✅ 設定已儲存');
};

// 載入設定
const loadSettings = () => {
  try {
    const saved = localStorage.getItem('chatSettings');
    if (saved) {
      const settings = JSON.parse(saved);

      // 預設使用地端模式（稍後會被主程序的狀態覆蓋，如果有的話）
      aiMode.value = 'local';

      // 載入雲端 AI 的設定
      cloudProvider.value = settings.cloudProvider || 'gemini';
      cloudModel.value = settings.cloudModel || 'gemini-3-flash-preview';

      // 載入所有供應商的 API Keys
      if (settings.apiKeys) {
        apiKeys.value = settings.apiKeys;
        // 設定當前供應商的 API Key
        apiKey.value = apiKeys.value[cloudProvider.value] || '';
      }

      localEndpoint.value = settings.localEndpoint || 'http://localhost:5000/llm_inference';
      localResponseMode.value = settings.localResponseMode || 'streaming'; // 預設串流模式
      console.log('✅ 設定已載入（預設地端模式）');
    } else {
      // 沒有儲存的設定，使用預設值
      aiMode.value = 'local';
      localResponseMode.value = 'streaming'; // 預設串流模式
    }
  } catch (error) {
    console.error('❌ 載入設定失敗:', error);
  }
};

// 配置 marked
marked.setOptions({
  breaks: true, // 支援換行
  gfm: true, // 啟用 GitHub Flavored Markdown
});

// 渲染 Markdown
const renderMarkdown = (text) => {
  if (!text) return '';
  return marked.parse(text);
};

// 添加訊息
const addMessage = (content, isUser = false, isSystem = false) => {
  const time = new Date().toLocaleTimeString('zh-TW', {
    hour: '2-digit',
    minute: '2-digit'
  });

  messages.value.push({
    content,
    isUser,
    isSystem,
    time
  });

  nextTick(() => {
    scrollToBottom();
  });
};

// 添加 AI 設定變更的系統訊息
const addAIConfigMessage = () => {
  let configText = '';
  if (aiMode.value === 'local') {
    const modeText = localResponseMode.value === 'streaming' ? '串流模式' : '一般模式';
    configText = `🖥️ 切換至地端 AI - 本地模型 (${modeText})`;
  } else {
    const modelLabel = modelOptions[cloudProvider.value]?.find(m => m.value === cloudModel.value)?.label || cloudModel.value;
    configText = `☁️ 切換至雲端 AI - ${cloudProviders.find(p => p.value === cloudProvider.value)?.label} (${modelLabel})`;
  }

  addMessage(configText, false, true);
};

// 逐字添加訊息
let typingTimer = null;
const addMessageWithTyping = (content, isUser = false) => {
  // 清除之前的計時器
  if (typingTimer) {
    clearInterval(typingTimer);
    typingTimer = null;
  }

  const time = new Date().toLocaleTimeString('zh-TW', {
    hour: '2-digit',
    minute: '2-digit'
  });

  // 先添加一個空訊息
  const messageIndex = messages.value.length;
  messages.value.push({
    content: '',
    isUser,
    time
  });

  nextTick(() => {
    scrollToBottom();
  });

  let currentIndex = 0;
  const typingSpeed = 50; // 每個字的顯示間隔（ms）

  // 開始嘴形動畫
  startMouthAnimation(content);

  // 逐字顯示
  typingTimer = setInterval(() => {
    // 檢查是否應該停止回應
    if (shouldStopResponse) {
      clearInterval(typingTimer);
      typingTimer = null;
      isWaitingResponse.value = false;

      // 顯示中斷訊息
      messages.value[messageIndex].content += ' [已中斷]';

      // 停止嘴形動畫
      if (mouthAnimationTimer) {
        clearInterval(mouthAnimationTimer);
        mouthAnimationTimer = null;
        window.electron.ipcRenderer.send('control-mouth', { isOpen: true });
        window.electron.ipcRenderer.send('control-motion', { isTalking: false });
      }
      return;
    }

    if (currentIndex < content.length) {
      messages.value[messageIndex].content += content[currentIndex];
      currentIndex++;

      nextTick(() => {
        scrollToBottom();
      });
    } else {
      // 顯示完成
      clearInterval(typingTimer);
      typingTimer = null;
      isWaitingResponse.value = false;
    }
  }, typingSpeed);
};

// 滾動到底部
const scrollToBottom = () => {
  if (chatContainerRef.value) {
    chatContainerRef.value.scrollTop = chatContainerRef.value.scrollHeight;
  }
};

// 發送訊息
const sendMessage = async () => {
  const message = inputText.value.trim();
  if (!message) return;

  addMessage(message, true);
  inputText.value = '';
  adjustTextareaHeight();

  // 設置等待回應狀態
  isWaitingResponse.value = true;
  shouldStopResponse = false;

  // 顯示打字指示器
  isTyping.value = true;

  try {
    let aiResponse = '';

    if (aiMode.value === 'local') {
      // 呼叫地端 AI
      console.log('🌐 正在連接地端 AI:', localEndpoint.value);
      console.log('📤 請求參數:', {
        current_mode: {
          Input_Text: message
        }
      });
      console.log('📋 回傳模式:', localResponseMode.value);

      const response = await fetch(localEndpoint.value, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          current_mode: {
            Input_Text: message
          }
        })
      });

      console.log('📥 回應狀態:', response.status, response.statusText);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ 伺服器回應錯誤:', errorText);
        throw new Error(`地端 AI 呼叫失敗 (${response.status}): ${errorText}`);
      }

      // 隱藏打字指示器
      isTyping.value = false;

      if (localResponseMode.value === 'streaming') {
        // 串流模式
        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        // 先添加一個空訊息
        const time = new Date().toLocaleTimeString('zh-TW', {
          hour: '2-digit',
          minute: '2-digit'
        });
        const messageIndex = messages.value.length;
        messages.value.push({
          content: '',
          isUser: false,
          time
        });

        nextTick(() => {
          scrollToBottom();
        });

        // 開始嘴形動畫 (預估會有內容)
        let hasStartedMouth = false;

        // 讀取串流資料
        while (true) {
          const { done, value } = await reader.read();

          if (done) {
            console.log('✅ 串流結束');
            break;
          }

          // 解碼資料
          const chunk = decoder.decode(value, { stream: true });
          console.log('📦 收到資料塊:', chunk);

          // 將資料加入回應
          aiResponse += chunk;
          messages.value[messageIndex].content = aiResponse;

          // 第一次收到資料時開始嘴形動畫
          if (!hasStartedMouth && aiResponse.length > 0) {
            hasStartedMouth = true;
            window.electron.ipcRenderer.send('control-motion', { isTalking: true });
            window.electron.ipcRenderer.send('control-mouth', { isOpen: true });

            // 開始嘴形動畫計時器
            if (mouthAnimationTimer) {
              clearInterval(mouthAnimationTimer);
            }
            mouthAnimationTimer = setInterval(() => {
              const isOpen = Math.random() > 0.3;
              window.electron.ipcRenderer.send('control-mouth', { isOpen });
            }, 80);
          }

          // 滾動到底部
          nextTick(() => {
            scrollToBottom();
          });

          // 檢查是否應該停止
          if (shouldStopResponse) {
            reader.cancel();
            messages.value[messageIndex].content += ' [已中斷]';
            console.log('⛔ 使用者中斷串流');
            break;
          }
        }

        // 停止嘴形動畫
        if (mouthAnimationTimer) {
          clearInterval(mouthAnimationTimer);
          mouthAnimationTimer = null;
          window.electron.ipcRenderer.send('control-mouth', { isOpen: true });
          window.electron.ipcRenderer.send('control-motion', { isTalking: false });
        }

        console.log('✅ 完整回應:', aiResponse);

        // 直接返回,不需要再次顯示訊息
        isWaitingResponse.value = false;
        return;
      } else {
        // 一般模式（非串流）
        const data = await response.json();
        console.log('📥 收到回應:', data);

        // 根據實際 API 回應格式調整
        aiResponse = data.response || data.text || data.content || JSON.stringify(data);
        console.log('✅ 完整回應:', aiResponse);
      }
    } else {
      // 呼叫雲端 AI
      if (!apiKey.value) {
        throw new Error('請先設定 API Key');
      }

      if (cloudProvider.value === 'gemini') {
        if (!ai) {
          throw new Error('Gemini AI 尚未初始化，請檢查設定');
        }
        const response = await ai.models.generateContent({
          model: cloudModel.value,
          contents: message,
        });
        aiResponse = response.text || '抱歉，我無法生成回應。';
      } else if (cloudProvider.value === 'openai') {
        // 呼叫 OpenAI API
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey.value}`
          },
          body: JSON.stringify({
            model: cloudModel.value,
            messages: [
              {
                role: 'user',
                content: message
              }
            ]
          })
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(`OpenAI API 錯誤: ${error.error?.message || '未知錯誤'}`);
        }

        const data = await response.json();
        aiResponse = data.choices[0]?.message?.content || '抱歉，我無法生成回應。';
      } else if (cloudProvider.value === 'claude') {
        // 呼叫 Claude API
        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey.value,
            'anthropic-version': '2023-06-01'
          },
          body: JSON.stringify({
            model: cloudModel.value,
            max_tokens: 4096,
            messages: [
              {
                role: 'user',
                content: message
              }
            ]
          })
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(`Claude API 錯誤: ${error.error?.message || '未知錯誤'}`);
        }

        const data = await response.json();
        aiResponse = data.content[0]?.text || '抱歉，我無法生成回應。';
      } else {
        throw new Error('該 AI 提供商尚未實作');
      }
    }

    isTyping.value = false;

    // 檢查是否應該停止回應
    if (shouldStopResponse) {
      console.log('⛔ 使用者中斷回應');
      isWaitingResponse.value = false;
      return;
    }

    // 使用逐字顯示
    addMessageWithTyping(aiResponse, false);
  } catch (error) {
    console.error('❌ AI 呼叫失敗:', error);
    isTyping.value = false;

    // 根據 AI 模式顯示不同的錯誤訊息
    let errorMessage = '抱歉，AI 服務暫時無法使用。請稍後再試。';

    if (aiMode.value === 'local') {
      // 檢查是否為連接錯誤
      if (error.message.includes('Failed to fetch') || error.name === 'TypeError') {
        errorMessage = `❌ 無法連接到地端 AI 服務\n\n` +
          `📍 API 路徑: ${localEndpoint.value}\n` +
          `📋 回傳模式: ${localResponseMode.value === 'streaming' ? '串流模式' : '一般模式'}\n\n` +
          `請確認：\n` +
          `1. 後端服務是否正在運行？\n` +
          `2. API 路徑是否正確？\n` +
          `3. 防火牆是否允許連接？\n\n` +
          `💡 提示：可以在設定中修改 API 路徑`;
      } else {
        errorMessage = `抱歉，地端 AI 服務發生錯誤：\n${error.message}`;
      }
    } else if (aiMode.value === 'cloud') {
      errorMessage = `抱歉，${cloudProvider.value.toUpperCase()} API 呼叫失敗。請檢查 API 金鑰是否正確。`;
    }

    // 顯示錯誤訊息
    addMessageWithTyping(errorMessage, false);
  } finally {
    // 無論成功或失敗，都要重置等待狀態
    isWaitingResponse.value = false;
  }
};

// 調整輸入框高度
const adjustTextareaHeight = () => {
  if (textInputRef.value) {
    textInputRef.value.style.height = 'auto';
    textInputRef.value.style.height = Math.min(textInputRef.value.scrollHeight, 120) + 'px';
  }
};

// 處理鍵盤事件
const handleKeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    // 如果正在等待回應，則不允許發送
    if (!isWaitingResponse.value) {
      sendMessage();
    }
  }
};

// 初始化語音識別
const initSpeechRecognition = () => {
  if ('webkitSpeechRecognition' in window) {
    recognition = new webkitSpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'zh-TW';

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      inputText.value = transcript;
      isRecording.value = false;
    };

    recognition.onerror = (event) => {
      console.error('語音識別錯誤:', event.error);
      isRecording.value = false;
    };

    recognition.onend = () => {
      isRecording.value = false;
    };
  }
};

// 停止回應
const stopResponse = () => {
  shouldStopResponse = true;
  isTyping.value = false;
  console.log('🛑 使用者請求停止回應');
};

// 切換語音錄製
const toggleVoiceRecording = () => {
  // 如果正在等待回應，則不允許語音輸入
  if (isWaitingResponse.value) {
    return;
  }

  if (isRecording.value) {
    // 停止語音輸入
    stopVoiceRecording();
  } else {
    // 開始語音輸入
    startVoiceRecording();
  }
};

// 開始語音輸入
const startVoiceRecording = () => {
  // 先聚焦到文字輸入框，確保語音輸入可以正常工作
  if (textInputRef.value) {
    textInputRef.value.focus();
  }

  // 記錄當前輸入長度
  previousInputLength = inputText.value.length;

  // 設置錄音狀態
  isRecording.value = true;

  // 延遲一點點再觸發語音輸入，確保焦點已設置
  setTimeout(() => {
    // 直接觸發 Windows 內建語音輸入（Win + H）
    if (window.api && window.api.triggerWindowsVoiceInput) {
      window.api.triggerWindowsVoiceInput();

      // 開始監聽輸入框內容變化
      startMonitoringInput();
    } else {
      // 備用方案：使用瀏覽器的語音識別
      if (!recognition) {
        alert('您的瀏覽器不支援語音識別功能');
        isRecording.value = false;
        return;
      }
      recognition.start();
    }
  }, 50);
};

// 停止語音輸入
const stopVoiceRecording = () => {
  isRecording.value = false;

  // 停止監聽
  stopMonitoringInput();

  // 發送 ESC 鍵關閉 Windows 語音輸入
  if (window.api && window.api.closeWindowsVoiceInput) {
    window.api.closeWindowsVoiceInput();
  }

  // 如果使用瀏覽器語音識別
  if (recognition) {
    recognition.stop();
  }

  // 自動發送訊息（如果有內容）
  if (inputText.value.trim()) {
    // 延遲一點點再發送，確保語音輸入的內容已完全寫入
    setTimeout(() => {
      sendMessage();
    }, 200);
  }
};

// 開始監聽輸入框內容變化
const startMonitoringInput = () => {
  // 清除之前的計時器
  if (voiceInputTimer) {
    clearInterval(voiceInputTimer);
  }

  let idleCount = 0; // 沒有新內容的次數

  // 每 500ms 檢查一次輸入框內容
  voiceInputTimer = setInterval(() => {
    const currentLength = inputText.value.length;

    // 如果內容有增加（說明語音輸入了內容）
    if (currentLength > previousInputLength) {
      // 更新長度記錄
      previousInputLength = currentLength;
      // 重置計數器
      idleCount = 0;
    } else if (currentLength > 0) {
      // 如果內容沒有變化，增加計數
      idleCount++;

      // 如果 3 次檢查（1.5秒）都沒有新內容，自動關閉
      if (idleCount >= 3) {
        console.log('偵測到語音輸入完成，自動關閉');
        stopVoiceRecording();
      }
    }
  }, 500);
};

// 停止監聽輸入框內容變化
const stopMonitoringInput = () => {
  if (voiceInputTimer) {
    clearInterval(voiceInputTimer);
    voiceInputTimer = null;
  }
};

// 嘴形動畫控制
let mouthAnimationTimer = null;

// 開始嘴形動畫
const startMouthAnimation = (text) => {
  // 清除之前的計時器
  if (mouthAnimationTimer) {
    clearInterval(mouthAnimationTimer);
    mouthAnimationTimer = null;
  }

  // 根據文字長度計算說話時間（每個字約 50ms，與逐字顯示速度同步）
  const duration = text.length * 50;
  const interval = 80; // 嘴形切換頻率
  let elapsed = 0;

  // 通知開始說話（播放 TapBody 1）
  console.log('📣 通知 App.vue 開始講話');
  window.electron.ipcRenderer.send('control-motion', { isTalking: true });

  // 開始張嘴
  window.electron.ipcRenderer.send('control-mouth', { isOpen: true });

  // 定期切換嘴形狀態
  mouthAnimationTimer = setInterval(() => {
    elapsed += interval;

    if (elapsed >= duration) {
      // 說話結束，張開嘴巴
      window.electron.ipcRenderer.send('control-mouth', { isOpen: true });

      // 通知說話結束（播放 idle1）
      console.log('📣 通知 App.vue 結束講話');
      window.electron.ipcRenderer.send('control-motion', { isTalking: false });

      clearInterval(mouthAnimationTimer);
      mouthAnimationTimer = null;
    } else {
      // 切換嘴形狀態（模擬說話）
      const isOpen = Math.random() > 0.3; // 70% 機率張嘴
      window.electron.ipcRenderer.send('control-mouth', { isOpen });
    }
  }, interval);
};

// 處理關閉
const handleClose = () => {
  // 清除嘴形動畫計時器
  if (mouthAnimationTimer) {
    clearInterval(mouthAnimationTimer);
    mouthAnimationTimer = null;
    window.electron.ipcRenderer.send('control-mouth', { isOpen: true }); // 關閉時張開嘴巴
  }

  // 清除逐字顯示計時器
  if (typingTimer) {
    clearInterval(typingTimer);
    typingTimer = null;
  }

  // 恢復 idle1 動作（不在這裡更新狀態，等待 App.vue 通知）
  window.electron.ipcRenderer.send('control-motion', { isTalking: false });

  window.electron.ipcRenderer.send('close-chat-window');
};

// 切換視窗大小
const toggleWindowSize = () => {
  isExpanded.value = !isExpanded.value;
  window.electron.ipcRenderer.send('toggle-chat-window-size', {
    isExpanded: isExpanded.value
  });
};

onMounted(() => {
  // 載入設定
  loadSettings();

  // 初始化 Gemini AI
  initAI();

  initSpeechRecognition();

  // 初始化狀態為 idle（待機）
  currentIdleState.value = 'idle';

  // 監聽來自 App.vue 的 idle 狀態更新
  window.api.onIdleStateUpdate?.((data) => {
    console.log('📢 對話視窗收到狀態更新:', data);
    console.log('  當前狀態:', currentIdleState.value);
    console.log('  新狀態:', data.state);
    currentIdleState.value = data.state;
    console.log('  更新後狀態:', currentIdleState.value);
  });

  // 監聽清除 sessionStorage 的事件（應用程式關閉時）
  window.api.onClearSessionStorage?.(() => {
    console.log('🗑️ 清除 sessionStorage - 應用程式關閉');
    sessionStorage.clear();
  });

  // 監聽從主程序恢復 AI 模式（對話視窗重新打開時）
  window.api.onRestoreAiMode?.((data) => {
    console.log('🔄 從主程序恢復 AI 模式:', data.aiMode);
    aiMode.value = data.aiMode;
    // 重新初始化 AI
    initAI();
  });

  // 顯示初始 AI 設定訊息
  setTimeout(() => {
    addAIConfigMessage();
    // 顯示歡迎訊息（使用逐字顯示）
    setTimeout(() => {
      addMessageWithTyping('Hi~有什麼可以幫你的嗎?', false);
    }, 300);
  }, 500);
});

onUnmounted(() => {
  // 組件卸載時（只是關閉對話視窗，不是整個應用程式關閉）
  // AI 模式已經保存在主程序中，不需要額外處理
  console.log('💤 對話視窗關閉');
});
</script>

<template>
  <div class="chat-window">
    <!-- 標題欄 -->
    <div class="titlebar">
      <div class="titlebar-title">
        💬 對話視窗
        <span class="idle-status" :class="{ talking: currentIdleState === 'talking' }">
          {{ currentIdleState === 'talking' ? '🎤 講話中' : '😊 待機中' }}
        </span>
      </div>
      <div class="titlebar-buttons">
        <div class="titlebar-button" @click="toggleSettings" :title="showSettings ? '返回對話' : '設定'">
          <svg viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M12 2.69l1.45 1.45A2 2 0 0 0 15.24 5h2.05a2 2 0 0 1 2 2v2.05a2 2 0 0 0 .86 1.79L21.31 12l-1.16 1.16a2 2 0 0 0-.86 1.79V17a2 2 0 0 1-2 2h-2.05a2 2 0 0 0-1.79.86L12 21.31l-1.45-1.45A2 2 0 0 0 8.76 19H6.71a2 2 0 0 1-2-2v-2.05a2 2 0 0 0-.86-1.79L2.69 12l1.16-1.16a2 2 0 0 0 .86-1.79V7a2 2 0 0 1 2-2h2.05a2 2 0 0 0 1.79-.86z"></path>
          </svg>
        </div>
        <div class="titlebar-button" @click="toggleWindowSize" :title="isExpanded ? '縮小視窗' : '放大視窗'">
          <svg v-if="!isExpanded" viewBox="0 0 24 24">
            <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"></path>
          </svg>
          <svg v-else viewBox="0 0 24 24">
            <path d="M4 14h6v6M20 10h-6V4M10 14l-6 6M14 10l6-6"></path>
          </svg>
        </div>
        <div class="titlebar-button titlebar-close" @click="handleClose">
          <svg viewBox="0 0 24 24">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </div>
      </div>
    </div>

    <!-- 設定頁面 -->
    <div v-if="showSettings" class="settings-panel">
      <div class="settings-content">
        <h2 class="settings-title">⚙️ AI 設定</h2>

        <!-- AI 模式選擇 -->
        <div class="setting-group">
          <label class="setting-label">AI 模式</label>
          <select v-model="aiMode" class="setting-select">
            <option value="cloud">☁️ 雲端 AI</option>
            <option value="local">🖥️ 地端 AI</option>
          </select>
        </div>

        <!-- 雲端 AI 設定 -->
        <div v-if="aiMode === 'cloud'" class="cloud-settings">
          <!-- AI 提供商選擇 -->
          <div class="setting-group">
            <label class="setting-label">AI 提供商</label>
            <select v-model="cloudProvider" class="setting-select" @change="handleProviderChange">
              <option v-for="provider in cloudProviders" :key="provider.value" :value="provider.value">
                {{ provider.label }}
              </option>
            </select>
          </div>

          <!-- 模型選擇 -->
          <div class="setting-group">
            <label class="setting-label">模型</label>
            <select v-model="cloudModel" class="setting-select">
              <option
                v-for="model in modelOptions[cloudProvider]"
                :key="model.value"
                :value="model.value"
              >
                {{ model.label }}
              </option>
            </select>
          </div>

          <!-- API 金鑰輸入 -->
          <div class="setting-group">
            <label class="setting-label">API 金鑰</label>
            <input
              v-model="apiKey"
              type="password"
              class="setting-input"
              placeholder="輸入您的 API 金鑰"
            />
            <div class="setting-hint">
              ⚠️ 請妥善保管您的 API 金鑰
            </div>
          </div>
        </div>

        <!-- 地端 AI 設定 -->
        <div v-if="aiMode === 'local'" class="local-settings">
          <!-- API 路徑設定 -->
          <div class="setting-group">
            <label class="setting-label">API 路徑</label>
            <input
              v-model="localEndpoint"
              type="text"
              class="setting-input"
              placeholder="http://localhost:5000/llm_inference"
            />
            <div class="setting-hint">
              💡 請輸入完整的 API 路徑（包含協議、IP/域名、Port 和端點 ex: http://localhost:5000/llm_inference）
            </div>
          </div>

          <!-- 回傳模式選擇 -->
          <div class="setting-group">
            <label class="setting-label">回傳模式</label>
            <select v-model="localResponseMode" class="setting-select">
              <option value="streaming">📡 串流模式 (Streaming)</option>
              <option value="normal">📄 一般模式 (Normal)</option>
            </select>
            <div class="setting-hint">
              💡 串流模式：即時接收回應，適合長文本；一般模式：一次性接收完整回應
            </div>
          </div>
        </div>

        <!-- 儲存按鈕 -->
        <div class="settings-actions">
          <button class="setting-button cancel-button" @click="toggleSettings">
            取消
          </button>
          <button class="setting-button save-button" @click="saveSettings">
            ✓ 儲存設定
          </button>
        </div>
      </div>
    </div>

    <!-- 聊天區域 -->
    <div v-else ref="chatContainerRef" class="chat-container">
      <div v-if="messages.length === 0" class="empty-state">
        <svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>
        <div class="empty-state-text">開始與角色對話吧！</div>
      </div>

      <div
        v-for="(message, index) in messages"
        :key="index"
        class="message"
        :class="{
          'user': message.isUser,
          'assistant': !message.isUser && !message.isSystem,
          'system': message.isSystem
        }"
      >
        <div
          class="message-content"
          :class="{ 'markdown-content': !message.isUser && !message.isSystem }"
          v-html="message.isUser ? message.content : renderMarkdown(message.content)"
        ></div>
        <div class="message-time" v-if="!message.isSystem">{{ message.time }}</div>
      </div>

      <div v-if="isTyping" class="message assistant">
        <div class="typing-indicator">
          <div class="typing-dot"></div>
          <div class="typing-dot"></div>
          <div class="typing-dot"></div>
        </div>
      </div>
    </div>

    <!-- 輸入區域 -->
    <div v-if="!showSettings" class="input-container">
      <div class="input-wrapper">
        <div class="text-input-wrapper">
          <textarea
            ref="textInputRef"
            v-model="inputText"
            class="text-input"
            placeholder="輸入訊息..."
            rows="1"
            @input="adjustTextareaHeight"
            @keydown="handleKeydown"
          ></textarea>
        </div>
        <button
          class="input-button voice-button"
          :class="{ recording: isRecording }"
          :disabled="isWaitingResponse"
          title="語音輸入"
          @click="toggleVoiceRecording"
        >
          <svg viewBox="0 0 24 24">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
            <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
            <line x1="12" y1="19" x2="12" y2="23"></line>
            <line x1="8" y1="23" x2="16" y2="23"></line>
          </svg>
        </button>
        <button
          class="input-button send-button"
          :class="{ 'stop-button': isWaitingResponse }"
          :title="isWaitingResponse ? '停止回應' : '發送'"
          :disabled="!isWaitingResponse && !inputText.trim()"
          @click="isWaitingResponse ? stopResponse() : sendMessage()"
        >
          <svg v-if="!isWaitingResponse" viewBox="0 0 24 24">
            <line x1="22" y1="2" x2="11" y2="13"></line>
            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
          </svg>
          <svg v-else viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="6" width="12" height="12" rx="2"></rect>
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

.chat-window {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
  backdrop-filter: blur(10px);
  border-radius: 20px;
  height: 100%;
  display: flex;
  flex-direction: column;
  position: relative;
  z-index: 1;
  box-shadow: 0px 0px 10px rgba(0, 0, 0, 0.5);
  background: rgba(30, 30, 30, 0.9);
  color: white;
}

/* 右側箭頭 - 指向角色 */
.chat-window::after {
  content: '';
  position: absolute;
  right: -40px;
  top: 75%;
  transform: translateY(-50%);
  width: 0;
  height: 0;
  border-left: 20px solid rgba(30, 30, 30, 0.9);
  border-top: 20px solid transparent;
  border-bottom: 20px solid transparent;
  border-right: 20px solid transparent;
  z-index: 0
}

/* 標題欄 */
.titlebar {
  height: 40px;
  background: rgba(20, 20, 20, 0.95);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px 0 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 20px 20px 0 0;
  -webkit-app-region: drag;
}

.titlebar-title {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  display: flex;
  align-items: center;
  gap: 8px;
}

.titlebar-buttons {
  display: flex;
  gap: 0 4px;
  -webkit-app-region: no-drag;
}

.titlebar-button {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border-radius: 50%;
  transition: background 0.2s;
}

.titlebar-button:hover {
  background: rgba(255, 255, 255, 0.1);
}

.titlebar-button svg {
  width: 16px;
  height: 16px;
  stroke: rgba(255, 255, 255, 0.8);
  stroke-width: 2;
  fill: none;
}

.idle-status {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 12px;
  background: rgba(100, 200, 100, 0.3);
  color: #88ff88;
  transition: all 0.3s ease;
  font-weight: 500;
}

.idle-status.talking {
  background: rgba(255, 100, 100, 0.3);
  color: #ff8888;
  animation: pulse-talking 1s infinite;
}

@keyframes pulse-talking {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.7;
  }
}

.titlebar-close {
  background: transparent;
}

.titlebar-close:hover {
  background: rgba(255, 50, 50, 0.8);
}

/* 聊天區域 */
.chat-container {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.chat-container::-webkit-scrollbar {
  width: 8px;
}

.chat-container::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
}

.chat-container::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 4px;
}

/* 訊息氣泡 */
.message {
  display: flex;
  flex-direction: column;
  max-width: 80%;
  animation: slideIn 0.3s ease-out;
}

@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.message.user {
  align-self: flex-end;
}

.message.assistant {
  align-self: flex-start;
}

.message.system {
  align-self: center;
  max-width: 90%;
  margin: 8px 0;
}

.message-content {
  padding: 12px 16px;
  border-radius: 16px;
  word-wrap: break-word;
  line-height: 1.5;
  font-size: 14px;
}

.message.user .message-content {
  background:  rgba(52, 255, 190, 1);
  color: #000;
  border-bottom-right-radius: 4px;
}

.message.assistant .message-content {
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.95);
  border-bottom-left-radius: 4px;
}

.message.system .message-content {
  background: rgba(52, 255, 190, 0.15);
  border: 1px solid rgba(52, 255, 190, 0.3);
  color: rgba(52, 255, 190, 1);
  text-align: center;
  font-size: 12px;
  font-weight: 600;
  padding: 8px 16px;
  border-radius: 12px;
}

/* Markdown 樣式 */
.markdown-content :deep(h1),
.markdown-content :deep(h2),
.markdown-content :deep(h3),
.markdown-content :deep(h4),
.markdown-content :deep(h5),
.markdown-content :deep(h6) {
  margin-top: 16px;
  margin-bottom: 8px;
  font-weight: 600;
  line-height: 1.3;
}

.markdown-content :deep(h1) {
  font-size: 1.5em;
  border-bottom: 1px solid rgba(255, 255, 255, 0.2);
  padding-bottom: 4px;
}

.markdown-content :deep(h2) {
  font-size: 1.3em;
}

.markdown-content :deep(h3) {
  font-size: 1.1em;
}

.markdown-content :deep(p) {
  margin-bottom: 8px;
  line-height: 1.6;
}

.markdown-content :deep(ul),
.markdown-content :deep(ol) {
  margin: 8px 0;
  padding-left: 24px;
}

.markdown-content :deep(li) {
  margin: 4px 0;
  line-height: 1.5;
}

.markdown-content :deep(code) {
  background: rgba(0, 0, 0, 0.3);
  padding: 2px 6px;
  border-radius: 4px;
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 0.9em;
  color: #34ffbe;
}

.markdown-content :deep(pre) {
  background: rgba(0, 0, 0, 0.4);
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  margin: 8px 0;
  border-left: 3px solid #34ffbe;
}

.markdown-content :deep(pre code) {
  background: transparent;
  padding: 0;
  color: rgba(255, 255, 255, 0.95);
  font-size: 0.85em;
  line-height: 1.4;
}

.markdown-content :deep(blockquote) {
  border-left: 3px solid rgba(255, 255, 255, 0.3);
  padding-left: 12px;
  margin: 8px 0;
  color: rgba(255, 255, 255, 0.8);
  font-style: italic;
}

.markdown-content :deep(a) {
  color: #34ffbe;
  text-decoration: none;
  border-bottom: 1px solid transparent;
  transition: border-color 0.2s;
}

.markdown-content :deep(a:hover) {
  border-bottom-color: #34ffbe;
}

.markdown-content :deep(strong) {
  font-weight: 700;
  color: rgba(255, 255, 255, 1);
}

.markdown-content :deep(em) {
  font-style: italic;
  color: rgba(255, 255, 255, 0.9);
}

.markdown-content :deep(hr) {
  border: none;
  border-top: 1px solid rgba(255, 255, 255, 0.2);
  margin: 12px 0;
}

.markdown-content :deep(table) {
  border-collapse: collapse;
  width: 100%;
  margin: 8px 0;
}

.markdown-content :deep(th),
.markdown-content :deep(td) {
  border: 1px solid rgba(255, 255, 255, 0.2);
  padding: 8px;
  text-align: left;
}

.markdown-content :deep(th) {
  background: rgba(255, 255, 255, 0.1);
  font-weight: 600;
}

.markdown-content :deep(img) {
  max-width: 100%;
  border-radius: 8px;
  margin: 8px 0;
}

.message-time {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.5);
  margin-top: 4px;
  padding: 0 8px;
}

.message.user .message-time {
  text-align: right;
}

/* 輸入區域 */
.input-container {
  padding: 8px;
  background: rgba(20, 20, 20, 0.95);
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 0 0 20px 20px;
}

.input-wrapper {
  display: flex;
  gap: 8px;
  align-items: flex-end;
}

.text-input-wrapper {
  flex: 1;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 20px;
  padding: 8px 16px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.text-input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  color: white;
  font-size: 14px;
  resize: none;
  max-height: 120px;
  min-height: 24px;
  font-family: inherit;
}

.text-input::placeholder {
  color: rgba(255, 255, 255, 0.5);
}

.input-button {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  flex-shrink: 0;
}

.voice-button {
  background: rgba(255, 255, 255, 0.1);
}

.voice-button:hover {
  background: rgba(255, 255, 255, 0.2);
}

.voice-button.recording {
  background: #fc8181;
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.7;
  }
}

.send-button {
  background:  rgba(52, 255, 190, 1);
}

.send-button:hover {
  transform: scale(1.05);
}

.send-button:active {
  transform: scale(0.95);
}

.send-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.send-button.stop-button {
  background: #fc8181;
  animation: pulse-stop 1.5s infinite;
}

.send-button.stop-button:hover {
  background: #f56565;
}

@keyframes pulse-stop {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.8;
  }
}

.voice-button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.input-button svg {
  width: 20px;
  height: 20px;
  stroke: white;
  fill: none;
  stroke-width: 2;
}

/* 空狀態 */
.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.5);
  gap: 12px;
}

.empty-state-icon {
  width: 64px;
  height: 64px;
  opacity: 0.5;
}

.empty-state-text {
  font-size: 14px;
}

/* 打字指示器 */
.typing-indicator {
  display: flex;
  gap: 4px;
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  border-bottom-left-radius: 4px;
  width: fit-content;
}

.typing-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.6);
  animation: typing 1.4s infinite;
}

.typing-dot:nth-child(2) {
  animation-delay: 0.2s;
}

.typing-dot:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes typing {
  0%, 60%, 100% {
    transform: translateY(0);
  }
  30% {
    transform: translateY(-10px);
  }
}

/* 設定頁面 */
.settings-panel {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  background: rgba(15, 15, 15, 0.95);
  border-radius: 0 0 20px 20px;
}

.settings-panel::-webkit-scrollbar {
  width: 8px;
}

.settings-panel::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
}

.settings-panel::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 4px;
}

.settings-content {
  max-width: 500px;
  margin: 0 auto;
}

.settings-title {
  font-size: 20px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.95);
  margin-bottom: 24px;
  text-align: center;
}

.setting-group {
  margin-bottom: 20px;
}

.setting-label {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  margin-bottom: 8px;
}

.setting-select,
.setting-input {
  width: 100%;
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 12px;
  color: white;
  font-size: 14px;
  font-family: inherit;
  outline: none;
  transition: all 0.2s;
}

.setting-select:focus,
.setting-input:focus {
  background: rgba(255, 255, 255, 0.15);
  border-color: rgba(52, 255, 190, 0.5);
  box-shadow: 0 0 0 3px rgba(52, 255, 190, 0.1);
}

.setting-select {
  cursor: pointer;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  background-size: 20px;
  padding-right: 40px;
}

.setting-select option {
  background: #1a1a1a;
  color: white;
  padding: 8px;
}

.setting-hint {
  margin-top: 6px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.5);
  display: flex;
  align-items: center;
  gap: 4px;
}

.cloud-settings,
.local-settings {
  animation: fadeIn 0.3s ease-out;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.settings-actions {
  display: flex;
  gap: 12px;
  margin-top: 32px;
  padding-top: 20px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.setting-button {
  flex: 1;
  padding: 12px 24px;
  border: none;
  border-radius: 12px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  font-family: inherit;
}

.cancel-button {
  background: rgba(255, 255, 255, 0.1);
  color: rgba(255, 255, 255, 0.8);
}

.cancel-button:hover {
  background: rgba(255, 255, 255, 0.15);
}

.save-button {
  background: rgba(52, 255, 190, 1);
  color: #000;
}

.save-button:hover {
  background: rgba(52, 255, 190, 0.9);
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(52, 255, 190, 0.3);
}

.save-button:active {
  transform: translateY(0);
}
</style>
