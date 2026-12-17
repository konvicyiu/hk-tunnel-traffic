# 夜更的士｜東西隧港島雙入口實時路況網頁

專為香港夜更的士司機設計，透過 **Google Maps 實時交通數據（Routes API / Maps JavaScript API TrafficLayer）**，清晰比較港島 4 個返九龍隧道入口的實際行車時間與塞車延誤，並附深色護眼實時路況地圖：

- **西區海底隧道（往九龍佐敦道出口）**
  1. **堅尼地城方向入口**：城西道／干諾道西 → 西隧 → 佐敦道出口
  2. **中環干諾道中天橋入口**：干諾道中／林士街天橋 → 西隧 → 佐敦道出口
- **東區海底隧道（往藍田交匯處）**
  1. **東廊西面入口（較塞段）**：維園道／北角東區走廊東行 → 東隧 → 藍田交匯處（可在設定切換「銅鑼灣維園」或「北角糖水道」起點）
  2. **東面西灣河入口**：太康街／東廊西行 → 東隧 → 藍田交匯處

## 更新排程設計（慳電＋慳 API 額度）

- **預設自動更新**：每日 **17:00–21:00（香港時間）每 20 分鐘自動更新**
- **21:00 後／夜間**：自動進入待機狀態不再自動扣取 API 額度，但隨時可按右上角 **「立即更新」** 即時查詢
- **API 用量估算**：每日 17:00–21:00 約 12 次自動更新 × 4 條路線 = 48 次／日（每月約 1,440 次，低於 Google Maps Routes API Essentials 每月 10,000 次免費額度）

## 本地啟動方法

在專案資料夾執行任何一個靜態伺服器指令即可（建議用本機 HTTP 伺服器，避免 `file://` 限制）：

```bash
cd /Users/konvic/.gemini/antigravity/scratch/hk-tunnel-traffic
python3 -m http.server 8080
```

然後在瀏覽器開啟：`http://localhost:8080`

> 如想在手機開工使用，可將整個資料夾免費部署至 **GitHub Pages**、**Cloudflare Pages** 或 **Netlify**，再用手機 Safari / Chrome 加入主畫面即可當作車機 App 使用。

## Google Maps API Key 設定步驟

1. 前往 [Google Cloud Console](https://console.cloud.google.com/) 建立新專案並啟用帳單（享每月免費額度）。
2. 在「API 與服務 → 資料庫」啟用以下兩個 API：
   - **Maps JavaScript API**
   - **Routes API**（如使用舊專案亦建議保留或啟用 **Directions API** 作後備）
3. 在「憑證」建立 API Key：
   - 若部署於個人網址（如 `https://yourname.github.io/*`），建議在「應用程式限制」選擇 **網站（HTTP Referrers）** 並加入你的網址。
   - 若只在電腦 `localhost` 測試，可加入 `http://localhost:8080/*`。
4. 打開網頁右上角 **「設定 / API Key」**，貼上你的 API Key 並儲存即可切換為實時數據。
