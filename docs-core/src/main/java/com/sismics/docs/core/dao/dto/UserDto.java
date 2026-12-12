package com.sismics.docs.core.dao.dto;

import com.google.common.base.MoreObjects;

/**
 * User DTO.
 *
 * @author jtremeaux 
 */
public class UserDto {
    /**
     * User ID.
     */
    private String id;
    
    /**
     * Username.
     */
    private String username;

    /**
     * Optional display name.
     */
    private String name;
    
    /**
     * Email address.
     */
    private String email;
    
    /**
     * Creation date of this user.
     */
    private Long createTimestamp;

    /**
     * Disable date of this user.
     */
    private Long disableTimestamp;

    /**
     * Storage quota.
     */
    private Long storageQuota;
    
    /**
     * Storage current usage.
     */
    private Long storageCurrent;

    /**
     * TOTP key.
     */
    private String totpKey;

    /**
     * Authentication source (INTERNAL, LDAP).
     */
    private String authSource;

    /**
     * Direct manager user ID.
     */
    private String managerId;

    /**
     * Direct manager username.
     */
    private String managerUsername;

    /**
     * Direct manager display name.
     */
    private String managerName;

    /**
     * Optional job title.
     */
    private String jobTitle;

    /**
     * Optional job rank (1..10).
     */
    private Integer jobRank;

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public Long getCreateTimestamp() {
        return createTimestamp;
    }
    
    public void setCreateTimestamp(Long createTimestamp) {
        this.createTimestamp = createTimestamp;
    }

    public Long getDisableTimestamp() {
        return disableTimestamp;
    }

    public UserDto setDisableTimestamp(Long disableTimestamp) {
        this.disableTimestamp = disableTimestamp;
        return this;
    }

    public Long getStorageQuota() {
        return storageQuota;
    }

    public void setStorageQuota(Long storageQuota) {
        this.storageQuota = storageQuota;
    }

    public Long getStorageCurrent() {
        return storageCurrent;
    }

    public void setStorageCurrent(Long storageCurrent) {
        this.storageCurrent = storageCurrent;
    }

    public String getTotpKey() {
        return totpKey;
    }

    public void setTotpKey(String totpKey) {
        this.totpKey = totpKey;
    }

    public String getManagerId() {
        return managerId;
    }

    public void setManagerId(String managerId) {
        this.managerId = managerId;
    }

    public String getManagerUsername() {
        return managerUsername;
    }

    public void setManagerUsername(String managerUsername) {
        this.managerUsername = managerUsername;
    }

    public String getManagerName() {
        return managerName;
    }

    public void setManagerName(String managerName) {
        this.managerName = managerName;
    }

    public String getJobTitle() {
        return jobTitle;
    }

    public UserDto setJobTitle(String jobTitle) {
        this.jobTitle = jobTitle;
        return this;
    }

    public Integer getJobRank() {
        return jobRank;
    }

    public UserDto setJobRank(Integer jobRank) {
        this.jobRank = jobRank;
        return this;
    }

    public String getAuthSource() {
        return authSource;
    }

    public UserDto setAuthSource(String authSource) {
        this.authSource = authSource;
        return this;
    }

    @Override
    public String toString() {
        return MoreObjects.toStringHelper(this)
                .add("id", id)
                .add("username", username)
                .add("email", email)
                .toString();
    }
}
