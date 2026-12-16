package com.sismics.docs.rest;

import com.sismics.docs.core.util.ConfigUtil;
import com.sismics.util.filter.TokenBasedSecurityFilter;
import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.Form;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.junit.Assert;
import org.junit.Test;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Tests for server.properties maintenance mode and workflow maintenance endpoints.
 */
public class TestRouteMaintainResource extends BaseJerseyTest {

    @Test
    public void testServerPropertiesAndRouteMaintain() throws Exception {
        String adminToken = adminToken();
        clientUtil.createUser("maint_user");
        String userToken = clientUtil.login("maint_user");

        // 1. server.properties must exist automatically with maintenance.mode=false
        Path propsPath = ConfigUtil.getServerPropertiesPath();
        Assert.assertTrue("server.properties should be created on startup", Files.exists(propsPath));
        Assert.assertFalse("maintenance.mode must default to false", ConfigUtil.isMaintenanceModeEnabled());

        // Create a workflow with GRID + step form field, launch and cancel it
        String stepsJson = "[{\"type\":\"APPROVE\",\"name\":\"Review\",\"allow_reject\":true,"
                + "\"form_fields\":[{\"key\":\"note\",\"type\":\"TEXT\",\"label\":\"Note\",\"required\":false}],"
                + "\"transitions\":[{\"name\":\"APPROVED\",\"actions\":[]},{\"name\":\"REJECTED\",\"actions\":[]}],"
                + "\"target\":{\"type\":\"USER\",\"name\":\"admin\"}}]";
        String formFieldsJson = "[{\"key\":\"items\",\"type\":\"GRID\",\"label\":\"Items\",\"columns\":["
                + "{\"key\":\"sku\",\"type\":\"TEXT\",\"label\":\"SKU\",\"required\":true},"
                + "{\"key\":\"qty\",\"type\":\"NUMBER\",\"label\":\"Qty\",\"required\":true}]}]";
        JsonObject rm = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "Maint Test Flow")
                        .param("steps", stepsJson)
                        .param("form_fields", formFieldsJson)), JsonObject.class);

        JsonObject started = target().path("/route/quick_start").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("routeModelId", rm.getString("id"))
                        .param("title", "Original Title")
                        .param("description", "Original Desc")
                        .param("formData", "{\"items\":[{\"sku\":\"A1\",\"qty\":1}]}")), JsonObject.class);
        String docId = started.getString("document_id");
        JsonObject routesResp = target().path("/route").queryParam("documentId", docId).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        String routeId = routesResp.getJsonArray("routes").getJsonObject(0).getString("id");

        // Cancel the route so it is finished (CANCELLED)
        target().path("/route").queryParam("documentId", docId).queryParam("comment", "Wrong entry")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete();

        // 2. While maintenance.mode=false, even ADMIN gets 403
        Response disabledGet = target().path("/route/" + routeId + "/maintain").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get();
        Assert.assertEquals(403, disabledGet.getStatus());

        // 3. Enable maintenance.mode=true in server.properties
        try {
            Files.writeString(propsPath, "maintenance.mode=true\n", StandardCharsets.UTF_8);
            ConfigUtil.resetCache();

            // Non-admin still gets 403
            Response nonAdminGet = target().path("/route/" + routeId + "/maintain").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, userToken)
                    .get();
            Assert.assertEquals(403, nonAdminGet.getStatus());

            // Admin gets 200 snapshot
            JsonObject snap = target().path("/route/" + routeId + "/maintain").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .get(JsonObject.class);
            Assert.assertEquals("Original Title", snap.getString("title"));
            Assert.assertEquals("Wrong entry", snap.getString("cancel_reason"));
            String stepId = snap.getJsonArray("steps").getJsonObject(0).getString("id");
            int auditCountBefore = snap.getJsonArray("audit_logs").size();

            // Apply maintenance: change CANCELLED -> APPROVED, update title, GRID, step comment & form_data
            long customTs = 1765000000000L;
            String body = Json.createObjectBuilder()
                    .add("title", "Updated Title")
                    .add("description", "Updated Desc")
                    .add("form_data", Json.createObjectBuilder()
                            .add("items", Json.createArrayBuilder()
                                    .add(Json.createObjectBuilder().add("sku", "B2").add("qty", 99))))
                    .add("steps", Json.createArrayBuilder()
                            .add(Json.createObjectBuilder()
                                    .add("id", stepId)
                                    .add("transition", "APPROVED")
                                    .add("validator_username", "maint_user")
                                    .add("end_date", customTs)
                                    .add("comment", "Adjusted comment")
                                    .add("form_data", Json.createObjectBuilder().add("note", "Step note fixed"))))
                    .build().toString();

            Response postResp = target().path("/route/" + routeId + "/maintain").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .post(Entity.entity(body, MediaType.APPLICATION_JSON));
            Assert.assertEquals(200, postResp.getStatus());

            // Verify updated snapshot: cancel_reason auto-cleared, GRID updated, step updated, zero extra audit logs
            JsonObject after = target().path("/route/" + routeId + "/maintain").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .get(JsonObject.class);
            Assert.assertEquals("Updated Title", after.getString("title"));
            Assert.assertEquals("Updated Desc", after.getString("description"));
            Assert.assertEquals("", after.getString("cancel_reason"));
            JsonArray itemsAfter = after.getJsonObject("form_data").getJsonArray("items");
            Assert.assertEquals("B2", itemsAfter.getJsonObject(0).getString("sku"));
            Assert.assertEquals(99, itemsAfter.getJsonObject(0).getInt("qty"));

            JsonObject stepAfter = after.getJsonArray("steps").getJsonObject(0);
            Assert.assertEquals("APPROVED", stepAfter.getString("transition"));
            Assert.assertEquals("maint_user", stepAfter.getString("validator_username"));
            Assert.assertEquals("Adjusted comment", stepAfter.getString("comment"));
            Assert.assertEquals("Step note fixed", stepAfter.getJsonObject("form_data").getString("note"));
            Assert.assertEquals(auditCountBefore, after.getJsonArray("audit_logs").size());
        } finally {
            Files.writeString(propsPath, "# Server configuration\nmaintenance.mode=false\n", StandardCharsets.UTF_8);
            ConfigUtil.resetCache();
        }
    }
}
