# 動見 MotionWell 前端原型

依據《運動管理 App 最終系統規格書》建立的響應式 Web 前端。本階段使用 HTML、CSS 與原生 JavaScript ES Modules，不需要建置工具或外部套件。

## 本機執行

在專案資料夾執行：

```powershell
python -m http.server 4173
```

瀏覽器開啟 `http://localhost:4173`。首頁流程會先顯示模擬 Google 登入，再進行目標設定。示範資料保存在目前瀏覽器的 localStorage；登入工作階段保存在 sessionStorage。

## 已實作範圍

- 模擬登入與首次目標設定
- 首頁週目標、運動摘要、每日活動圖表與快速記錄
- 每週運動計畫新增、編輯、刪除、完成狀態與站內提醒
- 重訓／有氧紀錄新增、編輯、刪除、搜尋與類型篩選
- 餐點照片本機預覽、模擬 AI 估算、手動輸入、確認修改與營養資料保存
- 每週運動回顧、單一建議與不自動修改計畫
- 個人目標、AI 同意撤回、資料匯出、清除與登出
- 手機／桌面 RWD、空狀態、欄位驗證、錯誤提示與操作回饋

## 後續串接邊界

- `js/app.js` 負責畫面、導覽與表單流程。
- `js/repository.js` 集中處理資料讀取與寫入；目前使用 localStorage 模擬 Firestore。
- `js/mock-ai.js` 集中提供模擬餐點估算與運動週報；目前不傳送資料到外部服務。
- `js/logic.js` 負責日期、週摘要與統計計算。

後續 Firebase 串接時，可保留畫面流程，替換 repository 與 AI service 實作。照片只在記憶體中短暫預覽，不會寫入 localStorage 或資料匯出。

## 測試

執行 `npm test` 進行日期週區間、訓練摘要、組數計算、營養加總及模擬 AI 的單元測試。主要 UI 操作流程另以瀏覽器手動驗收。
