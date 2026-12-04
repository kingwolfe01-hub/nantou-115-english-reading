// =========================================================
// 南投縣 115 學年度國小英語朗讀比賽｜核心互動邏輯引擎（精簡正式版）
// =========================================================

const STORIES = window.STORIES_DATA || [];

let currentStoryIdx = 0;
let currentSceneIdx = 0;
let speechRate = 1.0;
let showChinese = true;
let isPlayingFullStory = false;

// 複用單一 Audio 實例以通過手機與 iPad 瀏覽器的自動播放限制
const sharedAudio = new Audio();
sharedAudio.setAttribute("playsinline", "");
let currentOnEnded = null;

// 錄音與分享狀態變數
let mediaRecorder = null;
let audioChunks = [];
let recordedBlob = null;
let recordedAudioUrl = null;
let recordedMimeType = "audio/mp4";
let recordedStoryIdx = 0;
let recordedSceneIdx = 0;
let isRecording = false;

sharedAudio.addEventListener("ended", () => {
  if (currentOnEnded) {
    const cb = currentOnEnded;
    currentOnEnded = null;
    cb();
  }
});

function renderView() {
  if (!STORIES.length) return;
  const story = STORIES[currentStoryIdx];
  const scene = story.scenes[currentSceneIdx];

  const tabBtns = document.querySelectorAll(".tab-btn");
  tabBtns.forEach((btn, idx) => {
    const isActive = idx === currentStoryIdx;
    btn.classList.toggle("active", isActive);
    if (isActive && btn.scrollIntoView) {
      btn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  });

  document.querySelectorAll(".scene-pill").forEach((pill, idx) => {
    pill.textContent = story.scenes[idx].pill;
    pill.classList.toggle("active", idx === currentSceneIdx);
  });

  document.getElementById("storyTitle").textContent = story.title;
  document.getElementById("storySubtitle").textContent = story.subtitle;
  document.getElementById("sceneImage").src = scene.image;
  document.getElementById("sceneLabel").textContent = scene.caption;

  // 解析 {單字} 標記轉換為可點擊發音的 span
  const formattedEn = scene.en.replace(/\{([^}]+)\}/g, (match, word) => {
    const escapedWord = word.replace(/'/g, "\\'");
    return `<span class="vocab-word" title="點擊聽單字發音" onclick="speakWord('${escapedWord}')">${word}</span>`;
  });

  document.getElementById("englishText").innerHTML = formattedEn;
  document.getElementById("chineseText").textContent = scene.zh;
  document.getElementById("coachingTip").textContent = scene.tip;
}

// 簡潔繪本底色佔位（不含工程檔案路徑提示）
function handleImgError(imgEl) {
  imgEl.onerror = null;
  const simpleBg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450"><rect width="800" height="450" fill="#efe6d5"/></svg>`;
  imgEl.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(simpleBg);
}

function selectStory(idx) {
  stopAudio();
  currentStoryIdx = idx;
  currentSceneIdx = 0;
  renderView();
}

function selectScene(idx) {
  stopAudio();
  currentSceneIdx = idx;
  renderView();
}

function prevScene() {
  if (currentSceneIdx > 0) selectScene(currentSceneIdx - 1);
}

function nextScene() {
  if (currentSceneIdx < 2) selectScene(currentSceneIdx + 1);
}

function setRate(rate) {
  speechRate = rate;
  document.getElementById("speedSlow").classList.toggle("active", rate < 1.0);
  document.getElementById("speedNormal").classList.toggle("active", rate === 1.0);
  sharedAudio.playbackRate = speechRate;
}

function toggleTranslation() {
  showChinese = !showChinese;
  document.getElementById("chineseText").classList.toggle("hidden", !showChinese);
  document.getElementById("transToggleBtn").textContent = showChinese ? "隱藏中文" : "顯示中文";
}

function playSceneAudio(sceneIdx, onEndedCallback) {
  const scene = STORIES[currentStoryIdx].scenes[sceneIdx];
  const cleanText = scene.en.replace(/\{|\}/g, "");

  stopAudio(false);
  currentOnEnded = onEndedCallback;

  sharedAudio.src = scene.audio;
  sharedAudio.playbackRate = speechRate;

  sharedAudio.play().catch(() => {
    currentOnEnded = null;
    fallbackTTS(cleanText, onEndedCallback);
  });
}

function fallbackTTS(text, onEndedCallback) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = speechRate * 0.92;

  const voices = window.speechSynthesis.getVoices();
  const preferredVoice = voices.find(v =>
    v.lang.includes("en") && (v.name.includes("Natural") || v.name.includes("Google") || v.name.includes("Samantha"))
  );
  if (preferredVoice) utterance.voice = preferredVoice;

  utterance.onend = () => {
    if (onEndedCallback) onEndedCallback();
  };

  window.speechSynthesis.speak(utterance);
}

function playCurrentScene() {
  isPlayingFullStory = false;
  updatePlayButtons();
  playSceneAudio(currentSceneIdx, null);
}

function playFullStory() {
  isPlayingFullStory = true;
  updatePlayButtons();
  currentSceneIdx = 0;
  renderView();

  function playNextInSequence(idx) {
    if (!isPlayingFullStory || idx >= 3) {
      isPlayingFullStory = false;
      updatePlayButtons();
      return;
    }
    currentSceneIdx = idx;
    renderView();
    playSceneAudio(idx, () => {
      if (isPlayingFullStory && idx + 1 < 3) {
        setTimeout(() => playNextInSequence(idx + 1), 700);
      } else {
        isPlayingFullStory = false;
        updatePlayButtons();
      }
    });
  }

  playNextInSequence(0);
}

function stopAudio(resetFullFlag = true) {
  if (resetFullFlag) {
    isPlayingFullStory = false;
    updatePlayButtons();
  }
  currentOnEnded = null;
  sharedAudio.pause();
  sharedAudio.currentTime = 0;
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

function updatePlayButtons() {
  const playAllBtn = document.getElementById("playAllBtn");
  playAllBtn.textContent = isPlayingFullStory ? "🔄 三幕連播中..." : "▶️ 全篇三幕連播";
}

function speakWord(word) {
  stopAudio();
  if ("speechSynthesis" in window) {
    const u = new SpeechSynthesisUtterance(word);
    u.lang = "en-US";
    u.rate = 0.85;
    window.speechSynthesis.speak(u);
  }
}

async function toggleRecording() {
  const recordBtn = document.getElementById("recordBtn");
  const statusEl = document.getElementById("recordStatus");
  const playRecBtn = document.getElementById("playRecordBtn");
  const shareLineBtn = document.getElementById("shareLineBtn");

  if (!isRecording) {
    try {
      stopAudio();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder = new MediaRecorder(stream);
      audioChunks = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        recordedMimeType = mediaRecorder.mimeType || "audio/mp4";
        recordedBlob = new Blob(audioChunks, { type: recordedMimeType });
        recordedStoryIdx = currentStoryIdx;
        recordedSceneIdx = currentSceneIdx;

        if (recordedAudioUrl) URL.revokeObjectURL(recordedAudioUrl);
        recordedAudioUrl = URL.createObjectURL(recordedBlob);

        playRecBtn.disabled = false;
        shareLineBtn.disabled = false;
        statusEl.textContent = "錄音完成！可先試聽，再按綠色按鈕傳給老師或 LINE 群組。";
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      isRecording = true;
      recordBtn.textContent = "⏹️ 停止錄音";
      recordBtn.classList.add("recording");
      statusEl.textContent = "正在錄音中... 請大聲朗讀課文！";
    } catch (err) {
      statusEl.textContent = "無法存取麥克風（請確認網址為 HTTPS 或已允許權限）。";
    }
  } else {
    mediaRecorder.stop();
    isRecording = false;
    recordBtn.textContent = "● 重新錄音";
    recordBtn.classList.remove("recording");
  }
}

function playRecording() {
  if (!recordedAudioUrl) return;
  stopAudio();
  sharedAudio.src = recordedAudioUrl;
  sharedAudio.playbackRate = 1.0;
  sharedAudio.play();
}

// 一鍵回傳錄音檔至 LINE（手機/iPad 呼叫系統分享選單直接傳送音檔；電腦版自動下載音檔引導傳送）
async function shareRecordingToLine() {
  if (!recordedBlob) return;
  stopAudio();

  const storyTag = STORIES[recordedStoryIdx].shortName;
  const sceneNum = recordedSceneIdx + 1;
  const ext = recordedMimeType.includes("webm") ? "webm" : (recordedMimeType.includes("ogg") ? "ogg" : "m4a");
  const fileName = `${storyTag}_第${sceneNum}幕_朗讀錄音.${ext}`;
  const shareTitle = `南投縣115英語朗讀練習 - 第${recordedStoryIdx + 1}篇 第${sceneNum}幕`;
  const shareText = `老師您好，這是我練習「${STORIES[recordedStoryIdx].title}」第 ${sceneNum} 幕的英語朗讀錄音，請您指導！`;

  const audioFile = new File([recordedBlob], fileName, { type: recordedMimeType });

  if (navigator.canShare && navigator.canShare({ files: [audioFile] })) {
    try {
      await navigator.share({
        files: [audioFile],
        title: shareTitle,
        text: shareText
      });
      document.getElementById("recordStatus").textContent = "✅ 已開啟分享選單！請選擇 LINE 傳送給老師。";
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }

  const downloadLink = document.createElement("a");
  downloadLink.href = recordedAudioUrl;
  downloadLink.download = fileName;
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);

  document.getElementById("recordStatus").textContent = `📥 已下載「${fileName}」，請直接傳送至 LINE 聊天室！`;
  alert(`錄音檔「${fileName}」已儲存到您的下載資料夾！\n\n請打開 LINE 聊天室，直接把這個音檔拖曳進去（或點選迴紋針傳送檔案）即可回傳給老師囉！`);
}

// 觸控滑動換幕手勢
(function enableSwipeGesture() {
  const swipeEl = document.getElementById("swipeArea");
  if (!swipeEl) return;
  let touchStartX = 0;
  let touchStartY = 0;

  swipeEl.addEventListener("touchstart", (e) => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
  }, { passive: true });

  swipeEl.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].screenX - touchStartX;
    const dy = e.changedTouches[0].screenY - touchStartY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        nextScene();
      } else {
        prevScene();
      }
    }
  }, { passive: true });
})();

if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = () => {};
}
renderView();
