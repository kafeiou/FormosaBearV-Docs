package com.sismics.docs.core.dao.dto;

/**
 * Route DTO.
 * 
 * @author bgamard
 */
public class RouteDto {
    /**
     * Route ID.
     */
    private String id;

    /**
     * Name.
     */
    private String name;

    /**
     * Creation date.
     */
    private Long createTimestamp;

    /**
     * Snapshot version number of the RouteModel used.
     */
    private Integer version = 1;

    /**
     * Creator username (from audit log).
     */
    private String creatorUsername;

    /**
     * Creator display name (from audit log).
     */
    private String creatorName;

    /**
     * Initiation description (HTML/rich text).
     */
    private String description;

    public String getId() {
        return id;
    }

    public RouteDto setId(String id) {
        this.id = id;
        return this;
    }

    public String getName() {
        return name;
    }

    public RouteDto setName(String name) {
        this.name = name;
        return this;
    }

    public Long getCreateTimestamp() {
        return createTimestamp;
    }

    public RouteDto setCreateTimestamp(Long createTimestamp) {
        this.createTimestamp = createTimestamp;
        return this;
    }

    public Integer getVersion() {
        return version == null ? 1 : version;
    }

    public RouteDto setVersion(Integer version) {
        this.version = version == null ? 1 : version;
        return this;
    }

    public String getCreatorUsername() {
        return creatorUsername;
    }

    public RouteDto setCreatorUsername(String creatorUsername) {
        this.creatorUsername = creatorUsername;
        return this;
    }

    public String getCreatorName() {
        return creatorName;
    }

    public RouteDto setCreatorName(String creatorName) {
        this.creatorName = creatorName;
        return this;
    }

    public String getDescription() {
        return description;
    }

    public RouteDto setDescription(String description) {
        this.description = description;
        return this;
    }
}
