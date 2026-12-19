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
     * Creator user ID (from audit log).
     */
    private String creatorUserId;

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

    /**
     * Source RouteModel ID.
     */
    private String routeModelId;

    /**
     * Snapshotted initiation form fields JSON definition.
     */
    private String formFields;

    /**
     * Submitted initiation form data JSON.
     */
    private String formData;

    /**
     * Snapshotted header text.
     */
    private String header;

    /**
     * Snapshotted footer text.
     */
    private String footer;

    /**
     * Optional public PDF share token.
     */
    private String shareToken;

    private String departmentName;

    private String departmentGroupId;

    private String cancelReason;

    private String cancelUserId;

    private String cancelUsername;

    private String docxTemplateId;

    private String docxTemplateName;

    private boolean docxAppendHistory = true;

    private String sharePdfMode = "STANDARD";

    private boolean shareAppendHistory = true;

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

    public String getCreatorUserId() {
        return creatorUserId;
    }

    public RouteDto setCreatorUserId(String creatorUserId) {
        this.creatorUserId = creatorUserId;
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

    public String getRouteModelId() {
        return routeModelId;
    }

    public RouteDto setRouteModelId(String routeModelId) {
        this.routeModelId = routeModelId;
        return this;
    }

    public String getFormFields() {
        return formFields;
    }

    public RouteDto setFormFields(String formFields) {
        this.formFields = formFields;
        return this;
    }

    public String getFormData() {
        return formData;
    }

    public RouteDto setFormData(String formData) {
        this.formData = formData;
        return this;
    }

    public String getHeader() {
        return header;
    }

    public RouteDto setHeader(String header) {
        this.header = header;
        return this;
    }

    public String getFooter() {
        return footer;
    }

    public RouteDto setFooter(String footer) {
        this.footer = footer;
        return this;
    }

    public String getShareToken() {
        return shareToken;
    }

    public RouteDto setShareToken(String shareToken) {
        this.shareToken = shareToken;
        return this;
    }

    public String getDepartmentName() {
        return departmentName;
    }

    public RouteDto setDepartmentName(String departmentName) {
        this.departmentName = departmentName;
        return this;
    }

    public String getDepartmentGroupId() {
        return departmentGroupId;
    }

    public RouteDto setDepartmentGroupId(String departmentGroupId) {
        this.departmentGroupId = departmentGroupId;
        return this;
    }

    public String getCancelReason() {
        return cancelReason;
    }

    public RouteDto setCancelReason(String cancelReason) {
        this.cancelReason = cancelReason;
        return this;
    }

    public String getCancelUserId() {
        return cancelUserId;
    }

    public RouteDto setCancelUserId(String cancelUserId) {
        this.cancelUserId = cancelUserId;
        return this;
    }

    public String getCancelUsername() {
        return cancelUsername;
    }

    public RouteDto setCancelUsername(String cancelUsername) {
        this.cancelUsername = cancelUsername;
        return this;
    }

    public String getDocxTemplateId() {
        return docxTemplateId;
    }

    public RouteDto setDocxTemplateId(String docxTemplateId) {
        this.docxTemplateId = docxTemplateId;
        return this;
    }

    public String getDocxTemplateName() {
        return docxTemplateName;
    }

    public RouteDto setDocxTemplateName(String docxTemplateName) {
        this.docxTemplateName = docxTemplateName;
        return this;
    }

    public boolean isDocxAppendHistory() {
        return docxAppendHistory;
    }

    public RouteDto setDocxAppendHistory(boolean docxAppendHistory) {
        this.docxAppendHistory = docxAppendHistory;
        return this;
    }

    public String getSharePdfMode() {
        return sharePdfMode == null ? "STANDARD" : sharePdfMode;
    }

    public RouteDto setSharePdfMode(String sharePdfMode) {
        this.sharePdfMode = sharePdfMode == null ? "STANDARD" : sharePdfMode;
        return this;
    }

    public boolean isShareAppendHistory() {
        return shareAppendHistory;
    }

    public RouteDto setShareAppendHistory(boolean shareAppendHistory) {
        this.shareAppendHistory = shareAppendHistory;
        return this;
    }
}
