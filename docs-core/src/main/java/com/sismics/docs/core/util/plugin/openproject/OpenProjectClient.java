package com.sismics.docs.core.util.plugin.openproject;

import com.google.common.base.Strings;
import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonArrayBuilder;
import jakarta.json.JsonObject;
import jakarta.json.JsonObjectBuilder;
import jakarta.json.JsonReader;
import jakarta.json.JsonValue;

import java.io.StringReader;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Pure Java 21 OpenProject API v3 client supporting:
 * <ul>
 *   <li>OAuth2 Authorization Code + PKCE token exchange</li>
 *   <li>User private project listing (sorted by createdAt DESC)</li>
 *   <li>Admin API Token user lookup (for username &lt;-&gt; OpenProject userId pre-binding)</li>
 *   <li>Auto-detection of project default Task type</li>
 *   <li>Idempotent creation of native OpenProject Enterprise Boards (4 open-only period query columns)</li>
 *   <li>Work package deduplication listing and creation</li>
 * </ul>
 */
public class OpenProjectClient {
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(10);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(25);
    private static final Pattern ROUTINE_SUBJECT_PREFIX = Pattern.compile(
            "^(\\d{4}-(W\\d{2}|M\\d{2}|Q\\d{2})|Y\\d{4})\\b", Pattern.CASE_INSENSITIVE);
    private static final String ALLOWED_HOSTS_PROP = "docs.openproject.allowedHosts";
    private static final String ALLOWED_HOSTS_ENV = "DOCS_OPENPROJECT_ALLOWED_HOSTS";
    private static final Set<String> ALLOWED_OPENPROJECT_HOSTS = loadAllowedOpenProjectHosts();

    private final HttpClient http;

    public OpenProjectClient() {
        this.http = HttpClient.newBuilder()
                .connectTimeout(CONNECT_TIMEOUT)
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    public static String normalizeBaseUrl(String rawUrl) {
        if (Strings.isNullOrEmpty(rawUrl)) {
            throw new IllegalArgumentException("OpenProject base URL is required");
        }
        String u = rawUrl.trim();
        while (u.endsWith("/")) {
            u = u.substring(0, u.length() - 1);
        }
        String lower = u.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
            throw new IllegalArgumentException("OpenProject base URL must start with http:// or https://");
        }

        URI parsed;
        try {
            parsed = URI.create(u);
        } catch (Exception e) {
            throw new IllegalArgumentException("OpenProject base URL is invalid");
        }

        String scheme = Strings.nullToEmpty(parsed.getScheme()).toLowerCase(Locale.ROOT);
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            throw new IllegalArgumentException("OpenProject base URL must use http or https");
        }
        String host = parsed.getHost();
        if (Strings.isNullOrEmpty(host)) {
            throw new IllegalArgumentException("OpenProject base URL must include a valid host");
        }
        if (!isAllowedHostEntry(host, parsed.getPort(), ALLOWED_OPENPROJECT_HOSTS)) {
            throw new IllegalArgumentException("OpenProject base URL host is not allowed");
        }
        return u;
    }

    private static Set<String> loadAllowedOpenProjectHosts() {
        String configured = System.getProperty(ALLOWED_HOSTS_PROP);
        if (Strings.isNullOrEmpty(configured)) {
            configured = System.getenv(ALLOWED_HOSTS_ENV);
        }
        if (Strings.isNullOrEmpty(configured)) {
            return Collections.emptySet();
        }
        Set<String> out = new HashSet<>();
        for (String token : configured.split(",")) {
            String t = Strings.nullToEmpty(token).trim().toLowerCase(Locale.ROOT);
            if (!t.isEmpty()) {
                out.add(t);
            }
        }
        return out;
    }

    private static boolean isAllowedHostEntry(String host, int port, Set<String> allowedEntries) {
        if (allowedEntries == null || allowedEntries.isEmpty()) {
            return false;
        }
        String normalizedHost = host.trim().toLowerCase(Locale.ROOT);
        if (allowedEntries.contains(normalizedHost)) {
            return true;
        }
        if (port > 0) {
            return allowedEntries.contains(normalizedHost + ":" + port);
        }
        return false;
    }

    public static String basicApiKeyHeader(String apiToken) {
        String raw = "apikey:" + Strings.nullToEmpty(apiToken).trim();
        return "Basic " + Base64.getEncoder().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    public static String bearerHeader(String accessToken) {
        return "Bearer " + Strings.nullToEmpty(accessToken).trim();
    }

    /**
     * Exchanges OAuth2 authorization code + PKCE verifier for an access token.
     */
    public JsonObject exchangeOAuthCode(String baseUrl, String clientId, String clientSecret,
                                        String redirectUri, String code, String codeVerifier) throws Exception {
        String url = normalizeBaseUrl(baseUrl) + "/oauth/token";
        StringBuilder form = new StringBuilder();
        form.append("grant_type=authorization_code");
        form.append("&code=").append(enc(code));
        form.append("&client_id=").append(enc(clientId));
        if (!Strings.isNullOrEmpty(clientSecret)) {
            form.append("&client_secret=").append(enc(clientSecret));
        }
        form.append("&redirect_uri=").append(enc(redirectUri));
        if (!Strings.isNullOrEmpty(codeVerifier)) {
            form.append("&code_verifier=").append(enc(codeVerifier));
        }

        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .timeout(REQUEST_TIMEOUT)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(form.toString(), StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("OpenProject OAuth token exchange failed (HTTP " + resp.statusCode() + "): " + truncate(resp.body(), 300));
        }
        return parseJsonObject(resp.body());
    }

    public JsonObject getCurrentUser(String baseUrl, String authHeader) throws Exception {
        return getJson(normalizeBaseUrl(baseUrl) + "/api/v3/users/me", authHeader);
    }

    /**
     * Lists active OpenProject users (using Admin API Token) for pre-binding login <-> userId.
     */
    public List<JsonObject> listAllUsers(String baseUrl, String adminAuthHeader) throws Exception {
        String base = normalizeBaseUrl(baseUrl);
        List<JsonObject> out = new ArrayList<>();
        int offset = 1;
        int pageSize = 200;
        for (int guard = 0; guard < 50; guard++) {
            String url = base + "/api/v3/users?pageSize=" + pageSize + "&offset=" + offset;
            JsonObject page = getJson(url, adminAuthHeader);
            JsonArray elements = embeddedElements(page);
            for (int i = 0; i < elements.size(); i++) {
                out.add(elements.getJsonObject(i));
            }
            int total = page.getInt("total", out.size());
            if (elements.isEmpty() || out.size() >= total) {
                break;
            }
            offset++;
        }
        return out;
    }

    /**
     * Lists active projects visible to the authenticated user (optionally restricted to private projects only),
     * sorted by {@code createdAt} descending (most recently created first).
     */
    public List<JsonObject> listUserProjects(String baseUrl, String userAuthHeader, boolean privateOnly) throws Exception {
        String base = normalizeBaseUrl(baseUrl);
        String filters = "[{\"active\":{\"operator\":\"=\",\"values\":[\"t\"]}}]";
        List<JsonObject> out = new ArrayList<>();
        int offset = 1;
        int pageSize = 200;
        for (int guard = 0; guard < 25; guard++) {
            String url = base + "/api/v3/projects?filters=" + enc(filters) + "&pageSize=" + pageSize + "&offset=" + offset;
            JsonObject page = getJson(url, userAuthHeader);
            JsonArray elements = embeddedElements(page);
            for (int i = 0; i < elements.size(); i++) {
                JsonObject p = elements.getJsonObject(i);
                if (privateOnly && p.getBoolean("public", false)) {
                    continue;
                }
                out.add(p);
            }
            int total = page.getInt("total", elements.size());
            if (elements.isEmpty() || (offset * pageSize) >= total) {
                break;
            }
            offset++;
        }
        out.sort(Comparator.comparing((JsonObject p) -> p.getString("createdAt", "")).reversed()
                .thenComparing(Comparator.comparingInt((JsonObject p) -> p.getInt("id", 0)).reversed()));
        return out;
    }

    /**
     * Lists active private projects that a specific OpenProject user ({@code opUserId}) has access to,
     * covering: (1) OpenProject Admin accounts (all active private projects), (2) direct user memberships,
     * and (3) memberships inherited via OpenProject Groups, sorted by {@code createdAt} descending.
     */
    public List<JsonObject> listUserPrivateProjectsByAdmin(String baseUrl, String adminAuthHeader, String opUserId) throws Exception {
        if (Strings.isNullOrEmpty(opUserId)) {
            return new ArrayList<>();
        }
        String base = normalizeBaseUrl(baseUrl);

        // 1. If this OpenProject user is an OP Admin, they can access all active private projects
        try {
            JsonObject opUser = getJson(base + "/api/v3/users/" + enc(opUserId), adminAuthHeader);
            if (opUser.getBoolean("admin", false)) {
                return listUserProjects(base, adminAuthHeader, true);
            }
        } catch (Exception ignored) {
            // Proceed with membership lookup if user detail endpoint is unavailable
        }

        // 2. Collect principal IDs: the user itself + any OpenProject Groups containing this user
        Set<String> principalIds = new LinkedHashSet<>();
        principalIds.add(opUserId.trim());
        String userHrefSuffix = "/users/" + opUserId.trim();
        try {
            int gOffset = 1;
            int gPageSize = 200;
            for (int guard = 0; guard < 10; guard++) {
                JsonObject gPage = getJson(base + "/api/v3/groups?pageSize=" + gPageSize + "&offset=" + gOffset, adminAuthHeader);
                JsonArray groups = embeddedElements(gPage);
                for (int i = 0; i < groups.size(); i++) {
                    JsonObject g = groups.getJsonObject(i);
                    int gid = g.getInt("id", 0);
                    if (gid <= 0 || !g.containsKey("_links") || g.get("_links").getValueType() != JsonValue.ValueType.OBJECT) {
                        continue;
                    }
                    JsonObject links = g.getJsonObject("_links");
                    if (links.containsKey("members") && links.get("members").getValueType() == JsonValue.ValueType.ARRAY) {
                        JsonArray members = links.getJsonArray("members");
                        for (int m = 0; m < members.size(); m++) {
                            if (members.get(m).getValueType() == JsonValue.ValueType.OBJECT) {
                                String mHref = members.getJsonObject(m).getString("href", "");
                                if (mHref.endsWith(userHrefSuffix)) {
                                    principalIds.add(String.valueOf(gid));
                                    break;
                                }
                            }
                        }
                    }
                }
                int total = gPage.getInt("total", groups.size());
                if (groups.isEmpty() || (gOffset * gPageSize) >= total) {
                    break;
                }
                gOffset++;
            }
        } catch (Exception ignored) {
            // Groups endpoint optional; continue with direct user principal
        }

        // 3. Query memberships for user + all their groups
        StringBuilder vals = new StringBuilder();
        for (String pid : principalIds) {
            if (vals.length() > 0) vals.append(",");
            vals.append("\"").append(escapeJsonStr(pid)).append("\"");
        }
        String filters = "[{\"principal\":{\"operator\":\"=\",\"values\":[" + vals + "]}}]";
        Set<String> projectIds = new LinkedHashSet<>();
        int offset = 1;
        int pageSize = 200;
        for (int guard = 0; guard < 20; guard++) {
            String url = base + "/api/v3/memberships?filters=" + enc(filters) + "&pageSize=" + pageSize + "&offset=" + offset;
            JsonObject page = getJson(url, adminAuthHeader);
            JsonArray elements = embeddedElements(page);
            for (int i = 0; i < elements.size(); i++) {
                JsonObject m = elements.getJsonObject(i);
                if (m.containsKey("_links") && m.get("_links").getValueType() == JsonValue.ValueType.OBJECT) {
                    JsonObject links = m.getJsonObject("_links");
                    if (links.containsKey("project") && links.get("project").getValueType() == JsonValue.ValueType.OBJECT) {
                        String href = links.getJsonObject("project").getString("href", "");
                        int slash = href.lastIndexOf('/');
                        if (slash >= 0 && slash + 1 < href.length()) {
                            projectIds.add(href.substring(slash + 1));
                        }
                    }
                }
            }
            int total = page.getInt("total", elements.size());
            if (elements.isEmpty() || (offset * pageSize) >= total) {
                break;
            }
            offset++;
        }

        List<JsonObject> out = new ArrayList<>();
        for (String pid : projectIds) {
            try {
                JsonObject proj = getJson(base + "/api/v3/projects/" + enc(pid), adminAuthHeader);
                if (proj.getBoolean("active", true) && !proj.getBoolean("public", false)) {
                    out.add(proj);
                }
            } catch (Exception ignored) {
            }
        }
        out.sort(Comparator.comparing((JsonObject p) -> p.getString("createdAt", "")).reversed()
                .thenComparing(Comparator.comparingInt((JsonObject p) -> p.getInt("id", 0)).reversed()));
        return out;
    }

    /**
     * Fetches a single project by numeric ID or identifier.
     */
    public JsonObject getProject(String baseUrl, String authHeader, String projectIdOrIdent) throws Exception {
        return getJson(normalizeBaseUrl(baseUrl) + "/api/v3/projects/" + enc(projectIdOrIdent), authHeader);
    }

    /**
     * Updates a project's name and/or identifier (keeping {@code active} untouched unless explicitly provided).
     */
    public JsonObject updateProject(String baseUrl, String adminAuthHeader, String projectId,
                                    String newName, String newIdentifier, Boolean active) throws Exception {
        JsonObjectBuilder payload = Json.createObjectBuilder();
        if (!Strings.isNullOrEmpty(newName)) {
            payload.add("name", newName.trim());
        }
        if (!Strings.isNullOrEmpty(newIdentifier)) {
            payload.add("identifier", newIdentifier.trim());
        }
        if (active != null) {
            payload.add("active", active);
        }
        return patchJson(normalizeBaseUrl(baseUrl) + "/api/v3/projects/" + enc(projectId), adminAuthHeader, payload.build());
    }

    /**
     * Copies an OpenProject project into a brand-new clean project (keeping members/categories/phases,
     * optionally copying work package structure without any comments/journals, and clearing attachments,
     * old boards, old queries, wiki, forums, overview, file links, and notifications).
     * Automatically polls OpenProject's async {@code JobStatus} until completion and returns the new project JSON.
     */
    public JsonObject copyProjectClean(String baseUrl, String adminAuthHeader, String sourceProjectId,
                                       String newName, String newIdentifier, boolean copyWorkPackages) throws Exception {
        String base = normalizeBaseUrl(baseUrl);
        JsonObjectBuilder meta = Json.createObjectBuilder()
                .add("copyMembers", true)
                .add("copyCategories", true)
                .add("copyPhases", true)
                .add("copyVersions", false)
                .add("copyWorkPackages", copyWorkPackages)
                .add("copyWorkPackageAttachments", false)
                .add("copyWorkPackageShares", false)
                .add("copyBoards", false)
                .add("copyQueries", false)
                .add("copyWiki", false)
                .add("copyWikiPageAttachments", false)
                .add("copyForums", false)
                .add("copyOverview", false)
                .add("copyStorages", false)
                .add("copyStorageProjectFolders", false)
                .add("copyFileLinks", false)
                .add("sendNotifications", false);

        JsonObjectBuilder payload = Json.createObjectBuilder()
                .add("name", newName.trim())
                .add("public", false)
                .add("_meta", meta);
        if (!Strings.isNullOrEmpty(newIdentifier)) {
            payload.add("identifier", newIdentifier.trim());
        }

        JsonObject resp = postJson(base + "/api/v3/projects/" + enc(sourceProjectId) + "/copy", adminAuthHeader, payload.build());
        String respType = resp.getString("_type", "");
        if ("Project".equals(respType) && resp.getInt("id", 0) > 0) {
            return resp;
        }

        // OpenProject 12+ / 16 returns a JobStatus for async project copy
        String jobHref = "";
        if ("JobStatus".equals(respType)) {
            String jobId = resp.getString("jobId", "");
            if (!jobId.isEmpty()) {
                jobHref = "/api/v3/job_statuses/" + jobId;
            }
        }
        if (jobHref.isEmpty() && resp.containsKey("_links") && resp.getJsonObject("_links").containsKey("self")) {
            String selfHref = resp.getJsonObject("_links").getJsonObject("self").getString("href", "");
            if (selfHref.contains("/job_statuses/")) {
                jobHref = selfHref;
            }
        }

        if (!jobHref.isEmpty()) {
            String jobUrl = jobHref.startsWith("http") ? jobHref : (base + jobHref);
            for (int attempt = 0; attempt < 90; attempt++) {
                JsonObject job = getJson(jobUrl, adminAuthHeader);
                String status = job.getString("status", "").toLowerCase(Locale.ROOT);
                if ("success".equals(status)) {
                    // Extract created project from job.payload.redirect or fallback by identifier
                    if (job.containsKey("payload") && job.get("payload").getValueType() == JsonValue.ValueType.OBJECT) {
                        JsonObject jp = job.getJsonObject("payload");
                        String redirect = jp.getString("redirect", "");
                        if (redirect.contains("/projects/")) {
                            String tail = redirect.substring(redirect.indexOf("/projects/") + "/projects/".length());
                            int slash = tail.indexOf('/');
                            String slug = slash >= 0 ? tail.substring(0, slash) : tail;
                            if (!slug.isEmpty()) {
                                return getProject(base, adminAuthHeader, slug);
                            }
                        }
                    }
                    break;
                } else if ("failure".equals(status) || "error".equals(status) || "cancelled".equals(status)) {
                    String msg = job.getString("message", "OpenProject project copy job failed");
                    throw new IllegalStateException(msg);
                }
                Thread.sleep(500L);
            }
        }

        if (!Strings.isNullOrEmpty(newIdentifier)) {
            return getProject(base, adminAuthHeader, newIdentifier.trim());
        }
        throw new IllegalStateException("Project copy did not return the new project reference");
    }

    /**
     * Lists all work packages (open and closed) in a project using {@code status=*}.
     */
    public List<JsonObject> listProjectWorkPackagesAllStatuses(String baseUrl, String authHeader, String projectId) throws Exception {
        String base = normalizeBaseUrl(baseUrl);
        List<JsonObject> result = new ArrayList<>();
        int offset = 1;
        int pageSize = 500;
        String allStatusFilter = "[{\"status\":{\"operator\":\"*\",\"values\":[]}}]";
        for (int guard = 0; guard < 20; guard++) {
            String url = base + "/api/v3/projects/" + enc(projectId)
                    + "/work_packages?filters=" + enc(allStatusFilter)
                    + "&pageSize=" + pageSize + "&offset=" + offset;
            JsonObject page = getJson(url, authHeader);
            JsonArray elements = embeddedElements(page);
            for (int i = 0; i < elements.size(); i++) {
                result.add(elements.getJsonObject(i));
            }
            int total = page.getInt("total", elements.size());
            if (elements.isEmpty() || (offset * pageSize) >= total) {
                break;
            }
            offset++;
        }
        return result;
    }

    /**
     * Recreates non-routine work packages from {@code sourceProjectId} into {@code targetProjectId}
     * carrying ONLY {@code subject}, {@code _links.type}, and (when parent is also recreated) {@code _links.parent},
     * plus minimal defaults ONLY for fields explicitly flagged in OpenProject's {@code /work_packages/form}
     * {@code validationErrors} (so all optional dropdowns, custom fields, descriptions, dates, statuses,
     * progress, attachments, and comments stay 100% cleared).
     *
     * @return summary map with {@code source_total}, {@code skipped_routine}, {@code created}, {@code failed}, {@code last_error}
     */
    public Map<String, Object> recreateWorkPackagesTitleOnly(String baseUrl, String adminAuthHeader,
                                                             String sourceProjectId, String targetProjectId) throws Exception {
        String base = normalizeBaseUrl(baseUrl);
        List<JsonObject> sourceWps = listProjectWorkPackagesAllStatuses(base, adminAuthHeader, sourceProjectId);
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("source_total", sourceWps.size());
        summary.put("skipped_routine", 0);
        summary.put("created", 0);
        summary.put("failed", 0);
        summary.put("last_error", "");
        if (sourceWps.isEmpty()) {
            return summary;
        }

        JsonObject defaultType = resolveDefaultTaskType(base, adminAuthHeader, targetProjectId);
        String defaultTypeHref = "/api/v3/types/" + defaultType.getInt("id", 1);

        List<JsonObject> kept = new ArrayList<>();
        Set<String> keptOldIds = new HashSet<>();
        int skippedRoutine = 0;
        for (JsonObject wp : sourceWps) {
            String subject = wp.getString("subject", "").trim();
            if (subject.isEmpty()) {
                continue;
            }
            if (ROUTINE_SUBJECT_PREFIX.matcher(subject).find()) {
                skippedRoutine++;
                continue;
            }
            kept.add(wp);
            int id = wp.getInt("id", 0);
            if (id > 0) {
                keptOldIds.add(String.valueOf(id));
            }
        }
        summary.put("skipped_routine", skippedRoutine);
        if (kept.isEmpty()) {
            return summary;
        }

        Map<String, RequiredFieldDefaults> defaultsByType = new HashMap<>();
        Map<String, String> oldToNewId = new HashMap<>();
        List<JsonObject> remaining = new ArrayList<>(kept);
        int createdCount = 0;
        int failedCount = 0;
        String[] lastErrorHolder = new String[]{""};
        String postUrl = base + "/api/v3/projects/" + enc(targetProjectId) + "/work_packages?notify=false";

        // Multi-pass topological creation so parents are created before children
        while (!remaining.isEmpty()) {
            List<JsonObject> nextRemaining = new ArrayList<>();
            boolean madeProgress = false;
            for (JsonObject wp : remaining) {
                String parentOldId = extractLinkedId(wp, "parent");
                boolean waitForParent = !parentOldId.isEmpty()
                        && keptOldIds.contains(parentOldId)
                        && !oldToNewId.containsKey(parentOldId);
                if (waitForParent) {
                    nextRemaining.add(wp);
                    continue;
                }
                String newParentId = !parentOldId.isEmpty() ? oldToNewId.get(parentOldId) : null;
                String newId = createCleanWorkPackageTitleOnly(
                        base, targetProjectId, postUrl, adminAuthHeader, wp, defaultTypeHref, newParentId, defaultsByType, lastErrorHolder);
                if (!newId.isEmpty()) {
                    createdCount++;
                    int oldId = wp.getInt("id", 0);
                    if (oldId > 0) {
                        oldToNewId.put(String.valueOf(oldId), newId);
                    }
                } else {
                    failedCount++;
                }
                madeProgress = true;
            }
            if (!madeProgress) {
                // Break any cycle / orphaned hierarchy by creating remaining items at root level
                for (JsonObject wp : nextRemaining) {
                    String newId = createCleanWorkPackageTitleOnly(
                            base, targetProjectId, postUrl, adminAuthHeader, wp, defaultTypeHref, null, defaultsByType, lastErrorHolder);
                    if (!newId.isEmpty()) {
                        createdCount++;
                    } else {
                        failedCount++;
                    }
                }
                break;
            }
            remaining = nextRemaining;
        }
        summary.put("created", createdCount);
        summary.put("failed", failedCount);
        summary.put("last_error", lastErrorHolder[0]);
        return summary;
    }

    private static class RequiredFieldDefaults {
        final Map<String, JsonValue> properties = new LinkedHashMap<>();
        final Map<String, JsonValue> links = new LinkedHashMap<>();
    }

    private RequiredFieldDefaults getRequiredFieldDefaults(String base, String adminAuthHeader,
                                                           String targetProjectId, String typeHref,
                                                           Map<String, RequiredFieldDefaults> cache) {
        if (cache.containsKey(typeHref)) {
            return cache.get(typeHref);
        }
        RequiredFieldDefaults defs = new RequiredFieldDefaults();
        try {
            JsonObject probe = Json.createObjectBuilder()
                    .add("subject", "__clean_copy_probe__")
                    .add("_links", Json.createObjectBuilder()
                            .add("type", Json.createObjectBuilder().add("href", typeHref)))
                    .build();
            JsonObject form = postJson(base + "/api/v3/projects/" + enc(targetProjectId) + "/work_packages/form",
                    adminAuthHeader, probe);
            if (form.containsKey("_embedded") && form.get("_embedded").getValueType() == JsonValue.ValueType.OBJECT) {
                JsonObject emb = form.getJsonObject("_embedded");
                JsonObject errors = emb.containsKey("validationErrors") && emb.get("validationErrors").getValueType() == JsonValue.ValueType.OBJECT
                        ? emb.getJsonObject("validationErrors") : null;
                JsonObject schema = emb.containsKey("schema") && emb.get("schema").getValueType() == JsonValue.ValueType.OBJECT
                        ? emb.getJsonObject("schema") : null;
                if (errors != null && schema != null) {
                    for (String fieldKey : errors.keySet()) {
                        if ("subject".equals(fieldKey) || "type".equals(fieldKey) || "project".equals(fieldKey) || "parent".equals(fieldKey)) {
                            continue;
                        }
                        if (!schema.containsKey(fieldKey) || schema.get(fieldKey).getValueType() != JsonValue.ValueType.OBJECT) {
                            continue;
                        }
                        JsonObject fSchema = schema.getJsonObject(fieldKey);
                        String fType = fSchema.getString("type", "");
                        boolean isMulti = fType.startsWith("[]");
                        boolean isLinkLocation = "_links".equals(fSchema.getString("location", ""));

                        JsonArray allowed = null;
                        if (fSchema.containsKey("_embedded") && fSchema.get("_embedded").getValueType() == JsonValue.ValueType.OBJECT) {
                            JsonObject fEmb = fSchema.getJsonObject("_embedded");
                            if (fEmb.containsKey("allowedValues") && fEmb.get("allowedValues").getValueType() == JsonValue.ValueType.ARRAY) {
                                allowed = fEmb.getJsonArray("allowedValues");
                            }
                        }
                        if (allowed != null && !allowed.isEmpty()) {
                            JsonValue first = allowed.get(0);
                            if (first.getValueType() == JsonValue.ValueType.OBJECT) {
                                JsonObject firstObj = first.asJsonObject();
                                String href = extractLinkHref(firstObj, "self");
                                if (href.isEmpty()) {
                                    href = extractStringField(firstObj, "href");
                                }
                                if (!href.isEmpty()) {
                                    JsonObject linkRef = Json.createObjectBuilder().add("href", href).build();
                                    defs.links.put(fieldKey, isMulti
                                            ? Json.createArrayBuilder().add(linkRef).build()
                                            : linkRef);
                                    continue;
                                }
                            } else if (!isLinkLocation) {
                                defs.properties.put(fieldKey, first);
                                continue;
                            }
                        }
                        if (!isLinkLocation) {
                            if ("Integer".equalsIgnoreCase(fType) || "Float".equalsIgnoreCase(fType)) {
                                defs.properties.put(fieldKey, Json.createValue(0));
                            } else if ("Boolean".equalsIgnoreCase(fType)) {
                                defs.properties.put(fieldKey, JsonValue.FALSE);
                            } else if ("Date".equalsIgnoreCase(fType)) {
                                defs.properties.put(fieldKey, Json.createValue(LocalDate.now().toString()));
                            } else if ("Formattable".equalsIgnoreCase(fType)) {
                                defs.properties.put(fieldKey, Json.createObjectBuilder()
                                        .add("format", "markdown").add("raw", "-").build());
                            } else if ("String".equalsIgnoreCase(fType)) {
                                defs.properties.put(fieldKey, Json.createValue("-"));
                            }
                        }
                    }
                }
            }
        } catch (Exception ignored) {
            // /work_packages/form is optional; continue with minimal payload if unavailable
        }
        cache.put(typeHref, defs);
        return defs;
    }

    private String createCleanWorkPackageTitleOnly(String base, String targetProjectId, String postUrl,
                                                   String adminAuthHeader, JsonObject sourceWp,
                                                   String defaultTypeHref, String newParentId,
                                                   Map<String, RequiredFieldDefaults> defaultsCache,
                                                   String[] lastErrorHolder) {
        String subject = sourceWp.getString("subject", "").trim();
        String typeHref = extractLinkHref(sourceWp, "type");
        if (typeHref.isEmpty()) {
            typeHref = defaultTypeHref;
        }
        RequiredFieldDefaults defs = getRequiredFieldDefaults(base, adminAuthHeader, targetProjectId, typeHref, defaultsCache);
        try {
            JsonObject created = postJson(postUrl, adminAuthHeader, buildTitleOnlyWpPayload(subject, typeHref, newParentId, defs));
            int id = created.getInt("id", 0);
            return id > 0 ? String.valueOf(id) : "";
        } catch (Exception firstErr) {
            // Retry with default type and without parent if original type or parent constraint failed
            RequiredFieldDefaults fallbackDefs = getRequiredFieldDefaults(base, adminAuthHeader, targetProjectId, defaultTypeHref, defaultsCache);
            try {
                JsonObject created = postJson(postUrl, adminAuthHeader, buildTitleOnlyWpPayload(subject, defaultTypeHref, null, fallbackDefs));
                int id = created.getInt("id", 0);
                return id > 0 ? String.valueOf(id) : "";
            } catch (Exception secondErr) {
                lastErrorHolder[0] = truncate(secondErr.getMessage(), 240);
                return "";
            }
        }
    }

    private static JsonObject buildTitleOnlyWpPayload(String subject, String typeHref, String newParentId,
                                                      RequiredFieldDefaults defs) {
        JsonObjectBuilder links = Json.createObjectBuilder()
                .add("type", Json.createObjectBuilder().add("href", typeHref));
        if (!Strings.isNullOrEmpty(newParentId)) {
            links.add("parent", Json.createObjectBuilder().add("href", "/api/v3/work_packages/" + newParentId));
        }
        if (defs != null) {
            for (Map.Entry<String, JsonValue> e : defs.links.entrySet()) {
                links.add(e.getKey(), e.getValue());
            }
        }
        JsonObjectBuilder payload = Json.createObjectBuilder()
                .add("subject", subject);
        if (defs != null) {
            for (Map.Entry<String, JsonValue> e : defs.properties.entrySet()) {
                payload.add(e.getKey(), e.getValue());
            }
        }
        payload.add("_links", links);
        return payload.build();
    }

    private static String extractLinkHref(JsonObject obj, String linkKey) {
        if (obj == null || !obj.containsKey("_links") || obj.get("_links").getValueType() != JsonValue.ValueType.OBJECT) {
            return "";
        }
        JsonObject links = obj.getJsonObject("_links");
        if (!links.containsKey(linkKey) || links.get(linkKey).getValueType() != JsonValue.ValueType.OBJECT) {
            return "";
        }
        JsonObject linkObj = links.getJsonObject(linkKey);
        if (!linkObj.containsKey("href") || linkObj.get("href").getValueType() != JsonValue.ValueType.STRING) {
            return "";
        }
        return linkObj.getString("href", "").trim();
    }

    private static String extractLinkedId(JsonObject obj, String linkKey) {
        String href = extractLinkHref(obj, linkKey);
        if (href.isEmpty()) {
            return "";
        }
        int slash = href.lastIndexOf('/');
        return slash >= 0 ? href.substring(slash + 1).trim() : "";
    }

    /**
     * Resolves the best default Task type for a project:
     * 1) isDefault == true, 2) name equalsIgnoreCase "Task" / "任務", 3) first available type.
     */
    public JsonObject resolveDefaultTaskType(String baseUrl, String authHeader, String projectId) throws Exception {
        String url = normalizeBaseUrl(baseUrl) + "/api/v3/projects/" + enc(projectId) + "/types";
        JsonObject resp = getJson(url, authHeader);
        JsonArray types = embeddedElements(resp);
        if (types.isEmpty()) {
            throw new IllegalStateException("No work package types enabled in project " + projectId);
        }
        for (int i = 0; i < types.size(); i++) {
            JsonObject t = types.getJsonObject(i);
            if (t.getBoolean("isDefault", false)) {
                return t;
            }
        }
        for (int i = 0; i < types.size(); i++) {
            JsonObject t = types.getJsonObject(i);
            String name = t.getString("name", "").trim();
            if ("task".equalsIgnoreCase(name) || "任務".equals(name) || "任务".equals(name)) {
                return t;
            }
        }
        return types.getJsonObject(0);
    }

    /**
     * Fetches existing work package dedup keys in a project: {@code subjectLower + "|" + startYear}.
     */
    public Set<String> fetchExistingWorkPackageDedupKeys(String baseUrl, String authHeader, String projectId) throws Exception {
        String base = normalizeBaseUrl(baseUrl);
        Set<String> keys = new HashSet<>();
        int offset = 1;
        int pageSize = 500;
        String allStatusFilter = "[{\"status\":{\"operator\":\"*\",\"values\":[]}}]";
        for (int guard = 0; guard < 20; guard++) {
            String url = base + "/api/v3/projects/" + enc(projectId)
                    + "/work_packages?filters=" + enc(allStatusFilter)
                    + "&pageSize=" + pageSize + "&offset=" + offset;
            JsonObject page = getJson(url, authHeader);
            JsonArray elements = embeddedElements(page);
            for (int i = 0; i < elements.size(); i++) {
                JsonObject wp = elements.getJsonObject(i);
                String subject = wp.getString("subject", "").trim();
                String startDate = extractStringField(wp, "startDate");
                int yr = extractYear(startDate);
                if (yr <= 0) {
                    yr = extractYear(extractStringField(wp, "dueDate"));
                }
                if (yr <= 0) {
                    yr = extractYear(extractStringField(wp, "createdAt"));
                }
                if (!subject.isEmpty() && yr > 0) {
                    keys.add(buildDedupKey(subject, yr));
                }
            }
            int total = page.getInt("total", elements.size());
            if (elements.isEmpty() || (offset * pageSize) >= total) {
                break;
            }
            offset++;
        }
        return keys;
    }

    public static String buildDedupKey(String subject, int startYear) {
        return (subject == null ? "" : subject.trim().toLowerCase(Locale.ROOT)) + "|" + startYear;
    }

    /**
     * Creates a work package in the target project, assigned to {@code openProjectUserId}.
     */
    public JsonObject createWorkPackage(String baseUrl, String authHeader, String projectId,
                                        String typeHref, String subject, String description,
                                        LocalDate startDate, LocalDate dueDate,
                                        String openProjectUserId) throws Exception {
        String url = normalizeBaseUrl(baseUrl) + "/api/v3/projects/" + enc(projectId) + "/work_packages";
        JsonObjectBuilder links = Json.createObjectBuilder()
                .add("type", Json.createObjectBuilder().add("href", typeHref));
        if (!Strings.isNullOrEmpty(openProjectUserId)) {
            links.add("assignee", Json.createObjectBuilder().add("href", "/api/v3/users/" + openProjectUserId));
        }

        JsonObjectBuilder payload = Json.createObjectBuilder()
                .add("subject", subject)
                .add("description", Json.createObjectBuilder()
                        .add("format", "markdown")
                        .add("raw", Strings.nullToEmpty(description)))
                .add("_links", links);
        if (startDate != null) {
            payload.add("startDate", startDate.toString());
        }
        if (dueDate != null) {
            payload.add("dueDate", dueDate.toString());
        }

        return postJson(url, authHeader, payload.build());
    }

    /**
     * Ensures a year-scoped native 4-column OpenProject Board (Weekly / Monthly / Quarterly / Yearly,
     * open-only {@code status='o'}) exists for the given project and year.
     * Reuses an existing board with the same yearly name if already present.
     *
     * @return map with {@code board_id}, {@code board_url}, {@code board_year}, {@code board_name}, {@code created}
     */
    public Map<String, Object> ensureNativeRoutineBoard(String baseUrl, String adminAuthHeader,
                                                        String projectId, String projectIdentifier,
                                                        String boardName, int year) throws Exception {
        String base = normalizeBaseUrl(baseUrl);
        String slug = !Strings.isNullOrEmpty(projectIdentifier) ? projectIdentifier : projectId;
        String scopePage = "/projects/" + slug + "/boards";
        String targetBoardName = PerennialCalendarGenerator.formatYearlyBoardName(boardName, year);

        String[][] cols = new String[][]{
                {"每週 (W)", PerennialCalendarGenerator.subjectPrefix(year, PerennialCalendarGenerator.PERIOD_WEEKLY)},
                {"每月 (M)", PerennialCalendarGenerator.subjectPrefix(year, PerennialCalendarGenerator.PERIOD_MONTHLY)},
                {"每季 (Q)", PerennialCalendarGenerator.subjectPrefix(year, PerennialCalendarGenerator.PERIOD_QUARTERLY)},
                {"每年 (Y)", PerennialCalendarGenerator.subjectPrefix(year, PerennialCalendarGenerator.PERIOD_YEARLY)}
        };

        // 1. Check if board already exists on this project
        String filters = "[{\"scope\":{\"operator\":\"=\",\"values\":[\"" + escapeJsonStr(scopePage) + "\"]}}]";
        JsonObject existingGrids = getJson(base + "/api/v3/grids?filters=" + enc(filters), adminAuthHeader);
        JsonArray gridElements = embeddedElements(existingGrids);
        for (int i = 0; i < gridElements.size(); i++) {
            JsonObject g = gridElements.getJsonObject(i);
            String name = g.getString("name", "").trim();
            if (targetBoardName.equalsIgnoreCase(name)) {
                String gid = String.valueOf(g.getInt("id", 0));
                repairExistingBoardWidgetFiltersIfEmpty(base, adminAuthHeader, gid, g, cols);
                ensureYearlyClosedWorkPackagesViewQuietly(base, adminAuthHeader, projectId, slug, year);
                Map<String, Object> res = new LinkedHashMap<>();
                res.put("board_id", gid);
                res.put("board_url", base + "/projects/" + slug + "/boards/" + gid);
                res.put("board_year", year);
                res.put("board_name", targetBoardName);
                res.put("created", false);
                return res;
            }
        }

        // 2. Create 4 open-only queries (Weekly, Monthly, Quarterly, Yearly)
        JsonArrayBuilder widgetsArr = Json.createArrayBuilder();
        for (int idx = 0; idx < cols.length; idx++) {
            String colTitle = cols[idx][0];
            String marker = cols[idx][1];
            JsonObject queryPayload = Json.createObjectBuilder()
                    .add("name", targetBoardName + " - " + colTitle)
                    .add("public", true)
                    .add("hidden", true)
                    .add("_links", Json.createObjectBuilder()
                            .add("project", Json.createObjectBuilder()
                                    .add("href", "/api/v3/projects/" + projectId)))
                    .add("filters", Json.createArrayBuilder()
                            .add(Json.createObjectBuilder()
                                    .add("_links", Json.createObjectBuilder()
                                            .add("filter", Json.createObjectBuilder().add("href", "/api/v3/queries/filters/status"))
                                            .add("operator", Json.createObjectBuilder().add("href", "/api/v3/queries/operators/o"))
                                            .add("values", Json.createArrayBuilder())))
                            .add(Json.createObjectBuilder()
                                    .add("_links", Json.createObjectBuilder()
                                            .add("filter", Json.createObjectBuilder().add("href", "/api/v3/queries/filters/subject"))
                                            .add("operator", Json.createObjectBuilder().add("href", "/api/v3/queries/operators/~")))
                                    .add("values", Json.createArrayBuilder().add(marker))))
                    .build();

            JsonObject createdQuery = postJson(base + "/api/v3/queries",
                    adminAuthHeader, queryPayload);
            int queryId = createdQuery.getInt("id", 0);

            widgetsArr.add(Json.createObjectBuilder()
                    .add("_type", "GridWidget")
                    .add("identifier", "work_package_query")
                    .add("startRow", 1)
                    .add("endRow", 2)
                    .add("startColumn", idx + 1)
                    .add("endColumn", idx + 2)
                    .add("options", Json.createObjectBuilder()
                            .add("queryId", String.valueOf(queryId))
                            .add("filters", buildWidgetFilters(marker))));
        }

        // 3. Create the Board Grid
        JsonObject gridPayload = Json.createObjectBuilder()
                .add("name", targetBoardName)
                .add("rowCount", 1)
                .add("columnCount", cols.length)
                .add("options", Json.createObjectBuilder().add("type", "free"))
                .add("widgets", widgetsArr)
                .add("_links", Json.createObjectBuilder()
                        .add("scope", Json.createObjectBuilder().add("href", scopePage)))
                .build();

        JsonObject createdGrid = postJson(base + "/api/v3/grids", adminAuthHeader, gridPayload);
        String gridId = String.valueOf(createdGrid.getInt("id", 0));

        ensureYearlyClosedWorkPackagesViewQuietly(base, adminAuthHeader, projectId, slug, year);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("board_id", gridId);
        res.put("board_url", base + "/projects/" + slug + "/boards/" + gridId);
        res.put("board_year", year);
        res.put("board_name", targetBoardName);
        res.put("created", true);
        return res;
    }

    private JsonObject getJson(String url, String authHeader) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url))
                .timeout(REQUEST_TIMEOUT)
                .header("Accept", "application/hal+json, application/json")
                .GET();
        if (!Strings.isNullOrEmpty(authHeader)) {
            b.header("Authorization", authHeader);
        }
        HttpResponse<String> resp = http.send(b.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("OpenProject GET " + url + " failed (HTTP " + resp.statusCode() + "): " + truncate(resp.body(), 300));
        }
        return parseJsonObject(resp.body());
    }

    private void ensureYearlyClosedWorkPackagesViewQuietly(String base, String adminAuthHeader,
                                                           String projectId, String projectSlug, int year) {
        try {
            ensureYearlyWorkPackagesView(base, adminAuthHeader, projectId, projectSlug, year, "o", "opened");
        } catch (Exception ignored) {
            // Do not fail board creation if opened view creation fails
        }
        try {
            ensureYearlyWorkPackagesView(base, adminAuthHeader, projectId, projectSlug, year, "c", "closed");
        } catch (Exception ignored) {
            // Do not fail board creation if closed view creation fails
        }
    }

    /**
     * Ensures a project-scoped public ({@code public=true, hidden=false}) Work Packages view named
     * {@code "{year} {suffix}"} (e.g. {@code "2026 opened"} or {@code "2026 closed"}) exists for the given
     * private project, filtering {@code status = statusOperator} ({@code "o"} or {@code "c"}) and
     * {@code startDate} within {@code {year}-01-01 .. {year}-12-31}.
     */
    public Map<String, Object> ensureYearlyWorkPackagesView(String baseUrl, String adminAuthHeader,
                                                            String projectId, String projectIdentifier,
                                                            int year, String statusOperator, String suffix) throws Exception {
        String base = normalizeBaseUrl(baseUrl);
        String slug = !Strings.isNullOrEmpty(projectIdentifier) ? projectIdentifier : projectId;
        String viewName = year + " " + suffix;

        // 1. Check if a Views::WorkPackagesTable with this name already exists on the project
        String filters = "[{\"project\":{\"operator\":\"=\",\"values\":[\"" + escapeJsonStr(projectId) + "\"]}}]";
        JsonObject existing = getJson(base + "/api/v3/views?filters=" + enc(filters) + "&pageSize=200", adminAuthHeader);
        JsonArray elements = embeddedElements(existing);
        for (int i = 0; i < elements.size(); i++) {
            JsonObject v = elements.getJsonObject(i);
            String type = v.getString("_type", "");
            String name = v.getString("name", "").trim();
            if ("Views::WorkPackagesTable".equals(type) && viewName.equals(name)) {
                String vid = String.valueOf(v.getInt("id", 0));
                String qHref = v.containsKey("_links") && v.getJsonObject("_links").containsKey("query")
                        ? v.getJsonObject("_links").getJsonObject("query").getString("href", "") : "";
                String qid = qHref.contains("/") ? qHref.substring(qHref.lastIndexOf('/') + 1) : vid;
                Map<String, Object> res = new LinkedHashMap<>();
                res.put("view_id", vid);
                res.put("view_url", base + "/projects/" + slug + "/work_packages?query_id=" + qid);
                res.put("created", false);
                return res;
            }
        }

        // 2. Create project-scoped public work packages query for this year & status
        JsonObject queryPayload = Json.createObjectBuilder()
                .add("name", viewName)
                .add("public", true)
                .add("hidden", false)
                .add("_links", Json.createObjectBuilder()
                        .add("project", Json.createObjectBuilder()
                                .add("href", "/api/v3/projects/" + projectId)))
                .add("filters", Json.createArrayBuilder()
                        .add(Json.createObjectBuilder()
                                .add("_links", Json.createObjectBuilder()
                                        .add("filter", Json.createObjectBuilder().add("href", "/api/v3/queries/filters/status"))
                                        .add("operator", Json.createObjectBuilder().add("href", "/api/v3/queries/operators/" + statusOperator))
                                        .add("values", Json.createArrayBuilder())))
                        .add(Json.createObjectBuilder()
                                .add("_links", Json.createObjectBuilder()
                                        .add("filter", Json.createObjectBuilder().add("href", "/api/v3/queries/filters/startDate"))
                                        .add("operator", Json.createObjectBuilder().add("href", "/api/v3/queries/operators/%3C%3Ed")))
                                .add("values", Json.createArrayBuilder()
                                        .add(year + "-01-01")
                                        .add(year + "-12-31"))))
                .build();

        JsonObject createdQuery = postJson(base + "/api/v3/queries", adminAuthHeader, queryPayload);
        String qid = String.valueOf(createdQuery.getInt("id", 0));

        // 3. Register the query as a visible WorkPackagesTable View so it appears in the left Work Packages menu
        JsonObject viewPayload = Json.createObjectBuilder()
                .add("_links", Json.createObjectBuilder()
                        .add("query", Json.createObjectBuilder()
                                .add("href", "/api/v3/queries/" + qid)))
                .build();
        JsonObject createdView = postJson(base + "/api/v3/views/work_packages_table", adminAuthHeader, viewPayload);
        String vid = String.valueOf(createdView.getInt("id", 0));

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("view_id", vid);
        res.put("view_url", base + "/projects/" + slug + "/work_packages?query_id=" + qid);
        res.put("created", true);
        return res;
    }

    private static JsonArray buildWidgetFilters(String subjectPrefix) {
        return Json.createArrayBuilder()
                .add(Json.createObjectBuilder()
                        .add("status", Json.createObjectBuilder()
                                .add("operator", "o")
                                .add("values", Json.createArrayBuilder())))
                .add(Json.createObjectBuilder()
                        .add("subject", Json.createObjectBuilder()
                                .add("operator", "~")
                                .add("values", Json.createArrayBuilder().add(subjectPrefix))))
                .build();
    }

    /**
     * Self-heals existing routine boards whose 4 period widgets have empty {@code options.filters: []}
     * or legacy {@code search} filters instead of {@code subject ~ "{year}-W|M|Q|Y{year}"}.
     */
    private void repairExistingBoardWidgetFiltersIfEmpty(String base, String adminAuthHeader,
                                                         String gridId, JsonObject existingGrid,
                                                         String[][] cols) throws Exception {
        if (!existingGrid.containsKey("widgets") || existingGrid.get("widgets").getValueType() != JsonValue.ValueType.ARRAY) {
            return;
        }
        JsonArray widgets = existingGrid.getJsonArray("widgets");
        boolean needsRepair = false;
        JsonArrayBuilder rebuilt = Json.createArrayBuilder();
        for (int i = 0; i < widgets.size(); i++) {
            JsonObject w = widgets.getJsonObject(i);
            String ident = w.getString("identifier", "");
            int startCol = w.getInt("startColumn", 0);
            JsonObject opts = w.containsKey("options") && w.get("options").getValueType() == JsonValue.ValueType.OBJECT
                    ? w.getJsonObject("options") : null;
            boolean missingOrLegacyFilter = false;
            if (opts != null) {
                if (!opts.containsKey("filters") || opts.get("filters").getValueType() != JsonValue.ValueType.ARRAY
                        || opts.getJsonArray("filters").isEmpty()) {
                    missingOrLegacyFilter = true;
                } else {
                    JsonArray fl = opts.getJsonArray("filters");
                    boolean hasSubject = false;
                    for (int fIdx = 0; fIdx < fl.size(); fIdx++) {
                        if (fl.get(fIdx).getValueType() == JsonValue.ValueType.OBJECT
                                && fl.getJsonObject(fIdx).containsKey("subject")) {
                            hasSubject = true;
                            break;
                        }
                    }
                    if (!hasSubject) {
                        missingOrLegacyFilter = true;
                    }
                }
            }
            if ("work_package_query".equals(ident) && startCol >= 1 && startCol <= cols.length && missingOrLegacyFilter) {
                needsRepair = true;
                JsonObjectBuilder newOpts = Json.createObjectBuilder();
                for (Map.Entry<String, JsonValue> e : opts.entrySet()) {
                    if (!"filters".equals(e.getKey())) {
                        newOpts.add(e.getKey(), e.getValue());
                    }
                }
                newOpts.add("filters", buildWidgetFilters(cols[startCol - 1][1]));

                JsonObjectBuilder newWidget = Json.createObjectBuilder();
                for (Map.Entry<String, JsonValue> e : w.entrySet()) {
                    if ("options".equals(e.getKey())) {
                        newWidget.add("options", newOpts);
                    } else {
                        newWidget.add(e.getKey(), e.getValue());
                    }
                }
                rebuilt.add(newWidget);
            } else {
                rebuilt.add(w);
            }
        }
        if (!needsRepair) {
            return;
        }
        JsonObjectBuilder patchPayload = Json.createObjectBuilder()
                .add("name", existingGrid.getString("name", ""))
                .add("rowCount", existingGrid.getInt("rowCount", 1))
                .add("columnCount", existingGrid.getInt("columnCount", cols.length))
                .add("widgets", rebuilt);
        if (existingGrid.containsKey("options") && existingGrid.get("options").getValueType() == JsonValue.ValueType.OBJECT) {
            patchPayload.add("options", existingGrid.getJsonObject("options"));
        }
        patchJson(base + "/api/v3/grids/" + enc(gridId), adminAuthHeader, patchPayload.build());
    }

    private JsonObject patchJson(String url, String authHeader, JsonObject body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url))
                .timeout(REQUEST_TIMEOUT)
                .header("Content-Type", "application/json")
                .header("Accept", "application/hal+json, application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(body.toString(), StandardCharsets.UTF_8));
        if (!Strings.isNullOrEmpty(authHeader)) {
            b.header("Authorization", authHeader);
        }
        HttpResponse<String> resp = http.send(b.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("OpenProject PATCH " + url + " failed (HTTP " + resp.statusCode() + "): " + truncate(resp.body(), 300));
        }
        return parseJsonObject(resp.body());
    }

    private JsonObject postJson(String url, String authHeader, JsonObject body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url))
                .timeout(REQUEST_TIMEOUT)
                .header("Content-Type", "application/json")
                .header("Accept", "application/hal+json, application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body.toString(), StandardCharsets.UTF_8));
        if (!Strings.isNullOrEmpty(authHeader)) {
            b.header("Authorization", authHeader);
        }
        HttpResponse<String> resp = http.send(b.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("OpenProject POST " + url + " failed (HTTP " + resp.statusCode() + "): " + truncate(resp.body(), 300));
        }
        return parseJsonObject(resp.body());
    }

    private static JsonArray embeddedElements(JsonObject hal) {
        if (hal != null && hal.containsKey("_embedded") && hal.get("_embedded").getValueType() == JsonValue.ValueType.OBJECT) {
            JsonObject emb = hal.getJsonObject("_embedded");
            if (emb.containsKey("elements") && emb.get("elements").getValueType() == JsonValue.ValueType.ARRAY) {
                return emb.getJsonArray("elements");
            }
        }
        return Json.createArrayBuilder().build();
    }

    private static JsonObject parseJsonObject(String raw) {
        if (Strings.isNullOrEmpty(raw)) {
            return Json.createObjectBuilder().build();
        }
        try (JsonReader r = Json.createReader(new StringReader(raw))) {
            return r.readObject();
        }
    }

    private static String extractStringField(JsonObject obj, String key) {
        if (obj == null || !obj.containsKey(key) || obj.get(key).getValueType() != JsonValue.ValueType.STRING) {
            return "";
        }
        return obj.getString(key, "");
    }

    private static int extractYear(String isoDate) {
        if (isoDate == null || isoDate.length() < 4) {
            return 0;
        }
        try {
            return Integer.parseInt(isoDate.substring(0, 4));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static String enc(String s) {
        return URLEncoder.encode(Strings.nullToEmpty(s), StandardCharsets.UTF_8);
    }

    private static String escapeJsonStr(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max) + "..." : s;
    }
}
