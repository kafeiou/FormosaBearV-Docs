package com.sismics.docs.rest;

import com.sismics.util.filter.TokenBasedSecurityFilter;
import org.junit.Assert;
import org.junit.Test;

import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.Form;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.Response.Status;


/**
 * Test the route model resource.
 *
 * @author bgamard
 */
public class TestRouteModelResource extends BaseJerseyTest {
    /**
     * Test the route model resource.
     */
    @Test
    public void testRouteModelResource() {
        // Login admin
        String adminToken = adminToken();

        // Login routeModel1
        clientUtil.createUser("routeModel1");
        String routeModel1Token = clientUtil.login("routeModel1");

        // Create a tag
        JsonObject json = target().path("/tag").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "TagRoute")
                        .param("color", "#ff0000")), JsonObject.class);
        String tagRouteId = json.getString("id");

        // Get all route models with admin (default-document-review + default-leave-request)
        json = target().path("/routemodel")
                .queryParam("sort_column", "2")
                .queryParam("asc", "false")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        JsonArray routeModels = json.getJsonArray("routemodels");
        Assert.assertEquals(3, routeModels.size());

        // Create a route model without actions (with lightweight category)
        json = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "Workflow validation 1")
                        .param("category", "  Finance  ")
                        .param("steps", "[{\"type\":\"VALIDATE\",\"transitions\":[{\"name\":\"VALIDATED\",\"actions\":[]}],\"target\":{\"name\":\"administrators\",\"type\":\"GROUP\"},\"name\":\"Check the document's metadata\"}]")), JsonObject.class);
        String routeModelId = json.getString("id");

        // Get all route models with admin
        json = target().path("/routemodel")
                .queryParam("sort_column", "2")
                .queryParam("asc", "false")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        routeModels = json.getJsonArray("routemodels");
        Assert.assertEquals(4, routeModels.size());
        Assert.assertEquals(routeModelId, routeModels.getJsonObject(0).getString("id"));
        Assert.assertEquals("Workflow validation 1", routeModels.getJsonObject(0).getString("name"));
        Assert.assertEquals("Finance", routeModels.getJsonObject(0).getString("category"));

        // Get all route models with routeModel1 (sees default-leave-request, default-document-review, and default-internal-memo via common group READ ACL)
        json = target().path("/routemodel")
                .queryParam("sort_column", "2")
                .queryParam("asc", "false")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, routeModel1Token)
                .get(JsonObject.class);
        routeModels = json.getJsonArray("routemodels");
        Assert.assertEquals(3, routeModels.size());
        boolean sawLeave = false, sawDocReview = false, sawInternalMemo = false;
        for (int i = 0; i < routeModels.size(); i++) {
            JsonObject rmObj = routeModels.getJsonObject(i);
            if ("default-leave-request".equals(rmObj.getString("id"))) {
                sawLeave = true;
                Assert.assertEquals("HR", rmObj.getString("category"));
            }
            if ("default-document-review".equals(rmObj.getString("id"))) {
                sawDocReview = true;
                Assert.assertEquals("DCC", rmObj.getString("category"));
                Assert.assertTrue(rmObj.getBoolean("require_files"));
            }
            if ("default-internal-memo".equals(rmObj.getString("id"))) {
                sawInternalMemo = true;
                Assert.assertEquals("General", rmObj.getString("category"));
            }
        }
        Assert.assertTrue(sawLeave && sawDocReview && sawInternalMemo);

        // Add an ACL READ for routeModel1 with admin
        target().path("/acl").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("source", routeModelId)
                        .param("perm", "READ")
                        .param("target", "routeModel1")
                        .param("type", "USER")), JsonObject.class);

        // Get all route models with routeModel1 (default-leave-request + routeModelId)
        json = target().path("/routemodel")
                .queryParam("sort_column", "2")
                .queryParam("asc", "false")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, routeModel1Token)
                .get(JsonObject.class);
        routeModels = json.getJsonArray("routemodels");
        Assert.assertEquals(4, routeModels.size());

        // Get the route model
        json = target().path("/routemodel/" + routeModelId)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        Assert.assertEquals(routeModelId, json.getString("id"));
        Assert.assertEquals("Workflow validation 1", json.getString("name"));
        Assert.assertEquals("[{\"type\":\"VALIDATE\",\"transitions\":[{\"name\":\"VALIDATED\",\"actions\":[]}],\"target\":{\"name\":\"administrators\",\"type\":\"GROUP\"},\"name\":\"Check the document's metadata\"}]", json.getString("steps"));
        JsonArray acls = json.getJsonArray("acls");
        Assert.assertEquals(3, acls.size());// 2 for admin, 1 for routeModel1

        // Update the route model with actions and updated category
        target().path("/routemodel/" + routeModelId).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("name", "Workflow validation 2")
                        .param("category", "IT")
                        .param("steps", "[{\"type\":\"APPROVE\",\"transitions\":[{\"name\":\"APPROVED\",\"actions\":[{\"type\":\"ADD_TAG\",\"tag\":\"" + tagRouteId + "\"}]},{\"name\":\"REJECTED\",\"actions\":[]}],\"target\":{\"name\":\"administrators\",\"type\":\"GROUP\"},\"name\":\"Check the document's metadata\"}]")), JsonObject.class);

        // Get the route model
        json = target().path("/routemodel/" + routeModelId)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        Assert.assertEquals(routeModelId, json.getString("id"));
        Assert.assertEquals("Workflow validation 2", json.getString("name"));
        Assert.assertEquals("IT", json.getString("category"));
        Assert.assertEquals("[{\"type\":\"APPROVE\",\"transitions\":[{\"name\":\"APPROVED\",\"actions\":[{\"type\":\"ADD_TAG\",\"tag\":\"" + tagRouteId + "\"}]},{\"name\":\"REJECTED\",\"actions\":[]}],\"target\":{\"name\":\"administrators\",\"type\":\"GROUP\"},\"name\":\"Check the document's metadata\"}]", json.getString("steps"));

        // Delete the route model
        target().path("/routemodel/" + routeModelId)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete(JsonObject.class);

        // Get all route models
        json = target().path("/routemodel")
                .queryParam("sort_column", "2")
                .queryParam("asc", "false")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        routeModels = json.getJsonArray("routemodels");
        Assert.assertEquals(3, routeModels.size());

        // Deletes routeModel1 user
        target().path("/user/routeModel1").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete();
    }

    /**
     * Test workflow model JSON export, import preview (missing targets & name conflict), and list ACLs.
     */
    @Test
    public void testWorkflowJsonExportImportAndListAcls() {
        String adminToken = adminToken();
        clientUtil.createUser("wf_imp_normal");
        String userToken = clientUtil.login("wf_imp_normal");

        // 1. GET /routemodel returns acls array for admin
        JsonObject listJson = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        JsonArray models = listJson.getJsonArray("routemodels");
        Assert.assertTrue(models.size() > 0);
        String firstId = models.getJsonObject(0).getString("id");
        Assert.assertTrue("Admin list must expose acls array", models.getJsonObject(0).containsKey("acls"));

        // Non-admin list must NOT expose acls array
        JsonObject userListJson = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, userToken)
                .get(JsonObject.class);
        if (!userListJson.getJsonArray("routemodels").isEmpty()) {
            Assert.assertFalse(userListJson.getJsonArray("routemodels").getJsonObject(0).containsKey("acls"));
        }

        // 2. Non-admin cannot export or preview import -> 403
        Response forbidExp = target().path("/routemodel/" + firstId + "/export").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, userToken)
                .get();
        Assert.assertEquals(Status.FORBIDDEN, Status.fromStatusCode(forbidExp.getStatus()));

        Response forbidImp = target().path("/routemodel/import/preview").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, userToken)
                .post(Entity.form(new Form().param("json", "{}")));
        Assert.assertEquals(Status.FORBIDDEN, Status.fromStatusCode(forbidImp.getStatus()));

        // 3. Export JSON as admin
        Response expResp = target().path("/routemodel/" + firstId + "/export").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get();
        Assert.assertEquals(Status.OK, Status.fromStatusCode(expResp.getStatus()));
        Assert.assertTrue(expResp.getHeaderString("Content-Disposition").contains("attachment"));
        String exportedJson = expResp.readEntity(String.class);
        Assert.assertTrue(exportedJson.contains("\"schema_version\": 1"));
        Assert.assertFalse("Exported JSON must not include ACLs", exportedJson.contains("\"acls\""));

        // 4. Preview import of the exported JSON -> name_conflict=true, 0 missing_targets
        JsonObject previewOk = target().path("/routemodel/import/preview").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form().param("json", exportedJson)), JsonObject.class);
        Assert.assertTrue(previewOk.getBoolean("name_conflict"));
        Assert.assertTrue(previewOk.getString("suggested_name").endsWith("(Imported)"));
        Assert.assertEquals(0, previewOk.getJsonArray("missing_targets").size());

        // 5. Preview import with missing static user & group -> reports both without failing
        String missingJson = "{\"schema_version\":1,\"workflow\":{\"name\":\"Cross-Env Flow\",\"category\":\"Ops\",\"require_files\":false,"
                + "\"form_fields\":[],\"steps\":["
                + "{\"type\":\"VALIDATE\",\"name\":\"Step Missing User\",\"target\":{\"type\":\"USER\",\"name\":\"ghost_user_xyz\"},\"transitions\":[{\"name\":\"VALIDATED\",\"actions\":[]}]},"
                + "{\"type\":\"APPROVE\",\"name\":\"Step Missing Group\",\"target\":{\"type\":\"GROUP\",\"name\":\"ghost_group_xyz\"},\"transitions\":[{\"name\":\"APPROVED\",\"actions\":[]},{\"name\":\"REJECTED\",\"actions\":[]}]}"
                + "]}}";
        JsonObject previewMissing = target().path("/routemodel/import/preview").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form().param("json", missingJson)), JsonObject.class);
        Assert.assertFalse(previewMissing.getBoolean("name_conflict"));
        JsonArray missing = previewMissing.getJsonArray("missing_targets");
        Assert.assertEquals(2, missing.size());
        Assert.assertEquals("USER", missing.getJsonObject(0).getString("type"));
        Assert.assertEquals("ghost_user_xyz", missing.getJsonObject(0).getString("name"));
        Assert.assertEquals("GROUP", missing.getJsonObject(1).getString("type"));
        Assert.assertEquals("ghost_group_xyz", missing.getJsonObject(1).getString("name"));

        // 6. Invalid JSON & unsupported schema_version -> 400
        Response badJson = target().path("/routemodel/import/preview").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form().param("json", "{not-json")));
        Assert.assertEquals(Status.BAD_REQUEST, Status.fromStatusCode(badJson.getStatus()));

        Response badVer = target().path("/routemodel/import/preview").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form().param("json", "{\"schema_version\":99,\"workflow\":{\"name\":\"X\",\"steps\":[]}}")));
        Assert.assertEquals(Status.BAD_REQUEST, Status.fromStatusCode(badVer.getStatus()));

        // Cleanup
        target().path("/user/wf_imp_normal").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete();
    }
}
