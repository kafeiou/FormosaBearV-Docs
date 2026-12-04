# Moodle 4.x / 5.x Exam Exporter CLI (`moodle-exporter.jar`)

將 **Moodle 4.0 ～ 4.5 / 5.x** 資料庫中的測驗（Quizzes）、題目（Questions）與每位考生每份考卷的**最後一次作答分數**，一鍵匯出為：
- FormosaBearV 線上考試外掛相容的 **GIFT 題庫檔**（`gift/*.gift`）
- Excel 可直接檢視的 **UTF-8 BOM 核對清單**（`quizzes_summary.csv`、`last_attempts.csv`）
- 可直接匯入 FormosaBearV 資料庫的 **PostgreSQL** 與 **H2** SQL 腳本（`import_postgres.sql`、`import_h2.sql`）

> `moodle-exporter.jar` 為單一可執行 fat JAR，已內建 **MariaDB Connector/J（LGPL-2.1）**，同時支援連線 **MySQL** 與 **MariaDB**，無需額外下載 JDBC Driver。

---

## 支援版本與相容性

| 項目 | 支援說明 |
| :--- | :--- |
| **Moodle 版本** | Moodle **4.0 ～ 4.5** 與 **5.x**（版本化題庫架構：`quiz_slots` → `question_references` → `question_bank_entries` → `question_versions` → `question`） |
| **來源資料庫** | MySQL 5.7 / 8.x、MariaDB 10.x / 11.x（亦可透過 `--jdbc-url` 搭配其他 JDBC Driver） |
| **執行環境** | Java 21+ |
| **目標系統** | FormosaBearV Online Exam 外掛（PostgreSQL 或 H2 資料庫） |

---

## 快速開始

### 1. 預檢模式（`--dry-run`，僅連線盤點統計，不寫檔）

```bash
java -jar moodle-exporter.jar \
  --host 127.0.0.1 \
  --port 3306 \
  --db bitnami_moodle \
  --user moodle_readonly \
  --password your_password \
  --dry-run
```

> 安全建議：也可用環境變數傳遞密碼，避免密碼留在指令歷史紀錄中：
> - Linux / macOS: `export MOODLE_DB_PASSWORD=your_password`
> - Windows PowerShell: `$env:MOODLE_DB_PASSWORD='your_password'`

### 2. 正式匯出

```bash
java -jar moodle-exporter.jar \
  --host 127.0.0.1 \
  --port 3306 \
  --db bitnami_moodle \
  --user moodle_readonly \
  --out ./moodle-export
```

若想在匯入時順便將考卷指派給特定 FormosaBearV 群組（例如 `ExamStudents`），可加上 `--allowed-group`：

```bash
java -jar moodle-exporter.jar \
  --host 127.0.0.1 \
  --port 3306 \
  --db bitnami_moodle \
  --user moodle_readonly \
  --allowed-group ExamStudents \
  --out ./moodle-export
```

---

## CLI 參數一覽

| 參數 | 預設值 | 說明 |
| :--- | :--- | :--- |
| `--host <host>` | `127.0.0.1` | Moodle 資料庫主機位址 |
| `--port <port>` | `3306` | Moodle 資料庫連線埠 |
| `--db <name>` | *(必填)* | Moodle 資料庫名稱（如 `bitnami_moodle`、`moodle`） |
| `--user <user>` | *(必填)* | 資料庫帳號（唯讀權限即可） |
| `--password <pass>` | 環境變數 `MOODLE_DB_PASSWORD` | 資料庫密碼 |
| `--jdbc-url <url>` | *(選填)* | 自訂完整 JDBC URL（例如連線 PostgreSQL 或 H2 測試庫） |
| `--prefix <prefix>` | 自動偵測（通常 `mdl_`） | Moodle 資料表前綴 |
| `--out <dir>` | `./moodle-export` | 匯出目錄 |
| `--allowed-group <name>` | *(留空)* | 選填；指定 FormosaBearV 群組名稱以自動授予應考權限（預設留空由後台指派） |
| `--dry-run` | `false` | 僅連線檢查與顯示統計，不產生輸出檔案 |

---

## 匯出目錄內容

執行成功後會在 `--out` 目錄產生：
- `gift/*.gift`：每份有效考卷一份標準 GIFT 題庫檔（已自動跳過 0 題空白考卷）。
- `quizzes_summary.csv`：所有考卷的代號、版號、狀態（`enabled` / `disabled`）與題數總表。
- `last_attempts.csv`：每位有效考生在每份考卷的最後一次已完成作答分數（已排除教師預覽與未交卷紀錄）。
- `import_postgres.sql` / `import_h2.sql`：對齊 FormosaBearV `T_PLUGIN_DATA` 結構的匯入腳本（**可重複執行**，只會清理與更新 `moodle-quiz-%` 鍵值，絕不影響其他既有考卷）。
- `sync_users_postgres.sql` / `sync_users_h2.sql`：選用的手動帳號批次重綁腳本。
- `export_report.txt`：匯出統計與題型轉換明細。

### 停用考卷自動判定規則
以下考卷匯入時會自動設為 **`disabled`（已停用）**：
1. 考卷名稱包含 `(停用)`、`（停用）`、`(舊)`、`（舊）` 或 `停用`。
2. 同一考卷代號（如 `QW190013-1` 或同課程 `v1.0` / `v2.0`）存在多個版號時，非最新版號的考卷。

---

## 匯入 FormosaBearV 容器

> **強烈建議**：執行 SQL 匯入前請先備份 FormosaBearV 資料庫，並確認已安裝且啟用 **線上考試（Online Exam）** 外掛。

### 情況 A：PostgreSQL 容器

```bash
# 1. 備份資料庫
docker exec <pg容器名稱> pg_dump -U <DB帳號> <DB名稱> > backup_before_moodle_import.sql

# 2. 匯入考卷與最後一次作答分數
docker exec -i <pg容器名稱> psql -U <DB帳號> -d <DB名稱> < ./moodle-export/import_postgres.sql
```

### 情況 B：H2 內嵌資料庫

> 建議先暫停 FormosaBearV 容器再執行，避免 H2 檔案鎖定。

```bash
java -cp h2-*.jar org.h2.tools.RunScript \
  -url "jdbc:h2:/data/db/docs" \
  -user sa \
  -script ./moodle-export/import_h2.sql
```

---

## 尚未建立帳號的「自動認領」機制

匯入時若某位 Moodle 考生的 `username` 尚未在 FormosaBearV 建立帳號：
1. 匯入腳本會先以 `moodle-user:<username>` 寫入該筆歷史分數（管理員與教師在報表即可立即看到所有歷史成績）。
2. 日後該員工在 FormosaBearV 建立相同 `username` 的帳號（或透過 AD 首次登入自動建帳），**只要一進入線上考試頁面，系統就會自動將 `moodle-user:<username>` 的歷史成績認領並綁定到他真實的帳號 ID**，無需手動執行額外 SQL。
3. **防呆保護**：若該員工在認領前已經在 FormosaBearV 重考過同一份考卷，系統會保留較新的 FormosaBearV 作答成績不覆蓋，並自動清理過期的佔位列。
