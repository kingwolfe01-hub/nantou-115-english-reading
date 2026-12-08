【南投縣 115 學年度國小英語朗讀比賽｜PWA APP 與完整音檔升級包使用說明】

1. 檔案結構：
   - index.html          （主網頁，已加入 PWA Manifest 與官方完整原音播放器）
   - manifest.json       （手機／平板加入主畫面 APP 設定檔）
   - sw.js               （Service Worker 離線快取與 APP 安裝支援引擎）
   - css/style.css       （樣式表）
   - js/stories-data.js  （故事資料庫，已設定 full_story1~3.mp3 對應路徑）
   - js/analytics.js     （Google Apps Script 數據追蹤模組）
   - js/app.js           （互動主程式：支援一鍵安裝 APP 與完整原音自動翻頁跟讀）
   - images/icon-192.png （APP 主畫面圖示 192x192）
   - images/icon-512.png （APP 主畫面圖示 512x512）

2. 官方三個完整 MP3 音檔放置方式（重要！）：
   請將您壓縮檔內的三個 Lyndsey 女聲完整版 MP3 檔案，重新命名並放入 audio/ 資料夾中：
   - 01_Female_The Little Wooden Bird and the Gift of Friendship_Lyndsey.mp3  ➜  改名為  audio/full_story1.mp3
   - 02_Female_A Friend in Need_Lyndsey.mp3                                  ➜  改名為  audio/full_story2.mp3
   - 03_Female_The Little Rabbit and the Golden Key_Lyndsey.mp3              ➜  改名為  audio/full_story3.mp3

3. 既有圖片與單幕音檔：
   請保留您原本專案中的 images/（story1_1.jpg ~ story3_3.jpg、hess_logo.png）與 audio/（s1_p1.mp3 ~ s3_p3.mp3），直接覆蓋更新本升級包檔案即可完成部署！
