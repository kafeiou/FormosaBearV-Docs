package com.sismics.docs.rest;

import com.sismics.docs.core.util.plugin.openproject.OpenProjectPluginHandler;
import com.sismics.util.filter.TokenBasedSecurityFilter;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.json.JsonReader;
import jakarta.ws.rs.client.Entity;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.junit.Assert;
import org.junit.Test;

import java.io.IOException;
import java.io.OutputStream;
import java.io.StringReader;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * End-to-end integration test for the official {@code openproject-scheduler} plugin,
 * using an embedded mock OpenProject Enterprise API v3 HTTP server.
 */
public class TestOpenProjectPlugin extends BaseJerseyTest {

    @Test
    public void testOpenProjectSchedulerFullLifecycle() throws Exception {
        Map<String, List<JsonObject>> createdWorkPackagesByProject = new java.util.concurrent.ConcurrentHashMap<>();
        List<JsonObject> createdWorkPackages = new CopyOnWriteArrayList<>();
        List<JsonObject> createdGrids = new CopyOnWriteArrayList<>();
        List<JsonObject> createdQueries = new CopyOnWriteArrayList<>();
        List<JsonObject> createdViews = new CopyOnWriteArrayList<>();
        List<JsonObject> patchedProjects = new CopyOnWriteArrayList<>();
        List<JsonObject> copiedProjects = new CopyOnWriteArrayList<>();
        AtomicInteger viewIdSeq = new AtomicInteger(700);
        AtomicInteger queryIdSeq = new AtomicInteger(100);
        AtomicInteger gridIdSeq = new AtomicInteger(500);
        AtomicInteger wpIdSeq = new AtomicInteger(1000);

        HttpServer mockOp = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        int port = mockOp.getAddress().getPort();
        String mockBaseUrl = "http://127.0.0.1:" + port;

        mockOp.createContext("/oauth/token", ex -> {
            writeJson(ex, 200, "{\"access_token\":\"mock-user-oauth-token\",\"token_type\":\"Bearer\"}");
        });
        mockOp.createContext("/api/v3/users/me", ex -> {
            String auth = ex.getRequestHeaders().getFirst("Authorization");
            if (auth != null && auth.startsWith("Basic ")) {
                writeJson(ex, 200, "{\"id\":1,\"login\":\"admin\",\"name\":\"OP Admin\",\"admin\":true}");
            } else {
                writeJson(ex, 200, "{\"id\":42,\"login\":\"op_member\",\"name\":\"OP Member\",\"admin\":false}");
            }
        });
        mockOp.createContext("/api/v3/users", ex -> {
            String path = ex.getRequestURI().getPath();
            if (path.endsWith("/1")) {
                writeJson(ex, 200, "{\"id\":1,\"login\":\"admin\",\"name\":\"OP Admin\",\"admin\":true}");
            } else if (path.endsWith("/42")) {
                writeJson(ex, 200, "{\"id\":42,\"login\":\"op_member\",\"name\":\"OP Member\",\"admin\":false}");
            } else if (path.endsWith("/43")) {
                writeJson(ex, 200, "{\"id\":43,\"login\":\"op_lazy\",\"name\":\"OP Lazy\",\"admin\":false}");
            } else if (path.endsWith("/44")) {
                writeJson(ex, 200, "{\"id\":44,\"login\":\"op_only\",\"name\":\"OP Only User\",\"admin\":false}");
            } else {
                writeJson(ex, 200, "{\"total\":5,\"_embedded\":{\"elements\":["
                        + "{\"id\":1,\"login\":\"admin\",\"name\":\"OP Admin\",\"status\":\"active\"},"
                        + "{\"id\":42,\"login\":\"op_member\",\"name\":\"OP Member\",\"status\":\"active\"},"
                        + "{\"id\":43,\"login\":\"op_lazy\",\"name\":\"OP Lazy\",\"status\":\"active\"},"
                        + "{\"id\":44,\"login\":\"op_only\",\"name\":\"OP Only User\",\"status\":\"active\"},"
                        + "{\"id\":45,\"login\":\"op_locked\",\"name\":\"OP Locked User\",\"status\":\"locked\"}"
                        + "]}}");
            }
        });
        mockOp.createContext("/api/v3/groups", ex -> {
            writeJson(ex, 200, "{\"total\":1,\"_embedded\":{\"elements\":["
                    + "{\"id\":500,\"name\":\"DeptGroup\",\"_links\":{\"members\":[{\"href\":\"/api/v3/users/42\"}]}}"
                    + "]}}");
        });
        mockOp.createContext("/api/v3/memberships", ex -> {
            String q = ex.getRequestURI().getQuery();
            String decoded = q != null ? java.net.URLDecoder.decode(q, StandardCharsets.UTF_8) : "";
            if (decoded.contains("\"500\"")) {
                writeJson(ex, 200, "{\"total\":3,\"_embedded\":{\"elements\":["
                        + "{\"_links\":{\"project\":{\"href\":\"/api/v3/projects/10\"}}},"
                        + "{\"_links\":{\"project\":{\"href\":\"/api/v3/projects/21\"}}},"
                        + "{\"_links\":{\"project\":{\"href\":\"/api/v3/projects/22\"}}}"
                        + "]}}");
            } else {
                writeJson(ex, 200, "{\"total\":2,\"_embedded\":{\"elements\":["
                        + "{\"_links\":{\"project\":{\"href\":\"/api/v3/projects/10\"}}},"
                        + "{\"_links\":{\"project\":{\"href\":\"/api/v3/projects/21\"}}}"
                        + "]}}");
            }
        });
        mockOp.createContext("/api/v3/projects", ex -> {
            String path = ex.getRequestURI().getPath();
            String method = ex.getRequestMethod();
            if (path.endsWith("/types")) {
                writeJson(ex, 200, "{\"_embedded\":{\"elements\":["
                        + "{\"id\":7,\"name\":\"Milestone\",\"isDefault\":false},"
                        + "{\"id\":2,\"name\":\"Task\",\"isDefault\":true}"
                        + "]}}");
            } else if (path.endsWith("/queries") && "POST".equalsIgnoreCase(method)) {
                writeJson(ex, 404, "{\"_type\":\"Error\",\"message\":\"NotFound\"}");
            } else if (path.endsWith("/work_packages") && "GET".equalsIgnoreCase(method)) {
                String qStr = ex.getRequestURI().getQuery();
                String decodedQ = qStr != null ? java.net.URLDecoder.decode(qStr, StandardCharsets.UTF_8) : "";
                if (!decodedQ.contains("\"operator\":\"*\"")) {
                    writeJson(ex, 400, "{\"_type\":\"Error\",\"message\":\"Dedup query must include status=* to cover closed work packages\"}");
                    return;
                }
                String projId = path.split("/")[4];
                List<JsonObject> list = createdWorkPackagesByProject.getOrDefault(projId, java.util.Collections.emptyList());
                StringBuilder sb = new StringBuilder("{\"total\":").append(list.size()).append(",\"_embedded\":{\"elements\":[");
                for (int i = 0; i < list.size(); i++) {
                    if (i > 0) sb.append(",");
                    sb.append(list.get(i).toString());
                }
                sb.append("]}}");
                writeJson(ex, 200, sb.toString());
            } else if (path.endsWith("/work_packages/form") && "POST".equalsIgnoreCase(method)) {
                String projId = path.split("/")[4];
                if ("99".equals(projId)) {
                    writeJson(ex, 200, "{\"_embedded\":{\"validationErrors\":{\"customField99\":{\"message\":\"Required\"}},"
                            + "\"schema\":{\"customField99\":{\"type\":\"CustomOption\",\"location\":\"_links\","
                            + "\"_embedded\":{\"allowedValues\":[{\"_links\":{\"self\":{\"href\":\"/api/v3/custom_options/501\"}}}]}}}}}");
                } else {
                    writeJson(ex, 200, "{\"_embedded\":{\"validationErrors\":{},\"schema\":{}}}");
                }
            } else if (path.endsWith("/work_packages") && "POST".equalsIgnoreCase(method)) {
                String projId = path.split("/")[4];
                String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                int newId = wpIdSeq.incrementAndGet();
                try (JsonReader r = Json.createReader(new StringReader(body))) {
                    JsonObject wp = r.readObject();
                    if ("99".equals(projId)) {
                        boolean hasRequiredCf = wp.containsKey("_links")
                                && wp.getJsonObject("_links").containsKey("customField99")
                                && "/api/v3/custom_options/501".equals(
                                        wp.getJsonObject("_links").getJsonObject("customField99").getString("href", ""));
                        if (!hasRequiredCf) {
                            writeJson(ex, 422, "{\"_type\":\"Error\",\"message\":\"customField99 can't be blank\"}");
                            return;
                        }
                    }
                    jakarta.json.JsonObjectBuilder withId = Json.createObjectBuilder().add("id", newId);
                    wp.forEach(withId::add);
                    JsonObject stored = withId.build();
                    createdWorkPackages.add(stored);
                    createdWorkPackagesByProject.computeIfAbsent(projId, k -> new CopyOnWriteArrayList<>()).add(stored);
                }
                writeJson(ex, 201, "{\"id\":" + newId + "}");
            } else if (path.endsWith("/copy") && "POST".equalsIgnoreCase(method)) {
                String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                try (JsonReader r = Json.createReader(new StringReader(body))) {
                    JsonObject req = r.readObject();
                    copiedProjects.add(req);
                }
                writeJson(ex, 202, "{\"_type\":\"JobStatus\",\"jobId\":\"copy-job-1\",\"status\":\"in_queue\",\"_links\":{\"self\":{\"href\":\"/api/v3/job_statuses/copy-job-1\"}}}");
            } else if ("PATCH".equalsIgnoreCase(method) && path.startsWith("/api/v3/projects/")) {
                String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                try (JsonReader r = Json.createReader(new StringReader(body))) {
                    JsonObject req = r.readObject();
                    patchedProjects.add(req);
                    writeJson(ex, 200, "{\"id\":20,\"name\":\"" + req.getString("name", "") + "\",\"active\":true,\"public\":false}");
                }
            } else if (path.equals("/api/v3/projects/10")) {
                writeJson(ex, 200, "{\"id\":10,\"identifier\":\"older-priv\",\"name\":\"Older Private\",\"active\":true,\"public\":false,\"createdAt\":\"2025-01-01T00:00:00Z\"}");
            } else if (path.equals("/api/v3/projects/20")) {
                writeJson(ex, 200, "{\"id\":20,\"identifier\":\"newest-priv\",\"name\":\"Newest Private\",\"active\":true,\"public\":false,\"createdAt\":\"2026-01-02T00:00:00Z\"}");
            } else if (path.equals("/api/v3/projects/21")) {
                writeJson(ex, 200, "{\"id\":21,\"identifier\":\"lazy-newest\",\"name\":\"Lazy Newest Private\",\"active\":true,\"public\":false,\"createdAt\":\"2026-02-01T00:00:00Z\"}");
            } else if (path.equals("/api/v3/projects/22")) {
                writeJson(ex, 200, "{\"id\":22,\"identifier\":\"group-priv\",\"name\":\"Group Private Project\",\"active\":true,\"public\":false,\"createdAt\":\"2025-06-01T00:00:00Z\"}");
            } else if (path.equals("/api/v3/projects/888")) {
                writeJson(ex, 200, "{\"id\":888,\"identifier\":\"inactive-priv\",\"name\":\"Inactive Private\",\"active\":false,\"public\":false,\"createdAt\":\"2025-01-01T00:00:00Z\"}");
            } else if (path.equals("/api/v3/projects/999")) {
                writeJson(ex, 200, "{\"id\":999,\"identifier\":\"other-priv\",\"name\":\"Other User Private\",\"active\":true,\"public\":false,\"createdAt\":\"2026-02-10T00:00:00Z\"}");
            } else if (path.equals("/api/v3/projects/newest-priv")) {
                writeJson(ex, 200, "{\"id\":99,\"identifier\":\"newest-priv\",\"name\":\"Newest Private\",\"active\":true,\"public\":false,\"createdAt\":\"2026-12-07T00:00:00Z\"}");
            } else {
                // List projects: 2 private projects + 1 public project
                writeJson(ex, 200, "{\"total\":3,\"_embedded\":{\"elements\":["
                        + "{\"id\":10,\"identifier\":\"older-priv\",\"name\":\"Older Private\",\"public\":false,\"createdAt\":\"2025-01-01T00:00:00Z\"},"
                        + "{\"id\":20,\"identifier\":\"newest-priv\",\"name\":\"Newest Private\",\"public\":false,\"createdAt\":\"2026-01-02T00:00:00Z\"},"
                        + "{\"id\":30,\"identifier\":\"public-proj\",\"name\":\"Public Project\",\"public\":true,\"createdAt\":\"2026-01-03T00:00:00Z\"}"
                        + "]}}");
            }
        });
        mockOp.createContext("/api/v3/job_statuses", ex -> {
            writeJson(ex, 200, "{\"_type\":\"JobStatus\",\"jobId\":\"copy-job-1\",\"status\":\"success\",\"payload\":{\"redirect\":\"/projects/newest-priv\"}}");
        });
        mockOp.createContext("/api/v3/queries", ex -> {
            if ("GET".equalsIgnoreCase(ex.getRequestMethod())) {
                String query = ex.getRequestURI().getQuery();
                String decoded = query != null ? java.net.URLDecoder.decode(query, StandardCharsets.UTF_8) : "";
                StringBuilder sb = new StringBuilder("{\"_embedded\":{\"elements\":[");
                int count = 0;
                for (JsonObject q : createdQueries) {
                    String pid = q.getString("project_id", "");
                    if (!pid.isEmpty() && !decoded.contains("\"" + pid + "\"")) {
                        continue;
                    }
                    if (count++ > 0) sb.append(",");
                    sb.append(q.toString());
                }
                sb.append("]}}");
                writeJson(ex, 200, sb.toString());
                return;
            }
            if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
                writeJson(ex, 405, "{\"_type\":\"Error\"}");
                return;
            }
            String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            int qid = queryIdSeq.incrementAndGet();
            try (JsonReader r = Json.createReader(new StringReader(body))) {
                JsonObject q = r.readObject();
                String projHref = q.containsKey("_links") && q.getJsonObject("_links").containsKey("project")
                        ? q.getJsonObject("_links").getJsonObject("project").getString("href", "") : "";
                boolean validFilters = q.containsKey("filters") && q.getJsonArray("filters").size() == 2
                        && q.getJsonArray("filters").getJsonObject(0).containsKey("_links")
                        && q.getJsonArray("filters").getJsonObject(1).containsKey("_links");
                if (!projHref.startsWith("/api/v3/projects/") || !validFilters) {
                    writeJson(ex, 400, "{\"_type\":\"Error\",\"message\":\"Invalid query payload\"}");
                    return;
                }
                String pid = projHref.substring("/api/v3/projects/".length());
                createdQueries.add(Json.createObjectBuilder()
                        .add("id", qid)
                        .add("name", q.getString("name", ""))
                        .add("public", q.getBoolean("public", false))
                        .add("hidden", q.getBoolean("hidden", false))
                        .add("project_id", pid)
                        .add("filters", q.getJsonArray("filters"))
                        .build());
            }
            writeJson(ex, 201, "{\"id\":" + qid + "}");
        });
        mockOp.createContext("/api/v3/views", ex -> {
            String path = ex.getRequestURI().getPath();
            if ("GET".equalsIgnoreCase(ex.getRequestMethod())) {
                String query = ex.getRequestURI().getQuery();
                String decoded = query != null ? java.net.URLDecoder.decode(query, StandardCharsets.UTF_8) : "";
                StringBuilder sb = new StringBuilder("{\"_embedded\":{\"elements\":[");
                int count = 0;
                for (JsonObject v : createdViews) {
                    String pid = v.getString("project_id", "");
                    if (!pid.isEmpty() && !decoded.contains("\"" + pid + "\"")) {
                        continue;
                    }
                    if (count++ > 0) sb.append(",");
                    sb.append(v.toString());
                }
                sb.append("]}}");
                writeJson(ex, 200, sb.toString());
            } else if ("POST".equalsIgnoreCase(ex.getRequestMethod()) && path.endsWith("/work_packages_table")) {
                String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                int vid = viewIdSeq.incrementAndGet();
                try (JsonReader r = Json.createReader(new StringReader(body))) {
                    JsonObject req = r.readObject();
                    String qHref = req.getJsonObject("_links").getJsonObject("query").getString("href", "");
                    int qid = Integer.parseInt(qHref.substring(qHref.lastIndexOf('/') + 1));
                    JsonObject matchedQ = createdQueries.stream().filter(q -> q.getInt("id", 0) == qid).findFirst().orElse(null);
                    String name = matchedQ != null ? matchedQ.getString("name", "") : "";
                    String pid = matchedQ != null ? matchedQ.getString("project_id", "") : "";
                    createdViews.add(Json.createObjectBuilder()
                            .add("_type", "Views::WorkPackagesTable")
                            .add("id", vid)
                            .add("name", name)
                            .add("public", matchedQ != null && matchedQ.getBoolean("public", false))
                            .add("project_id", pid)
                            .add("_links", Json.createObjectBuilder()
                                    .add("query", Json.createObjectBuilder().add("href", qHref)))
                            .build());
                }
                writeJson(ex, 201, "{\"_type\":\"Views::WorkPackagesTable\",\"id\":" + vid + "}");
            } else {
                writeJson(ex, 405, "{\"_type\":\"Error\"}");
            }
        });
        mockOp.createContext("/api/v3/grids", ex -> {
            if ("GET".equalsIgnoreCase(ex.getRequestMethod())) {
                String query = ex.getRequestURI().getQuery();
                String decoded = query != null ? java.net.URLDecoder.decode(query, StandardCharsets.UTF_8) : "";
                StringBuilder sb = new StringBuilder("{\"_embedded\":{\"elements\":[");
                int count = 0;
                for (JsonObject g : createdGrids) {
                    String scope = g.getString("scope", "");
                    if (!scope.isEmpty() && !decoded.contains(scope)) {
                        continue;
                    }
                    if (count++ > 0) sb.append(",");
                    sb.append(g.toString());
                }
                sb.append("]}}");
                writeJson(ex, 200, sb.toString());
            } else {
                String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                int gid = gridIdSeq.incrementAndGet();
                try (JsonReader r = Json.createReader(new StringReader(body))) {
                    JsonObject req = r.readObject();
                    if (!req.containsKey("widgets") || req.getJsonArray("widgets").size() != 4) {
                        writeJson(ex, 400, "{\"_type\":\"Error\",\"message\":\"Expected 4 board widgets\"}");
                        return;
                    }
                    for (int i = 0; i < req.getJsonArray("widgets").size(); i++) {
                        JsonObject opts = req.getJsonArray("widgets").getJsonObject(i).getJsonObject("options");
                        if (!opts.containsKey("filters") || opts.getJsonArray("filters").size() != 2
                                || !opts.getJsonArray("filters").getJsonObject(0).containsKey("status")
                                || !opts.getJsonArray("filters").getJsonObject(1).containsKey("subject")) {
                            writeJson(ex, 400, "{\"_type\":\"Error\",\"message\":\"Widget options.filters must include status and subject\"}");
                            return;
                        }
                    }
                    String scope = "";
                    if (req.containsKey("_links") && req.getJsonObject("_links").containsKey("scope")) {
                        scope = req.getJsonObject("_links").getJsonObject("scope").getString("href", "");
                    }
                    JsonObject stored = Json.createObjectBuilder()
                            .add("id", gid)
                            .add("name", req.getString("name", ""))
                            .add("scope", scope)
                            .build();
                    createdGrids.add(stored);
                }
                writeJson(ex, 201, "{\"id\":" + gid + "}");
            }
        });
        mockOp.start();

        try {
            String adminToken = adminToken();
            clientUtil.createUser("op_member");
            clientUtil.createUser("op_lazy");
            clientUtil.createUser("op_outsider");
            String memberToken = clientUtil.login("op_member");
            String lazyToken = clientUtil.login("op_lazy");
            String outsiderToken = clientUtil.login("op_outsider");

            // 1. Enable official plugin
            Response enableResp = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/enable").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .post(null);
            Assert.assertEquals(200, enableResp.getStatus());

            // Verify purge_on_disable flag is exposed in /plugin/list
            JsonObject catalog = target().path("/plugin/list").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .get(JsonObject.class);
            boolean foundPurgeFlag = false;
            for (int i = 0; i < catalog.getJsonArray("plugins").size(); i++) {
                JsonObject p = catalog.getJsonArray("plugins").getJsonObject(i);
                if (OpenProjectPluginHandler.PLUGIN_ID.equals(p.getString("id"))) {
                    foundPurgeFlag = p.getBoolean("purge_on_disable", false);
                }
            }
            Assert.assertTrue("openproject-scheduler must declare purge_on_disable=true", foundPurgeFlag);

            // 2. Outsider must NOT see plugin in /plugin/enabled and gets 403 on action
            JsonObject outsiderEnabled = target().path("/plugin/enabled").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, outsiderToken)
                    .get(JsonObject.class);
            for (int i = 0; i < outsiderEnabled.getJsonArray("plugins").size(); i++) {
                Assert.assertNotEquals(OpenProjectPluginHandler.PLUGIN_ID,
                        outsiderEnabled.getJsonArray("plugins").getJsonObject(i).getString("id"));
            }
            Response outsiderAction = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/me").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, outsiderToken)
                    .get();
            Assert.assertEquals(403, outsiderAction.getStatus());

            // 3. Admin configures OpenProject URL, OAuth2 Client, Admin API Token
            Response cfgResp = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/admin_config").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .post(Entity.entity(Json.createObjectBuilder()
                            .add("base_url", mockBaseUrl)
                            .add("oauth_client_id", "mock-client-id")
                            .add("oauth_client_secret", "mock-client-secret")
                            .add("admin_api_token", "mock-admin-token")
                            .add("board_name", "年度例行清單看板")
                            .add("schedule_hour", 1)
                            .build().toString(), MediaType.APPLICATION_JSON));
            Assert.assertEquals(200, cfgResp.getStatus());

            // 4. Admin authorizes op_member and verifies pre-binding to OP user #42
            JsonObject targets = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/admin_auth_targets").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .get(JsonObject.class);
            String memberUserId = "";
            String lazyUserId = "";
            for (int i = 0; i < targets.getJsonArray("users").size(); i++) {
                JsonObject u = targets.getJsonArray("users").getJsonObject(i);
                if ("op_member".equals(u.getString("username"))) {
                    memberUserId = u.getString("id");
                } else if ("op_lazy".equals(u.getString("username"))) {
                    lazyUserId = u.getString("id");
                }
            }
            Assert.assertFalse(memberUserId.isEmpty());
            Assert.assertFalse(lazyUserId.isEmpty());

            JsonObject authSave = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/admin_auth_targets").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .post(Entity.entity(Json.createObjectBuilder()
                            .add("authorized_users", Json.createArrayBuilder().add(memberUserId).add(lazyUserId))
                            .add("authorized_groups", Json.createArrayBuilder())
                            .build().toString(), MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertEquals(2, authSave.getInt("matched_count"));

            // 5. Member completes OAuth2 PKCE flow -> gets newest private project auto-picked + native board created
            JsonObject oauthStart = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/oauth_start").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"redirect_uri\":\"http://localhost/callback\"}", MediaType.APPLICATION_JSON), JsonObject.class);
            String state = oauthStart.getString("state");

            Response cbResp = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/oauth_callback")
                    .queryParam("code", "mock-code")
                    .queryParam("state", state)
                    .request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .get();
            Assert.assertEquals(200, cbResp.getStatus());
            Assert.assertTrue(cbResp.readEntity(String.class).contains("openproject-oauth-done"));

            // Save user config with EMPTY projects -> auto-picks newest private project (#20) and creates native board
            JsonObject savedCfg = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/save_user_config").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"projects\":[],\"opted_out_templates\":[]}", MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertTrue(savedCfg.getBoolean("auto_picked_latest"));
            JsonArray savedProjs = savedCfg.getJsonObject("user_config").getJsonArray("projects");
            Assert.assertEquals(1, savedProjs.size());
            Assert.assertEquals("20", savedProjs.getJsonObject(0).getString("id"));
            Assert.assertTrue(savedProjs.getJsonObject(0).getString("board_url").contains("/projects/newest-priv/boards/"));
            int expectedInitialGrids = java.time.LocalDate.now().getMonthValue() == 12 ? 2 : 1;
            Assert.assertEquals(expectedInitialGrids, createdGrids.size());
            Assert.assertTrue(createdGrids.get(0).getString("name").contains(String.valueOf(java.time.LocalDate.now().getYear())));

            // 6. Run current period for 2026-01-07 (W02, M01, Q01, Y2026) -> 4 created, re-run -> 4 skipped, 2027 -> 4 created
            JsonObject run2026 = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/run_current").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"date\":\"2026-01-07\"}", MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertEquals(4, run2026.getInt("created"));
            Assert.assertEquals(0, run2026.getInt("skipped"));
            Assert.assertEquals(4, createdWorkPackages.size());
            Assert.assertEquals("/api/v3/users/42",
                    createdWorkPackages.get(0).getJsonObject("_links").getJsonObject("assignee").getString("href"));

            JsonObject rerun2026 = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/run_current").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"date\":\"2026-01-07\"}", MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertEquals(0, rerun2026.getInt("created"));
            Assert.assertEquals(4, rerun2026.getInt("skipped"));

            // Next year (2027-01-13 -> W02, M01, Q01, Y2027) must NOT collide with 2026 and must ensure 2027 board exists
            JsonObject run2027 = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/run_current").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"date\":\"2027-01-13\"}", MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertEquals(4, run2027.getInt("created"));
            boolean has2027Board = createdGrids.stream().anyMatch(g -> g.getString("name", "").contains("2027"));
            Assert.assertTrue("2027 yearly board must be created before/during 2027 task sync", has2027Board);

            // December run (2028-12-15) must create BOTH 2028 board AND proactively pre-create 2029 board before Dec 31
            JsonObject run2028Dec = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/run_current").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"date\":\"2028-12-15\"}", MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertEquals(4, run2028Dec.getInt("created"));
            Assert.assertTrue("2028 board must exist", createdGrids.stream().anyMatch(g -> g.getString("name", "").contains("2028")));
            Assert.assertTrue("2029 next-year board must be pre-created during December", createdGrids.stream().anyMatch(g -> g.getString("name", "").contains("2029")));
            Assert.assertTrue("2028 opened work packages view must be registered", createdViews.stream().anyMatch(v ->
                    "2028 opened".equals(v.getString("name", "")) && v.getBoolean("public", false)));
            Assert.assertTrue("2028 closed work packages view must be registered", createdViews.stream().anyMatch(v ->
                    "2028 closed".equals(v.getString("name", "")) && v.getBoolean("public", false)));
            Assert.assertTrue("2029 opened work packages view must be pre-created during December", createdViews.stream().anyMatch(v ->
                    "2029 opened".equals(v.getString("name", "")) && v.getBoolean("public", false)));
            Assert.assertTrue("2029 closed work packages view must be pre-created during December", createdViews.stream().anyMatch(v ->
                    "2029 closed".equals(v.getString("name", "")) && v.getBoolean("public", false)));

            // 6b. Verify scheduler rule:
            // - op_lazy is in OpenProjectUsers but NEVER logged into OAuth2 -> scheduler MUST skip op_lazy completely
            JsonObject runAllBeforeOAuth = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/admin_run_all").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .post(Entity.entity("{\"date\":\"2026-03-04\"}", MediaType.APPLICATION_JSON), JsonObject.class);
            JsonObject lazyMeBefore = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/me").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, lazyToken)
                    .get(JsonObject.class);
            Assert.assertEquals("User who never logged in via OAuth2 must NOT be auto-provisioned by scheduler",
                    0, lazyMeBefore.getJsonObject("user_config").getJsonArray("projects").size());

            // - Now op_lazy logs in via OAuth2 (without manually picking a project) -> scheduler auto-picks newest private project (#21), creates native board, and pushes tasks
            JsonObject lazyOAuthStart = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/oauth_start").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, lazyToken)
                    .post(Entity.entity("{\"redirect_uri\":\"http://localhost/callback\"}", MediaType.APPLICATION_JSON), JsonObject.class);
            Response lazyCb = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/oauth_callback")
                    .queryParam("code", "mock-code-lazy")
                    .queryParam("state", lazyOAuthStart.getString("state"))
                    .request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, lazyToken)
                    .get();
            Assert.assertEquals(200, lazyCb.getStatus());

            int gridsBeforeLazy = createdGrids.size();
            JsonObject runAllAfterOAuth = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/admin_run_all").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .post(Entity.entity("{\"date\":\"2026-03-04\"}", MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertTrue("admin_run_all must create tasks for OAuth2-logged-in user op_lazy", runAllAfterOAuth.getInt("created") >= 4);
            Assert.assertTrue("admin_run_all must auto-create native board for op_lazy's newest private project", createdGrids.size() > gridsBeforeLazy);
            JsonObject lazyMe = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/me").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, lazyToken)
                    .get(JsonObject.class);
            JsonArray lazyProjs = lazyMe.getJsonObject("user_config").getJsonArray("projects");
            Assert.assertEquals(1, lazyProjs.size());
            Assert.assertEquals("21", lazyProjs.getJsonObject(0).getString("id"));
            Assert.assertTrue(lazyProjs.getJsonObject(0).getString("board_url").contains("/projects/lazy-newest/boards/"));

            // 6c. Archive & Clean Renewal (User renews project #20 with keep_work_packages=true; Admin archives #21 for op_lazy; non-member 403)
            // Seed two non-routine work packages (parent + child) with dirty dropdown customField63 & description on project #20
            createdWorkPackagesByProject.computeIfAbsent("20", k -> new CopyOnWriteArrayList<>()).add(
                    Json.createObjectBuilder()
                            .add("id", 801)
                            .add("subject", "Custom Parent Task")
                            .add("customField63", "DirtyDropdownValue")
                            .add("description", Json.createObjectBuilder().add("raw", "Old description"))
                            .add("_links", Json.createObjectBuilder()
                                    .add("type", Json.createObjectBuilder().add("href", "/api/v3/types/2")))
                            .build());
            createdWorkPackagesByProject.computeIfAbsent("20", k -> new CopyOnWriteArrayList<>()).add(
                    Json.createObjectBuilder()
                            .add("id", 802)
                            .add("subject", "Custom Child Task")
                            .add("customField75", "AnotherDirtyDropdown")
                            .add("_links", Json.createObjectBuilder()
                                    .add("type", Json.createObjectBuilder().add("href", "/api/v3/types/2"))
                                    .add("parent", Json.createObjectBuilder().add("href", "/api/v3/work_packages/801")))
                            .build());

            JsonObject userArchiveRes = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/archive_project").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"project_id\":\"20\",\"keep_continuing\":true,\"keep_work_packages\":true}", MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertEquals("99", userArchiveRes.getString("new_project_id"));
            Assert.assertEquals(2, userArchiveRes.getInt("recreated_work_packages"));
            Assert.assertEquals(0, userArchiveRes.getInt("failed_work_packages"));
            Assert.assertTrue(userArchiveRes.getString("archived_project_name").startsWith("archive_"));
            Assert.assertEquals(1, copiedProjects.size());
            Assert.assertFalse("Clean copy MUST always send copyWorkPackages=false so no dropdown custom fields leak",
                    copiedProjects.get(0).getJsonObject("_meta").getBoolean("copyWorkPackages"));
            Assert.assertFalse("Clean copy must NOT copy attachments", copiedProjects.get(0).getJsonObject("_meta").getBoolean("copyWorkPackageAttachments"));
            Assert.assertFalse("Clean copy must NOT copy old boards", copiedProjects.get(0).getJsonObject("_meta").getBoolean("copyBoards"));
            Assert.assertTrue("Archive PATCH must not set active=false", patchedProjects.stream().noneMatch(p -> p.containsKey("active") && !p.getBoolean("active", true)));

            List<JsonObject> newProjWps = createdWorkPackagesByProject.getOrDefault("99", java.util.Collections.emptyList());
            Assert.assertEquals("Only non-routine parent & child tasks must be recreated on new project", 2, newProjWps.size());
            JsonObject recreatedParent = newProjWps.stream().filter(w -> "Custom Parent Task".equals(w.getString("subject", ""))).findFirst().orElse(null);
            JsonObject recreatedChild = newProjWps.stream().filter(w -> "Custom Child Task".equals(w.getString("subject", ""))).findFirst().orElse(null);
            Assert.assertNotNull("Parent task must be recreated", recreatedParent);
            Assert.assertNotNull("Child task must be recreated", recreatedChild);
            Assert.assertFalse("Recreated task must NOT carry customField63", recreatedParent.containsKey("customField63"));
            Assert.assertFalse("Recreated task must NOT carry old description", recreatedParent.containsKey("description"));
            Assert.assertFalse("Recreated child must NOT carry customField75", recreatedChild.containsKey("customField75"));
            Assert.assertEquals("Recreated child must link to newly recreated parent ID",
                    "/api/v3/work_packages/" + recreatedParent.getInt("id"),
                    recreatedChild.getJsonObject("_links").getJsonObject("parent").getString("href"));

            // Unauthorized project archive must return 403
            Response unauthArchive = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/archive_project").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"project_id\":\"999\",\"keep_continuing\":false}", MediaType.APPLICATION_JSON));
            Assert.assertEquals(Response.Status.FORBIDDEN.getStatusCode(), unauthArchive.getStatus());

            // Inactive project in OpenProject must return clear 400 ProjectInactive
            Response inactiveArchive = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/archive_project").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"project_id\":\"888\",\"keep_continuing\":false}", MediaType.APPLICATION_JSON));
            Assert.assertEquals(Response.Status.BAD_REQUEST.getStatusCode(), inactiveArchive.getStatus());

            // Disconnecting OAuth2 must block user archive_project with 401 OAuthRequired
            target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/oauth_disconnect").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{}", MediaType.APPLICATION_JSON));
            Response noOAuthArchive = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/archive_project").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"project_id\":\"20\",\"keep_continuing\":false}", MediaType.APPLICATION_JSON));
            Assert.assertEquals(Response.Status.UNAUTHORIZED.getStatusCode(), noOAuthArchive.getStatus());

            // Admin lists ALL active (non-locked) OpenProject users, excluding locked user #45 and including OP-only user #44
            JsonObject adminOpUsers = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/admin_op_users").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .get(JsonObject.class);
            JsonArray opUsersArr = adminOpUsers.getJsonArray("users");
            Assert.assertEquals("Locked OP user must be excluded; 4 active OP users must be returned", 4, opUsersArr.size());
            Assert.assertTrue("OP-only active user #44 must be listed",
                    opUsersArr.stream().anyMatch(v -> "44".equals(v.asJsonObject().getString("op_user_id"))));
            Assert.assertTrue("Locked OP user #45 must NOT be listed",
                    opUsersArr.stream().noneMatch(v -> "45".equals(v.asJsonObject().getString("op_user_id"))));

            // Admin queries projects directly by opUserId=44 and archives without needing a Docs user binding
            JsonObject adminOpOnlyProjs = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/admin_user_projects")
                    .queryParam("opUserId", "44")
                    .request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .get(JsonObject.class);
            Assert.assertTrue(adminOpOnlyProjs.getJsonArray("projects").size() >= 1);

            JsonObject adminOpOnlyArchive = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/admin_archive_project").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .post(Entity.entity("{\"op_user_id\":\"44\",\"op_user_name\":\"op_only\",\"project_id\":\"21\",\"archive_name\":\"archive_2026_op_only\",\"keep_continuing\":false}", MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertEquals("archive_2026_op_only", adminOpOnlyArchive.getString("archived_project_name"));

            // Admin lists op_lazy's private projects (including group-inherited #22) and performs rename-only archive on #21 WITHOUT OAuth2
            JsonObject adminLazyProjs = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/admin_user_projects")
                    .queryParam("userId", lazyUserId)
                    .request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .get(JsonObject.class);
            Assert.assertTrue(adminLazyProjs.getJsonArray("projects").size() >= 2);

            JsonObject adminArchiveRes = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/admin_archive_project").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .post(Entity.entity("{\"target_user_id\":\"" + lazyUserId + "\",\"project_id\":\"21\",\"archive_name\":\"archive_2026_custom\",\"keep_continuing\":false}", MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertEquals("archive_2026_custom", adminArchiveRes.getString("archived_project_name"));
            Assert.assertEquals("", adminArchiveRes.getString("new_project_id"));

            // 6d. Explicit clear of selected projects must persist empty list without re-auto-picking
            JsonObject clearedCfg = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/save_user_config").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, memberToken)
                    .post(Entity.entity("{\"projects\":[],\"opted_out_templates\":[],\"explicit_clear\":true}", MediaType.APPLICATION_JSON), JsonObject.class);
            Assert.assertFalse(clearedCfg.getBoolean("auto_picked_latest"));
            Assert.assertEquals(0, clearedCfg.getJsonObject("user_config").getJsonArray("projects").size());

            // 7. Disable plugin -> full clean-slate purge (data + OpenProjectUsers group deleted)
            Response disableResp = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/disable").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .post(null);
            Assert.assertEquals(200, disableResp.getStatus());

            // Re-enable -> must start completely clean (configured == false)
            Response reenableResp = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/enable").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .post(null);
            Assert.assertEquals(200, reenableResp.getStatus());
            JsonObject meAfterPurge = target().path("/plugin/" + OpenProjectPluginHandler.PLUGIN_ID + "/action/me").request()
                    .cookie(TokenBasedSecurityFilter.COOKIE_NAME, adminToken)
                    .get(JsonObject.class);
            Assert.assertFalse("Plugin config must be purged after disable", meAfterPurge.getBoolean("configured"));
        } finally {
            mockOp.stop(0);
        }
    }

    private static void writeJson(HttpExchange ex, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }
}
