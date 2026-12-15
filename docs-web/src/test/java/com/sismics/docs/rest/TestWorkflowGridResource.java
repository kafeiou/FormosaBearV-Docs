package com.sismics.docs.rest;

import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfReader;
import com.sismics.util.filter.TokenBasedSecurityFilter;
import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonArrayBuilder;
import jakarta.json.JsonObject;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.Form;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.junit.Assert;
import org.junit.Test;

/**
 * End-to-end tests for the GRID dynamic workflow form field:
 * - Schema validation (6 column types, duplicate/empty columns guardrails)
 * - Dynamic /api-spec & OpenAPI 3.0.3 generation
 * - External API trigger with >8,000 char CLOB payload, unknown ERP key stripping, and max_rows guardrail
 * - Automatic A4 Landscape PDF export when any GRID has > 6 columns
 */
public class TestWorkflowGridResource extends BaseJerseyTest {

    @Test
    public void testGridSchemaApiTriggerAndLandscapePdf() throws Exception {
        String adminToken = adminToken();

        String stepsJson = "[{\"type\":\"VALIDATE\",\"name\":\"Procurement Check\",\"transitions\":[{\"name\":\"VALIDATED\",\"actions\":[]}],\"target\":{\"type\":\"USER\",\"name\":\"admin\"}}]";

        // 1. Negative schema tests: empty columns -> 400
        String emptyColsJson = "[{\"key\":\"items\",\"type\":\"GRID\",\"label\":\"Items\",\"columns\":[]}]";
        Response badEmpty = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "Bad Grid Empty")
                        .param("steps", stepsJson)
                        .param("form_fields", emptyColsJson)));
        Assert.assertEquals(400, badEmpty.getStatus());

        // Unsupported column type (USER_PICKER) -> 400
        String badColTypeJson = "[{\"key\":\"items\",\"type\":\"GRID\",\"label\":\"Items\",\"columns\":[{\"key\":\"u\",\"type\":\"USER_PICKER\",\"label\":\"User\"}]}]";
        Response badType = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "Bad Grid Col Type")
                        .param("steps", stepsJson)
                        .param("form_fields", badColTypeJson)));
        Assert.assertEquals(400, badType.getStatus());

        // Duplicate column key -> 400
        String dupColJson = "[{\"key\":\"items\",\"type\":\"GRID\",\"label\":\"Items\",\"columns\":["
                + "{\"key\":\"sku\",\"type\":\"TEXT\",\"label\":\"SKU\"},"
                + "{\"key\":\"sku\",\"type\":\"NUMBER\",\"label\":\"SKU2\"}"
                + "]}]";
        Response badDup = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "Bad Grid Dup Key")
                        .param("steps", stepsJson)
                        .param("form_fields", dupColJson)));
        Assert.assertEquals(400, badDup.getStatus());

        // 2. Create valid 7-column GRID (all 6 supported types + 7th col to trigger Landscape PDF)
        String validFieldsJson = "["
                + "{\"key\":\"vendor\",\"type\":\"TEXT\",\"label\":\"Vendor\",\"required\":true,\"show_in_summary\":true},"
                + "{\"key\":\"items\",\"type\":\"GRID\",\"label\":\"PO Line Items\",\"required\":true,\"show_in_summary\":true,\"max_rows\":50,\"columns\":["
                + "  {\"key\":\"sku\",\"type\":\"TEXT\",\"label\":\"SKU\",\"required\":true},"
                + "  {\"key\":\"desc\",\"type\":\"TEXTAREA\",\"label\":\"Description\",\"required\":false},"
                + "  {\"key\":\"qty\",\"type\":\"NUMBER\",\"label\":\"Qty\",\"required\":true},"
                + "  {\"key\":\"due_date\",\"type\":\"DATE\",\"label\":\"Due Date\",\"required\":false},"
                + "  {\"key\":\"unit\",\"type\":\"SELECT\",\"label\":\"Unit\",\"required\":true,\"options\":[\"PCS\",\"BOX\",\"KG\"]},"
                + "  {\"key\":\"urgent\",\"type\":\"CHECKBOX\",\"label\":\"Urgent\",\"required\":false},"
                + "  {\"key\":\"warehouse\",\"type\":\"TEXT\",\"label\":\"Warehouse\",\"required\":false}"
                + "]}"
                + "]";

        JsonObject rm = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "ERP Purchase Order Grid")
                        .param("category", "ERP")
                        .param("steps", stepsJson)
                        .param("form_fields", validFieldsJson)
                        .param("api_enabled", "true")
                        .param("api_slug", "erp-po-grid")), JsonObject.class);
        String rmId = rm.getString("id");
        Assert.assertNotNull(rmId);

        // Mint Admin API key
        String apiKey = target().path("/apikey").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form().param("name", "Grid ERP Key")), JsonObject.class)
                .getString("key");

        // 3. Verify /api-spec & ?format=openapi include GRID columns and array sample
        JsonObject spec = target().path("/routemodel/erp-po-grid/api-spec").request()
                .header("Authorization", "Bearer " + apiKey)
                .get(JsonObject.class);
        JsonObject sampleForm = spec.getJsonObject("sample_form_data");
        Assert.assertTrue(sampleForm.containsKey("items"));
        JsonArray sampleItems = sampleForm.getJsonArray("items");
        Assert.assertEquals(1, sampleItems.size());
        JsonObject sampleRow = sampleItems.getJsonObject(0);
        Assert.assertTrue(sampleRow.containsKey("sku"));
        Assert.assertTrue(sampleRow.containsKey("qty"));
        Assert.assertEquals("PCS", sampleRow.getString("unit"));

        JsonObject openApi = target().path("/routemodel/erp-po-grid/api-spec")
                .queryParam("format", "openapi").request()
                .header("Authorization", "Bearer " + apiKey)
                .get(JsonObject.class);
        JsonObject itemsSchema = openApi.getJsonObject("paths")
                .getJsonObject("/api/route/trigger/erp-po-grid")
                .getJsonObject("post")
                .getJsonObject("requestBody")
                .getJsonObject("content")
                .getJsonObject("application/json")
                .getJsonObject("schema")
                .getJsonObject("properties")
                .getJsonObject("form_data")
                .getJsonObject("properties")
                .getJsonObject("items");
        Assert.assertEquals("array", itemsSchema.getString("type"));
        Assert.assertEquals("object", itemsSchema.getJsonObject("items").getString("type"));

        // 4. Negative trigger: missing required cell 'sku' -> 400
        String missingSkuBody = Json.createObjectBuilder()
                .add("title", "PO Missing SKU")
                .add("form_data", Json.createObjectBuilder()
                        .add("vendor", "ACME")
                        .add("items", Json.createArrayBuilder()
                                .add(Json.createObjectBuilder().add("qty", 5).add("unit", "PCS"))))
                .build().toString();
        Response respMissingSku = target().path("/route/trigger/erp-po-grid").request()
                .header("Authorization", "Bearer " + apiKey)
                .post(Entity.entity(missingSkuBody, MediaType.APPLICATION_JSON));
        Assert.assertEquals(400, respMissingSku.getStatus());

        // Negative trigger: invalid SELECT option -> 400
        String badOptionBody = Json.createObjectBuilder()
                .add("title", "PO Bad Unit")
                .add("form_data", Json.createObjectBuilder()
                        .add("vendor", "ACME")
                        .add("items", Json.createArrayBuilder()
                                .add(Json.createObjectBuilder().add("sku", "M1").add("qty", 5).add("unit", "INVALID"))))
                .build().toString();
        Response respBadOpt = target().path("/route/trigger/erp-po-grid").request()
                .header("Authorization", "Bearer " + apiKey)
                .post(Entity.entity(badOptionBody, MediaType.APPLICATION_JSON));
        Assert.assertEquals(400, respBadOpt.getStatus());

        // Negative trigger: exceeding max_rows (51 > 50) -> 400
        JsonArrayBuilder tooManyRows = Json.createArrayBuilder();
        for (int i = 1; i <= 51; i++) {
            tooManyRows.add(Json.createObjectBuilder().add("sku", "SKU-" + i).add("qty", i).add("unit", "PCS"));
        }
        String overflowBody = Json.createObjectBuilder()
                .add("title", "PO Too Many Rows")
                .add("form_data", Json.createObjectBuilder()
                        .add("vendor", "ACME")
                        .add("items", tooManyRows))
                .build().toString();
        Response respOverflow = target().path("/route/trigger/erp-po-grid").request()
                .header("Authorization", "Bearer " + apiKey)
                .post(Entity.entity(overflowBody, MediaType.APPLICATION_JSON));
        Assert.assertEquals(400, respOverflow.getStatus());

        // 5. Positive trigger: 40 rows (> 8,000 chars total to verify DB v65 CLOB) + extra unknown ERP keys
        JsonArrayBuilder largeRows = Json.createArrayBuilder();
        String longDesc = "Precision industrial component batch specification for ISO-13485 medical assembly line, lot verified with full traceability certificate and incoming QC inspection report #";
        for (int i = 1; i <= 40; i++) {
            largeRows.add(Json.createObjectBuilder()
                    .add("sku", "MAT-" + String.format("%04d", i))
                    .add("desc", longDesc + i)
                    .add("qty", i * 10)
                    .add("due_date", "2026-12-30")
                    .add("unit", i % 2 == 0 ? "BOX" : "PCS")
                    .add("urgent", i % 5 == 0)
                    .add("warehouse", "WH-A" + (i % 3))
                    .add("erp_internal_guid", "SHOULD-BE-STRIPPED-" + i)
                    .add("erp_sync_ts", 1765728000000L));
        }
        String validPayload = Json.createObjectBuilder()
                .add("title", "ERP PO-2026-CLOB-TEST")
                .add("form_data", Json.createObjectBuilder()
                        .add("vendor", "ACME Precision Corp")
                        .add("items", largeRows))
                .build().toString();
        Assert.assertTrue("Payload should exceed old 8000-char limit", validPayload.length() > 8000);

        Response respOk = target().path("/route/trigger/erp-po-grid").request()
                .header("Authorization", "Bearer " + apiKey)
                .post(Entity.entity(validPayload, MediaType.APPLICATION_JSON));
        Assert.assertEquals(200, respOk.getStatus());
        JsonObject triggerJson = respOk.readEntity(JsonObject.class);
        String routeId = triggerJson.getString("route_id");
        Assert.assertNotNull(routeId);

        // 6. Verify detail endpoint returns 40 rows with unknown ERP keys silently stripped
        JsonObject detail = target().path("/route/" + routeId + "/detail").request()
                .header("Authorization", "Bearer " + apiKey)
                .get(JsonObject.class);
        JsonArray savedItems = detail.getJsonObject("form_data").getJsonArray("items");
        Assert.assertEquals(40, savedItems.size());
        JsonObject firstRow = savedItems.getJsonObject(0);
        Assert.assertEquals("MAT-0001", firstRow.getString("sku"));
        Assert.assertFalse("Unknown ERP key must be stripped", firstRow.containsKey("erp_internal_guid"));
        Assert.assertFalse("Unknown ERP key must be stripped", firstRow.containsKey("erp_sync_ts"));

        // 7. Verify PDF export switches to A4 Landscape automatically (7 columns > 6)
        Response pdfResp = target().path("/route/export")
                .queryParam("routeId", routeId)
                .queryParam("lang", "en")
                .request()
                .header("Authorization", "Bearer " + apiKey)
                .get();
        Assert.assertEquals(200, pdfResp.getStatus());
        byte[] pdfBytes = pdfResp.readEntity(byte[].class);
        Assert.assertTrue(pdfBytes.length > 1000);
        PdfReader reader = new PdfReader(pdfBytes);
        try {
            Assert.assertTrue("Multi-row grid PDF should have at least 1 page", reader.getNumberOfPages() >= 1);
            Rectangle pageSize = reader.getPageSize(1);
            Assert.assertTrue("Expected A4 Landscape (width > height) for 7-column GRID, got "
                    + pageSize.getWidth() + "x" + pageSize.getHeight(),
                    pageSize.getWidth() > pageSize.getHeight());
        } finally {
            reader.close();
        }
    }
}
