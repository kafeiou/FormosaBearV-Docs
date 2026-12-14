package com.sismics.docs.core.dao.criteria;

import com.sismics.docs.core.constant.AuditLogType;

/**
 * Audit log criteria.
 *
 * @author bgamard 
 */
public class AuditLogCriteria {
    /**
     * Document ID.
     */
    private String documentId;

    /**
     * User ID.
     */
    private String userId;

    /**
     * The search is done for an admin user.
     */
    private boolean isAdmin = false;

    /**
     * Optional audit log type filter.
     */
    private AuditLogType type;
    
    public String getDocumentId() {
        return documentId;
    }

    public void setDocumentId(String documentId) {
        this.documentId = documentId;
    }

    public String getUserId() {
        return userId;
    }

    public void setUserId(String userId) {
        this.userId = userId;
    }

    public boolean isAdmin() {
        return isAdmin;
    }

    public AuditLogCriteria setAdmin(boolean admin) {
        isAdmin = admin;
        return this;
    }

    public AuditLogType getType() {
        return type;
    }

    public AuditLogCriteria setType(AuditLogType type) {
        this.type = type;
        return this;
    }
}
