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
     * Optional category name.
     */
    private String category;

    /**
     * Optional header text.
     */
    private String header;

    /**
     * Optional footer text.
     */
    private String footer;
    
    /**
     * Creation date.
     */
    private Long createTimestamp;

    /**
     * Version number.
     */
    private Integer version = 1;

    /**
     * Initiation form fields JSON definition.
     */
    private String formFields;

    private boolean usesDepartmentManager;

    private boolean requireFiles;

    private boolean apiEnabled;

    private String apiSlug;

    private String webhookUrl;

    private boolean webhookApiOnly;

    private String docxTemplateId;

    private String docxTemplateName;

    private boolean docxAppendHistory = true;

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

    public String getCategory() {
        return category;
    }

    public RouteModelDto setCategory(String category) {
        this.category = category;
        return this;
    }

    public String getHeader() {
        return header;
    }

    public RouteModelDto setHeader(String header) {
        this.header = header;
        return this;
    }

    public String getFooter() {
        return footer;
    }

    public RouteModelDto setFooter(String footer) {
        this.footer = footer;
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

    public String getFormFields() {
        return formFields;
    }

    public RouteModelDto setFormFields(String formFields) {
        this.formFields = formFields;
        return this;
    }

    public boolean isUsesDepartmentManager() {
        return usesDepartmentManager;
    }

    public RouteModelDto setUsesDepartmentManager(boolean usesDepartmentManager) {
        this.usesDepartmentManager = usesDepartmentManager;
        return this;
    }

    public boolean isRequireFiles() {
        return requireFiles;
    }

    public RouteModelDto setRequireFiles(boolean requireFiles) {
        this.requireFiles = requireFiles;
        return this;
    }

    public boolean isApiEnabled() {
        return apiEnabled;
    }

    public RouteModelDto setApiEnabled(boolean apiEnabled) {
        this.apiEnabled = apiEnabled;
        return this;
    }

    public String getApiSlug() {
        return apiSlug;
    }

    public RouteModelDto setApiSlug(String apiSlug) {
        this.apiSlug = apiSlug;
        return this;
    }

    public String getWebhookUrl() {
        return webhookUrl;
    }

    public RouteModelDto setWebhookUrl(String webhookUrl) {
        this.webhookUrl = webhookUrl;
        return this;
    }

    public boolean isWebhookApiOnly() {
        return webhookApiOnly;
    }

    public RouteModelDto setWebhookApiOnly(boolean webhookApiOnly) {
        this.webhookApiOnly = webhookApiOnly;
        return this;
    }

    public String getDocxTemplateId() {
        return docxTemplateId;
    }

    public RouteModelDto setDocxTemplateId(String docxTemplateId) {
        this.docxTemplateId = docxTemplateId;
        return this;
    }

    public String getDocxTemplateName() {
        return docxTemplateName;
    }

    public RouteModelDto setDocxTemplateName(String docxTemplateName) {
        this.docxTemplateName = docxTemplateName;
        return this;
    }

    public boolean isDocxAppendHistory() {
        return docxAppendHistory;
    }

    public RouteModelDto setDocxAppendHistory(boolean docxAppendHistory) {
        this.docxAppendHistory = docxAppendHistory;
        return this;
    }
}
