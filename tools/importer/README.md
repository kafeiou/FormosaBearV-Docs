# FormosaBearV-Docs 資料夾批次匯入工具 (`FolderImporter.java`)

零外部相依的單檔 Java 21 CLI 工具，直接呼叫 FormosaBearV-Docs 現有 REST API，將本機資料夾階層批次匯入為「標籤階層 + 文件 + 檔案」。

## 功能特色

- **16 國語系自動偵測（內建英文保底）**：啟動時自動偵測執行環境語系（`Locale.getDefault()`），對應載入 `i18n/messages_<locale>.properties`（支援 `en`、`zh_TW`、`zh_CN`、`ja`、`vi`、`de`、`fr`、`es`、`pt`、`pt_BR`、`it`、`pl`、`ru`、`el`、`sq_AL`、`sr`），不在清單內或單檔執行時自動回退英文；並可透過 `--ui-lang` 手動覆寫。
- **權限控管**：登入後自動檢核帳號是否屬於 `tag_editor`、`administrators` 群組或具備 `ADMIN` 權限；不符立即中止。
- **預設副檔名白名單**：預設僅匯入常見壓縮、文件與圖片格式（不分大小寫），不在清單內的檔案自動跳過並記錄於 Log：
  - 壓縮檔：`zip`, `rar`, `7z`
  - 文件檔：`pdf`, `doc`, `docx`, `xls`, `xlsx`
  - 圖片檔：`png`, `jpg`, `jpeg`, `gif`, `webp`, `heic`, `svg`, `bmp`, `tif`, `tiff`
  - 可透過 `--ext` 自訂清單，或 `--ext all` 不限制副檔名。
- **目錄 → 標籤階層**：指定目錄本身建立為根標籤（支援 `--parent-tag` 掛載在既有父標籤下），多層子目錄建立父子標籤階層；同父層已有同名標籤則沿用；空資料夾仍建立對應標籤。
- **特殊字元自動轉換（`--sanitize-tags`）**：加上 `--sanitize-tags` 會自動將資料夾名稱中的空白、冒號（`:`、`：`）等特殊字元轉為 `_` 並截斷至 36 字元，同時於 Log 記錄原始目錄名與轉換後的標籤名；未加時則採嚴格預檢中止。
- **文件命名與重複檔名處理**：文件標題不含副檔名（例：`SOP.pdf` → 文件 `SOP`、檔案 `SOP.pdf`）；重複檔名以最早建立的文件為主並補掛目前目錄的標籤（無寫入權限時印出警告略過）。
- **全程 UTF-8 Log 紀錄**：每次執行（含 `--dry-run`）皆自動寫出 `import-yyyyMMdd-HHmmss.log`（或由 `--log` 指定），清楚紀錄每個目錄對應的標籤名、每個檔案匯入或跳過原因（`[IMPORT]`、`[DUP_TAG]`、`[SKIP_EXT]`、`[SKIP_HIDDEN]`、`[WARN_READONLY]`）與總計摘要。
- **自動還原（Rollback）**：實際上傳中途若發生任何 API／網路錯誤，立即終止並自動還原本次新建的文件、修改過標籤的既有文件與新建的標籤。

## 系統需求

- **JDK 21**（或 JDK 11+，內建 `java.net.http.HttpClient`，免編譯、免安裝任何 JAR）

## 使用方式

### 方式 A：Docker 容器／Jetty 可攜版（使用隨附的 `tools/folder-importer.jar`，推薦）

Docker 映像檔（`/app/tools/folder-importer.jar`）與 Jetty 可攜版（`tools/folder-importer.jar`）皆已內建編譯完成且包含全部 16 國語系的單一可執行 JAR：

```bash
# 1. 先試跑 --dry-run 預檢與檢視 Log 結論（可匯入 / 不可匯入）
java -jar tools/folder-importer.jar --dir "/data/import/資訊部" --sanitize-tags --dry-run

# 2. 正式匯入（Docker 容器內直接連本機 http://localhost:8080）
java -jar tools/folder-importer.jar --url http://localhost:8080 --user editor --dir "/data/import/資訊部" --sanitize-tags
```

### 方式 B：直接執行單一原始碼（開發環境）

#### 1. 先執行 `--dry-run` 預檢並檢視 Log（推薦）

```bash
# 啟用 --sanitize-tags 自動將目錄空白／冒號轉為 _，並輸出預覽 Log
java tools/importer/FolderImporter.java --dir "D:\Import\資訊部" --sanitize-tags --dry-run
```

### 2. 正式匯入

```bash
# Windows / Linux — 密碼由終端機安全隱藏輸入，自動產生 import-yyyyMMdd-HHmmss.log
java tools/importer/FolderImporter.java \
  --url http://localhost:8080 \
  --user editor \
  --dir "D:\Import\資訊部" \
  --sanitize-tags

# 掛載於既有父標籤「文件中心」之下，並自訂 Log 檔名
java tools/importer/FolderImporter.java \
  --url http://localhost:8080 \
  --user editor \
  --dir "D:\Import\資訊部" \
  --parent-tag "文件中心" \
  --sanitize-tags \
  --log "D:\Import\result.log"

# 若要額外允許其他副檔名（或不限副檔名）
java tools/importer/FolderImporter.java \
  --url http://localhost:8080 \
  --user editor \
  --dir "D:\Import\資訊部" \
  --ext "pdf,docx,xlsx,pptx,txt"
```

## 參數一覽

| 參數 | 必要 | 說明 |
| --- | :---: | --- |
| `--url <URL>` | 正式匯入必填 | 系統網址（例如 `http://localhost:8080` 或 `https://docs.example.com`） |
| `--user, -u <帳號>` | 正式匯入必填 | 具備 `tag_editor` 或 `administrators` 權限的帳號 |
| `--dir, -d <路徑>` | 必填 | 要匯入的本機目錄路徑 |
| `--password, -p <密碼>` | 選填 | 登入密碼（未填時由終端機安全隱藏輸入） |
| `--totp <驗證碼>` | 選填 | 2FA 一次性驗證碼 |
| `--parent-tag <名稱或ID>` | 選填 | 將根目錄標籤掛載在系統既有父標籤之下 |
| `--lang <語系>` | 選填 | 新建文件語系（預設依環境語系自動帶入，例 `zh_TW`→`chi_tra`、`ja`→`jpn`、`vi`→`vie`、其他→`eng`） |
| `--ui-lang <語系>` | 選填 | 指定終端機與 Log 輸出語系（預設依系統環境自動偵測，支援 16 國語系，不支援則回退 `en`） |
| `--ext <清單或all>` | 選填 | 覆寫允許的副檔名清單（逗號分隔，或 `all` 不限） |
| `--sanitize-tags` | 選填 | 將資料夾名稱中的空白、冒號等特殊字元自動轉為 `_` |
| `--log <路徑>` | 選填 | 指定 UTF-8 Log 檔輸出路徑（預設 `import-yyyyMMdd-HHmmss.log`） |
| `--dry-run` | 選填 | 僅預檢與預覽並輸出 Log，不對伺服器進行任何寫入 |
| `--include-hidden` | 選填 | 一併匯入隱藏檔與系統暫存檔（預設自動忽略 `.` 開頭、`Thumbs.db`、`desktop.ini`、`~$*`） |
| `-h, --help` | 選填 | 顯示使用說明 |
