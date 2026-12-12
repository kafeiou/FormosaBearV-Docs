[ English ](WORKFLOW_API_GUIDE.md) | [ 繁體中文 ](WORKFLOW_API_GUIDE.zh-TW.md)

# 工作流程資料存取指南（REST API 與資料庫 SQL）

本文件以系統內建之英文請假範例工作流程 **`Leave Request`（ID：`default-leave-request`）** 為完整範例，說明外部系統、報表工具或自動化腳本如何透過 **REST API（JSON）** 或 **直接查詢資料庫（SQL）** 取得工作流程發起內容、動態表單資料與各關卡簽核狀態。

---

## 一、內建請假範例結構（`default-leave-request`）

系統於資料庫 v50 自動建立內建範例工作流程 **`Leave Request`**（預設開放 `READ` 權限予所有登入使用者，管理員可隨時於「設定 → 工作流程」調整對象與權限）：

- **模型 ID (`routeModelId`)**：`default-leave-request`
- **模型名稱 (`route_name`)**：`Leave Request`
- **發起表單元件（`T_ROUTE.RTE_FORMDATA_C`）**：
  | 欄位代碼 (`key`) | 元件類型 | 顯示名稱 | 必填 | 值格式範例 |
  |---|---|---|---|---|
  | `leave_type` | `SELECT` | `Leave Type` | 是 | `"Annual Leave"`（選項：`Annual Leave`、`Sick Leave`、`Personal Leave`、`Official Leave`、`Marriage Leave`、`Bereavement Leave`） |
  | `leave_period` | `DATETIME_RANGE` | `Leave Period` | 是 | `{"start":"2026-12-15T09:00","end":"2026-12-18T17:00"}` |
  | `deputy` | `USER_PICKER` | `Deputy` | 是 | `"bob"`（系統帳號） |
- **簽核關卡（`T_ROUTE_STEP`，3 關完整動態簽核）**：
  1. **關卡 1：`Deputy Confirmation`**（`VALIDATE`，動態對象 `FORM_USER: deputy` — 自動指派給發起人選的代理人，不可選自己）
  2. **關卡 2：`Direct Manager Approval`**（`APPROVE`，動態對象 `DIRECT_MANAGER` — 自動指派給發起人的直屬主管，允許上傳證明附件 `allow_upload: true`）
  3. **關卡 3：`HR Confirmation`**（`VALIDATE`，群組 `GROUP: administrators`，含關卡表單元件：`hr_verified` 必填勾選框、`hr_note` 選填備註）

---

## 二、透過 REST API 存取（推薦）

### 1. 認證方式（支援 `Authorization: Bearer` 與 `Cookie`）

所有工作流程 API 均需驗證身分（訪客 `guest` 無權呼叫）：
- **步驟 1：登入取得長效 Token**（帶入 `remember=true` 發放長效 Token，外部程式可保存重複使用）：
  ```bash
  curl -i -X POST "https://<your-host>/api/user/login" \
    -d "username=<your-account>&password=<your-password>&remember=true"
  ```
  從回應標頭 `Set-Cookie: auth_token=<TOKEN>; ...` 取出 `<TOKEN>`。
- **步驟 2：呼叫 API 時帶入 Token（擇一皆可）**：
  - **標準 Header（推薦）**：`Authorization: Bearer <TOKEN>`
  - **Cookie**：`Cookie: auth_token=<TOKEN>`

> **權限說明**：管理員（`ADMIN`）可查詢全系統所有紀錄；一般使用者僅回傳自己發起、參與簽核或對該文件具 `READ` 權限的紀錄。

---

### 2. 查詢所有請假單並下條件篩選：`GET /api/route/records`

```bash
curl -G "https://<your-host>/api/route/records" \
  -H "Authorization: Bearer <TOKEN>" \
  --data-urlencode "routeModelId=default-leave-request" \
  --data-urlencode "status=COMPLETED" \
  --data-urlencode "dateFrom=2026-12-01" \
  --data-urlencode "dateTo=2026-12-31" \
  --data-urlencode "fieldKey=leave_type" \
  --data-urlencode "fieldValue=Annual Leave" \
  --data-urlencode "tz_offset=-480" \
  --data-urlencode "offset=0" \
  --data-urlencode "limit=50"
```

#### 支援查詢參數一覽
| 參數 | 必填 | 說明 | 範例 |
|---|---|---|---|
| `routeModelId` | 否 | 依流程模型 ID 篩選（請假範例固定為 `default-leave-request`） | `default-leave-request` |
| `category` | 否 | 依流程模型分類篩選（傳 `__uncategorized__` 可查詢未分類流程） | `HR` |
| `status` | 否 | 流程狀態：`PENDING`、`COMPLETED`、`REJECTED`、`CANCELLED` | `COMPLETED` |
| `dateFrom` / `dateTo` | 否 | 發起日期（`yyyy-MM-dd`）；只傳單日則查該整天 | `2026-12-01` |
| `tz_offset` | 否 | 時區偏移分鐘數（台灣 UTC+8 為 `-480`） | `-480` |
| `fieldKey` | 否 | 表單欄位代碼（如 `leave_type`、`deputy`、`hr_verified`），同時比對發起表單與關卡表單 | `deputy` |
| `fieldValue` | 否 | 搭配 `fieldKey` 使用，不分大小寫包含比對 | `bob` |
| `q` | 否 | 全文關鍵字（比對主旨、說明、發起人、所有表單 JSON 與簽核留言） | `Annual` |
| `offset` / `limit` | 否 | 分頁位移與筆數（預設 `0` / `50`，上限 `200`） | `0` / `100` |

#### 回傳 JSON 範例
```json
{
  "total": 1,
  "records": [
    {
      "route_id": "8e1c...9a",
      "route_model_id": "default-leave-request",
      "route_name": "Leave Request",
      "route_category": "HR",
      "route_version": 1,
      "status": "COMPLETED",
      "document_id": "9f2a...77",
      "subject": "December Annual Leave",
      "description": "",
      "creator_username": "alice",
      "creator_name": "Alice Wang",
      "create_date": 1765411200000,
      "form_fields": [
        { "key": "leave_type", "type": "SELECT", "label": "Leave Type", "required": true, "options": ["Annual Leave", "Sick Leave", "Personal Leave", "Official Leave", "Marriage Leave", "Bereavement Leave"] },
        { "key": "leave_period", "type": "DATETIME_RANGE", "label": "Leave Period", "required": true },
        { "key": "deputy", "type": "USER_PICKER", "label": "Deputy", "required": true }
      ],
      "form_data": {
        "leave_type": "Annual Leave",
        "leave_period": { "start": "2026-12-15T09:00", "end": "2026-12-18T17:00" },
        "deputy": "bob"
      },
      "steps": [
        {
          "name": "Manager Approval",
          "type": "APPROVE",
          "transition": "APPROVED",
          "validator_username": "admin",
          "end_date": 1765420000000,
          "comment": "Approved",
          "form_fields": [],
          "form_data": {}
        },
        {
          "name": "HR Confirmation",
          "type": "VALIDATE",
          "transition": "VALIDATED",
          "validator_username": "admin",
          "end_date": 1765425000000,
          "comment": "",
          "form_fields": [
            { "key": "hr_verified", "type": "CHECKBOX", "label": "HR Verified", "required": true },
            { "key": "hr_note", "type": "TEXT", "label": "HR Note", "required": false }
          ],
          "form_data": {
            "hr_verified": true,
            "hr_note": "Recorded in payroll"
          }
        }
      ]
    }
  ]
}
```

### 3. 依帳號或 Email 查詢待處理工作流程數量：`GET /api/route/pending_count`

適合外部入口網站、HR/ERP 儀表板或通知機器人呼叫，快速查詢指定使用者目前有多少筆待處理工作流程（同時統計「直接指派給該使用者」與「指派給其所屬群組（含巢狀父群組）」的待審關卡，與工作流程中心「待我審查」數字完全一致）。

```bash
# 依帳號查詢（不分大小寫）
curl -G "https://<your-host>/api/route/pending_count" \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  --data-urlencode "username=alice"

# 依 Email 查詢（不分大小寫）
curl -G "https://<your-host>/api/route/pending_count" \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  --data-urlencode "email=alice@example.com"

# 兩者皆不傳則查詢目前登入者自己的待處理數量
curl "https://<your-host>/api/route/pending_count" \
  -H "Authorization: Bearer <USER_TOKEN>"
```

#### 參數與權限說明
| 參數 | 必填 | 說明 |
|---|---|---|
| `username` | 否 | 目標使用者帳號（不分大小寫；若同時傳 `username` 與 `email`，以 `username` 為主） |
| `email` | 否 | 目標使用者 Email（不分大小寫） |

- **權限規則**：任何已登入的非訪客使用者皆可查詢自己；若查詢**其他使用者**則須具備 `ADMIN` 權限（否則回傳 `403 ForbiddenError`）。查無此帳號／Email 或帳號已停用時回傳 `404`。

#### 回傳 JSON 範例
```json
{
  "username": "alice",
  "name": "Alice Wang",
  "email": "alice@example.com",
  "pending_count": 3
}
```

### 4. 其他常用 API（以 `default-leave-request` 為例）
- **透過 API 直接發起一張請假單**：
  ```bash
  curl -X POST "https://<your-host>/api/route/quick_start" \
    -H "Authorization: Bearer <TOKEN>" \
    --data-urlencode "routeModelId=default-leave-request" \
    --data-urlencode "title=December Annual Leave" \
    --data-urlencode 'formData={"leave_type":"Annual Leave","leave_period":{"start":"2026-12-15T09:00","end":"2026-12-18T17:00"},"deputy":"bob"}'
  ```
- **匯出該張請假單簽核 PDF**：
  `GET /api/route/export?routeId=<routeId>&lang=zh_TW&tz_offset=-480`
- **開關已結束簽核單的免登入 PDF 專屬分享連結**：
  `POST /api/route/{routeId}/share`（`enabled=true|false`）→ 開啟後可直接於瀏覽器免登入開啟 `GET /api/route/export?shareToken=<token>&lang=zh_TW&tz_offset=-480`。

---

## 三、直接透過資料庫（SQL）存取

### 1. 核心資料表結構（DB v52）

| 資料表 | 用途 | 關鍵欄位 |
|---|---|---|
| `T_ROUTE_MODEL` | 工作流程範本 | `RTM_ID_C`（`default-leave-request`）、`RTM_NAME_C`、`RTM_CATEGORY_C`、`RTM_VERSION_N`、`RTM_FORMFIELDS_C`、`RTM_STEPS_C` |
| `T_ROUTE` | 每一筆請假單實例（一筆假單 = 一列） | `RTE_ID_C`、`RTE_IDROUTEMODEL_C`、`RTE_IDDOCUMENT_C`、`RTE_NAME_C`、`RTE_VERSION_N`、`RTE_CREATEDATE_D`、`RTE_DESCRIPTION_C`、`RTE_FORMFIELDS_C`、`RTE_FORMDATA_C` |
| `T_ROUTE_STEP` | 每張假單的各關卡簽核紀錄 | `RTP_ID_C`、`RTP_IDROUTE_C`、`RTP_ORDER_N`、`RTP_NAME_C`、`RTP_TYPE_C`、`RTP_TRANSITION_C`、`RTP_IDVALIDATORUSER_C`、`RTP_ENDDATE_D`、`RTP_COMMENT_C`、`RTP_FORMDATA_C` |
| `T_DOCUMENT` | 對應文件容器（存主旨） | `DOC_ID_C`、`DOC_TITLE_C`（主旨）、`DOC_WORKFLOWONLY_B` |

---

### 2. 請假單 SQL 查詢範例

#### (A) 查詢所有請假單與最終簽核狀態（H2 / PostgreSQL / MariaDB 通用）
```sql
SELECT
    r.RTE_ID_C            AS route_id,
    r.RTE_CREATEDATE_D    AS create_date,
    d.DOC_TITLE_C         AS subject,
    u.USE_USERNAME_C      AS applicant_username,
    u.USE_NAME_C          AS applicant_name,
    r.RTE_FORMDATA_C      AS form_data_json,
    CASE
        WHEN EXISTS (SELECT 1 FROM T_ROUTE_STEP s WHERE s.RTP_IDROUTE_C = r.RTE_ID_C AND s.RTP_DELETEDATE_D IS NULL AND s.RTP_ENDDATE_D IS NULL)
            THEN 'PENDING'
        WHEN EXISTS (SELECT 1 FROM T_ROUTE_STEP s WHERE s.RTP_IDROUTE_C = r.RTE_ID_C AND s.RTP_DELETEDATE_D IS NULL AND s.RTP_TRANSITION_C = 'REJECTED')
            THEN 'REJECTED'
        WHEN EXISTS (SELECT 1 FROM T_ROUTE_STEP s WHERE s.RTP_IDROUTE_C = r.RTE_ID_C AND s.RTP_DELETEDATE_D IS NULL AND s.RTP_TRANSITION_C = 'CANCELLED')
            THEN 'CANCELLED'
        ELSE 'COMPLETED'
    END AS status
FROM T_ROUTE r
JOIN T_DOCUMENT d
    ON d.DOC_ID_C = r.RTE_IDDOCUMENT_C AND d.DOC_DELETEDATE_D IS NULL
LEFT JOIN T_AUDIT_LOG al
    ON al.LOG_IDENTITY_C = r.RTE_ID_C
   AND al.LOG_CLASSENTITY_C = 'Route'
   AND al.LOG_TYPE_C = 'CREATE'
LEFT JOIN T_USER u
    ON u.USE_ID_C = al.LOG_IDUSER_C
WHERE r.RTE_DELETEDATE_D IS NULL
  AND r.RTE_IDROUTEMODEL_C = 'default-leave-request'
ORDER BY r.RTE_CREATEDATE_D DESC;
```

#### (B) PostgreSQL：拆解請假類型、起訖時間與代理人並篩選
```sql
SELECT
    r.RTE_CREATEDATE_D                                         AS create_date,
    u.USE_USERNAME_C                                           AS applicant,
    d.DOC_TITLE_C                                              AS subject,
    r.RTE_FORMDATA_C::jsonb ->> 'leave_type'                   AS leave_type,
    r.RTE_FORMDATA_C::jsonb -> 'leave_period' ->> 'start'      AS leave_start,
    r.RTE_FORMDATA_C::jsonb -> 'leave_period' ->> 'end'        AS leave_end,
    r.RTE_FORMDATA_C::jsonb ->> 'deputy'                       AS deputy
FROM T_ROUTE r
JOIN T_DOCUMENT d ON d.DOC_ID_C = r.RTE_IDDOCUMENT_C AND d.DOC_DELETEDATE_D IS NULL
LEFT JOIN T_AUDIT_LOG al ON al.LOG_IDENTITY_C = r.RTE_ID_C AND al.LOG_CLASSENTITY_C = 'Route' AND al.LOG_TYPE_C = 'CREATE'
LEFT JOIN T_USER u ON u.USE_ID_C = al.LOG_IDUSER_C
WHERE r.RTE_DELETEDATE_D IS NULL
  AND r.RTE_IDROUTEMODEL_C = 'default-leave-request'
  AND r.RTE_FORMDATA_C::jsonb ->> 'leave_type' = 'Annual Leave'
  AND (r.RTE_FORMDATA_C::jsonb -> 'leave_period' ->> 'start') >= '2026-12-01T00:00'
ORDER BY r.RTE_CREATEDATE_D DESC;
```

#### (C) MariaDB / MySQL：拆解請假類型、起訖時間與代理人並篩選
```sql
SELECT
    r.RTE_CREATEDATE_D                                                    AS create_date,
    u.USE_USERNAME_C                                                      AS applicant,
    d.DOC_TITLE_C                                                         AS subject,
    JSON_UNQUOTE(JSON_EXTRACT(r.RTE_FORMDATA_C, '$.leave_type'))          AS leave_type,
    JSON_UNQUOTE(JSON_EXTRACT(r.RTE_FORMDATA_C, '$.leave_period.start'))  AS leave_start,
    JSON_UNQUOTE(JSON_EXTRACT(r.RTE_FORMDATA_C, '$.leave_period.end'))    AS leave_end,
    JSON_UNQUOTE(JSON_EXTRACT(r.RTE_FORMDATA_C, '$.deputy'))              AS deputy
FROM T_ROUTE r
JOIN T_DOCUMENT d ON d.DOC_ID_C = r.RTE_IDDOCUMENT_C AND d.DOC_DELETEDATE_D IS NULL
LEFT JOIN T_AUDIT_LOG al ON al.LOG_IDENTITY_C = r.RTE_ID_C AND al.LOG_CLASSENTITY_C = 'Route' AND al.LOG_TYPE_C = 'CREATE'
LEFT JOIN T_USER u ON u.USE_ID_C = al.LOG_IDUSER_C
WHERE r.RTE_DELETEDATE_D IS NULL
  AND r.RTE_IDROUTEMODEL_C = 'default-leave-request'
  AND JSON_UNQUOTE(JSON_EXTRACT(r.RTE_FORMDATA_C, '$.leave_type')) = 'Annual Leave'
ORDER BY r.RTE_CREATEDATE_D DESC;
```

#### (D) 查詢某張請假單的「主管核准」與「人資確認」關卡明細
```sql
SELECT
    rs.RTP_ORDER_N       AS step_order,
    rs.RTP_NAME_C        AS step_name,
    rs.RTP_TRANSITION_C  AS result,
    uv.USE_USERNAME_C    AS reviewer_username,
    rs.RTP_ENDDATE_D     AS reviewed_at,
    rs.RTP_COMMENT_C     AS comment,
    rs.RTP_FORMDATA_C    AS step_form_data_json
FROM T_ROUTE_STEP rs
LEFT JOIN T_USER uv ON uv.USE_ID_C = rs.RTP_IDVALIDATORUSER_C
WHERE rs.RTP_IDROUTE_C = '<route_id>'
  AND rs.RTP_DELETEDATE_D IS NULL
ORDER BY rs.RTP_ORDER_N ASC;
```
