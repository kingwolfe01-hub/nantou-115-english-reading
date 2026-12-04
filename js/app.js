// =========================================================
// 南投縣 115 學年度國小英語朗讀比賽｜核心互動邏輯引擎（整句高亮 + 數據統計版）
// =========================================================

const STORIES = window.STORIES_DATA || [];

let currentStoryIdx = 0;
let currentSceneIdx = 0;
let speechRate = 1.0;
let showChinese = true;
let isPlayingFullStory = false;

const sharedAudio = new Audio();
sharedAudio.setAttribute("playsinline", "");
let currentOnEnded = null;
let lastActiveSentIdx = -1;

let mediaRecorder = null;
let audioChunks = [];
let recordedBlob = null;
let recordedAudioUrl = null;
let recordedMimeType = "audio/mp4";
let recordedStoryIdx = 0;
let recordedSceneIdx = 0;
let isRecording = false;

function logEvent(action, extra = "") {
  if (typeof window.trackUsage === "function" && STORIES[currentStoryIdx]) {
    const storyTitle = STORIES[currentStoryIdx].title;
    const sceneNames = ["第一幕", "第二幕", "第三幕"];
    window.trackUsage(action, storyTitle, sceneNames[currentSceneIdx] || "第一幕", extra);
  }
}

sharedAudio.addEventListener("ended", () => {
  clearSentenceHighlight();
  if (currentOnEnded) {
    const cb = currentOnEnded;
    currentOnEnded = null;
    cb();
  }
});

sharedAudio.addEventListener("timeupdate", () => {
  if (!sharedAudio.paused && !sharedAudio.ended) {
    updateSentenceSync();
  }
});

function clearSentenceHighlight() {
  lastActiveSentIdx = -1;
  document.querySelectorAll(".sentence-line.active").forEach(el => {
    el.classList.remove("active");
  });
}

function updateSentenceSync() {
  const story = STORIES[currentStoryIdx];
  if (!story) return;
  const scene = story.scenes[currentSceneIdx];
  const sentences = scene.sentences || [];
  if (!sentences.length) return;

  const currentTime = sharedAudio.currentTime;
  const actualDuration = sharedAudio.duration;
  const estimatedTotal = sentences[sentences.length - 1].end + 0.35;

  const scale = (actualDuration && isFinite(actualDuration) && actualDuration > 0)
    ? (actualDuration / estimatedTotal)
    : 1.0;

  let activeSentIdx = -1;
  for (let i = 0; i < sentences.length; i++) {
    const sStart = sentences[i].start * scale;
    const sEnd = (i < sentences.length - 1 ? sentences[i + 1].start : estimatedTotal) * scale;
    if (currentTime >= sStart && currentTime < sEnd) {
      activeSentIdx = i;
      break;
    }
  }

  if (activeSentIdx === -1 && currentTime >= sentences[sentences.length - 1].start * scale) {
    activeSentIdx = sentences.length - 1;
  }

  if (activeSentIdx !== lastActiveSentIdx) {
    lastActiveSentIdx = activeSentIdx;
    const sentEls = document.querySelectorAll(".sentence-line");
    sentEls.forEach((el, idx) => {
      el.classList.toggle("active", idx === activeSentIdx);
    });

    if (activeSentIdx !== -1 && sentEls[activeSentIdx]) {
      const activeSentEl = sentEls[activeSentIdx];
      const readingBox = document.querySelector(".reading-box");
      if (readingBox && readingBox.scrollHeight > readingBox.clientHeight) {
        const targetTop = activeSentEl.offsetTop - readingBox.offsetTop - (readingBox.clientHeight * 0.35);
        readingBox.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
      }
    }
  }
}

function formatSentenceHTML(sentenceRawText) {
  return sentenceRawText.replace(/\{([^}]+)\}/g, (match, word) => {
    const escapedWord = word.replace(/'/g, "\\'");
    return `<span class="vocab-word" title="點擊聽單字發音" onclick="event.stopPropagation(); speakWord('${escapedWord}')">${word}</span>`;
  });
}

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

  const sentences = scene.sentences || [];
  let sentencesHTML = "";
  if (sentences.length > 0) {
    sentencesHTML = sentences.map((sObj, sIdx) => {
      const innerHTML = formatSentenceHTML(sObj.text);
      return `<span class="sentence-line" data-sent-idx="${sIdx}" title="點擊從這一句開始聽示範" onclick="playFromSentence(${sIdx})">${innerHTML}</span>`;
    }).join(" ");
  } else {
    sentencesHTML = formatSentenceHTML(scene.en);
  }

  document.getElementById("englishText").innerHTML = sentencesHTML;
  document.getElementById("chineseText").textContent = scene.zh;
  document.getElementById("coachingTip").textContent = scene.tip;

  const readingBox = document.querySelector(".reading-box");
  if (readingBox) readingBox.scrollTop = 0;
}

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
  logEvent("切換故事");
}

function selectScene(idx) {
  stopAudio();
  currentSceneIdx = idx;
  renderView();
  logEvent("切換幕次");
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
  logEvent("調整語速", `${rate}x`);
}

function toggleTranslation() {
  showChinese = !showChinese;
  document.getElementById("chineseText").classList.toggle("hidden", !showChinese);
  document.getElementById("transToggleBtn").textContent = showChinese ? "隱藏中文" : "顯示中文";
}

function playSceneAudio(sceneIdx, onEndedCallback, startAtRatio = 0) {
  const scene = STORIES[currentStoryIdx].scenes[sceneIdx];
  const cleanText = scene.en.replace(/\{|\}/g, "");

  stopAudio(false);
  currentOnEnded = onEndedCallback;

  sharedAudio.src = scene.audio;
  sharedAudio.playbackRate = speechRate;

  const startPlayback = () => {
    if (startAtRatio > 0 && sharedAudio.duration && isFinite(sharedAudio.duration)) {
      sharedAudio.currentTime = sharedAudio.duration * startAtRatio;
    }
    sharedAudio.play().then(() => {
      updateSentenceSync();
    }).catch(() => {
      currentOnEnded = null;
      fallbackTTS(cleanText, onEndedCallback);
    });
  };

  if (startAtRatio > 0) {
    sharedAudio.addEventListener("loadedmetadata", startPlayback, { once: true });
    sharedAudio.load();
  } else {
    startPlayback();
  }
}

function playFromSentence(sentIdx) {
  const scene = STORIES[currentStoryIdx].scenes[currentSceneIdx];
  const sentences = scene.sentences || [];
  if (!sentences[sentIdx]) {
    playCurrentScene();
    return;
  }
  isPlayingFullStory = false;
  updatePlayButtons();
  const estimatedTotal = sentences[sentences.length - 1].end + 0.35;
  const ratio = Math.min(0.95, Math.max(0, sentences[sentIdx].start / estimatedTotal));
  playSceneAudio(currentSceneIdx, null, ratio);
  logEvent("點擊句子播放", `第${sentIdx + 1}句`);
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
    clearSentenceHighlight();
    if (onEndedCallback) onEndedCallback();
  };

  window.speechSynthesis.speak(utterance);
}

function playCurrentScene() {
  isPlayingFullStory = false;
  updatePlayButtons();
  playSceneAudio(currentSceneIdx, null, 0);
  logEvent("播放示範", `${speechRate}x`);
}

function playFullStory() {
  isPlayingFullStory = true;
  updatePlayButtons();
  currentSceneIdx = 0;
  renderView();
  logEvent("全篇連播", `${speechRate}x`);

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
    }, 0);
  }

  playNextInSequence(0);
}

function stopAudio(resetFullFlag = true) {
  if (resetFullFlag) {
    isPlayingFullStory = false;
    updatePlayButtons();
  }
  currentOnEnded = null;
  clearSentenceHighlight();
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
  logEvent("點聽單字", word);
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
        logEvent("完成錄音");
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

async function shareRecordingToLine() {
  if (!recordedBlob) return;
  stopAudio();
  logEvent("回傳LINE");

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
