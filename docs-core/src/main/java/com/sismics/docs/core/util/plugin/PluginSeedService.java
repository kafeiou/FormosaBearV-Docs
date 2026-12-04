package com.sismics.docs.core.util.plugin;

import com.sismics.docs.core.dao.DocumentDao;
import com.sismics.docs.core.dao.FileDao;
import com.sismics.docs.core.dao.TagDao;
import com.sismics.docs.core.dao.UserDao;
import com.sismics.docs.core.model.jpa.Document;
import com.sismics.docs.core.model.jpa.File;
import com.sismics.docs.core.model.jpa.Tag;
import com.sismics.docs.core.model.jpa.User;
import com.sismics.docs.core.util.TransactionUtil;
import com.sismics.util.context.ThreadLocalContext;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;

/**
 * Cleans up legacy system-seeded {@code plugins} document and {@code plugins} tag on startup
 * now that FormosaBearV provides an official built-in plugin catalog directly under Settings &gt; Plugins.
 *
 * <p>Safety guardrail: never deletes the legacy {@code plugins} document if it contains any non-plugin
 * user-uploaded file, and never deletes the legacy {@code plugins} tag if any other active document
 * or child tag references it.</p>
 */
public final class PluginSeedService {
    private static final Logger log = LoggerFactory.getLogger(PluginSeedService.class);

    private static final String LEGACY_PLUGINS_NAME = "plugins";
    private static final String PLUGIN_ZIP_PREFIX = "plugin-";
    private static final String PLUGIN_ZIP_SUFFIX = ".zip";

    private PluginSeedService() {
    }

    /**
     * Kept as the startup entrypoint name for backward compatibility; no longer seeds any
     * {@code plugins} document or tag, and safely cleans up legacy seeded artifacts if untouched.
     */
    public static void seedBundledPlugins() {
        cleanupLegacySeededPlugins();
    }

    /**
     * Safely soft-deletes legacy admin-created {@code plugins} document (only when it contains no
     * non-plugin files) and legacy admin-created {@code plugins} tag (only when empty and childless).
     */
    public static void cleanupLegacySeededPlugins() {
        TransactionUtil.handle(() -> {
            User admin = resolveAdminUser();
            if (admin == null) {
                return;
            }
            EntityManager em = ThreadLocalContext.get().getEntityManager();

            // 1. Clean up legacy admin-owned "plugins" documents that only contain plugin-*.zip files
            List<Document> legacyDocs = em.createQuery(
                    "select d from Document d where d.title = :title and d.userId = :userId and d.deleteDate is null",
                    Document.class)
                    .setParameter("title", LEGACY_PLUGINS_NAME)
                    .setParameter("userId", admin.getId())
                    .getResultList();

            FileDao fileDao = new FileDao();
            DocumentDao documentDao = new DocumentDao();
            for (Document doc : legacyDocs) {
                List<File> files = fileDao.getByDocumentId(null, doc.getId());
                boolean hasNonPluginFile = false;
                for (File f : files) {
                    String name = f.getName();
                    if (name == null || !name.startsWith(PLUGIN_ZIP_PREFIX) || !name.endsWith(PLUGIN_ZIP_SUFFIX)) {
                        hasNonPluginFile = true;
                        break;
                    }
                }
                if (!hasNonPluginFile) {
                    documentDao.delete(doc.getId(), admin.getId());
                    log.info("Cleaned up legacy system-seeded 'plugins' document (id={})", doc.getId());
                } else {
                    log.info("Preserving legacy 'plugins' document (id={}) because it contains non-plugin files", doc.getId());
                }
            }

            // 2. Clean up legacy admin-owned "plugins" root tag if it has no remaining active documents or child tags
            List<Tag> legacyTags = em.createQuery(
                    "select t from Tag t where t.name = :name and t.userId = :userId and t.parentId is null and t.deleteDate is null",
                    Tag.class)
                    .setParameter("name", LEGACY_PLUGINS_NAME)
                    .setParameter("userId", admin.getId())
                    .getResultList();

            TagDao tagDao = new TagDao();
            for (Tag tag : legacyTags) {
                Long activeDocCount = em.createQuery(
                        "select count(dt) from DocumentTag dt, Document d "
                                + "where dt.tagId = :tagId and dt.deleteDate is null "
                                + "and d.id = dt.documentId and d.deleteDate is null",
                        Long.class)
                        .setParameter("tagId", tag.getId())
                        .getSingleResult();
                Long activeChildCount = em.createQuery(
                        "select count(t) from Tag t where t.parentId = :tagId and t.deleteDate is null",
                        Long.class)
                        .setParameter("tagId", tag.getId())
                        .getSingleResult();
                if ((activeDocCount == null || activeDocCount == 0L)
                        && (activeChildCount == null || activeChildCount == 0L)) {
                    tagDao.delete(tag.getId(), admin.getId());
                    log.info("Cleaned up legacy system-seeded 'plugins' tag (id={})", tag.getId());
                } else {
                    log.info("Preserving legacy 'plugins' tag (id={}) because it still has active documents or child tags", tag.getId());
                }
            }
        });
    }

    private static User resolveAdminUser() {
        UserDao userDao = new UserDao();
        User admin = userDao.getById("admin");
        if (admin != null && admin.getDeleteDate() == null) {
            return admin;
        }
        return userDao.getActiveByUsername("admin");
    }
}
