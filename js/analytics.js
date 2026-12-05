// =========================================================
// 南投縣 115 學年度國小英語朗讀比賽｜前端匿名使用數據追蹤模組 (Image Beacon 穩定版)
// =========================================================

(function () {
  // 👇 請將您的 Google Apps Script (/exec 結尾) 網址貼在下方引號內
  const GAS_ANALYTICS_URL = "https://script.google.com/macros/s/AKfycbwwZH5thFZqQxzb3lSnUNUfqVKzWYvba9IeTA64IonTN_Hn4GZNY_pMxR-dUZSlU8QHpA/exec";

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

    // 2.5 秒內相同動作防重複洗版節流
    const now = Date.now();
    const key = `${action}|${storyTitle}|${sceneLabel}`;
    if (key === lastTrackKey && now - lastTrackTime < 2500) {
      return;
    }
    lastTrackKey = key;
    lastTrackTime = now;

    const params = new URLSearchParams({
      mode: "track",
      visitorId: getVisitorId(),
      device: detectDevice(),
      action: action,
      story: storyTitle,
      scene: sceneLabel,
      extra: extra,
      _t: String(now)
    });

    // 採用 Image Beacon 透過 GET 傳送，100% 繞過瀏覽器 CORS 與追蹤防護阻擋
    const beacon = new Image();
    beacon.src = `${GAS_ANALYTICS_URL}?${params.toString()}`;
  };

  // 頁面載入完成時自動記錄一次「開啟網頁」
  window.addEventListener("load", () => {
    const firstStory = (window.STORIES_DATA && window.STORIES_DATA[0])
      ? window.STORIES_DATA[0].title
      : "1. The Little Wooden Bird and the Gift of Friendship";
    window.trackUsage("開啟網頁", firstStory, "第一幕");
  });
})();
