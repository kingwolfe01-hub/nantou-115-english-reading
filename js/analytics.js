// =========================================================
// 南投縣 115 學年度國小英語朗讀比賽｜前端匿名使用數據追蹤模組
// =========================================================

(function () {
  // 👇 請將您部署好的 Google Apps Script 網頁應用程式網址貼在下方引號內
  const GAS_ANALYTICS_URL = "YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL";

  // 產生或讀取匿名訪客識別碼（用於計算不重複訪客數 UV，不涉及個資）
  function getVisitorId() {
    const key = "nantou115_visitor_id";
    let vid = localStorage.getItem(key);
    if (!vid) {
      vid = "v_" + Math.random().toString(36).substring(2, 10) + Date.now().toString(36).slice(-4);
      localStorage.setItem(key, vid);
    }
    return vid;
  }

  function detectDevice() {
    const ua = navigator.userAgent || "";
    if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
      return "平板";
    }
    if (/Mobi|Android|iPhone|iPod/i.test(ua)) {
      return "手機";
    }
    return "電腦";
  }

  let lastTrackKey = "";
  let lastTrackTime = 0;

  window.trackUsage = function (action, storyTitle = "-", sceneLabel = "-", extra = "") {
    if (!GAS_ANALYTICS_URL || GAS_ANALYTICS_URL === "YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL") {
      return;
    }

    // 3 秒內相同動作防重複洗版節流
    const now = Date.now();
    const key = `${action}|${storyTitle}|${sceneLabel}`;
    if (key === lastTrackKey && now - lastTrackTime < 3000) {
      return;
    }
    lastTrackKey = key;
    lastTrackTime = now;

    const payload = {
      visitorId: getVisitorId(),
      device: detectDevice(),
      action: action,
      story: storyTitle,
      scene: sceneLabel,
      extra: extra
    };

    try {
      fetch(GAS_ANALYTICS_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch (e) {
      // 靜默失敗，絕不干擾學生練習
    }
  };

  // 頁面載入完成時自動記錄一次「開啟網頁」
  window.addEventListener("load", () => {
    const firstStory = (window.STORIES_DATA && window.STORIES_DATA[0])
      ? window.STORIES_DATA[0].title
      : "1. The Little Wooden Bird and the Gift of Friendship";
    window.trackUsage("開啟網頁", firstStory, "第一幕");
  });
})();
