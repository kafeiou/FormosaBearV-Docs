package com.sismics.docs.core.util.plugin;

import com.google.common.base.Strings;
import com.sismics.docs.core.constant.AclType;
import com.sismics.docs.core.constant.PermType;
import com.sismics.docs.core.dao.AclDao;
import com.sismics.docs.core.dao.PluginDao;
import com.sismics.docs.core.dao.PluginDataDao;
import com.sismics.docs.core.dao.PluginTagDao;
import com.sismics.docs.core.dao.TagDao;
import com.sismics.docs.core.dao.criteria.TagCriteria;
import com.sismics.docs.core.dao.dto.TagDto;
import com.sismics.docs.core.model.jpa.Acl;
import com.sismics.docs.core.model.jpa.Plugin;
import com.sismics.docs.core.model.jpa.PluginTag;
import com.sismics.docs.core.model.jpa.Tag;
import com.sismics.docs.core.util.DirectoryUtil;
import com.sismics.docs.core.util.plugin.exam.ExamPluginHandler;
import com.sismics.docs.core.util.plugin.openproject.OpenProjectPluginHandler;
import jakarta.json.Json;
import jakarta.json.JsonArrayBuilder;
import jakarta.json.JsonObject;
import jakarta.json.JsonObjectBuilder;
import jakarta.json.JsonReader;
import jakarta.json.JsonValue;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.StringReader;
import java.net.JarURLConnection;
import java.net.URISyntaxException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.jar.JarEntry;
import java.util.jar.JarFile;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Central official built-in plugin catalog, lazy registration lifecycle, protected-tag management,
 * handler registry, and secret-field masking service.
 */
public class PluginService {
    private static final Logger log = LoggerFactory.getLogger(PluginService.class);
    private static final String PLUGINS_RESOURCE_DIR = "plugins";
    private static final String PLUGIN_ZIP_PREFIX = "plugin-";
    private static final String PLUGIN_ZIP_SUFFIX = ".zip";

    private static final Map<String, PluginHandler> HANDLERS = new LinkedHashMap<>();

    static {
        registerHandler(new ExamPluginHandler());
        registerHandler(new OpenProjectPluginHandler());
    }

    /**
     * Descriptor for an official plugin archive bundled in {@code classpath:plugins/plugin-*.zip}.
     */
    public static final class BundledPluginEntry {
        private final String fileName;
        private final String resourcePath;
        private final PluginManifest manifest;

        public BundledPluginEntry(String fileName, String resourcePath, PluginManifest manifest) {
            this.fileName = fileName;
            this.resourcePath = resourcePath;
            this.manifest = manifest;
        }

        public String getFileName() {
            return fileName;
        }

        public String getResourcePath() {
            return resourcePath;
        }

        public PluginManifest getManifest() {
            return manifest;
        }
    }

    public static void registerHandler(PluginHandler handler) {
        HANDLERS.put(handler.getId(), handler);
    }

    public static PluginHandler getHandler(String handlerId) {
        if (Strings.isNullOrEmpty(handlerId)) {
            return null;
        }
        return HANDLERS.get(handlerId.trim());
    }

    /**
     * Discovers all official built-in plugin archives bundled under {@code classpath:plugins/plugin-*.zip}.
     * Pure read-only scan with zero database writes.
     */
    public static List<BundledPluginEntry> listBundledPlugins() {
        List<BundledPluginEntry> entries = new ArrayList<>();
        Set<String> zipNames = discoverBundledPluginZips();
        ClassLoader cl = PluginService.class.getClassLoader();
        for (String fileName : zipNames) {
            String resourcePath = PLUGINS_RESOURCE_DIR + "/" + fileName;
            try (InputStream is = cl.getResourceAsStream(resourcePath)) {
                if (is == null) {
                    continue;
                }
                PluginManifest manifest = readManifestFromZip(is);
                if (manifest != null) {
                    entries.add(new BundledPluginEntry(fileName, resourcePath, manifest));
                }
            } catch (Exception e) {
                log.warn("Failed to read manifest from bundled plugin {}", resourcePath, e);
            }
        }
        return entries;
    }

    public static Optional<BundledPluginEntry> findBundledPlugin(String pluginId) {
        if (Strings.isNullOrEmpty(pluginId)) {
            return Optional.empty();
        }
        for (BundledPluginEntry entry : listBundledPlugins()) {
            if (pluginId.equals(entry.getManifest().getId())) {
                return Optional.of(entry);
            }
        }
        return Optional.empty();
    }

    /**
     * Compares two dotted numeric version strings (e.g. "1.3.10" &gt; "1.3.3").
     */
    public static int compareVersions(String v1, String v2) {
        String s1 = Strings.nullToEmpty(v1).trim();
        String s2 = Strings.nullToEmpty(v2).trim();
        if (s1.equals(s2)) {
            return 0;
        }
        String[] p1 = s1.split("[^0-9]+");
        String[] p2 = s2.split("[^0-9]+");
        int max = Math.max(p1.length, p2.length);
        for (int i = 0; i < max; i++) {
            int n1 = (i < p1.length && !p1[i].isEmpty()) ? Integer.parseInt(p1[i]) : 0;
            int n2 = (i < p2.length && !p2[i].isEmpty()) ? Integer.parseInt(p2[i]) : 0;
            if (n1 != n2) {
                return Integer.compare(n1, n2);
            }
        }
        return s1.compareTo(s2);
    }

    public static boolean isUpgradeAvailable(String installedVersion, String bundledVersion) {
        if (Strings.isNullOrEmpty(installedVersion) || Strings.isNullOrEmpty(bundledVersion)) {
            return false;
        }
        return compareVersions(bundledVersion, installedVersion) > 0;
    }

    private static void validatePluginId(String pluginId) {
        if (Strings.isNullOrEmpty(pluginId) || !pluginId.matches("[a-z0-9\\-]+")) {
            throw new IllegalArgumentException("Invalid plugin id");
        }
    }

    /**
     * Enables an official built-in plugin using lazy registration:
     * <ul>
     *   <li>First-time enable extracts the bundled archive, registers {@code T_PLUGIN}, creates protected tags,
     *       marks it enabled, and invokes {@link PluginHandler#onEnabled(String)}.</li>
     *   <li>Re-enabling a previously disabled plugin ensures assets are present, recreates protected tags,
     *       marks it enabled, and invokes {@link PluginHandler#onEnabled(String)}.</li>
     * </ul>
     */
    public static Plugin enableOfficialPlugin(String pluginId, String actorUserId) throws IOException {
        validatePluginId(pluginId);
        PluginDao pluginDao = new PluginDao();
        Plugin existing = pluginDao.getById(pluginId);
        Optional<BundledPluginEntry> bundledOpt = findBundledPlugin(pluginId);

        if (existing == null) {
            BundledPluginEntry bundled = bundledOpt.orElseThrow(
                    () -> new IllegalArgumentException("Official built-in plugin not found: " + pluginId));
            PluginManifest manifest = extractBundledPlugin(bundled);
            Plugin saved = registerOrUpgrade(manifest, actorUserId, true);
            pluginDao.setEnabled(pluginId, true);
            saved.setEnabled(true);
            onEnabled(saved, actorUserId);
            return saved;
        }

        // Ensure extracted assets exist on disk (e.g., fresh container volume)
        Path pluginDir = DirectoryUtil.getPluginDirectory().resolve(pluginId);
        if (!Files.exists(pluginDir) && bundledOpt.isPresent()) {
            extractBundledPlugin(bundledOpt.get());
        }

        // Reconcile / recreate protected tags (deleted when disabled under Mode B)
        PluginManifest manifestForTags = !Strings.isNullOrEmpty(existing.getManifest())
                ? PluginManifest.parse(existing.getManifest())
                : (bundledOpt.isPresent() ? bundledOpt.get().getManifest() : null);
        if (manifestForTags != null) {
            reconcileProtectedTags(manifestForTags, existing.getId(), actorUserId);
        }

        pluginDao.setEnabled(pluginId, true);
        existing.setEnabled(true);
        onEnabled(existing, actorUserId);
        return existing;
    }

    /**
     * Disables an official plugin (Mode B): sets {@code enabled = false} and removes its fixed
     * protected tags ({@code T_PLUGIN_TAG} and corresponding {@code T_TAG}), while preserving
     * {@code T_PLUGIN_DATA} historical business records and ordinary document tags.
     */
    public static void disableOfficialPlugin(String pluginId, String actorUserId) {
        PluginDao pluginDao = new PluginDao();
        Plugin existing = pluginDao.getById(pluginId);
        if (existing == null) {
            throw new IllegalArgumentException("Plugin is not installed: " + pluginId);
        }

        pluginDao.setEnabled(pluginId, false);

        PluginTagDao pluginTagDao = new PluginTagDao();
        List<PluginTag> protectedTags = pluginTagDao.findByPluginId(pluginId);
        pluginTagDao.deleteByPluginId(pluginId);

        TagDao tagDao = new TagDao();
        for (PluginTag pt : protectedTags) {
            Tag tag = tagDao.getById(pt.getTagId());
            if (tag != null && tag.getDeleteDate() == null) {
                tagDao.delete(pt.getTagId(), actorUserId);
            }
        }

        PluginHandler handler = getHandler(existing.getHandler());
        if (handler != null) {
            try {
                handler.onDisabled(actorUserId);
            } catch (Exception e) {
                log.error("Error running onDisabled hook for plugin {}", pluginId, e);
            }
        }
    }

    /**
     * Manually upgrades an already-registered official plugin to the bundled version in the WAR/image.
     * Re-extracts assets cleanly, updates {@code T_PLUGIN} metadata (preserving enabled state),
     * reconciles protected tags if enabled, and invokes {@link PluginHandler#onUpgraded}.
     */
    public static Plugin upgradeOfficialPlugin(String pluginId, String actorUserId) throws IOException {
        PluginDao pluginDao = new PluginDao();
        Plugin existing = pluginDao.getById(pluginId);
        if (existing == null) {
            throw new IllegalArgumentException("Plugin is not installed: " + pluginId);
        }
        BundledPluginEntry bundled = findBundledPlugin(pluginId).orElseThrow(
                () -> new IllegalArgumentException("Official built-in plugin not found: " + pluginId));

        String fromVersion = Strings.nullToEmpty(existing.getVersion());
        boolean wasEnabled = existing.isEnabled();
        PluginManifest manifest = extractBundledPlugin(bundled);
        Plugin saved = registerOrUpgrade(manifest, actorUserId, wasEnabled);
        saved.setEnabled(wasEnabled);

        PluginHandler handler = getHandler(saved.getHandler());
        if (handler != null) {
            try {
                handler.onUpgraded(fromVersion, manifest.getVersion(), actorUserId);
            } catch (Exception e) {
                log.error("Error running onUpgraded hook for plugin {} ({} -> {})",
                        pluginId, fromVersion, manifest.getVersion(), e);
            }
        }
        return saved;
    }

    /**
     * Installs or upgrades a plugin from its parsed manifest and optionally binds declared protected tags.
     */
    public static Plugin registerOrUpgrade(PluginManifest manifest, String installerUserId) {
        return registerOrUpgrade(manifest, installerUserId, true);
    }

    public static Plugin registerOrUpgrade(PluginManifest manifest, String installerUserId, boolean bindProtectedTags) {
        PluginDao pluginDao = new PluginDao();
        Plugin existing = pluginDao.getById(manifest.getId());

        Plugin plugin = new Plugin();
        plugin.setId(manifest.getId());
        plugin.setName(manifest.getName());
        plugin.setVersion(manifest.getVersion());
        plugin.setDescription(manifest.getDescription());
        plugin.setEntry(manifest.getEntry());
        plugin.setNavLabel(manifest.getNavLabel());
        plugin.setNavIcon(manifest.getNavIcon());
        plugin.setHandler(manifest.getHandler());
        plugin.setManifest(manifest.getRawJson());
        // Preserve enabled state on upgrade; new installs default to disabled until enabled
        plugin.setEnabled(existing != null && existing.isEnabled());
        Plugin saved = pluginDao.createOrUpdate(plugin);

        if (bindProtectedTags) {
            reconcileProtectedTags(manifest, saved.getId(), installerUserId);
        }
        return saved;
    }

    private static void reconcileProtectedTags(PluginManifest manifest, String pluginId, String actorUserId) {
        PluginTagDao pluginTagDao = new PluginTagDao();
        pluginTagDao.deleteByPluginId(pluginId);
        TagDao tagDao = new TagDao();
        AclDao aclDao = new AclDao();
        for (PluginManifest.ProtectedTagSpec spec : manifest.getProtectedTags()) {
            TagDto existingTag = tagDao.findByCriteria(new TagCriteria(), null).stream()
                    .filter(t -> t.getParentId() == null && spec.getName().equals(t.getName()))
                    .findFirst()
                    .orElse(null);
            String tagId;
            if (existingTag == null) {
                Tag newTag = new Tag();
                newTag.setName(spec.getName());
                newTag.setColor(spec.getColor());
                newTag.setDescription(spec.getDescription());
                newTag.setUserId(actorUserId);
                newTag.setInheritAcl(true);
                newTag.setHidden(spec.isHidden());
                tagId = tagDao.create(newTag, actorUserId);

                Acl readAcl = new Acl();
                readAcl.setType(AclType.USER);
                readAcl.setPerm(PermType.READ);
                readAcl.setSourceId(tagId);
                readAcl.setTargetId(actorUserId);
                aclDao.create(readAcl, actorUserId);

                Acl writeAcl = new Acl();
                writeAcl.setType(AclType.USER);
                writeAcl.setPerm(PermType.WRITE);
                writeAcl.setSourceId(tagId);
                writeAcl.setTargetId(actorUserId);
                aclDao.create(writeAcl, actorUserId);
            } else {
                tagId = existingTag.getId();
                Tag tagEntity = tagDao.getById(tagId);
                if (tagEntity != null) {
                    boolean changed = false;
                    if (tagEntity.isHidden() != spec.isHidden()) {
                        tagEntity.setHidden(spec.isHidden());
                        changed = true;
                    }
                    if (spec.getDescription() != null
                            && (tagEntity.getDescription() == null || tagEntity.getDescription().trim().isEmpty())) {
                        tagEntity.setDescription(spec.getDescription());
                        changed = true;
                    }
                    if (changed) {
                        tagDao.update(tagEntity, actorUserId);
                    }
                }
            }
            PluginTag pt = new PluginTag();
            pt.setPluginId(pluginId);
            pt.setTagId(tagId);
            pt.setRole(spec.getRole());
            pluginTagDao.create(pt);
        }
    }

    private static PluginManifest extractBundledPlugin(BundledPluginEntry bundled) throws IOException {
        ClassLoader cl = PluginService.class.getClassLoader();
        try (InputStream is = cl.getResourceAsStream(bundled.getResourcePath())) {
            if (is == null) {
                throw new IOException("Bundled plugin resource missing: " + bundled.getResourcePath());
            }
            return PluginPackageUtil.installPackage(is);
        }
    }

    /**
     * Triggers the handler's {@link PluginHandler#onEnabled(String)} lifecycle hook when a plugin is enabled.
     */
    public static void onEnabled(Plugin plugin, String installerUserId) {
        if (plugin == null) {
            return;
        }
        PluginHandler handler = getHandler(plugin.getHandler());
        if (handler != null) {
            try {
                handler.onEnabled(installerUserId);
            } catch (Exception e) {
                log.error("Error running onEnabled hook for plugin {}", plugin.getId(), e);
            }
        }
    }

    /**
     * Checks all enabled plugins' handlers to see if any plugin data actively references the given tagId.
     */
    public static Optional<String> findTagReferenceReason(String tagId) {
        if (Strings.isNullOrEmpty(tagId)) {
            return Optional.empty();
        }
        List<Plugin> installed = new PluginDao().findEnabled();
        for (Plugin p : installed) {
            PluginHandler handler = getHandler(p.getHandler());
            if (handler != null) {
                Optional<String> reason = handler.findTagReferenceReason(tagId);
                if (reason.isPresent()) {
                    return reason;
                }
            }
        }
        return Optional.empty();
    }

    /**
     * Masks secret fields (keys starting with '_' or 'secret_' or 'correct_') for non-admin callers.
     */
    public static String maskSecretJsonIfNeeded(String rawJson, boolean isAdmin) {
        if (isAdmin || Strings.isNullOrEmpty(rawJson)) {
            return rawJson;
        }
        try (JsonReader reader = Json.createReader(new StringReader(rawJson))) {
            JsonValue val = reader.readValue();
            return maskValue(val).toString();
        } catch (Exception e) {
            return rawJson;
        }
    }

    private static JsonValue maskValue(JsonValue val) {
        if (val instanceof JsonObject) {
            JsonObject obj = (JsonObject) val;
            JsonObjectBuilder b = Json.createObjectBuilder();
            for (String k : obj.keySet()) {
                String lower = k.toLowerCase();
                if (k.startsWith("_") || lower.startsWith("secret_") || lower.startsWith("correct_")) {
                    continue;
                }
                b.add(k, maskValue(obj.get(k)));
            }
            return b.build();
        }
        if (val instanceof jakarta.json.JsonArray) {
            JsonArrayBuilder arr = Json.createArrayBuilder();
            for (JsonValue item : (jakarta.json.JsonArray) val) {
                arr.add(maskValue(item));
            }
            return arr.build();
        }
        return val;
    }

    public static List<PluginTag> getProtectedTags(String pluginId) {
        return new PluginTagDao().findByPluginId(pluginId);
    }

    private static PluginManifest readManifestFromZip(InputStream is) throws IOException {
        try (ZipInputStream zis = new ZipInputStream(is, StandardCharsets.UTF_8)) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                String name = entry.getName().replace('\\', '/');
                while (name.startsWith("./")) {
                    name = name.substring(2);
                }
                if (!entry.isDirectory() && "plugin.json".equals(name)) {
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    byte[] buf = new byte[4096];
                    int total = 0;
                    int r;
                    while ((r = zis.read(buf)) != -1) {
                        total += r;
                        if (total > 256 * 1024) {
                            throw new IOException("plugin.json exceeds max size");
                        }
                        baos.write(buf, 0, r);
                    }
                    return PluginManifest.parse(baos.toString(StandardCharsets.UTF_8));
                }
            }
        }
        return null;
    }

    private static Set<String> discoverBundledPluginZips() {
        Set<String> result = new TreeSet<>();
        ClassLoader cl = PluginService.class.getClassLoader();
        try {
            Enumeration<URL> resources = cl.getResources(PLUGINS_RESOURCE_DIR);
            while (resources.hasMoreElements()) {
                URL url = resources.nextElement();
                String protocol = url.getProtocol();
                if ("file".equals(protocol)) {
                    try {
                        Path dir = Paths.get(url.toURI());
                        if (Files.isDirectory(dir)) {
                            try (Stream<Path> stream = Files.list(dir)) {
                                stream.filter(Files::isRegularFile)
                                        .map(p -> p.getFileName().toString())
                                        .filter(PluginService::isBundledPluginZipName)
                                        .forEach(result::add);
                            }
                        }
                    } catch (URISyntaxException e) {
                        log.debug("Unable to resolve plugin resource directory URI: {}", url, e);
                    }
                } else if ("jar".equals(protocol)) {
                    JarURLConnection conn = (JarURLConnection) url.openConnection();
                    try (JarFile jarFile = conn.getJarFile()) {
                        Enumeration<JarEntry> entries = jarFile.entries();
                        String prefix = PLUGINS_RESOURCE_DIR + "/";
                        while (entries.hasMoreElements()) {
                            JarEntry entry = entries.nextElement();
                            if (entry.isDirectory()) {
                                continue;
                            }
                            String name = entry.getName();
                            if (name.startsWith(prefix)) {
                                String fileName = name.substring(prefix.length());
                                if (!fileName.contains("/") && isBundledPluginZipName(fileName)) {
                                    result.add(fileName);
                                }
                            }
                        }
                    }
                }
            }
        } catch (IOException e) {
            log.warn("Unable to scan bundled official plugins under classpath:{}/", PLUGINS_RESOURCE_DIR, e);
        }
        return result;
    }

    private static boolean isBundledPluginZipName(String fileName) {
        return fileName != null
                && fileName.startsWith(PLUGIN_ZIP_PREFIX)
                && fileName.endsWith(PLUGIN_ZIP_SUFFIX)
                && fileName.length() > PLUGIN_ZIP_PREFIX.length() + PLUGIN_ZIP_SUFFIX.length();
    }
}
