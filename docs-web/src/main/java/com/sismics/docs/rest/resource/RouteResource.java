package com.sismics.docs.rest.resource;

import com.google.common.base.Strings;
import com.sismics.docs.core.constant.*;
import com.sismics.docs.core.dao.*;
import com.sismics.docs.core.dao.criteria.RouteCriteria;
import com.sismics.docs.core.dao.criteria.RouteStepCriteria;
import com.sismics.docs.core.dao.dto.DocumentDto;
import com.sismics.docs.core.dao.dto.RouteDto;
import com.sismics.docs.core.dao.dto.RouteStepDto;
import com.sismics.docs.core.model.jpa.File;
import com.sismics.docs.core.model.jpa.Route;
import com.sismics.docs.core.model.jpa.RouteModel;
import com.sismics.docs.core.model.jpa.RouteStep;
import com.sismics.docs.core.service.WorkflowPdfExportService;
import com.sismics.docs.core.util.ActionUtil;
import com.sismics.docs.core.util.RoutingUtil;
import com.sismics.docs.core.util.SecurityUtil;
import com.sismics.docs.core.util.jpa.SortCriteria;
import com.sismics.docs.rest.constant.BaseFunction;
import com.sismics.rest.exception.ClientException;
import com.sismics.rest.exception.ForbiddenClientException;
import com.sismics.rest.util.ValidationUtil;

import jakarta.json.*;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.StreamingOutput;
import java.io.ByteArrayOutputStream;
import java.io.StringReader;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;

/**
 * Route REST resources.
 * 
 * @author bgamard
 */
@Path("/route")
public class RouteResource extends BaseResource {
    /**
     * Start a route on a document.
     *
     * @api {post} /route/start Start a route on a document
     * @apiName PostRouteStart
     * @apiGroup Route
     * @apiParam {String} routeModelId Route model ID
     * @apiParam {String} documentId Document ID
     * @apiSuccess {String} status Status OK
     * @apiError (client) InvalidRouteModel Invalid route model
     * @apiError (client) RunningRoute A running route already exists on this document
     * @apiError (client) ForbiddenError Access denied
     * @apiError (client) NotFound Route model or document not found
     * @apiPermission user
     * @apiVersion 1.5.0
     *
     * @return Response
     */
    @POST
    @Path("start")
    public Response start(@FormParam("routeModelId") String routeModelId,
                          @FormParam("documentId") String documentId) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }

        // Get the document
        AclDao aclDao = new AclDao();
        if (!aclDao.checkPermission(documentId, PermType.WRITE, getTargetIdList(null))) {
            throw new NotFoundException();
        }

        // Get the route model
        RouteModelDao routeModelDao = new RouteModelDao();
        RouteModel routeModel = routeModelDao.getActiveById(routeModelId);
        if (routeModel == null) {
            throw new NotFoundException();
        }

        // Check permission on this route model
        if (!aclDao.checkPermission(routeModelId, PermType.READ, getTargetIdList(null))) {
            throw new ForbiddenClientException();
        }

        // Avoid creating 2 running routes on the same document
        RouteStepDao routeStepDao = new RouteStepDao();
        if (routeStepDao.getCurrentStep(documentId) != null) {
            throw new ClientException("RunningRoute", "A running route already exists on this document");
        }

        // Create the route (snapshotting the current RouteModel version)
        Route route = new Route()
                .setDocumentId(documentId)
                .setName(routeModel.getName())
                .setVersion(routeModel.getVersion());
        RouteDao routeDao = new RouteDao();
        routeDao.create(route, principal.getId());

        // Create the steps
        try (JsonReader reader = Json.createReader(new StringReader(routeModel.getSteps()))) {
            JsonArray stepsJson = reader.readArray();
            for (int order = 0; order < stepsJson.size(); order++) {
                JsonObject step = stepsJson.getJsonObject(order);
                JsonObject target = step.getJsonObject("target");
                AclTargetType targetType = AclTargetType.valueOf(target.getString("type"));
                String targetName = target.getString("name");
                String transitions = null;
                if (step.containsKey("transitions")) {
                    transitions = step.getJsonArray("transitions").toString();
                }

                RouteStep routeStep = new RouteStep()
                        .setRouteId(route.getId())
                        .setName(step.getString("name"))
                        .setOrder(order)
                        .setType(RouteStepType.valueOf(step.getString("type")))
                        .setTransitions(transitions)
                        .setTargetId(SecurityUtil.getTargetIdFromName(targetName, targetType));

                if (routeStep.getTargetId() == null) {
                    throw new ClientException("InvalidRouteModel", "A step has an invalid target");
                }

                routeStepDao.create(routeStep);
            }
        }

        // Intialize ACLs on the first step
        RouteStepDto routeStepDto = routeStepDao.getCurrentStep(documentId);
        RoutingUtil.updateAcl(documentId, routeStepDto, null, principal.getId());
        RoutingUtil.sendRouteStepEmail(documentId, routeStepDto);

        JsonObjectBuilder step = routeStepDto.toJson();
        step.add("transitionable", getTargetIdList(null).contains(routeStepDto.getTargetId()));
        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("route_step", step);
        return Response.ok().entity(response.build()).build();
    }

    /**
     * Validate the current step of a route.
     *
     * @api {post} /route/validate Validate the current step of a route
     * @apiName PostRouteValidate
     * @apiGroup Route
     * @apiParam {String} documentId Document ID
     * @apiParam {String} transition Route step transition
     * @apiParam {String} comment Route step comment
     * @apiSuccess {String} status Status OK
     * @apiError (client) ForbiddenError Access denied
     * @apiError (client) NotFound Document or route not found
     * @apiPermission user
     * @apiVersion 1.5.0
     *
     * @return Response
     */
    @POST
    @Path("validate")
    public Response validate(@FormParam("documentId") String documentId,
                             @FormParam("transition") String transitionStr,
                             @FormParam("comment") String comment) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }

        // Get the document
        AclDao aclDao = new AclDao();
        DocumentDao documentDao = new DocumentDao();
        DocumentDto documentDto = documentDao.getDocument(documentId, PermType.READ, getTargetIdList(null));
        if (documentDto == null) {
            throw new NotFoundException();
        }

        // Get the current step
        RouteStepDao routeStepDao = new RouteStepDao();
        RouteStepDto routeStepDto = routeStepDao.getCurrentStep(documentId);
        if (routeStepDto == null) {
            throw new NotFoundException();
        }

        // Check permission to validate this step
        if (!getTargetIdList(null).contains(routeStepDto.getTargetId())) {
            throw new ForbiddenClientException();
        }

        // Validate data
        ValidationUtil.validateRequired(transitionStr, "transition");
        comment = ValidationUtil.validateLength(comment, "comment", 1, 500, true);
        RouteStepTransition routeStepTransition = RouteStepTransition.valueOf(transitionStr);
        if (routeStepDto.getType() == RouteStepType.VALIDATE && routeStepTransition != RouteStepTransition.VALIDATED
                || routeStepDto.getType() == RouteStepType.APPROVE
                && routeStepTransition != RouteStepTransition.APPROVED && routeStepTransition != RouteStepTransition.REJECTED) {
            throw new ClientException("ValidationError", "Invalid transition for this route step type");
        }

        // Execute actions
        if (routeStepDto.getTransitions() != null) {
            try (JsonReader reader = Json.createReader(new StringReader(routeStepDto.getTransitions()))) {
                JsonArray transitions = reader.readArray();
                // Filter out our transition
                for (int i = 0; i < transitions.size(); i++) {
                    JsonObject transition = transitions.getJsonObject(i);
                    if (transition.getString("name").equals(routeStepTransition.name())) {
                        // Transition found, execute those actions
                        JsonArray actions = transition.getJsonArray("actions");
                        for (int j = 0; j < actions.size(); j++) {
                            JsonObject action = actions.getJsonObject(j);
                            ActionType actionType = ActionType.valueOf(action.getString("type"));
                            ActionUtil.executeAction(actionType, action, documentDto);
                        }
                    }
                }
            }
        }

        // Validate the step; if REJECTED, immediately terminate and freeze remaining steps as CANCELLED
        routeStepDao.endRouteStep(routeStepDto.getId(), routeStepTransition, comment, principal.getId());
        if (routeStepTransition == RouteStepTransition.REJECTED) {
            routeStepDao.cancelRemainingSteps(routeStepDto.getRouteId());
        }
        RouteStepDto newRouteStep = routeStepDao.getCurrentStep(documentId);
        RoutingUtil.updateAcl(documentId, newRouteStep, routeStepDto, principal.getId());
        if (newRouteStep != null) {
            RoutingUtil.sendRouteStepEmail(documentId, newRouteStep);
        }

        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("readable", aclDao.checkPermission(documentId, PermType.READ, getTargetIdList(null)));
        if (newRouteStep != null) {
            JsonObjectBuilder step = newRouteStep.toJson();
            step.add("transitionable", getTargetIdList(null).contains(newRouteStep.getTargetId()));
            response.add("route_step", step);
        }
        return Response.ok().entity(response.build()).build();
    }

    /**
     * Returns the routes on a document.
     *
     * @api {get} /route Get the routes on a document
     * @apiName GetRoutes
     * @apiGroup Route
     * @apiParam {String} documentId Document ID
     * @apiSuccess {Object[]} routes List of routes
     * @apiSuccess {String} routes.name Name
     * @apiSuccess {Number} routes.create_date Create date (timestamp)
     * @apiSuccess {Object[]} routes.steps Route steps
     * @apiSuccess {String} routes.steps.name Route step name
     * @apiSuccess {String="APPROVE", "VALIDATE"} routes.steps.type Route step type
     * @apiSuccess {String} routes.steps.comment Route step comment
     * @apiSuccess {Number} routes.steps.end_date Route step end date (timestamp)
     * @apiSuccess {String="APPROVED","REJECTED","VALIDATED"} routes.steps.transition Route step transition
     * @apiSuccess {Object} routes.steps.validator_username Validator username
     * @apiSuccess {Object} routes.steps.target Route step target
     * @apiSuccess {String} routes.steps.target.id Route step target ID
     * @apiSuccess {String} routes.steps.target.name Route step target name
     * @apiSuccess {String="USER","GROUP"} routes.steps.target.type Route step target type
     * @apiError (client) NotFound Document not found
     * @apiPermission none
     * @apiVersion 1.5.0
     *
     * @param documentId Document ID
     * @return Response
     */
    @GET
    public Response get(@QueryParam("documentId") String documentId) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }

        DocumentDao documentDao = new DocumentDao();
        DocumentDto documentDto = documentDao.getDocument(documentId, PermType.READ, getTargetIdList(null));
        if (documentDto == null) {
            throw new NotFoundException();
        }

        JsonArrayBuilder routes = Json.createArrayBuilder();

        RouteDao routeDao = new RouteDao();
        RouteStepDao routeStepDao = new RouteStepDao();
        List<RouteDto> routeDtoList = routeDao.findByCriteria(new RouteCriteria()
                .setDocumentId(documentId), new SortCriteria(2, false));
        for (RouteDto routeDto : routeDtoList) {
            List<RouteStepDto> routeStepDtoList = routeStepDao.findByCriteria(new RouteStepCriteria()
                    .setRouteId(routeDto.getId()), new SortCriteria(6, true));
            JsonArrayBuilder steps = Json.createArrayBuilder();

            for (RouteStepDto routeStepDto : routeStepDtoList) {
                steps.add(routeStepDto.toJson());
            }

            routes.add(Json.createObjectBuilder()
                    .add("id", routeDto.getId())
                    .add("name", routeDto.getName())
                    .add("version", routeDto.getVersion())
                    .add("status", computeRouteStatus(routeStepDtoList))
                    .add("creator_username", Strings.nullToEmpty(routeDto.getCreatorUsername()))
                    .add("creator_name", Strings.nullToEmpty(routeDto.getCreatorName()))
                    .add("create_date", routeDto.getCreateTimestamp())
                    .add("steps", steps));
        }

        JsonObjectBuilder json = Json.createObjectBuilder()
                .add("routes", routes);
        return Response.ok().entity(json.build()).build();
    }

    /**
     * Returns the current user's pending workflow count for navbar badge display.
     */
    @GET
    @Path("summary")
    public Response summary() {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        if ("guest".equalsIgnoreCase(principal.getName())) {
            return Response.ok().entity(Json.createObjectBuilder().add("pending_count", 0).build()).build();
        }
        long pendingCount = new RouteDao().countPendingRoutes(getTargetIdList(null));
        return Response.ok().entity(Json.createObjectBuilder().add("pending_count", pendingCount).build()).build();
    }

    /**
     * Lists workflow items for the Workflow Center (pending / initiated / reviewed / all [admin only]),
     * supporting single-day or date-range filtering (dateFrom / dateTo) and keyword search.
     */
    @GET
    @Path("list")
    public Response list(@QueryParam("scope") String scope,
                         @QueryParam("dateFrom") String dateFromStr,
                         @QueryParam("dateTo") String dateToStr,
                         @QueryParam("tz_offset") Integer tzOffset,
                         @QueryParam("q") String keyword,
                         @QueryParam("offset") Integer offset,
                         @QueryParam("limit") Integer limit) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        if ("guest".equalsIgnoreCase(principal.getName())) {
            throw new ForbiddenClientException();
        }

        String resolvedScope = Strings.isNullOrEmpty(scope) ? "pending" : scope.trim().toLowerCase();
        if (!"pending".equals(resolvedScope) && !"initiated".equals(resolvedScope)
                && !"reviewed".equals(resolvedScope) && !"all".equals(resolvedScope)) {
            throw new ClientException("ValidationError", "Invalid scope: " + resolvedScope);
        }
        if ("all".equals(resolvedScope)) {
            checkBaseFunction(BaseFunction.ADMIN);
        }

        Date dateFrom = null;
        Date dateTo = null;
        int offsetMinutes = tzOffset == null ? 0 : tzOffset;
        LocalDate parsedFrom = parseIsoDate(dateFromStr, "dateFrom");
        LocalDate parsedTo = parseIsoDate(dateToStr, "dateTo");
        if (parsedFrom != null && parsedTo == null) {
            parsedTo = parsedFrom; // Single-day query when only dateFrom is specified
        } else if (parsedFrom == null && parsedTo != null) {
            parsedFrom = parsedTo;
        }
        if (parsedFrom != null && parsedTo != null && parsedFrom.isAfter(parsedTo)) {
            throw new ClientException("ValidationError", "dateFrom must be before or equal to dateTo");
        }
        if (parsedFrom != null) {
            LocalDateTime startLdt = parsedFrom.atStartOfDay().plusMinutes(offsetMinutes);
            dateFrom = Date.from(startLdt.toInstant(ZoneOffset.UTC));
        }
        if (parsedTo != null) {
            LocalDateTime endLdt = parsedTo.plusDays(1).atStartOfDay().plusMinutes(offsetMinutes).minusNanos(1_000_000L);
            dateTo = Date.from(endLdt.toInstant(ZoneOffset.UTC));
        }

        int resolvedOffset = offset == null || offset < 0 ? 0 : offset;
        int resolvedLimit = limit == null || limit <= 0 ? 50 : Math.min(limit, 200);

        RouteDao routeDao = new RouteDao();
        Map<String, Object> result = routeDao.findWorkflowItems(
                resolvedScope, principal.getId(), getTargetIdList(null),
                dateFrom, dateTo, keyword, resolvedOffset, resolvedLimit);

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) result.get("items");
        JsonArrayBuilder arr = Json.createArrayBuilder();
        for (Map<String, Object> it : items) {
            arr.add(Json.createObjectBuilder()
                    .add("route_id", String.valueOf(it.get("route_id")))
                    .add("document_id", String.valueOf(it.get("document_id")))
                    .add("document_title", String.valueOf(it.get("document_title")))
                    .add("route_name", String.valueOf(it.get("route_name")))
                    .add("route_version", ((Number) it.get("route_version")).intValue())
                    .add("step_name", String.valueOf(it.get("step_name")))
                    .add("step_type", String.valueOf(it.get("step_type")))
                    .add("status", String.valueOf(it.get("status")))
                    .add("comment", String.valueOf(it.get("comment")))
                    .add("action_date", ((Number) it.get("action_date")).longValue())
                    .add("create_date", ((Number) it.get("create_date")).longValue())
                    .add("creator_username", String.valueOf(it.get("creator_username")))
                    .add("creator_name", String.valueOf(it.get("creator_name"))));
        }

        return Response.ok().entity(Json.createObjectBuilder()
                .add("total", ((Number) result.get("total")).intValue())
                .add("items", arr)
                .build()).build();
    }

    /**
     * Returns full step-by-step approval details for a single workflow round,
     * restricted strictly to admins, document READ holders, or participants of that specific round.
     */
    @GET
    @Path("{routeId: [a-z0-9\\-]+}/detail")
    public Response detail(@PathParam("routeId") String routeId) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        if ("guest".equalsIgnoreCase(principal.getName())) {
            throw new ForbiddenClientException();
        }

        RouteDao routeDao = new RouteDao();
        Map<String, Object> header = routeDao.findRouteHeaderById(routeId);
        if (header == null) {
            throw new NotFoundException();
        }

        String documentId = String.valueOf(header.get("document_id"));
        List<String> targetIdList = getTargetIdList(null);
        boolean isAdmin = hasBaseFunction(BaseFunction.ADMIN);
        boolean docReadable = new AclDao().checkPermission(documentId, PermType.READ, targetIdList);
        boolean isParticipant = isAdmin || docReadable || routeDao.isRouteParticipant(routeId, principal.getId(), targetIdList);
        if (!isParticipant) {
            throw new ForbiddenClientException();
        }

        List<RouteStepDto> stepList = new RouteStepDao().findByCriteria(
                new RouteStepCriteria().setRouteId(routeId), new SortCriteria(6, true));
        JsonArrayBuilder stepsArr = Json.createArrayBuilder();
        for (RouteStepDto stepDto : stepList) {
            stepsArr.add(stepDto.toJson());
        }

        return Response.ok().entity(Json.createObjectBuilder()
                .add("route_id", String.valueOf(header.get("route_id")))
                .add("document_id", documentId)
                .add("document_title", String.valueOf(header.get("document_title")))
                .add("document_readable", docReadable)
                .add("route_name", String.valueOf(header.get("route_name")))
                .add("route_version", ((Number) header.get("route_version")).intValue())
                .add("status", computeRouteStatus(stepList))
                .add("create_date", ((Number) header.get("create_date")).longValue())
                .add("creator_username", String.valueOf(header.get("creator_username")))
                .add("creator_name", String.valueOf(header.get("creator_name")))
                .add("steps", stepsArr)
                .build()).build();
    }

    /**
     * Exports a document's complete workflow approval history (all rounds, versions, files, and comments) as a PDF.
     */
    @GET
    @Path("export")
    public Response exportPdf(@QueryParam("documentId") String documentId,
                              @QueryParam("routeId") String routeId,
                              @QueryParam("lang") String lang,
                              @QueryParam("tz_offset") Integer tzOffset) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        if ("guest".equalsIgnoreCase(principal.getName())) {
            throw new ForbiddenClientException();
        }

        RouteDao routeDao = new RouteDao();
        RouteStepDao routeStepDao = new RouteStepDao();
        List<String> targetIdList = getTargetIdList(null);
        boolean isAdmin = hasBaseFunction(BaseFunction.ADMIN);

        DocumentDto documentDto;
        List<RouteDto> routeDtoList;

        if (!Strings.isNullOrEmpty(routeId)) {
            Map<String, Object> header = routeDao.findRouteHeaderById(routeId.trim());
            if (header == null) {
                throw new NotFoundException();
            }
            String resolvedDocId = String.valueOf(header.get("document_id"));
            boolean docReadable = new AclDao().checkPermission(resolvedDocId, PermType.READ, targetIdList);
            if (!isAdmin && !docReadable && !routeDao.isRouteParticipant(routeId.trim(), principal.getId(), targetIdList)) {
                throw new ForbiddenClientException();
            }
            documentDto = new DocumentDto();
            documentDto.setId(resolvedDocId);
            documentDto.setTitle(String.valueOf(header.get("document_title")));
            documentId = resolvedDocId;

            RouteDto single = new RouteDto()
                    .setId(routeId.trim())
                    .setName(String.valueOf(header.get("route_name")))
                    .setVersion(((Number) header.get("route_version")).intValue())
                    .setCreateTimestamp(((Number) header.get("create_date")).longValue())
                    .setCreatorUsername(String.valueOf(header.get("creator_username")))
                    .setCreatorName(String.valueOf(header.get("creator_name")));
            routeDtoList = java.util.Collections.singletonList(single);
        } else {
            ValidationUtil.validateRequired(documentId, "documentId");
            DocumentDao documentDao = new DocumentDao();
            documentDto = documentDao.getDocument(documentId, PermType.READ, targetIdList);
            if (documentDto == null) {
                throw new NotFoundException();
            }
            routeDtoList = routeDao.findByCriteria(new RouteCriteria()
                    .setDocumentId(documentId), new SortCriteria(2, true));
            if (routeDtoList.isEmpty()) {
                throw new NotFoundException();
            }
        }

        List<WorkflowPdfExportService.RoundRecord> rounds = new ArrayList<>();
        int roundNum = 1;
        for (RouteDto routeDto : routeDtoList) {
            List<RouteStepDto> steps = routeStepDao.findByCriteria(new RouteStepCriteria()
                    .setRouteId(routeDto.getId()), new SortCriteria(6, true));
            rounds.add(new WorkflowPdfExportService.RoundRecord(
                    roundNum++, routeDto, computeRouteStatus(steps), steps));
        }

        List<File> files = new FileDao().getByDocumentId(null, documentId);
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try {
            new WorkflowPdfExportService().exportPdf(
                    documentDto, files, rounds, principal.getName(), lang, tzOffset, baos);
        } catch (Exception e) {
            throw new com.sismics.rest.exception.ServerException("PdfExportError", "Error exporting workflow PDF", e);
        }

        byte[] pdfBytes = baos.toByteArray();
        String safeTitle = Strings.nullToEmpty(documentDto.getTitle()).replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        if (safeTitle.isEmpty()) {
            safeTitle = documentId;
        }
        String fileName = "workflow-" + safeTitle + ".pdf";
        String encodedFileName = URLEncoder.encode(fileName, StandardCharsets.UTF_8).replace("+", "%20");
        StreamingOutput stream = os -> {
            os.write(pdfBytes);
            os.flush();
        };
        return Response.ok(stream, "application/pdf")
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"workflow.pdf\"; filename*=UTF-8''" + encodedFileName)
                .header(HttpHeaders.CONTENT_LENGTH, pdfBytes.length)
                .build();
    }

    private static LocalDate parseIsoDate(String raw, String fieldName) {
        if (Strings.isNullOrEmpty(raw)) {
            return null;
        }
        try {
            return LocalDate.parse(raw.trim());
        } catch (Exception e) {
            throw new ClientException("ValidationError", "Invalid date format for " + fieldName + " (expected yyyy-MM-dd)");
        }
    }

    private static String computeRouteStatus(List<RouteStepDto> steps) {
        if (steps == null || steps.isEmpty()) {
            return "COMPLETED";
        }
        for (RouteStepDto s : steps) {
            if (s.getEndDateTimestamp() == null) {
                return "PENDING";
            }
        }
        for (RouteStepDto s : steps) {
            if ("REJECTED".equalsIgnoreCase(s.getTransition())) {
                return "REJECTED";
            }
        }
        for (RouteStepDto s : steps) {
            if ("CANCELLED".equalsIgnoreCase(s.getTransition())) {
                return "CANCELLED";
            }
        }
        return "COMPLETED";
    }

    /**
     * Cancel a route.
     *
     * @api {delete} /route Cancel a route
     * @apiName DeleteRoute
     * @apiGroup Route
     * @apiParam {String} documentId Document ID
     * @apiSuccess {String} status Status OK
     * @apiError (client) ForbiddenError Access denied
     * @apiError (client) NotFound Document or route not found
     * @apiPermission user
     * @apiVersion 1.5.0
     *
     * @return Response
     */
    @DELETE
    public Response delete(@QueryParam("documentId") String documentId,
                           @QueryParam("comment") String comment) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }

        // Get the document
        AclDao aclDao = new AclDao();
        if (!aclDao.checkPermission(documentId, PermType.WRITE, getTargetIdList(null))) {
            throw new NotFoundException();
        }

        // Get the current step
        RouteStepDao routeStepDao = new RouteStepDao();
        RouteStepDto routeStepDto = routeStepDao.getCurrentStep(documentId);
        if (routeStepDto == null) {
            throw new NotFoundException();
        }

        comment = ValidationUtil.validateLength(comment, "comment", 1, 500, true);

        // Remove the temporary ACLs
        RoutingUtil.updateAcl(documentId, null, routeStepDto, principal.getId());

        // Freeze the active route as CANCELLED in immutable history (never soft-delete)
        RouteDao routeDao = new RouteDao();
        routeDao.cancelRoute(routeStepDto.getRouteId(), routeStepDto.getId(), comment, principal.getId());

        // Always return OK
        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("status", "ok");
        return Response.ok().entity(response.build()).build();
    }
}
