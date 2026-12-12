package com.sismics.docs.core.model.jpa;

import java.util.Date;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import com.google.common.base.MoreObjects;

/**
 * Group entity.
 * 
 * @author bgamard
 */
@Entity
@Table(name = "T_GROUP")
public class Group implements Loggable {
    /**
     * Group ID.
     */
    @Id
    @Column(name = "GRP_ID_C", nullable = false, length = 36)
    private String id;
    
    /**
     * Vocabulary value.
     */
    @Column(name = "GRP_IDPARENT_C", length = 36)
    private String parentId;
    
    /**
     * Group name.
     */
    @Column(name = "GRP_NAME_C", nullable = false, length = 50)
    private String name;

    /**
     * Group description.
     */
    @Column(name = "GRP_DESCRIPTION_C", length = 200)
    private String description;

    /**
     * Role ID.
     */
    @Column(name = "GRP_IDROLE_C", length = 36)
    private String roleId;

    /**
     * Whether this group represents a company department.
     */
    @Column(name = "GRP_ISDEPARTMENT_B", nullable = false)
    private boolean department;

    /**
     * Department manager user ID (optional).
     */
    @Column(name = "GRP_IDMANAGER_C", length = 36)
    private String managerId;

    /**
     * Organization level: 0=Functional/Role, 1=Section/Team, 2=Department, 3=Division, 4=Company.
     */
    @Column(name = "GRP_ORGLEVEL_N", nullable = false)
    private int orgLevel;

    /**
     * Optional multi-language display names JSON object (e.g. {"zh_TW":"...","en":"..."}).
     */
    @Column(name = "GRP_DISPLAYNAMES_C", length = 4000)
    private String displayNames;
    
    /**
     * Deletion date.
     */
    @Column(name = "GRP_DELETEDATE_D")
    private Date deleteDate;
    
    public String getId() {
        return id;
    }

    public Group setId(String id) {
        this.id = id;
        return this;
    }

    public String getParentId() {
        return parentId;
    }

    public Group setParentId(String parentId) {
        this.parentId = parentId;
        return this;
    }

    public String getName() {
        return name;
    }

    public Group setName(String name) {
        this.name = name;
        return this;
    }

    public String getDescription() {
        return description;
    }

    public Group setDescription(String description) {
        this.description = description;
        return this;
    }

    @Override
    public Date getDeleteDate() {
        return deleteDate;
    }
    
    public Group setDeleteDate(Date deleteDate) {
        this.deleteDate = deleteDate;
        return this;
    }
    
    public String getRoleId() {
        return roleId;
    }

    public Group setRoleId(String roleId) {
        this.roleId = roleId;
        return this;
    }

    public boolean isDepartment() {
        return department;
    }

    public Group setDepartment(boolean department) {
        this.department = department;
        return this;
    }

    public String getManagerId() {
        return managerId;
    }

    public Group setManagerId(String managerId) {
        this.managerId = managerId;
        return this;
    }

    public int getOrgLevel() {
        return orgLevel;
    }

    public Group setOrgLevel(int orgLevel) {
        this.orgLevel = orgLevel;
        this.department = orgLevel > 0;
        return this;
    }

    public String getDisplayNames() {
        return displayNames;
    }

    public Group setDisplayNames(String displayNames) {
        this.displayNames = displayNames;
        return this;
    }

    @Override
    public String toString() {
        return MoreObjects.toStringHelper(this)
                .add("id", id)
                .add("roleId", roleId)
                .add("parentId", parentId)
                .add("name", name)
                .toString();
    }

    @Override
    public String toMessage() {
        return name;
    }
}
