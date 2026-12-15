package com.sismics.docs.rest.resource;

import com.google.common.base.Strings;
import com.sismics.docs.core.constant.WebhookEvent;
import com.sismics.docs.core.dao.WebhookDao;
import com.sismics.docs.core.dao.WebhookDeliveryDao;
import com.sismics.docs.core.dao.criteria.WebhookCriteria;
import com.sismics.docs.core.dao.dto.WebhookDto;
import com.sismics.docs.core.model.context.AppContext;
import com.sismics.docs.core.model.jpa.Webhook;
import com.sismics.docs.core.model.jpa.WebhookDelivery;
import com.sismics.docs.core.util.jpa.SortCriteria;
import com.sismics.docs.rest.constant.BaseFunction;
import com.sismics.rest.exception.ForbiddenClientException;
import com.sismics.rest.util.ValidationUtil;

import jakarta.json.Json;
import jakarta.json.JsonArrayBuilder;
import jakarta.json.JsonObjectBuilder;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Response;
import java.util.List;
import java.util.Map;

/**
 * Webhook REST resources (document webhooks + workflow webhook delivery monitoring & manual retry).
 *
 * @author bgamard
 */
@Path("/webhook")
public class WebhookResource extends BaseResource {
    /**
     * Returns the list of all document webhooks.
     */
    @GET
    public Response list(@QueryParam("document") String documentId) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkBaseFunction(BaseFunction.ADMIN);

        WebhookDao webhookDao = new WebhookDao();
        JsonArrayBuilder webhooks = Json.createArrayBuilder();
        List<WebhookDto> webhookDtoList = webhookDao.findByCriteria(new WebhookCriteria(), new SortCriteria(2, true));
        for (WebhookDto webhookDto : webhookDtoList) {
            webhooks.add(Json.createObjectBuilder()
                    .add("id", webhookDto.getId())
                    .add("event", webhookDto.getEvent())
                    .add("url", webhookDto.getUrl())
                    .add("create_date", webhookDto.getCreateTimestamp()));
        }

        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("webhooks", webhooks);
        return Response.ok().entity(response.build()).build();
    }

    /**
     * Add a document webhook.
     */
    @PUT
    public Response add(@FormParam("event") String eventStr,
                        @FormParam("url") String url) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkBaseFunction(BaseFunction.ADMIN);

        WebhookEvent event = WebhookEvent.valueOf(ValidationUtil.validateLength(eventStr, "event", 1, 50, false));
        url = ValidationUtil.validateLength(url, "url", 1, 1024, false);

        WebhookDao webhookDao = new WebhookDao();
        webhookDao.create(new Webhook()
                .setUrl(url)
                .setEvent(event));

        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("status", "ok");
        return Response.ok().entity(response.build()).build();
    }

    /**
     * Delete a document webhook.
     */
    @DELETE
    @Path("{id: [a-z0-9\\-]+}")
    public Response delete(@PathParam("id") String id) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkBaseFunction(BaseFunction.ADMIN);

        WebhookDao webhookDao = new WebhookDao();
        Webhook webhook = webhookDao.getActiveById(id);
        if (webhook == null) {
            throw new NotFoundException();
        }

        webhookDao.delete(webhook.getId());

        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("status", "ok");
        return Response.ok().entity(response.build()).build();
    }

    /**
     * Lists workflow webhook delivery logs with server-side pagination and multi-dimensional filtering.
     */
    @GET
    @Path("deliveries")
    public Response listDeliveries(@QueryParam("status") String status,
                                   @QueryParam("event") String event,
                                   @QueryParam("category") String category,
                                   @QueryParam("routeModelId") String routeModelId,
                                   @QueryParam("q") String keyword,
                                   @QueryParam("grouped") Boolean grouped,
                                   @QueryParam("offset") Integer offset,
                                   @QueryParam("limit") Integer limit) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkWorkflowManager();

        int safeOffset = offset == null || offset < 0 ? 0 : offset;
        int safeLimit = limit == null ? 20 : Math.min(100, Math.max(1, limit));
        boolean isGrouped = Boolean.TRUE.equals(grouped);

        Map<String, Object> result = new WebhookDeliveryDao().search(
                status, event, category, routeModelId, keyword, safeOffset, safeLimit, isGrouped);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = (List<Map<String, Object>>) result.get("deliveries");
        JsonArrayBuilder arr = Json.createArrayBuilder();
        for (Map<String, Object> row : rows) {
            JsonObjectBuilder obj = toDeliveryJson(row);
            if (isGrouped) {
                obj.add("group_key", String.valueOf(row.get("group_key")))
                        .add("event_count", ((Number) row.get("event_count")).intValue())
                        .add("failed_count", ((Number) row.get("failed_count")).intValue())
                        .add("retry_target_id", String.valueOf(row.get("retry_target_id")));
                JsonArrayBuilder eventsArr = Json.createArrayBuilder();
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> subEvents = (List<Map<String, Object>>) row.get("events");
                if (subEvents != null) {
                    for (Map<String, Object> ev : subEvents) {
                        eventsArr.add(toDeliveryJson(ev));
                    }
                }
                obj.add("events", eventsArr);
            }
            arr.add(obj);
        }

        return Response.ok().entity(Json.createObjectBuilder()
                .add("total", ((Number) result.get("total")).intValue())
                .add("grouped", isGrouped)
                .add("deliveries", arr)
                .build()).build();
    }

    private static JsonObjectBuilder toDeliveryJson(Map<String, Object> row) {
        JsonObjectBuilder obj = Json.createObjectBuilder()
                .add("id", String.valueOf(row.get("id")))
                .add("route_model_id", String.valueOf(row.get("route_model_id")))
                .add("route_model_name", String.valueOf(row.get("route_model_name")))
                .add("route_category", String.valueOf(row.get("route_category")))
                .add("route_id", String.valueOf(row.get("route_id")))
                .add("document_id", String.valueOf(row.get("document_id")))
                .add("document_title", String.valueOf(row.get("document_title")))
                .add("external_ref", String.valueOf(row.get("external_ref")))
                .add("trigger_source", String.valueOf(row.get("trigger_source")))
                .add("creator_username", String.valueOf(row.get("creator_username")))
                .add("creator_name", String.valueOf(row.get("creator_name")))
                .add("event", String.valueOf(row.get("event")))
                .add("target_url", String.valueOf(row.get("target_url")))
                .add("payload", String.valueOf(row.get("payload")))
                .add("status", String.valueOf(row.get("status")))
                .add("attempt_count", ((Number) row.get("attempt_count")).intValue())
                .add("last_error", String.valueOf(row.get("last_error")))
                .add("create_date", ((Number) row.get("create_date")).longValue());
        if (row.get("http_status") != null) {
            obj.add("http_status", ((Number) row.get("http_status")).intValue());
        } else {
            obj.addNull("http_status");
        }
        if (row.get("last_attempt_date") != null) {
            obj.add("last_attempt_date", ((Number) row.get("last_attempt_date")).longValue());
        } else {
            obj.addNull("last_attempt_date");
        }
        if (row.get("next_retry_date") != null) {
            obj.add("next_retry_date", ((Number) row.get("next_retry_date")).longValue());
        } else {
            obj.addNull("next_retry_date");
        }
        return obj;
    }

    /**
     * Immediately retries a workflow webhook delivery record and returns its updated status.
     */
    @POST
    @Path("deliveries/{id: [a-z0-9\\-]+}/retry")
    public Response retryDelivery(@PathParam("id") String id) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkWorkflowManager();

        WebhookDelivery delivery = new WebhookDeliveryDao().getById(id);
        if (delivery == null) {
            throw new NotFoundException();
        }

        WebhookDelivery updated = AppContext.getInstance().getWebhookDeliveryService().retryInCurrentTx(delivery);
        JsonObjectBuilder resp = Json.createObjectBuilder()
                .add("id", updated.getId())
                .add("status", updated.getStatus())
                .add("attempt_count", updated.getAttemptCount())
                .add("last_error", Strings.nullToEmpty(updated.getLastError()));
        if (updated.getHttpStatus() != null) {
            resp.add("http_status", updated.getHttpStatus());
        } else {
            resp.addNull("http_status");
        }
        if (updated.getLastAttemptDate() != null) {
            resp.add("last_attempt_date", updated.getLastAttemptDate().getTime());
        }
        return Response.ok().entity(resp.build()).build();
    }
}
