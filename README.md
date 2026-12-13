# 昭和の台所｜昭和廚房食譜（全端 Node.js 22 + SQLite + PWA）

以日式昭和深藍釉面磁磚與木頭手柄白色復古琺瑯鍋為主題的 **100 道台、日、韓、泰家常與年節食譜**全端網站，支援手機響應式單手操作與 **PWA 加入手機主畫面**。

## 一鍵免費部署到 Render（0 元、免信用卡）

點擊下方按鈕，以 GitHub 帳號登入 Render 並按下 **Apply**，約 2 分鐘即可取得免費 HTTPS 正式網址：

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/shenbingwei/showa-kitchen)

> **手機加到主畫面**：開啟部署完成的 `https://...onrender.com` 網址後，
> - **iPhone（Safari）**：點選底部「分享 ↑」→「加入主畫面」
> - **Android（Chrome）**：點選「加入主畫面／安裝應用程式」

## 本機執行方式（需 Node.js 22.5+）

```bash
npm start
# 開啟 http://localhost:3001
```

## 自動化測試

```bash
npm test
```

## 核心功能
- **100 道完整食譜**：台式 32 道、日式 28 道、韓式 20 道、泰式 20 道，附 18 張統一昭和自然光實景寫真。
- **冰箱 Emoji 食材勾選＆推薦**：一鍵勾選手邊食材，即時依符合度排序推薦料理。
- **動態人數換算與料理計時器**：1～12 人份即時重算食材與調味料、步驟打勾與倒數計時提醒音。
- **心情選菜＆AI 問答引導**：免 API Key 多輪自然語言引導（並支援選填 Gemini / OpenAI API Key）。
- **年節自動偵測＋手動切換**：自動偵測台灣近期年節（冬至、跨年、春節、元宵、清明、端午、中秋）。
- **菜單、一週規劃表＆採買清單**：自動打勾已有食材、標示「缺多少」，支援**下載昭和風採買圖卡（PNG）**、複製純文字貼 LINE 與紙本列印。
- **收藏、個人料理筆記＆自訂私房食譜照片上傳**。
