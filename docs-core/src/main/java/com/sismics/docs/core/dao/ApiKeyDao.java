package com.sismics.docs.core.dao;

import com.sismics.docs.core.constant.AuditLogType;
import com.sismics.docs.core.model.jpa.ApiKey;
import com.sismics.docs.core.util.AuditLogUtil;
import com.sismics.util.context.ThreadLocalContext;

import jakarta.persistence.EntityManager;
import jakarta.persistence.NoResultException;
import jakarta.persistence.Query;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Date;
import java.util.List;
import java.util.UUID;

/**
 * DAO for personal / integration API keys.
 */
public class ApiKeyDao {
    public static final String KEY_PREFIX = "fbv_";
    public static final int MAX_ACTIVE_KEYS_PER_USER = 20;
    private static final long LAST_USED_THROTTLE_MS = 5 * 60 * 1000L;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    /**
     * Generates a cryptographically strong plaintext API key with "fbv_" prefix (52 chars total).
     */
    public static String generatePlaintextKey() {
        byte[] bytes = new byte[24];
        SECURE_RANDOM.nextBytes(bytes);
        StringBuilder sb = new StringBuilder(KEY_PREFIX.length() + 48);
        sb.append(KEY_PREFIX);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    /**
     * Computes lowercase SHA-256 hex digest of a plaintext API key.
     */
    public static String sha256Hex(String plaintext) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(plaintext.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(64);
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    /**
     * Extracts the display prefix (first 12 chars, e.g. "fbv_9a3f1c8b").
     */
    public static String extractDisplayPrefix(String plaintext) {
        if (plaintext == null) {
            return "";
        }
        return plaintext.length() <= 12 ? plaintext : plaintext.substring(0, 12);
    }

    /**
     * Creates a new API key and writes an audit log entry.
     */
    public String create(ApiKey apiKey, String actorUserId) {
        apiKey.setId(UUID.randomUUID().toString());
        apiKey.setCreateDate(new Date());

        EntityManager em = ThreadLocalContext.get().getEntityManager();
        em.persist(apiKey);
        AuditLogUtil.create(apiKey, AuditLogType.CREATE, actorUserId);
        return apiKey.getId();
    }

    /**
     * Counts active (non-deleted) API keys for a user.
     */
    public long countActiveByUserId(String userId) {
        EntityManager em = ThreadLocalContext.get().getEntityManager();
        Query q = em.createQuery("select count(k) from ApiKey k where k.userId = :userId and k.deleteDate is null");
        q.setParameter("userId", userId);
        return ((Number) q.getSingleResult()).longValue();
    }

    /**
     * Lists active (non-deleted) API keys for a user, newest first.
     */
    @SuppressWarnings("unchecked")
    public List<ApiKey> findActiveByUserId(String userId) {
        EntityManager em = ThreadLocalContext.get().getEntityManager();
        Query q = em.createQuery("select k from ApiKey k where k.userId = :userId and k.deleteDate is null order by k.createDate desc");
        q.setParameter("userId", userId);
        return q.getResultList();
    }

    /**
     * Finds an active API key by ID.
     */
    public ApiKey getActiveById(String id) {
        EntityManager em = ThreadLocalContext.get().getEntityManager();
        try {
            Query q = em.createQuery("select k from ApiKey k where k.id = :id and k.deleteDate is null");
            q.setParameter("id", id);
            return (ApiKey) q.getSingleResult();
        } catch (NoResultException e) {
            return null;
        }
    }

    /**
     * Finds an active, non-expired API key by SHA-256 hash.
     */
    public ApiKey findActiveByHash(String keyHash) {
        EntityManager em = ThreadLocalContext.get().getEntityManager();
        try {
            Query q = em.createQuery("select k from ApiKey k where k.keyHash = :keyHash and k.deleteDate is null");
            q.setParameter("keyHash", keyHash);
            ApiKey key = (ApiKey) q.getSingleResult();
            if (key.getExpiresDate() != null && key.getExpiresDate().before(new Date())) {
                return null;
            }
            return key;
        } catch (NoResultException e) {
            return null;
        }
    }

    /**
     * Updates lastUsedDate with a 5-minute throttle to avoid write-lock contention.
     */
    public void touchLastUsedThrottled(ApiKey apiKey) {
        if (apiKey == null) {
            return;
        }
        Date now = new Date();
        if (apiKey.getLastUsedDate() != null
                && (now.getTime() - apiKey.getLastUsedDate().getTime()) < LAST_USED_THROTTLE_MS) {
            return;
        }
        EntityManager em = ThreadLocalContext.get().getEntityManager();
        Query q = em.createQuery("update ApiKey k set k.lastUsedDate = :now where k.id = :id");
        q.setParameter("now", now);
        q.setParameter("id", apiKey.getId());
        q.executeUpdate();
    }

    /**
     * Soft-deletes (revokes) an API key.
     */
    public void revoke(String id, String actorUserId) {
        ApiKey apiKey = getActiveById(id);
        if (apiKey == null) {
            return;
        }
        apiKey.setDeleteDate(new Date());
        AuditLogUtil.create(apiKey, AuditLogType.DELETE, actorUserId);
    }
}
