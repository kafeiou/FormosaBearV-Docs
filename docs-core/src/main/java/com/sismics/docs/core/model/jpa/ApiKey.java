package com.sismics.docs.core.model.jpa;

import com.google.common.base.MoreObjects;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Date;

/**
 * Personal / integration API key entity.
 * Plaintext keys are never persisted; only SHA-256 hex digest and display prefix are stored.
 */
@Entity
@Table(name = "T_API_KEY")
public class ApiKey implements Loggable {
    @Id
    @Column(name = "AKY_ID_C", length = 36)
    private String id;

    @Column(name = "AKY_IDUSER_C", nullable = false, length = 36)
    private String userId;

    @Column(name = "AKY_NAME_C", nullable = false, length = 100)
    private String name;

    @Column(name = "AKY_KEYPREFIX_C", nullable = false, length = 16)
    private String keyPrefix;

    @Column(name = "AKY_KEYHASH_C", nullable = false, length = 64)
    private String keyHash;

    @Column(name = "AKY_CREATEDATE_D", nullable = false)
    private Date createDate;

    @Column(name = "AKY_EXPIRESDATE_D")
    private Date expiresDate;

    @Column(name = "AKY_LASTUSEDDATE_D")
    private Date lastUsedDate;

    @Column(name = "AKY_DELETEDATE_D")
    private Date deleteDate;

    public String getId() {
        return id;
    }

    public ApiKey setId(String id) {
        this.id = id;
        return this;
    }

    public String getUserId() {
        return userId;
    }

    public ApiKey setUserId(String userId) {
        this.userId = userId;
        return this;
    }

    public String getName() {
        return name;
    }

    public ApiKey setName(String name) {
        this.name = name;
        return this;
    }

    public String getKeyPrefix() {
        return keyPrefix;
    }

    public ApiKey setKeyPrefix(String keyPrefix) {
        this.keyPrefix = keyPrefix;
        return this;
    }

    public String getKeyHash() {
        return keyHash;
    }

    public ApiKey setKeyHash(String keyHash) {
        this.keyHash = keyHash;
        return this;
    }

    public Date getCreateDate() {
        return createDate;
    }

    public ApiKey setCreateDate(Date createDate) {
        this.createDate = createDate;
        return this;
    }

    public Date getExpiresDate() {
        return expiresDate;
    }

    public ApiKey setExpiresDate(Date expiresDate) {
        this.expiresDate = expiresDate;
        return this;
    }

    public Date getLastUsedDate() {
        return lastUsedDate;
    }

    public ApiKey setLastUsedDate(Date lastUsedDate) {
        this.lastUsedDate = lastUsedDate;
        return this;
    }

    public Date getDeleteDate() {
        return deleteDate;
    }

    public ApiKey setDeleteDate(Date deleteDate) {
        this.deleteDate = deleteDate;
        return this;
    }

    @Override
    public String toString() {
        return MoreObjects.toStringHelper(this)
                .add("id", id)
                .add("userId", userId)
                .add("name", name)
                .add("keyPrefix", keyPrefix)
                .toString();
    }

    @Override
    public String toMessage() {
        return name + " (" + keyPrefix + "...)";
    }
}
