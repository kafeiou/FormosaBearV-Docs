package com.sismics.docs.rest;

import com.sismics.util.filter.TokenBasedSecurityFilter;
import org.glassfish.jersey.media.multipart.FormDataMultiPart;
import org.glassfish.jersey.media.multipart.file.StreamDataBodyPart;
import org.junit.Assert;
import org.junit.Test;

import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.Form;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;

/**
 * End-to-end tests for dynamic workflow API spec, api_enabled/api_slug,
 * pure JSON & multipart file trigger, and ADMIN on-behalf-of initiation via API keys.
 */
public class TestWorkflowTriggerApiResource extends BaseJerseyTest {
    @Test
    public void testDynamicApiSpecAndExternalTrigger() throws Exception {
        String adminToken = adminToken();

        // Create manager + employee (emp's direct manager = mgr)
        clientUtil.createUser("trig_mgr");
        clientUtil.createUser("trig_emp");
        String empToken = clientUtil.login("trig_emp");

        // Set trig_emp's direct manager to trig_mgr
        target().path("/user/trig_emp").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("name", "Trigger Employee")
                        .param("email", "trig_emp@test.local")
                        .param("storage_quota", "100000000")
                        .param("manager_username", "trig_mgr")), JsonObject.class);

        // Mint API keys for admin and trig_emp
        String adminApiKey = target().path("/apikey").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form().param("name", "Admin ERP Key")), JsonObject.class)
                .getString("key");
        String empApiKey = target().path("/apikey").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, empToken)
                .post(Entity.form(new Form().param("name", "Emp Personal Key")), JsonObject.class)
                .getString("key");

        // Create workflow model with api_enabled=false by default
        String stepsJson = "[{\"type\":\"APPROVE\",\"name\":\"Manager Approval\",\"transitions\":[{\"name\":\"APPROVED\",\"actions\":[]},{\"name\":\"REJECTED\",\"actions\":[]}],\"target\":{\"type\":\"DIRECT_MANAGER\",\"name\":\"DIRECT_MANAGER\"}}]";
        String formFieldsV1 = "[{\"key\":\"reason\",\"type\":\"TEXT\",\"label\":\"Reason\",\"required\":true}]";
        JsonObject rm1 = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "API Trigger Flow")
                        .param("category", "API")
                        .param("steps", stepsJson)
                        .param("form_fields", formFieldsV1)
                        .param("api_slug", "api-trigger-flow")), JsonObject.class);
        String rm1Id = rm1.getString("id");

        // 1. Trigger blocked when api_enabled=false
        String jsonBody = Json.createObjectBuilder()
                .add("title", "Blocked Test")
                .add("form_data", Json.createObjectBuilder().add("reason", "Testing disabled"))
                .build().toString();
        Response disabledResp = target().path("/route/trigger/api-trigger-flow").request()
                .header("Authorization", "Bearer " + adminApiKey)
                .post(Entity.entity(jsonBody, MediaType.APPLICATION_JSON));
        Assert.assertEquals(403, disabledResp.getStatus());
        Assert.assertEquals("RouteApiDisabled", disabledResp.readEntity(JsonObject.class).getString("type"));

        // 2. Enable api_enabled=true and update form_fields (adding required 'amount')
        String formFieldsV2 = "[{\"key\":\"reason\",\"type\":\"TEXT\",\"label\":\"Reason\",\"required\":true},"
                + "{\"key\":\"amount\",\"type\":\"NUMBER\",\"label\":\"Amount\",\"required\":true}]";
        target().path("/routemodel/" + rm1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("name", "API Trigger Flow")
                        .param("category", "API")
                        .param("steps", stepsJson)
                        .param("form_fields", formFieldsV2)
                        .param("api_enabled", "true")
                        .param("api_slug", "api-trigger-flow")), JsonObject.class);

        // 3. Duplicate api_slug is rejected with 400
        Response dupSlug = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "Dup Slug Flow")
                        .param("steps", stepsJson)
                        .param("api_slug", "api-trigger-flow")));
        Assert.assertEquals(400, dupSlug.getStatus());

        // 4. GET /routemodel?apiOnly=true lists only api_enabled=true workflows
        JsonObject apiOnlyList = target().path("/routemodel")
                .queryParam("apiOnly", "true")
                .request()
                .header("Authorization", "Bearer " + adminApiKey)
                .get(JsonObject.class);
        JsonArray apiModels = apiOnlyList.getJsonArray("routemodels");
        Assert.assertEquals(1, apiModels.size());
        Assert.assertEquals("api-trigger-flow", apiModels.getJsonObject(0).getString("api_slug"));

        // 5. Dynamic /api-spec immediately reflects v2 fields + OpenAPI 3.0.3
        JsonObject spec = target().path("/routemodel/api-trigger-flow/api-spec").request()
                .header("Authorization", "Bearer " + adminApiKey)
                .get(JsonObject.class);
        Assert.assertEquals("/api/route/trigger/api-trigger-flow", spec.getString("trigger_path"));
        Assert.assertEquals(2, spec.getJsonArray("form_fields").size());
        Assert.assertTrue(spec.getJsonObject("sample_form_data").containsKey("amount"));

        JsonObject openApi = target().path("/routemodel/api-trigger-flow/api-spec")
                .queryParam("format", "openapi")
                .request()
                .header("Authorization", "Bearer " + adminApiKey)
                .get(JsonObject.class);
        Assert.assertEquals("3.0.3", openApi.getString("openapi"));
        Assert.assertTrue(openApi.getJsonObject("paths").containsKey("/api/route/trigger/api-trigger-flow"));

        // 6. Missing newly added required field 'amount' returns 400
        Response missingFieldResp = target().path("/route/trigger/api-trigger-flow").request()
                .header("Authorization", "Bearer " + adminApiKey)
                .post(Entity.entity(jsonBody, MediaType.APPLICATION_JSON));
        Assert.assertEquals(400, missingFieldResp.getStatus());

        // 7. Non-manager cannot use initiator_username for someone else (403)
        String spoofBody = Json.createObjectBuilder()
                .add("title", "Spoof Attempt")
                .add("initiator_username", "trig_mgr")
                .add("form_data", Json.createObjectBuilder().add("reason", "test").add("amount", 50))
                .build().toString();
        Response spoofResp = target().path("/route/trigger/api-trigger-flow").request()
                .header("Authorization", "Bearer " + empApiKey)
                .post(Entity.entity(spoofBody, MediaType.APPLICATION_JSON));
        Assert.assertEquals(403, spoofResp.getStatus());

        // 8. Admin triggers on behalf of trig_emp via API key -> resolves DIRECT_MANAGER to trig_mgr!
        String onBehalfBody = Json.createObjectBuilder()
                .add("title", "ERP Expense Request")
                .add("initiator_username", "trig_emp")
                .add("form_data", Json.createObjectBuilder().add("reason", "Conference").add("amount", 1200))
                .build().toString();
        JsonObject trigResp = target().path("/route/trigger/api-trigger-flow").request()
                .header("Authorization", "Bearer " + adminApiKey)
                .post(Entity.entity(onBehalfBody, MediaType.APPLICATION_JSON), JsonObject.class);
        Assert.assertEquals("ok", trigResp.getString("status"));
        Assert.assertEquals("trig_emp", trigResp.getString("initiator_username"));
        Assert.assertEquals("admin", trigResp.getString("triggered_by"));
        Assert.assertEquals("trig_mgr", trigResp.getJsonObject("route_step").getJsonObject("target").getString("name"));

        // 9. Multipart trigger with require_files=true
        JsonObject rm2 = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "API File Flow")
                        .param("steps", stepsJson)
                        .param("require_files", "true")
                        .param("api_enabled", "true")
                        .param("api_slug", "api-file-flow")), JsonObject.class);
        Assert.assertNotNull(rm2.getString("id"));

        // 0 files -> 400 RouteFilesRequired
        String fileFlowPayload = Json.createObjectBuilder()
                .add("title", "Doc With File")
                .add("description", "Attached evidence PDF")
                .add("initiator_username", "trig_emp")
                .build().toString();
        Response noFileResp = target().path("/route/trigger/api-file-flow").request()
                .header("Authorization", "Bearer " + adminApiKey)
                .post(Entity.entity(fileFlowPayload, MediaType.APPLICATION_JSON));
        Assert.assertEquals(400, noFileResp.getStatus());
        Assert.assertEquals("RouteFilesRequired", noFileResp.readEntity(JsonObject.class).getString("type"));

        // Multipart with 1 file -> 200 OK (file_count=1)
        try (FormDataMultiPart mp = new FormDataMultiPart()) {
            mp.field("payload", fileFlowPayload);
            mp.bodyPart(new StreamDataBodyPart("files",
                    new ByteArrayInputStream("Sample attachment content".getBytes(StandardCharsets.UTF_8)),
                    "evidence.txt", MediaType.TEXT_PLAIN_TYPE));
            JsonObject mpResp = target().path("/route/trigger/api-file-flow").request()
                    .header("Authorization", "Bearer " + adminApiKey)
                    .post(Entity.entity(mp, mp.getMediaType()), JsonObject.class);
            Assert.assertEquals("ok", mpResp.getString("status"));
            Assert.assertEquals(1, mpResp.getInt("file_count"));
            Assert.assertEquals("trig_emp", mpResp.getString("initiator_username"));
        }

        // 10. Export includes api_slug; import preview resets api_enabled=false & flags api_slug_conflict
        String exportedJson = target().path("/routemodel/" + rm1Id + "/export").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(String.class);
        Assert.assertTrue(exportedJson.contains("\"api-trigger-flow\""));

        JsonObject importPreview = target().path("/routemodel/import/preview").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form().param("json", exportedJson)), JsonObject.class);
        Assert.assertFalse(importPreview.getJsonObject("workflow").getBoolean("api_enabled"));
        Assert.assertTrue(importPreview.getBoolean("api_slug_conflict"));
        Assert.assertEquals("", importPreview.getJsonObject("workflow").getString("api_slug"));
    }
}
