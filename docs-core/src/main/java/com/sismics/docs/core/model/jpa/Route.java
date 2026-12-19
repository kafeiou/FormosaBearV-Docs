package com.sismics.docs.core.model.jpa;

import com.google.common.base.MoreObjects;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Date;

/**
 * Route.
 * 
 * @author bgamard
 */
@Entity
@Table(name = "T_ROUTE")
public class Route implements Loggable {
    /**
     * Route ID.
     */
    @Id
    @Column(name = "RTE_ID_C", length = 36)
    private String id;

    /**
     * Document ID.
     */
    @Column(name = "RTE_IDDOCUMENT_C", nullable = false, length = 36)
    private String documentId;

    /**
     * Name.
     */
    @Column(name = "RTE_NAME_C", nullable = false, length = 50)
    private String name;

    /**
     * Snapshot version number of the RouteModel used when this route was started.
     */
    @Column(name = "RTE_VERSION_N", nullable = false)
    private Integer version = 1;

    /**
     * Initiation description (HTML/rich text supported).
     */
    @Column(name = "RTE_DESCRIPTION_C", length = 4000)
    private String description;

    /**
     * Source RouteModel ID (for structured querying even if model is renamed).
     */
    @Column(name = "RTE_IDROUTEMODEL_C", length = 36)
    private String routeModelId;

    /**
     * Snapshotted initiation form fields JSON definition.
     */
    @Column(name = "RTE_FORMFIELDS_C", length = 1000000)
    private String formFields;

    /**
     * Submitted initiation form data JSON.
     */
    @Column(name = "RTE_FORMDATA_C", length = 1000000)
    private String formData;

    /**
     * Snapshotted header text.
     */
    @Column(name = "RTE_HEADER_C", length = 500)
    private String header;

    /**
     * Snapshotted footer text.
     */
    @Column(name = "RTE_FOOTER_C", length = 500)
    private String footer;

    /**
     * Optional public unauthenticated PDF share token (null when disabled).
     */
    @Column(name = "RTE_SHARETOKEN_C", length = 64)
    private String shareToken;

    /**
     * Snapshotted applicant department name (optional).
     */
    @Column(name = "RTE_DEPTNAME_C", length = 100)
    private String departmentName;

    /**
     * Selected applicant organization group ID (optional, for dynamic multi-language display).
     */
    @Column(name = "RTE_IDDEPTGROUP_C", length = 36)
    private String departmentGroupId;

    /**
     * Initiator user ID.
     */
    @Column(name = "RTE_IDCREATOR_C", length = 36)
    private String creatorUserId;

    /**
     * Cancellation reason (when workflow is cancelled).
     */
    @Column(name = "RTE_CANCELREASON_C", length = 500)
    private String cancelReason;

    /**
     * User ID who cancelled the workflow.
     */
    @Column(name = "RTE_CANCELUSER_C", length = 36)
    private String cancelUserId;

    /**
     * Optional external system reference ID (e.g. ERP order number).
     */
    @Column(name = "RTE_EXTERNALREF_C", length = 120)
    private String externalRef;

    /**
     * Trigger source ("WEB" or "API").
     */
    @Column(name = "RTE_TRIGGERSOURCE_C", length = 20)
    private String triggerSource;

    /**
     * Snapshotted DOCX template UUID (optional).
     */
    @Column(name = "RTE_DOCXTEMPLATEID_C", length = 36)
    private String docxTemplateId;

    /**
     * Snapshotted DOCX template original filename (optional).
     */
    @Column(name = "RTE_DOCXTEMPLATENAME_C", length = 255)
    private String docxTemplateName;

    /**
     * Snapshotted default for appending approval history to template PDF.
     */
    @Column(name = "RTE_DOCXAPPENDHISTORY_B", nullable = false)
    private boolean docxAppendHistory = true;

    /**
     * Public share link PDF mode ("STANDARD" or "TEMPLATE").
     */
    @Column(name = "RTE_SHAREPDFMODE_C", nullable = false, length = 16)
    private String sharePdfMode = "STANDARD";

    /**
     * Public share link setting for appending approval history when sharePdfMode is TEMPLATE.
     */
    @Column(name = "RTE_SHAREAPPENDHISTORY_B", nullable = false)
    private boolean shareAppendHistory = true;

    /**
     * Creation date.
     */
    @Column(name = "RTE_CREATEDATE_D", nullable = false)
    private Date createDate;

    /**
     * Deletion date.
     */
    @Column(name = "RTE_DELETEDATE_D")
    private Date deleteDate;

    public String getId() {
        return id;
    }

    public Route setId(String id) {
        this.id = id;
        return this;
    }

    public String getDocumentId() {
        return documentId;
    }

    public Route setDocumentId(String documentId) {
        this.documentId = documentId;
        return this;
    }

    public String getName() {
        return name;
    }

    public Route setName(String name) {
        this.name = name;
        return this;
    }

    public Integer getVersion() {
        return version == null ? 1 : version;
    }

    public Route setVersion(Integer version) {
        this.version = version == null ? 1 : version;
        return this;
    }

    public String getDescription() {
        return description;
    }

    public Route setDescription(String description) {
        this.description = description;
        return this;
    }

    public String getRouteModelId() {
        return routeModelId;
    }

    public Route setRouteModelId(String routeModelId) {
        this.routeModelId = routeModelId;
        return this;
    }

    public String getFormFields() {
        return formFields;
    }

    public Route setFormFields(String formFields) {
        this.formFields = formFields;
        return this;
    }

    public String getFormData() {
        return formData;
    }

    public Route setFormData(String formData) {
        this.formData = formData;
        return this;
    }

    public String getHeader() {
        return header;
    }

    public Route setHeader(String header) {
        this.header = header;
        return this;
    }

    public String getFooter() {
        return footer;
    }

    public Route setFooter(String footer) {
        this.footer = footer;
        return this;
    }

    public String getShareToken() {
        return shareToken;
    }

    public Route setShareToken(String shareToken) {
        this.shareToken = shareToken;
        return this;
    }

    public String getDepartmentName() {
        return departmentName;
    }

    public Route setDepartmentName(String departmentName) {
        this.departmentName = departmentName;
        return this;
    }

    public String getDepartmentGroupId() {
        return departmentGroupId;
    }

    public Route setDepartmentGroupId(String departmentGroupId) {
        this.departmentGroupId = departmentGroupId;
        return this;
    }

    public String getCreatorUserId() {
        return creatorUserId;
    }

    public Route setCreatorUserId(String creatorUserId) {
        this.creatorUserId = creatorUserId;
        return this;
    }

    public String getExternalRef() {
        return externalRef;
    }

    public Route setExternalRef(String externalRef) {
        this.externalRef = externalRef;
        return this;
    }

    public String getTriggerSource() {
        return triggerSource;
    }

    public Route setTriggerSource(String triggerSource) {
        this.triggerSource = triggerSource;
        return this;
    }

    public String getDocxTemplateId() {
        return docxTemplateId;
    }

    public Route setDocxTemplateId(String docxTemplateId) {
        this.docxTemplateId = docxTemplateId;
        return this;
    }

    public String getDocxTemplateName() {
        return docxTemplateName;
    }

    public Route setDocxTemplateName(String docxTemplateName) {
        this.docxTemplateName = docxTemplateName;
        return this;
    }

    public boolean isDocxAppendHistory() {
        return docxAppendHistory;
    }

    public Route setDocxAppendHistory(boolean docxAppendHistory) {
        this.docxAppendHistory = docxAppendHistory;
        return this;
    }

    public String getSharePdfMode() {
        return sharePdfMode == null ? "STANDARD" : sharePdfMode;
    }

    public Route setSharePdfMode(String sharePdfMode) {
        this.sharePdfMode = sharePdfMode == null ? "STANDARD" : sharePdfMode;
        return this;
    }

    public boolean isShareAppendHistory() {
        return shareAppendHistory;
    }

    public Route setShareAppendHistory(boolean shareAppendHistory) {
        this.shareAppendHistory = shareAppendHistory;
        return this;
    }

    public String getCancelReason() {
        return cancelReason;
    }

    public Route setCancelReason(String cancelReason) {
        this.cancelReason = cancelReason;
        return this;
    }

    public String getCancelUserId() {
        return cancelUserId;
    }

    public Route setCancelUserId(String cancelUserId) {
        this.cancelUserId = cancelUserId;
        return this;
    }

    public Date getCreateDate() {
        return createDate;
    }

    public Route setCreateDate(Date createDate) {
        this.createDate = createDate;
        return this;
    }

    public Date getDeleteDate() {
        return deleteDate;
    }

    public Route setDeleteDate(Date deleteDate) {
        this.deleteDate = deleteDate;
        return this;
    }

    @Override
    public String toMessage() {
        return documentId;
    }

    @Override
    public String toString() {
        return MoreObjects.toStringHelper(this)
                .add("id", id)
                .add("name", name)
                .add("documentId", documentId)
                .add("createDate", createDate)
                .toString();
    }
}
