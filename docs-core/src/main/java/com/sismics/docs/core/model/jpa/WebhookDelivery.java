package com.sismics.docs.core.model.jpa;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.util.Date;

/**
 * Workflow webhook delivery record (audit log & retry queue).
 */
@Entity
@Table(name = "T_WEBHOOK_DELIVERY")
public class WebhookDelivery {
    public static final String STATUS_PENDING = "PENDING";
    public static final String STATUS_SUCCESS = "SUCCESS";
    public static final String STATUS_FAILED = "FAILED";

    @Id
    @Column(name = "WHD_ID_C", length = 36)
    private String id;

    @Column(name = "WHD_IDROUTEMODEL_C", nullable = false, length = 36)
    private String routeModelId;

    @Column(name = "WHD_IDROUTE_C", length = 36)
    private String routeId;

    @Column(name = "WHD_EVENT_C", nullable = false, length = 40)
    private String event;

    @Column(name = "WHD_TARGETURL_C", nullable = false, length = 500)
    private String targetUrl;

    @Column(name = "WHD_PAYLOAD_C", nullable = false, length = 65535)
    private String payload;

    @Column(name = "WHD_STATUS_C", nullable = false, length = 20)
    private String status;

    @Column(name = "WHD_HTTPSTATUS_N")
    private Integer httpStatus;

    @Column(name = "WHD_ATTEMPTCOUNT_N", nullable = false)
    private int attemptCount;

    @Column(name = "WHD_LASTERROR_C", length = 1000)
    private String lastError;

    @Column(name = "WHD_CREATEDATE_D", nullable = false)
    private Date createDate;

    @Column(name = "WHD_LASTATTEMPTDATE_D")
    private Date lastAttemptDate;

    @Column(name = "WHD_NEXTRETRYDATE_D")
    private Date nextRetryDate;

    public String getId() {
        return id;
    }

    public WebhookDelivery setId(String id) {
        this.id = id;
        return this;
    }

    public String getRouteModelId() {
        return routeModelId;
    }

    public WebhookDelivery setRouteModelId(String routeModelId) {
        this.routeModelId = routeModelId;
        return this;
    }

    public String getRouteId() {
        return routeId;
    }

    public WebhookDelivery setRouteId(String routeId) {
        this.routeId = routeId;
        return this;
    }

    public String getEvent() {
        return event;
    }

    public WebhookDelivery setEvent(String event) {
        this.event = event;
        return this;
    }

    public String getTargetUrl() {
        return targetUrl;
    }

    public WebhookDelivery setTargetUrl(String targetUrl) {
        this.targetUrl = targetUrl;
        return this;
    }

    public String getPayload() {
        return payload;
    }

    public WebhookDelivery setPayload(String payload) {
        this.payload = payload;
        return this;
    }

    public String getStatus() {
        return status;
    }

    public WebhookDelivery setStatus(String status) {
        this.status = status;
        return this;
    }

    public Integer getHttpStatus() {
        return httpStatus;
    }

    public WebhookDelivery setHttpStatus(Integer httpStatus) {
        this.httpStatus = httpStatus;
        return this;
    }

    public int getAttemptCount() {
        return attemptCount;
    }

    public WebhookDelivery setAttemptCount(int attemptCount) {
        this.attemptCount = attemptCount;
        return this;
    }

    public String getLastError() {
        return lastError;
    }

    public WebhookDelivery setLastError(String lastError) {
        this.lastError = lastError;
        return this;
    }

    public Date getCreateDate() {
        return createDate;
    }

    public WebhookDelivery setCreateDate(Date createDate) {
        this.createDate = createDate;
        return this;
    }

    public Date getLastAttemptDate() {
        return lastAttemptDate;
    }

    public WebhookDelivery setLastAttemptDate(Date lastAttemptDate) {
        this.lastAttemptDate = lastAttemptDate;
        return this;
    }

    public Date getNextRetryDate() {
        return nextRetryDate;
    }

    public WebhookDelivery setNextRetryDate(Date nextRetryDate) {
        this.nextRetryDate = nextRetryDate;
        return this;
    }
}
