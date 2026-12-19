package com.sismics.docs.core.model.jpa;

import com.google.common.base.MoreObjects;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Date;

/**
 * Route model.
 * 
 * @author bgamard
 */
@Entity
@Table(name = "T_ROUTE_MODEL")
public class RouteModel implements Loggable {
    /**
     * Route model ID.
     */
    @Id
    @Column(name = "RTM_ID_C", length = 36)
    private String id;
    
    /**
     * Name.
     */
    @Column(name = "RTM_NAME_C", nullable = false, length = 50)
    private String name;

    /**
     * Optional lightweight category name (e.g. HR, Finance, IT).
     */
    @Column(name = "RTM_CATEGORY_C", length = 100)
    private String category;

    /**
     * Optional multi-line header displayed on forms and repeated on every exported PDF page.
     */
    @Column(name = "RTM_HEADER_C", length = 500)
    private String header;

    /**
     * Optional multi-line footer displayed on forms and repeated on every exported PDF page.
     */
    @Column(name = "RTM_FOOTER_C", length = 500)
    private String footer;

    /**
     * Data.
     */
    @Column(name = "RTM_STEPS_C", nullable = false, length = 5000)
    private String steps;

    /**
     * Initiation form fields JSON definition (optional).
     */
    @Column(name = "RTM_FORMFIELDS_C", length = 1000000)
    private String formFields;

    /**
     * Whether at least one file is required to start this workflow.
     */
    @Column(name = "RTM_REQUIREFILES_B", nullable = false)
    private boolean requireFiles;

    /**
     * Whether this workflow can be triggered via the external API endpoint.
     */
    @Column(name = "RTM_APIENABLED_B", nullable = false)
    private boolean apiEnabled;

    /**
     * Optional unique URL-safe API slug (e.g. "leave-request").
     */
    @Column(name = "RTM_APISLUG_C", length = 64)
    private String apiSlug;

    /**
     * Optional Webhook callback URL (http/https).
     */
    @Column(name = "RTM_WEBHOOKURL_C", length = 500)
    private String webhookUrl;

    /**
     * Optional Webhook HMAC-SHA256 signing secret (never exported in JSON).
     */
    @Column(name = "RTM_WEBHOOKSECRET_C", length = 200)
    private String webhookSecret;

    /**
     * Comma-separated subscribed Webhook events (e.g. ROUTE_COMPLETED,ROUTE_REJECTED,ROUTE_CANCELLED,STEP_PROGRESS).
     */
    @Column(name = "RTM_WEBHOOKEVENTS_C", length = 200)
    private String webhookEvents;

    /**
     * If true, only workflows triggered via external API fire webhooks; if false, all instances fire webhooks.
     */
    @Column(name = "RTM_WEBHOOKAPIONLY_B", nullable = false)
    private boolean webhookApiOnly;

    /**
     * Optional DOCX template UUID stored under workflow_templates.
     */
    @Column(name = "RTM_DOCXTEMPLATEID_C", length = 36)
    private String docxTemplateId;

    /**
     * Optional original filename of the uploaded DOCX template.
     */
    @Column(name = "RTM_DOCXTEMPLATENAME_C", length = 255)
    private String docxTemplateName;

    /**
     * Default setting for whether exported template PDFs append the system approval history page.
     */
    @Column(name = "RTM_DOCXAPPENDHISTORY_B", nullable = false)
    private boolean docxAppendHistory = true;

    /**
     * Model version number (starts at 1, increments on each update).
     */
    @Column(name = "RTM_VERSION_N", nullable = false)
    private Integer version = 1;

    /**
     * Creation date.
     */
    @Column(name = "RTM_CREATEDATE_D", nullable = false)
    private Date createDate;

    /**
     * Deletion date.
     */
    @Column(name = "RTM_DELETEDATE_D")
    private Date deleteDate;

    public String getId() {
        return id;
    }

    public RouteModel setId(String id) {
        this.id = id;
        return this;
    }

    public String getName() {
        return name;
    }

    public RouteModel setName(String name) {
        this.name = name;
        return this;
    }

    public String getCategory() {
        return category;
    }

    public RouteModel setCategory(String category) {
        this.category = category;
        return this;
    }

    public String getHeader() {
        return header;
    }

    public RouteModel setHeader(String header) {
        this.header = header;
        return this;
    }

    public String getFooter() {
        return footer;
    }

    public RouteModel setFooter(String footer) {
        this.footer = footer;
        return this;
    }

    public String getSteps() {
        return steps;
    }

    public RouteModel setSteps(String steps) {
        this.steps = steps;
        return this;
    }

    public String getFormFields() {
        return formFields;
    }

    public RouteModel setFormFields(String formFields) {
        this.formFields = formFields;
        return this;
    }

    public boolean isRequireFiles() {
        return requireFiles;
    }

    public RouteModel setRequireFiles(boolean requireFiles) {
        this.requireFiles = requireFiles;
        return this;
    }

    public boolean isApiEnabled() {
        return apiEnabled;
    }

    public RouteModel setApiEnabled(boolean apiEnabled) {
        this.apiEnabled = apiEnabled;
        return this;
    }

    public String getApiSlug() {
        return apiSlug;
    }

    public RouteModel setApiSlug(String apiSlug) {
        this.apiSlug = apiSlug;
        return this;
    }

    public String getWebhookUrl() {
        return webhookUrl;
    }

    public RouteModel setWebhookUrl(String webhookUrl) {
        this.webhookUrl = webhookUrl;
        return this;
    }

    public String getWebhookSecret() {
        return webhookSecret;
    }

    public RouteModel setWebhookSecret(String webhookSecret) {
        this.webhookSecret = webhookSecret;
        return this;
    }

    public String getWebhookEvents() {
        return webhookEvents;
    }

    public RouteModel setWebhookEvents(String webhookEvents) {
        this.webhookEvents = webhookEvents;
        return this;
    }

    public boolean isWebhookApiOnly() {
        return webhookApiOnly;
    }

    public RouteModel setWebhookApiOnly(boolean webhookApiOnly) {
        this.webhookApiOnly = webhookApiOnly;
        return this;
    }

    public String getDocxTemplateId() {
        return docxTemplateId;
    }

    public RouteModel setDocxTemplateId(String docxTemplateId) {
        this.docxTemplateId = docxTemplateId;
        return this;
    }

    public String getDocxTemplateName() {
        return docxTemplateName;
    }

    public RouteModel setDocxTemplateName(String docxTemplateName) {
        this.docxTemplateName = docxTemplateName;
        return this;
    }

    public boolean isDocxAppendHistory() {
        return docxAppendHistory;
    }

    public RouteModel setDocxAppendHistory(boolean docxAppendHistory) {
        this.docxAppendHistory = docxAppendHistory;
        return this;
    }

    public Integer getVersion() {
        return version == null ? 1 : version;
    }

    public RouteModel setVersion(Integer version) {
        this.version = version == null ? 1 : version;
        return this;
    }

    public Date getCreateDate() {
        return createDate;
    }

    public RouteModel setCreateDate(Date createDate) {
        this.createDate = createDate;
        return this;
    }

    public Date getDeleteDate() {
        return deleteDate;
    }

    public RouteModel setDeleteDate(Date deleteDate) {
        this.deleteDate = deleteDate;
        return this;
    }

    @Override
    public String toString() {
        return MoreObjects.toStringHelper(this)
                .add("id", id)
                .add("name", name)
                .toString();
    }

    @Override
    public String toMessage() {
        return name;
    }
}
