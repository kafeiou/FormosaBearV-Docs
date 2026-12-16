package com.sismics.docs.rest;

import com.lowagie.text.pdf.PdfReader;
import com.lowagie.text.pdf.parser.PdfTextExtractor;
import com.sismics.util.filter.TokenBasedSecurityFilter;
import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.Form;
import jakarta.ws.rs.core.Response;
import org.junit.Assert;
import org.junit.Test;

/**
 * End-to-end tests for per-stage main form field permissions (editable_by & visible_to):
 * - Initiator-only, All-stages (with GRID), and Step-2-only confidential required field
 * - Whitelist merge on POST /api/route/validate (unauthorized fields ignored)
 * - Strict confidentiality filtering on GET /api/route, /detail, and unauthenticated shareToken PDF
 */
public class TestWorkflowFieldStagePermissions extends BaseJerseyTest {

    @Test
    public void testStagePermissionsAndStrictConfidentiality() throws Exception {
        String adminToken = adminToken();

        clientUtil.createUser("sp_init");
        clientUtil.createUser("sp_step1");
        clientUtil.createUser("sp_step2");
        String initToken = clientUtil.login("sp_init");
        String step1Token = clientUtil.login("sp_step1");
        String step2Token = clientUtil.login("sp_step2");

        // 2-step workflow:
        // - doc_code: INITIATOR only (default), visible ALL
        // - items (GRID): editable ALL, visible ALL
        // - secret_rate: required=true, editable STEP:2 only, visible EDITABLE_ONLY (strictly confidential!)
        String stepsJson = "["
                + "{\"type\":\"VALIDATE\",\"name\":\"Manager Check\",\"transitions\":[{\"name\":\"VALIDATED\",\"actions\":[]}],\"target\":{\"type\":\"USER\",\"name\":\"sp_step1\"}},"
                + "{\"type\":\"APPROVE\",\"name\":\"HR Final\",\"allow_reject\":true,\"transitions\":[{\"name\":\"APPROVED\",\"actions\":[]},{\"name\":\"REJECTED\",\"actions\":[]}],\"target\":{\"type\":\"USER\",\"name\":\"sp_step2\"}}"
                + "]";
        String formFieldsJson = "["
                + "{\"key\":\"doc_code\",\"type\":\"TEXT\",\"label\":\"Doc Code\",\"required\":true,\"show_in_summary\":true},"
                + "{\"key\":\"items\",\"type\":\"GRID\",\"label\":\"Items\",\"required\":false,\"editable_by\":[\"ALL\"],\"columns\":[{\"key\":\"sku\",\"type\":\"TEXT\",\"label\":\"SKU\",\"required\":true}]},"
                + "{\"key\":\"secret_rate\",\"type\":\"TEXT\",\"label\":\"Confidential Rate\",\"required\":true,\"show_in_summary\":true,\"editable_by\":[\"STEP:2\"],\"visible_to\":[\"EDITABLE_ONLY\"]}"
                + "]";

        JsonObject rm = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "Stage Perm Flow")
                        .param("steps", stepsJson)
                        .param("form_fields", formFieldsJson)), JsonObject.class);
        String rmId = rm.getString("id");

        // Grant READ on workflow model to sp_init (via common group or direct user ACL)
        target().path("/acl").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("source", rmId)
                        .param("perm", "READ")
                        .param("target", "sp_init")
                        .param("type", "USER")));

        // 1. Initiator launches WITHOUT secret_rate (must succeed even though secret_rate.required=true)
        //    Also attempts to tamper secret_rate -> must be silently stripped!
        Response startResp = target().path("/route/quick_start").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, initToken)
                .post(Entity.form(new Form()
                        .param("routeModelId", rmId)
                        .param("title", "Stage Perm Doc")
                        .param("formData", "{\"doc_code\":\"SOP-100\",\"items\":[{\"sku\":\"ROW-1\"}],\"secret_rate\":\"HACKED\"}")));
        Assert.assertEquals(200, startResp.getStatus());
        String docId = startResp.readEntity(JsonObject.class).getString("document_id");

        // Admin checks raw detail: secret_rate must NOT contain HACKED
        JsonObject adminRoutes = target().path("/route").queryParam("documentId", docId).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        JsonObject r0 = adminRoutes.getJsonArray("routes").getJsonObject(0);
        String routeId = r0.getString("id");
        Assert.assertFalse("Tampered secret_rate must be ignored at initiation",
                r0.getJsonObject("form_data").containsKey("secret_rate"));

        // 2. Step 1 (sp_step1) inspects document: editable_route_fields has ONLY 'items' (not doc_code or secret_rate)
        JsonObject docStep1 = target().path("/document/" + docId).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, step1Token)
                .get(JsonObject.class);
        JsonArray step1EditFields = docStep1.getJsonObject("route_step").getJsonArray("editable_route_fields");
        Assert.assertEquals(1, step1EditFields.size());
        Assert.assertEquals("items", step1EditFields.getJsonObject(0).getString("key"));

        // Step 1 updates GRID 'items' AND tries to tamper 'doc_code' & 'secret_rate' -> only 'items' updates!
        Response val1 = target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, step1Token)
                .post(Entity.form(new Form()
                        .param("documentId", docId)
                        .param("transition", "VALIDATED")
                        .param("routeFormData", "{\"doc_code\":\"TAMPERED\",\"items\":[{\"sku\":\"ROW-1\"},{\"sku\":\"ROW-2-BY-STEP1\"}],\"secret_rate\":\"TAMPERED\"}")));
        Assert.assertEquals(200, val1.getStatus());

        // 3. Step 2 (sp_step2) tries to approve WITHOUT required secret_rate -> 400 ValidationError
        Response val2Missing = target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, step2Token)
                .post(Entity.form(new Form()
                        .param("documentId", docId)
                        .param("transition", "APPROVED")
                        .param("routeFormData", "{}")));
        Assert.assertEquals(400, val2Missing.getStatus());

        // Step 2 approves WITH secret_rate = "CONFIDENTIAL-999" -> 200 OK
        Response val2Ok = target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, step2Token)
                .post(Entity.form(new Form()
                        .param("documentId", docId)
                        .param("transition", "APPROVED")
                        .param("routeFormData", "{\"secret_rate\":\"CONFIDENTIAL-999\"}")));
        Assert.assertEquals(200, val2Ok.getStatus());

        // 4. Verify Strict Confidentiality Filtering after completion:
        //    - ADMIN sees secret_rate, updated GRID (2 rows), and original untampered doc_code ("SOP-100")
        JsonObject adminDetail = target().path("/route/" + routeId + "/detail").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        Assert.assertEquals("SOP-100", adminDetail.getJsonObject("form_data").getString("doc_code"));
        Assert.assertEquals(2, adminDetail.getJsonObject("form_data").getJsonArray("items").size());
        Assert.assertEquals("CONFIDENTIAL-999", adminDetail.getJsonObject("form_data").getString("secret_rate"));

        //    - Step 2 (sp_step2) sees secret_rate
        JsonObject step2Detail = target().path("/route/" + routeId + "/detail").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, step2Token)
                .get(JsonObject.class);
        Assert.assertEquals("CONFIDENTIAL-999", step2Detail.getJsonObject("form_data").getString("secret_rate"));

        //    - Initiator (sp_init) & Step 1 (sp_step1) MUST NOT see secret_rate in form_fields or form_data!
        JsonObject initDetail = target().path("/route/" + routeId + "/detail").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, initToken)
                .get(JsonObject.class);
        Assert.assertFalse("Initiator must not see STEP:2 confidential field data",
                initDetail.getJsonObject("form_data").containsKey("secret_rate"));
        Assert.assertEquals(2, initDetail.getJsonArray("form_fields").size());

        JsonObject step1Detail = target().path("/route/" + routeId + "/detail").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, step1Token)
                .get(JsonObject.class);
        Assert.assertFalse("Step 1 must not see STEP:2 confidential field data",
                step1Detail.getJsonObject("form_data").containsKey("secret_rate"));

        // 5. Public unauthenticated PDF share link MUST NOT leak CONFIDENTIAL-999!
        JsonObject shareResp = target().path("/route/" + routeId + "/share").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form().param("enabled", "true")), JsonObject.class);
        String shareToken = shareResp.getString("share_token");

        byte[] publicPdf = target().path("/route/export")
                .queryParam("shareToken", shareToken)
                .queryParam("lang", "en").request()
                .get(byte[].class);
        PdfReader pubReader = new PdfReader(publicPdf);
        try {
            String pubText = new PdfTextExtractor(pubReader).getTextFromPage(1);
            Assert.assertTrue("Public PDF should contain SOP-100", pubText.contains("SOP-100"));
            Assert.assertFalse("Public share PDF must NOT leak confidential field value", pubText.contains("CONFIDENTIAL-999"));
        } finally {
            pubReader.close();
        }
    }
}
