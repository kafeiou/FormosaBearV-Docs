package com.sismics.docs.core.dao.dto;

/**
 * Group DTO.
 * 
 * @author bgamard
 */
public class GroupDto {
    /**
     * Group ID.
     */
    private String id;
    
    /**
     * Name.
     */
    private String name;

    /**
     * Description.
     */
    private String description;

    /**
     * Parent ID.
     */
    private String parentId;
    
    /**
     * Parent name.
     */
    private String parentName;
    
    /**
     * Role ID.
     */
    private String roleId;

    /**
     * Whether this group is a company department.
     */
    private boolean department;

    /**
     * Department manager user ID.
     */
    private String managerId;

    /**
     * Department manager username.
     */
    private String managerUsername;

    /**
     * Department manager display name.
     */
    private String managerName;

    /**
     * Organization level (0..4).
     */
    private int orgLevel;

    /**
     * Multi-language display names JSON object (optional).
     */
    private String displayNames;
    
    public String getId() {
        return id;
    }

    public GroupDto setId(String id) {
        this.id = id;
        return this;
    }

    public String getName() {
        return name;
    }

    public GroupDto setName(String name) {
        this.name = name;
        return this;
    }

    public String getDescription() {
        return description;
    }

    public GroupDto setDescription(String description) {
        this.description = description;
        return this;
    }

    public String getParentId() {
        return parentId;
    }

    public GroupDto setParentId(String parentId) {
        this.parentId = parentId;
        return this;
    }
    
    public String getParentName() {
        return parentName;
    }

    public GroupDto setParentName(String parentName) {
        this.parentName = parentName;
        return this;
    }

    public String getRoleId() {
        return roleId;
    }

    public GroupDto setRoleId(String roleId) {
        this.roleId = roleId;
        return this;
    }

    public boolean isDepartment() {
        return department;
    }

    public GroupDto setDepartment(boolean department) {
        this.department = department;
        return this;
    }

    public String getManagerId() {
        return managerId;
    }

    public GroupDto setManagerId(String managerId) {
        this.managerId = managerId;
        return this;
    }

    public String getManagerUsername() {
        return managerUsername;
    }

    public GroupDto setManagerUsername(String managerUsername) {
        this.managerUsername = managerUsername;
        return this;
    }

    public String getManagerName() {
        return managerName;
    }

    public GroupDto setManagerName(String managerName) {
        this.managerName = managerName;
        return this;
    }

    public int getOrgLevel() {
        return orgLevel;
    }

    public GroupDto setOrgLevel(int orgLevel) {
        this.orgLevel = orgLevel;
        return this;
    }

    public String getDisplayNames() {
        return displayNames;
    }

    public GroupDto setDisplayNames(String displayNames) {
        this.displayNames = displayNames;
        return this;
    }

    @Override
    public boolean equals(Object obj) {
        return id.equals(((GroupDto) obj).getId());
    }
    
    @Override
    public int hashCode() {
        return id.hashCode();
    }
}
