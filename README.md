# 動見 MotionWell

響應式運動管理 Web App，使用 HTML、CSS、原生 JavaScript ES Modules 與 Firebase。前端靜態網站部署至 GitHub Pages；使用 Firebase Authentication（Google）登入、Cloud Firestore 保存個人資料，並以 Firebase AI Logic 提供需使用者同意的 AI 餐點估算與每週回顧。LINE 整合不在本專案範圍內。

## 本機執行

在專案資料夾啟動靜態伺服器：

```powershell
python -m http.server 4173
```

瀏覽器開啟 `http://localhost:4173`。設定流程會使用 Google 登入與 Firestore。直接以 `file://` 開啟 `index.html` 無法載入 ES Modules。

## Firebase 專案設定

Firebase 專案 `motionwell-yn921102` 已建立並完成下列設定：

- Cloud Firestore Standard `(default)` 資料庫，位置 `asia-east1`
- Google 登入已啟用；授權網域包含 `localhost` 與 `yingchen921102-max.github.io`
- Firestore 安全規則及索引已部署
- Firebase AI Logic 已啟用，使用 `gemini-3.8-flash`
- reCAPTCHA Enterprise App Check 已為 GitHub Pages 網域註冊；Firestore 與 Firebase AI Logic 已強制檢查 App Check

`js/firebase-config.js` 內的 Firebase Web 設定與 reCAPTCHA site key 是瀏覽器端公開設定；資料隔離依靠 Authentication、Firestore Security Rules 與 App Check。**絕不可提交 Firebase 管理員金鑰、debug token 或其他私密憑證。**

### 本機測試 App Check

在 `http://localhost:4173` 開啟網站時，程式會自動啟用 App Check debug 模式。第一次載入後，瀏覽器開發者工具 Console 會顯示一組 debug token。將它登錄至 Firebase Console：**Security → App Check → Apps → motionwell-web → Manage debug tokens**。debug token 等同存取憑證，不可貼到公開聊天、文件或 Git。

GitHub Pages 正式網站使用已註冊的 reCAPTCHA Enterprise site key；不要將 `localhost` 加入正式 reCAPTCHA site key 的允許網域。

目前 `firestore.rules` 是原型級安全規則，採帳戶本人資料隔離、欄位白名單、型別與範圍驗證，已通過 Firebase Rules 編譯並部署。正式公開服務前，仍應由維護者檢視規則並使用 Rules 單元測試涵蓋允許與拒絕案例。Google OAuth 支援聯絡信箱先採 Firebase CLI 的專案預設值，正式上市前請改為有人管理的支援信箱。

## 功能範圍

- Google 登入、首次目標設定與個人資料更新
- 首頁週目標、摘要、活動圖表與快速記錄
- 每週運動計畫新增、編輯、刪除、可點選週曆日期建立計畫、完成狀態與網站開啟期間的提醒
- 重訓／有氧紀錄新增、編輯、刪除、搜尋與類型篩選；重訓可逐動作、逐組輸入次數與重量
- 餐點手動記錄；經同意後可傳送照片至 Firebase AI Logic 估算，使用者確認後才儲存營養資料，原圖不存入 Firestore
- 每週運動回顧；只傳送運動摘要，每週建立一份並快取，回顧不會自動修改計畫
- AI 同意撤回、個人資料匯出、Google 重新驗證及二次確認後刪除 Firebase 帳戶與個人資料、登出
- 手機與桌面 RWD、欄位驗證、錯誤回饋

### 趨勢圖測試資料

開啟 `https://yingchen921102-max.github.io/motionwell-frontend/?demoData=1&v=20261215-5#reports` 並登入後，可選擇加入 5 筆上週的虛構訓練紀錄，查看每週運動趨勢。重訓測試資料採用單動作、單組格式；上週趨勢預期為 5 次、210 分鐘。資料會寫入目前登入者的 Firestore；要移除時，前往「訓練紀錄」搜尋「測試資料」並逐筆刪除。這個流程不會自動產生或覆寫 AI 週報。若程式或登入服務無法啟動，頁面會顯示瀏覽器回報的啟動錯誤與重新整理連結。

## 程式結構

- `js/app.js`：介面呈現、導覽與表單流程
- `js/repository.js`：Firebase Authentication 與 Firestore 資料存取
- `js/firebase-client.js`：Firebase SDK、App Check 與 Firebase AI Logic 初始化
- `js/firebase-ai.js`：餐點照片分析與每週回顧 AI 服務
- `js/firebase-config.js`：Firebase Web App 公開設定與 App Check site key
- `js/logic.js`：日期、週摘要與統計計算
- `firestore.rules`：帳戶隔離與資料驗證規則
- `firestore.indexes.json`：Firestore 索引設定（目前無複合索引需求）

## 部署

GitHub Pages 發布此靜態專案根目錄。Firebase 後端與 GitHub Pages 網域已完成設定。程式更新推送至 `main` 後，GitHub Pages 會依儲存庫 Pages 設定發布。

## 驗證

執行 `npm test` 可執行現有日期、統計與模擬 AI 單元測試。線上 Google 登入、Firestore 權限與 Firebase AI Logic 仍須使用已完成設定的 Firebase 專案做整合驗收。
