package com.sismics.docs.core.dao.dto;

/**
 * Route model DTO.
 *
 * @author bgamard 
 */
public class RouteModelDto {
    /**
     * Route model ID.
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
     * Version number.
     */
    private Integer version = 1;

    public String getId() {
        return id;
    }

    public RouteModelDto setId(String id) {
        this.id = id;
        return this;
    }

    public String getName() {
        return name;
    }

    public RouteModelDto setName(String name) {
        this.name = name;
        return this;
    }

    public Long getCreateTimestamp() {
        return createTimestamp;
    }

    public RouteModelDto setCreateTimestamp(Long createTimestamp) {
        this.createTimestamp = createTimestamp;
        return this;
    }

    public Integer getVersion() {
        return version == null ? 1 : version;
    }

    public RouteModelDto setVersion(Integer version) {
        this.version = version == null ? 1 : version;
        return this;
    }
}
