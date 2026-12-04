# Moodle 4.x / 5.x Exam Exporter & SQL Importer CLI (`moodle-exporter.jar`)

將 **Moodle 4.0 ～ 4.5 / 5.x** 資料庫中的測驗（Quizzes）、題目（Questions）與每位考生每份考卷的**最後一次作答成績與逐題明細**，一鍵匯出並直接匯入 FormosaBearV 線上考試外掛。  
One-stop CLI tool to export quizzes, questions, and each examinee's **latest attempt scores & per-question responses** from **Moodle 4.0–4.5 / 5.x**, and import the generated SQL directly into FormosaBearV Online Exam.

- **GIFT 題庫檔 / GIFT Question Banks**：`gift/*.gift`
- **核對報表 / Review Spreadsheets (UTF-8 BOM)**：`quizzes_summary.csv`、`last_attempts.csv`
- **可重複執行匯入腳本 / Idempotent SQL Scripts**：`import_postgres.sql`、`import_h2.sql`

> **一顆 JAR 搞定匯出與匯入 / All-in-One Fat JAR**  
> 本目錄已隨附預先編譯之 [`moodle-exporter.jar`](./moodle-exporter.jar)（可直接從 GitHub 下載執行），內建 **MariaDB/MySQL（LGPL-2.1）**、**PostgreSQL（BSD-2-Clause）** 與 **H2（MPL-2.0 / EPL-1.0）** 三大 JDBC Driver，無需額外下載 `h2-*.jar` 或安裝 `psql`。匯出之帳號統一轉小寫，並包含完整逐題作答明細（`answers` / `results` / `questions_snapshot`）。  
> Prebuilt [`moodle-exporter.jar`](./moodle-exporter.jar) is included in this directory with **MariaDB/MySQL**, **PostgreSQL**, and **H2** JDBC drivers bundled — no extra JARs or DB CLI clients required. Exported usernames are normalized to lowercase with full per-question response snapshots.

---

## 支援版本與相容性 / Compatibility

| 項目 / Item | 支援說明 / Supported |
| :--- | :--- |
| **Moodle 版本 / Version** | Moodle **4.0 ～ 4.5** & **5.x**（版本化題庫架構 / versioned question bank：`quiz_slots` → `question_references` → `question_bank_entries` → `question_versions` → `question`） |
| **來源資料庫 / Source DB** | MySQL 5.7 / 8.x、MariaDB 10.x / 11.x、PostgreSQL 12+ |
| **目標資料庫 / Target DB** | FormosaBearV Online Exam（H2、PostgreSQL、MariaDB / MySQL） |
| **執行環境 / Runtime** | Java 21+ |

---

## 第一步：從 Moodle 匯出 / Step 1: Export from Moodle

### 1. 預檢模式（僅連線統計，不寫檔）/ Dry-Run (Count Only, No Files Written)

```bash
java -jar moodle-exporter.jar \
  --db-type mariadb \
  --host 127.0.0.1 \
  --port 3306 \
  --db bitnami_moodle \
  --user moodle_readonly \
  --password your_password \
  --dry-run
```

> **安全建議 / Security Tip**：也可用環境變數傳遞密碼，避免密碼留在指令歷史紀錄中（省略 `--password` 時會自動讀取 `MOODLE_DB_PASSWORD` 或 `DB_PASSWORD`）。  
> You can pass the password via environment variable instead of `--password`:
> - Linux / macOS: `export MOODLE_DB_PASSWORD=your_password`
> - Windows PowerShell: `$env:MOODLE_DB_PASSWORD='your_password'`

### 2. 正式匯出（MySQL / MariaDB）/ Export from MySQL or MariaDB

```bash
java -jar moodle-exporter.jar \
  --db-type mariadb \
  --host 127.0.0.1 \
  --port 3306 \
  --db bitnami_moodle \
  --user moodle_readonly \
  --password your_password \
  --out ./moodle-export
```

若想在匯入時順便將考卷指派給特定 FormosaBearV 群組（支援多群組，逗號分隔或重複指定，例如 `common,ExamStudents`），可加上 `--allowed-group` / Optionally assign take-exam access to one or more FormosaBearV groups (comma-separated or repeated):

```bash
java -jar moodle-exporter.jar \
  --db-type mariadb \
  --host 127.0.0.1 \
  --port 3306 \
  --db bitnami_moodle \
  --user moodle_readonly \
  --password your_password \
  --allowed-group common,ExamStudents \
  --out ./moodle-export
```

### 3. 正式匯出（PostgreSQL Moodle）/ Export from PostgreSQL Moodle

```bash
java -jar moodle-exporter.jar \
  --db-type postgres \
  --host 127.0.0.1 \
  --port 5432 \
  --db moodle \
  --user moodle_readonly \
  --password your_password \
  --out ./moodle-export
```

---

## 第二步：匯入 FormosaBearV 資料庫 / Step 2: Import into FormosaBearV

> **強烈建議 / Important**：執行匯入前請先備份 FormosaBearV 資料庫，並確認已啟用 **線上考試（Online Exam）** 外掛。若為 H2 內嵌資料庫，請先停止 FormosaBearV 服務以避免檔案鎖定。  
> Always back up your FormosaBearV database first and ensure the **Online Exam** plugin is enabled. For H2, stop FormosaBearV before importing to avoid file lock errors.

直接使用同一顆 `moodle-exporter.jar` 搭配 `--import-sql` 即可匯入（無需另找 `h2-*.jar` 或 `psql`）/ Use the same `moodle-exporter.jar` with `--import-sql`:

### 情況 A：H2 內嵌資料庫（可攜版或 Docker 預設）/ Case A: H2 Embedded Database

```bash
java -jar moodle-exporter.jar \
  --import-sql ./moodle-export/import_h2.sql \
  --db-type h2 \
  --h2-path ./data/db/docs \
  --user sa \
  --password ""
```

> 若 H2 無密碼，Windows PowerShell 可直接省略 `--password`；`--h2-path` 填寫不含 `.mv.db` 的路徑（例如 `C:\FormosaBearV\data\db\docs` 或 `/data/db/docs`，若傳入 `data` 目錄也會自動偵測 `data/db/docs.mv.db`）。匯入時亦可加上 `--allowed-group common,ExamStudents` 直接覆蓋所有匯入考卷的應考群組權限。  
> Omit `--password` if H2 has an empty password. Pass `--h2-path` without `.mv.db` (passing the `data` directory also auto-detects `data/db/docs.mv.db`). You can also pass `--allowed-group common,ExamStudents` during `--import-sql` to override the allowed groups of all imported exams.

### 情況 B：PostgreSQL 資料庫 / Case B: PostgreSQL Database

```bash
java -jar moodle-exporter.jar \
  --import-sql ./moodle-export/import_postgres.sql \
  --db-type postgres \
  --host 127.0.0.1 \
  --port 5432 \
  --db docs \
  --user docs \
  --password your_password
```

### 情況 C：MariaDB / MySQL 資料庫 / Case C: MariaDB / MySQL Database

```bash
java -jar moodle-exporter.jar \
  --import-sql ./moodle-export/import_postgres.sql \
  --db-type mariadb \
  --host 127.0.0.1 \
  --port 3306 \
  --db docs \
  --user docs \
  --password your_password
```

---

## CLI 參數一覽 / CLI Options

| 參數 / Option | 預設值 / Default | 說明 / Description |
| :--- | :--- | :--- |
| `--db-type <type>` | `mariadb` | 資料庫類型 / Database type：`mariadb`、`mysql`、`postgres`、`h2` |
| `--host <host>` | `127.0.0.1` | 資料庫主機位址 / Database host |
| `--port <port>` | `3306` / `5432` | 連線埠（MariaDB/MySQL 預設 `3306`，PostgreSQL 預設 `5432`）/ Database port |
| `--db <name>` | *(必填 / required)* | 資料庫名稱 / Database name（如 `bitnami_moodle`、`docs`） |
| `--h2-path <path>` | *(H2 必填)* | H2 資料庫檔案路徑（不含 `.mv.db`）/ H2 database path without `.mv.db` |
| `--user <user>` | *(H2 預設 `sa`)* | 資料庫帳號（匯出時唯讀權限即可）/ Database username |
| `--password <pass>` | 環境變數 `MOODLE_DB_PASSWORD` / `DB_PASSWORD` | 資料庫密碼 / Database password |
| `--jdbc-url <url>` | *(選填 / optional)* | 自訂完整 JDBC URL（覆寫 `--db-type`/`--host`/`--port`/`--db`）/ Full JDBC URL override |
| `--prefix <prefix>` | 自動偵測（通常 `mdl_`） | Moodle 資料表前綴 / Moodle table prefix (auto-detected) |
| `--out <dir>` | `./moodle-export` | 匯出目錄 / Output directory |
| `--allowed-group <names>` | *(留空 / empty)* | 指定自動授予應考權限之 FormosaBearV 群組（支援逗號分隔多群組或重複參數；於 `--import-sql` 指定時將覆蓋原設定）/ Group name(s) for exam access (comma-separated or repeated; overrides existing groups when passed with `--import-sql`) |
| `--import-sql <file>` | *(留空 / empty)* | 匯入模式：執行指定 SQL 腳本至目標資料庫 / Import mode: execute SQL script against target DB |
| `--dry-run` | `false` | 僅連線盤點統計，不寫檔 / Connect and report counts without writing files |
| `-h`, `--help` | — | 顯示說明 / Show usage help |

---

## 匯出目錄內容與規則 / Output Files & Rules

執行匯出成功後會在 `--out` 目錄產生 / Generated artifacts in `--out`:
- `gift/*.gift`：每份有效考卷一份標準 GIFT 題庫檔（自動跳過 0 題空白考卷）/ Standard GIFT file per non-empty quiz.
- `quizzes_summary.csv`：考卷代號、版號、狀態（`enabled` / `disabled`）與題數總表 / Summary of exported quizzes.
- `last_attempts.csv`：每位有效考生每份考卷最後一次已完成作答分數（排除教師預覽與未交卷）/ Latest finished non-preview attempt per user & quiz.
- `import_postgres.sql` / `import_h2.sql`：**可重複執行**之匯入腳本（僅清理與更新 `moodle-quiz-%` 鍵值，絕不影響其他考卷）/ Idempotent import scripts (only touches `moodle-quiz-%` keys).
- `sync_users_postgres.sql` / `sync_users_h2.sql`：選用的手動帳號批次重綁腳本 / Optional manual batch user-link scripts.
- `export_report.txt`：匯出統計與題型轉換明細 / Export summary and conversion notes.

### 停用考卷自動判定 / Automatic Disabled Status
以下考卷匯入時自動標記為 **`disabled`（已停用）** / Automatically marked `disabled`:
1. 名稱含 `(停用)`、`（停用）`、`(舊)`、`（舊）` 或 `停用` / Title contains disabled or legacy markers.
2. 同一考卷代號存在多個版號時，非最新版號之舊版考卷 / Superseded older versions of the same exam code.

---

## 尚未建立帳號的「自動認領」機制 / Auto-Claim for Not-Yet-Created Accounts

匯入時若某位 Moodle 考生的帳號（小寫 `username`）尚未在 FormosaBearV 建立：  
If a Moodle examinee does not yet have a FormosaBearV account at import time:

1. 匯入腳本會先以 `moodle-user:<username>` 寫入歷史成績（若帳號超過 24 字元則自動改用 35 字元的 `mu:<md5>`，避免超過 `PLD_IDUSER_C VARCHAR(36)` 欄位上限），管理員與教師在成績報表可立即查閱與搜尋（含帳號、姓名、Email）。  
   The script stores the attempt under `moodle-user:<username>` (or 35-char `mu:<md5>` when username > 24 chars to fit `VARCHAR(36)`), immediately visible and searchable by username, name, and email in Score Records.
2. 日後該員工建立相同帳號（或透過 AD/LDAP 首次登入自動建帳，系統登入不分大小寫），**只要進入線上考試頁面，系統即自動將該筆歷史成績認領並綁定到真實 `USE_ID_C`**，無需手動執行 SQL。  
   Once the user is created (or logs in via LDAP, case-insensitively) and opens Online Exam, the backend automatically claims and rebinds the attempt to their real `USE_ID_C`.
3. **防呆保護 / Conflict Guardrail**：若該員工在認領前已在 FormosaBearV 重考同一份考卷，系統會保留較新的 FormosaBearV 成績不覆蓋，並自動清理過期佔位列。  
   If the user already retook the same exam in FormosaBearV, the newer attempt is preserved and the stale placeholder row is removed.
