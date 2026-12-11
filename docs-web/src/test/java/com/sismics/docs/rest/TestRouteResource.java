package com.sismics.docs.rest;

import com.sismics.util.filter.TokenBasedSecurityFilter;
import org.junit.Assert;
import org.junit.Test;

import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.Form;
import jakarta.ws.rs.core.Response;


/**
 * Test the route resource.
 * 
 * @author bgamard
 */
public class TestRouteResource extends BaseJerseyTest {
    /**
     * Test the route resource.
     */
    @Test
    public void testRouteResource() throws Exception {
        // Login route1
        clientUtil.createUser("route1");
        String route1Token = clientUtil.login("route1");

        // Login admin
        String adminToken = adminToken();

        // Verify workflow_email_enabled defaults to false, then enable it for SMTP delivery test
        JsonObject smtpBefore = target().path("/app/config_smtp").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        Assert.assertFalse(smtpBefore.getBoolean("workflow_email_enabled"));

        // Change SMTP configuration to target Wiser and enable workflow emails
        target().path("/app/config_smtp").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("hostname", "localhost")
                        .param("port", "2500")
                        .param("from", "contact@sismicsdocs.com")
                        .param("workflow_email_enabled", "true")
                ), JsonObject.class);

        // Add an ACL READ for route1 with admin on the default workflow
        target().path("/acl").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("source", "default-document-review")
                        .param("perm", "READ")
                        .param("target", "route1")
                        .param("type", "USER")), JsonObject.class);

        // Get all route models
        JsonObject json = target().path("/routemodel")
                .queryParam("sort_column", "2")
                .queryParam("asc", "false")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        JsonArray routeModels = json.getJsonArray("routemodels");
        Assert.assertEquals(1, routeModels.size());

        // Create a document
        json = target().path("/document").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .put(Entity.form(new Form()
                        .param("title", "My super title document 1")
                        .param("language", "eng")), JsonObject.class);
        String document1Id = json.getString("id");

        // Start the default route on document 1
        json = target().path("/route/start").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .post(Entity.form(new Form()
                        .param("documentId", document1Id)
                        .param("routeModelId", routeModels.getJsonObject(0).getString("id"))), JsonObject.class);
        JsonObject step = json.getJsonObject("route_step");
        Assert.assertEquals("Check the document's metadata", step.getString("name"));
        Assert.assertTrue(popEmail().contains("workflow step"));

        // List all documents with route1
        json = target().path("/document/list")
                .queryParam("sort_column", 3)
                .queryParam("asc", true)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        JsonArray documents = json.getJsonArray("documents");
        Assert.assertEquals(1, documents.size());
        Assert.assertFalse(documents.getJsonObject(0).getBoolean("active_route"));

        // List all documents with admin
        json = target().path("/document/list")
                .queryParam("sort_column", 3)
                .queryParam("asc", true)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        documents = json.getJsonArray("documents");
        Assert.assertEquals(1, documents.size());
        Assert.assertTrue(documents.getJsonObject(0).getBoolean("active_route"));
        Assert.assertEquals("Check the document's metadata", documents.getJsonObject(0).getString("current_step_name"));

        // Get the route on document 1
        json = target().path("/route")
                .queryParam("documentId", document1Id)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        JsonArray routes = json.getJsonArray("routes");
        Assert.assertEquals(1, routes.size());
        JsonObject route = routes.getJsonObject(0);
        Assert.assertEquals("Document review", route.getString("name"));
        Assert.assertNotNull(route.getJsonNumber("create_date"));
        JsonArray steps = route.getJsonArray("steps");
        Assert.assertEquals(3, steps.size());
        step = steps.getJsonObject(0);
        Assert.assertEquals("Check the document's metadata", step.getString("name"));
        Assert.assertEquals("VALIDATE", step.getString("type"));
        Assert.assertTrue(step.isNull("comment"));
        Assert.assertTrue(step.isNull("end_date"));
        Assert.assertTrue(step.isNull("validator_username"));
        Assert.assertTrue(step.isNull("transition"));
        JsonObject target = step.getJsonObject("target");
        Assert.assertEquals("administrators", target.getString("id"));
        Assert.assertEquals("administrators", target.getString("name"));
        Assert.assertEquals("GROUP", target.getString("type"));

        // Get document 1 as route1
        json = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        JsonObject routeStep = json.getJsonObject("route_step");
        Assert.assertNotNull(routeStep);
        Assert.assertFalse(routeStep.getBoolean("transitionable"));
        Assert.assertEquals("Check the document's metadata", routeStep.getString("name"));

        // Get document 1 as admin
        json = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        routeStep = json.getJsonObject("route_step");
        Assert.assertNotNull(routeStep);
        Assert.assertTrue(routeStep.getBoolean("transitionable"));
        Assert.assertEquals("Check the document's metadata", routeStep.getString("name"));

        // Validate the current step with admin
        json = target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("documentId", document1Id)
                        .param("transition", "VALIDATED")), JsonObject.class);
        step = json.getJsonObject("route_step");
        Assert.assertEquals("Add relevant files to the document", step.getString("name"));
        Assert.assertTrue(json.getBoolean("readable"));
        Assert.assertTrue(popEmail().contains("workflow step"));

        // Get the route on document 1
        json = target().path("/route")
                .queryParam("documentId", document1Id)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        routes = json.getJsonArray("routes");
        Assert.assertEquals(1, routes.size());
        route = routes.getJsonObject(0);
        Assert.assertNotNull(route.getJsonNumber("create_date"));
        steps = route.getJsonArray("steps");
        Assert.assertEquals(3, steps.size());
        step = steps.getJsonObject(0);
        Assert.assertEquals("VALIDATE", step.getString("type"));
        Assert.assertTrue(step.isNull("comment"));
        Assert.assertFalse(step.isNull("end_date"));
        Assert.assertEquals("admin", step.getString("validator_username"));
        Assert.assertEquals("VALIDATED", step.getString("transition"));

        // Get document 1 as admin
        json = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        routeStep = json.getJsonObject("route_step");
        Assert.assertNotNull(routeStep);
        Assert.assertEquals("Add relevant files to the document", routeStep.getString("name"));

        // Validate the current step with admin
        json = target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("documentId", document1Id)
                        .param("transition", "VALIDATED")
                        .param("comment", "OK")), JsonObject.class);
        step = json.getJsonObject("route_step");
        Assert.assertEquals("Approve the document", step.getString("name"));
        Assert.assertTrue(json.getBoolean("readable"));
        Assert.assertTrue(popEmail().contains("workflow step"));

        // Get the route on document 1
        json = target().path("/route")
                .queryParam("documentId", document1Id)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        routes = json.getJsonArray("routes");
        Assert.assertEquals(1, routes.size());
        route = routes.getJsonObject(0);
        Assert.assertNotNull(route.getJsonNumber("create_date"));
        steps = route.getJsonArray("steps");
        Assert.assertEquals(3, steps.size());
        step = steps.getJsonObject(1);
        Assert.assertEquals("VALIDATE", step.getString("type"));
        Assert.assertEquals("OK", step.getString("comment"));
        Assert.assertFalse(step.isNull("end_date"));
        Assert.assertEquals("admin", step.getString("validator_username"));
        Assert.assertEquals("VALIDATED", step.getString("transition"));

        // Get document 1 as admin
        json = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        routeStep = json.getJsonObject("route_step");
        Assert.assertNotNull(routeStep);
        Assert.assertEquals("Approve the document", routeStep.getString("name"));

        // Validate the current step with admin
        json = target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("documentId", document1Id)
                        .param("transition", "APPROVED")), JsonObject.class);
        Assert.assertFalse(json.containsKey("route_step"));
        Assert.assertTrue(json.getBoolean("readable")); // Admin can read everything
        Assert.assertNull(popEmail()); // Last step does not send any email

        // Get the route on document 1
        json = target().path("/route")
                .queryParam("documentId", document1Id)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        routes = json.getJsonArray("routes");
        Assert.assertEquals(1, routes.size());
        route = routes.getJsonObject(0);
        Assert.assertNotNull(route.getJsonNumber("create_date"));
        steps = route.getJsonArray("steps");
        Assert.assertEquals(3, steps.size());
        step = steps.getJsonObject(2);
        Assert.assertEquals("APPROVE", step.getString("type"));
        Assert.assertTrue(step.isNull("comment"));
        Assert.assertFalse(step.isNull("end_date"));
        Assert.assertEquals("admin", step.getString("validator_username"));
        Assert.assertEquals("APPROVED", step.getString("transition"));

        // Get document 1 as admin
        target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);

        // Get document 1 as route1
        json = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        Assert.assertFalse(json.containsKey("route_step"));

        // List all documents with route1
        json = target().path("/document/list")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        documents = json.getJsonArray("documents");
        Assert.assertEquals(1, documents.size());
        Assert.assertFalse(documents.getJsonObject(0).getBoolean("active_route"));

        // List all documents with admin
        json = target().path("/document/list")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        documents = json.getJsonArray("documents");
        Assert.assertEquals(1, documents.size()); // Admin can read all documents

        // Start the default route on document 1
        target().path("/route/start").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .post(Entity.form(new Form()
                        .param("documentId", document1Id)
                        .param("routeModelId", routeModels.getJsonObject(0).getString("id"))), JsonObject.class);
        Assert.assertTrue(popEmail().contains("workflow step"));

        // Get document 1 as route1
        json = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        Assert.assertTrue(json.containsKey("route_step"));

        // Get document 1 as admin
        Response response = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get();
        Assert.assertEquals(Response.Status.OK, Response.Status.fromStatusCode(response.getStatus()));

        // List all documents with route1
        json = target().path("/document/list")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        documents = json.getJsonArray("documents");
        Assert.assertEquals(1, documents.size());
        Assert.assertFalse(documents.getJsonObject(0).getBoolean("active_route"));

        // List all documents with admin
        json = target().path("/document/list")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        documents = json.getJsonArray("documents");
        Assert.assertEquals(1, documents.size());
        Assert.assertTrue(documents.getJsonObject(0).getBoolean("active_route"));

        // Search documents with admin
        json = target().path("/document/list")
                .queryParam("search", "workflow:me")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        documents = json.getJsonArray("documents");
        Assert.assertEquals(1, documents.size());

        // Cancel the route on document 1 (with optional reason -> frozen in immutable history)
        target().path("/route")
                .queryParam("documentId", document1Id)
                .queryParam("comment", "Need revision before approval")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .delete(JsonObject.class);

        // Verify cancelled route remains permanently in immutable history (2 rounds total: #1 COMPLETED, #2 CANCELLED)
        json = target().path("/route")
                .queryParam("documentId", document1Id)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        routes = json.getJsonArray("routes");
        Assert.assertEquals(2, routes.size());
        Assert.assertEquals("CANCELLED", routes.getJsonObject(0).getString("status"));
        Assert.assertEquals("Need revision before approval",
                routes.getJsonObject(0).getJsonArray("steps").getJsonObject(0).getString("comment"));

        // Get document 1 as route1
        json = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        Assert.assertFalse(json.containsKey("route_step"));

        // Get document 1 as admin
        target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class); // Admin can see all documents

        // List all documents with route1
        json = target().path("/document/list")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, route1Token)
                .get(JsonObject.class);
        documents = json.getJsonArray("documents");
        Assert.assertEquals(1, documents.size());
        Assert.assertFalse(documents.getJsonObject(0).getBoolean("active_route"));

        // List all documents with admin
        json = target().path("/document/list")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        documents = json.getJsonArray("documents");
        Assert.assertEquals(1, documents.size());
    }

    /**
     * Test tag actions on workflow step.
     */
    @Test
    public void testTagActions() {
        // Login admin
        String adminToken = adminToken();

        // Create an Approved tag
        JsonObject json = target().path("/tag").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "Approved")
                        .param("color", "#ff0000")), JsonObject.class);
        String tagApprovedId = json.getString("id");

        // Create a Pending tag
        json = target().path("/tag").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "Pending")
                        .param("color", "#ff0000")), JsonObject.class);
        String tagPendingId = json.getString("id");

        // Create a new route model with actions
        json = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("name", "Workflow action 1")
                        .param("steps", "[{\"type\":\"APPROVE\",\"transitions\":[{\"name\":\"APPROVED\",\"actions\":[{\"type\":\"ADD_TAG\",\"tag\":\"" + tagApprovedId + "\"}]},{\"name\":\"REJECTED\",\"actions\":[]}],\"target\":{\"name\":\"administrators\",\"type\":\"GROUP\"},\"name\":\"Check the document's metadata\"},{\"type\":\"VALIDATE\",\"transitions\":[{\"name\":\"VALIDATED\",\"actions\":[{\"type\":\"REMOVE_TAG\",\"tag\":\"" + tagPendingId + "\"}]}],\"target\":{\"name\":\"administrators\",\"type\":\"GROUP\"},\"name\":\"Check the document's metadata\"}]")), JsonObject.class);
        String routeModelId = json.getString("id");

        // Create a document
        json = target().path("/document").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("title", "My super title document 1")
                        .param("description", "My super description for document 1")
                        .param("tags", tagPendingId)
                        .param("language", "eng")), JsonObject.class);
        String document1Id = json.getString("id");

        // Start the route on document 1
        json = target().path("/route/start").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("documentId", document1Id)
                        .param("routeModelId", routeModelId)), JsonObject.class);
        JsonObject step = json.getJsonObject("route_step");
        Assert.assertEquals("Check the document's metadata", step.getString("name"));

        // Check tags on document 1
        json = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        JsonArray tags = json.getJsonArray("tags");
        Assert.assertEquals(1, tags.size());
        Assert.assertEquals(tagPendingId, tags.getJsonObject(0).getString("id"));

        // Validate the current step with admin
        target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("documentId", document1Id)
                        .param("transition", "APPROVED")), JsonObject.class);

        // Check tags on document 1
        json = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        tags = json.getJsonArray("tags");
        Assert.assertEquals(2, tags.size());
        Assert.assertEquals(tagApprovedId, tags.getJsonObject(0).getString("id"));
        Assert.assertEquals(tagPendingId, tags.getJsonObject(1).getString("id"));

        // Validate the current step with admin
        target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("documentId", document1Id)
                        .param("transition", "VALIDATED")), JsonObject.class);

        // Check tags on document 1
        json = target().path("/document/" + document1Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        tags = json.getJsonArray("tags");
        Assert.assertEquals(1, tags.size());
        Assert.assertEquals(tagApprovedId, tags.getJsonObject(0).getString("id"));

        // Create a document
        json = target().path("/document").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("title", "My super title document 2")
                        .param("tags", tagPendingId)
                        .param("language", "eng")), JsonObject.class);
        String document2Id = json.getString("id");

        // Start the route on document 2
        json = target().path("/route/start").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("documentId", document2Id)
                        .param("routeModelId", routeModelId)), JsonObject.class);
        step = json.getJsonObject("route_step");
        Assert.assertEquals("Check the document's metadata", step.getString("name"));

        // Reject step 1 -> immediately terminates & freezes this round (step 2 becomes CANCELLED, no further transition)
        JsonObject rejectRes = target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("documentId", document2Id)
                        .param("transition", "REJECTED")
                        .param("comment", "Missing appendix")), JsonObject.class);
        Assert.assertFalse("Rejected round must immediately terminate without next route_step", rejectRes.containsKey("route_step"));

        // Check tags on document 2 (tagPendingId remains because step 2 was never executed)
        json = target().path("/document/" + document2Id).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        tags = json.getJsonArray("tags");
        Assert.assertEquals(1, tags.size());
        Assert.assertEquals(tagPendingId, tags.getJsonObject(0).getString("id"));
        Assert.assertFalse(json.containsKey("route_step"));

        // Verify route history shows REJECTED round with step 2 marked CANCELLED
        JsonObject doc2Routes = target().path("/route")
                .queryParam("documentId", document2Id)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        Assert.assertEquals("REJECTED", doc2Routes.getJsonArray("routes").getJsonObject(0).getString("status"));
        Assert.assertEquals("CANCELLED", doc2Routes.getJsonArray("routes").getJsonObject(0)
                .getJsonArray("steps").getJsonObject(1).getString("transition"));

        // Delete the documents
        target().path("/document/" + document1Id)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete(JsonObject.class);
        target().path("/document/" + document2Id)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete(JsonObject.class);

        // Delete the route model
        target().path("/routemodel/" + routeModelId)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete(JsonObject.class);
    }

    /**
     * Test Workflow Center APIs (summary, list with date filters, admin all scope),
     * RouteModel version snapshotting, workflow email toggle OFF, and PDF export.
     */
    @Test
    public void testWorkflowCenterVersioningAndPdfExport() throws Exception {
        clientUtil.createUser("wf_author");
        String authorToken = clientUtil.login("wf_author");
        clientUtil.createUser("wf_reviewer");
        String reviewerToken = clientUtil.login("wf_reviewer");
        clientUtil.createUser("wf_outsider");
        String outsiderToken = clientUtil.login("wf_outsider");
        String adminToken = adminToken();

        // Ensure workflow email notifications are disabled (default OFF)
        target().path("/app/config_smtp").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("hostname", "localhost")
                        .param("port", "2500")
                        .param("from", "contact@sismicsdocs.com")
                        .param("workflow_email_enabled", "false")
                ), JsonObject.class);

        // Create a 2-step workflow model (v1)
        String stepsV1 = "[{\"type\":\"VALIDATE\",\"transitions\":[{\"name\":\"VALIDATED\",\"actions\":[]}],\"target\":{\"name\":\"wf_reviewer\",\"type\":\"USER\"},\"name\":\"Initial Check\"},"
                + "{\"type\":\"APPROVE\",\"transitions\":[{\"name\":\"APPROVED\",\"actions\":[]},{\"name\":\"REJECTED\",\"actions\":[]}],\"target\":{\"name\":\"administrators\",\"type\":\"GROUP\"},\"name\":\"Final Approval\"}]";
        JsonObject rmRes = target().path("/routemodel").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form().param("name", "SOP Audit Flow").param("steps", stepsV1)), JsonObject.class);
        String rmId = rmRes.getString("id");

        // Grant wf_author READ ACL on the route model
        target().path("/acl").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .put(Entity.form(new Form()
                        .param("source", rmId)
                        .param("perm", "READ")
                        .param("target", "wf_author")
                        .param("type", "USER")), JsonObject.class);

        // Create document by wf_author
        String docId = target().path("/document").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, authorToken)
                .put(Entity.form(new Form().param("title", "SOP-2026 Quality Manual").param("language", "eng")), JsonObject.class)
                .getString("id");

        // Start Round #1 (v1) -> workflow email is OFF so popEmail() MUST be null
        target().path("/route/start").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, authorToken)
                .post(Entity.form(new Form().param("documentId", docId).param("routeModelId", rmId)), JsonObject.class);
        Assert.assertNull("No workflow email should be sent when workflow_email_enabled is false", popEmail());

        // Admin updates route model to v2 while Round #1 is running -> Round #1 MUST stay v1!
        JsonObject updRm = target().path("/routemodel/" + rmId).request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form().param("name", "SOP Audit Flow").param("steps", stepsV1)), JsonObject.class);
        Assert.assertEquals(2, updRm.getInt("version"));

        // Reviewer sees pending_count == 1 in /route/summary and 1 item in /route/list?scope=pending
        JsonObject summary = target().path("/route/summary").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, reviewerToken)
                .get(JsonObject.class);
        Assert.assertEquals(1, summary.getInt("pending_count"));

        String todayStr = java.time.LocalDate.now().toString();
        JsonObject pendingList = target().path("/route/list")
                .queryParam("scope", "pending")
                .queryParam("dateFrom", todayStr)
                .queryParam("q", "Quality")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, reviewerToken)
                .get(JsonObject.class);
        Assert.assertEquals(1, pendingList.getInt("total"));
        Assert.assertEquals(1, pendingList.getJsonArray("items").getJsonObject(0).getInt("route_version"));

        // Non-admin calling scope=all must receive 403
        Response nonAdminAll = target().path("/route/list")
                .queryParam("scope", "all")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, authorToken)
                .get();
        Assert.assertEquals(Response.Status.FORBIDDEN.getStatusCode(), nonAdminAll.getStatus());

        // Invalid date range (dateFrom > dateTo) must receive 400
        Response badRange = target().path("/route/list")
                .queryParam("scope", "initiated")
                .queryParam("dateFrom", "2026-12-31")
                .queryParam("dateTo", "2026-01-01")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, authorToken)
                .get();
        Assert.assertEquals(Response.Status.BAD_REQUEST.getStatusCode(), badRange.getStatus());

        // Reviewer validates step 1 with comment -> summary drops to 0, reviewed list has 1 item
        target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, reviewerToken)
                .post(Entity.form(new Form()
                        .param("documentId", docId)
                        .param("transition", "VALIDATED")
                        .param("comment", "Checked and looks good")), JsonObject.class);

        JsonObject summaryAfter = target().path("/route/summary").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, reviewerToken)
                .get(JsonObject.class);
        Assert.assertEquals(0, summaryAfter.getInt("pending_count"));

        JsonObject reviewedList = target().path("/route/list")
                .queryParam("scope", "reviewed")
                .queryParam("dateFrom", todayStr)
                .queryParam("dateTo", todayStr)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, reviewerToken)
                .get(JsonObject.class);
        Assert.assertEquals(1, reviewedList.getInt("total"));
        String round1Id = reviewedList.getJsonArray("items").getJsonObject(0).getString("route_id");

        // Admin completes step 2 with comment; wf_reviewer (no permanent doc READ ACL) can STILL inspect full round detail & see admin's comment
        target().path("/route/validate").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .post(Entity.form(new Form()
                        .param("documentId", docId)
                        .param("transition", "APPROVED")
                        .param("comment", "Final approval OK")), JsonObject.class);

        JsonObject reviewerDetail = target().path("/route/" + round1Id + "/detail").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, reviewerToken)
                .get(JsonObject.class);
        Assert.assertEquals("COMPLETED", reviewerDetail.getString("status"));
        Assert.assertFalse("wf_reviewer has no permanent document READ ACL after routing ended",
                reviewerDetail.getBoolean("document_readable"));
        Assert.assertEquals(2, reviewerDetail.getJsonArray("steps").size());
        Assert.assertEquals("Checked and looks good", reviewerDetail.getJsonArray("steps").getJsonObject(0).getString("comment"));
        Assert.assertEquals("Final approval OK", reviewerDetail.getJsonArray("steps").getJsonObject(1).getString("comment"));

        // Participant wf_reviewer can export PDF for the specific round they participated in
        Response reviewerRoundPdf = target().path("/route/export")
                .queryParam("routeId", round1Id)
                .queryParam("lang", "zh_TW")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, reviewerToken)
                .get();
        Assert.assertEquals(Response.Status.OK.getStatusCode(), reviewerRoundPdf.getStatus());

        // Outsider who never participated in this round MUST receive 403 on detail and single-round export
        Response outsiderDetail = target().path("/route/" + round1Id + "/detail").request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, outsiderToken)
                .get();
        Assert.assertEquals(Response.Status.FORBIDDEN.getStatusCode(), outsiderDetail.getStatus());

        Response outsiderRoundPdf = target().path("/route/export")
                .queryParam("routeId", round1Id)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, outsiderToken)
                .get();
        Assert.assertEquals(Response.Status.FORBIDDEN.getStatusCode(), outsiderRoundPdf.getStatus());

        // Author sees initiated list (1 item) & Admin sees all list (>= 1 item)
        JsonObject initiatedList = target().path("/route/list")
                .queryParam("scope", "initiated")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, authorToken)
                .get(JsonObject.class);
        Assert.assertEquals(1, initiatedList.getInt("total"));

        JsonObject adminAllList = target().path("/route/list")
                .queryParam("scope", "all")
                .queryParam("q", "SOP Audit")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .get(JsonObject.class);
        Assert.assertTrue(adminAllList.getInt("total") >= 1);

        // Export workflow PDF as author -> valid PDF starting with %PDF-
        Response pdfResp = target().path("/route/export")
                .queryParam("documentId", docId)
                .queryParam("lang", "zh_TW")
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, authorToken)
                .get();
        Assert.assertEquals(Response.Status.OK.getStatusCode(), pdfResp.getStatus());
        byte[] pdfBytes = pdfResp.readEntity(byte[].class);
        Assert.assertTrue("Exported PDF must be non-empty", pdfBytes.length > 500);
        Assert.assertEquals("%PDF-", new String(pdfBytes, 0, 5, java.nio.charset.StandardCharsets.US_ASCII));

        // Outsider without READ permission cannot export PDF (404)
        Response outsiderPdf = target().path("/route/export")
                .queryParam("documentId", docId)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, outsiderToken)
                .get();
        Assert.assertEquals(Response.Status.NOT_FOUND.getStatusCode(), outsiderPdf.getStatus());

        // Clean up test document & route model so sibling tests start with a clean admin document list
        target().path("/document/" + docId)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete(JsonObject.class);
        target().path("/routemodel/" + rmId)
                .request()
                .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                .delete(JsonObject.class);
    }
}
