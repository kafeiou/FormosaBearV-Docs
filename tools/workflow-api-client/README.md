# FormosaBearV Standalone Workflow API Client (Java 21)

Zero-dependency Java 21 CLI and embeddable SDK (`java.net.http.HttpClient`) for discovering API-enabled workflows, inspecting live dynamic form schemas, triggering workflows (pure JSON or multipart with file attachments, self or on-behalf-of), and running end-to-end API verification.

## Quick Start (Single-File Execution, JDK 21+)

```bash
# 1. List API-enabled workflows
java tools/workflow-api-client/FormosaBearWorkflowClient.java \
  --url http://localhost:8080 \
  --api-key fbv_YOUR_API_KEY \
  --list-workflows

# 2. Inspect live form fields & sample JSON (updates immediately when workflow is saved!)
java tools/workflow-api-client/FormosaBearWorkflowClient.java \
  --url http://localhost:8080 \
  --api-key fbv_YOUR_API_KEY \
  --inspect leave-request

# 3. Trigger a workflow (pure JSON, on behalf of an employee; use --form-file on Windows PowerShell)
java tools/workflow-api-client/FormosaBearWorkflowClient.java \
  --url http://localhost:8080 \
  --api-key fbv_ADMIN_API_KEY \
  --trigger leave-request \
  --initiator alice_chang \
  --title "Annual Leave via ERP" \
  --form-file tools/workflow-api-client/samples/leave-form.json

# 4. Trigger with 1..N file attachments (repeat --file for multiple attachments in one atomic request)
java tools/workflow-api-client/FormosaBearWorkflowClient.java \
  --url http://localhost:8080 \
  --api-key fbv_ADMIN_API_KEY \
  --trigger iso-doc-review \
  --initiator alice_chang \
  --title "SOP-001 Rev 2.0" \
  --form-json '{"doc_type":"ISO13485"}' \
  --file tools/workflow-api-client/samples/SOP-001.pdf \
  --file tools/workflow-api-client/samples/checklist.txt

# 5. Automated E2E verification
java tools/workflow-api-client/FormosaBearWorkflowClient.java \
  --url http://localhost:8080 \
  --api-key fbv_ADMIN_API_KEY \
  --verify --workflow leave-request

# 6. Built-in local Webhook test receiver (no external ERP server needed!)
#    - Listens on http://127.0.0.1:9090/webhook and returns HTTP 200
#    - Prints every pushed event (WEBHOOK_TEST, ROUTE_COMPLETED, ROUTE_REJECTED, ROUTE_CANCELLED, STEP_PROGRESS) + full JSON snapshot
#    - Verifies X-FormosaBearV-Signature (HMAC-SHA256) when --secret is provided
#    - Tip: Enable "Allow Loopback Workflow Webhooks" in Settings -> Configuration before testing against 127.0.0.1
java tools/workflow-api-client/FormosaBearWorkflowClient.java \
  --webhook-receiver --port 9090 --secret whsec_YOUR_SECRET
```

See [WORKFLOW_API_GUIDE.md](../../WORKFLOW_API_GUIDE.md) / [WORKFLOW_API_GUIDE.zh-TW.md](../../WORKFLOW_API_GUIDE.zh-TW.md) for the complete REST API reference.

> **Building a UI or integration with AI?** Provide [AI_INTEGRATION_SPEC.md](AI_INTEGRATION_SPEC.md) directly to your AI assistant (ChatGPT, Claude, Gemini, Cursor) — it contains the full `/api-spec` schema, all 11 form field JSON formats, autocomplete/error contracts, Java SDK signatures, and ready-to-paste AI prompt templates.
