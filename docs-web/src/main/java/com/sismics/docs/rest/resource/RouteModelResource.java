package com.sismics.docs.rest.resource;

import com.google.common.base.Strings;
import com.google.common.collect.Lists;
import com.sismics.docs.core.constant.*;
import com.sismics.docs.core.dao.AclDao;
import com.sismics.docs.core.dao.GroupDao;
import com.sismics.docs.core.dao.RouteModelDao;
import com.sismics.docs.core.dao.UserDao;
import com.sismics.docs.core.dao.criteria.RouteModelCriteria;
import com.sismics.docs.core.dao.dto.RouteModelDto;
import com.sismics.docs.core.model.jpa.Acl;
import com.sismics.docs.core.model.jpa.Group;
import com.sismics.docs.core.model.jpa.RouteModel;
import com.sismics.docs.core.model.jpa.User;
import com.sismics.docs.core.util.ActionUtil;
import com.sismics.docs.core.util.WorkflowFormUtil;
import com.sismics.docs.core.util.jpa.SortCriteria;
import com.sismics.docs.rest.constant.BaseFunction;
import com.sismics.rest.exception.ClientException;
import com.sismics.rest.exception.ForbiddenClientException;
import com.sismics.rest.util.AclUtil;
import com.sismics.rest.util.ValidationUtil;

import jakarta.json.*;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.Response;
import java.io.StringReader;
import java.util.List;

/**
 * Route model REST resources.
 * 
 * @author bgamard
 */
@Path("/routemodel")
public class RouteModelResource extends BaseResource {
    /**
     * Returns the list of all route models.
     *
     * @api {get} /routemodel Get route models
     * @apiName GetRouteModel
     * @apiGroup RouteModel
     * @apiParam {Number} sort_column Column index to sort on
     * @apiParam {Boolean} asc If true, sort in ascending order
     * @apiSuccess {Object[]} routemodels List of route models
     * @apiSuccess {String} routemodels.id ID
     * @apiSuccess {String} routemodels.name Name
     * @apiSuccess {Number} routemodels.create_date Create date (timestamp)
     * @apiError (client) ForbiddenError Access denied
     * @apiPermission user
     * @apiVersion 1.5.0
     *
     * @return Response
     */
    @GET
    public Response list(
            @QueryParam("sort_column") Integer sortColumn,
            @QueryParam("asc") Boolean asc) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }

        JsonArrayBuilder routeModels = Json.createArrayBuilder();
        SortCriteria sortCriteria = new SortCriteria(sortColumn, asc);

        RouteModelDao routeModelDao = new RouteModelDao();
        boolean isManager = canManageWorkflows();
        List<String> targetList = isManager ? null : getTargetIdList(null);
        List<RouteModelDto> routeModelDtoList = routeModelDao.findByCriteria(new RouteModelCriteria().setTargetIdList(targetList), sortCriteria);

        // Batch load READ ACLs (launch permissions) for workflow managers in a single query
        java.util.Map<String, java.util.List<JsonObject>> aclMap = new java.util.HashMap<>();
        if (isManager && !routeModelDtoList.isEmpty()) {
            @SuppressWarnings("unchecked")
            List<Object[]> aclRows = com.sismics.util.context.ThreadLocalContext.get().getEntityManager()
                    .createNativeQuery(
                            "select a.ACL_SOURCEID_C, 'GROUP', g.GRP_NAME_C, g.GRP_DISPLAYNAMES_C "
                            + "from T_ACL a join T_GROUP g on g.GRP_ID_C = a.ACL_TARGETID_C "
                            + "where a.ACL_DELETEDATE_D is null and a.ACL_TYPE_C = 'USER' and a.ACL_PERM_C = 'READ' "
                            + "and g.GRP_DELETEDATE_D is null "
                            + "union all "
                            + "select a.ACL_SOURCEID_C, 'USER', u.USE_USERNAME_C, u.USE_NAME_C "
                            + "from T_ACL a join T_USER u on u.USE_ID_C = a.ACL_TARGETID_C "
                            + "where a.ACL_DELETEDATE_D is null and a.ACL_TYPE_C = 'USER' and a.ACL_PERM_C = 'READ' "
                            + "and u.USE_DELETEDATE_D is null and u.USE_DISABLEDATE_D is null and u.USE_USERNAME_C <> 'guest'")
                    .getResultList();
            java.util.Map<String, java.util.Set<String>> seenKeys = new java.util.HashMap<>();
            for (Object[] row : aclRows) {
                String srcId = (String) row[0];
                String tType = (String) row[1];
                String tName = (String) row[2];
                String extra = (String) row[3];
                String dedupKey = tType + ":" + tName;
                if (!seenKeys.computeIfAbsent(srcId, k -> new java.util.HashSet<>()).add(dedupKey)) {
                    continue;
                }
                JsonObjectBuilder ab = Json.createObjectBuilder()
                        .add("type", tType)
                        .add("name", tName);
                if ("GROUP".equals(tType)) {
                    ab.add("display_names", parseJsonObjectOrEmpty(extra));
                } else {
                    ab.add("display_name", Strings.nullToEmpty(extra));
                }
                aclMap.computeIfAbsent(srcId, k -> new java.util.ArrayList<>()).add(ab.build());
            }
        }

        for (RouteModelDto routeModelDto : routeModelDtoList) {
            JsonObjectBuilder mb = Json.createObjectBuilder()
                    .add("id", routeModelDto.getId())
                    .add("name", routeModelDto.getName())
                    .add("category", Strings.nullToEmpty(routeModelDto.getCategory()))
                    .add("header", Strings.nullToEmpty(routeModelDto.getHeader()))
                    .add("footer", Strings.nullToEmpty(routeModelDto.getFooter()))
                    .add("version", routeModelDto.getVersion())
                    .add("create_date", routeModelDto.getCreateTimestamp())
                    .add("uses_department_manager", routeModelDto.isUsesDepartmentManager())
                    .add("require_files", routeModelDto.isRequireFiles())
                    .add("form_fields", WorkflowFormUtil.parseArrayOrEmpty(routeModelDto.getFormFields()));
            if (isManager) {
                JsonArrayBuilder aclsArr = Json.createArrayBuilder();
                for (JsonObject ao : aclMap.getOrDefault(routeModelDto.getId(), java.util.Collections.emptyList())) {
                    aclsArr.add(ao);
                }
                mb.add("acls", aclsArr);
            }
            routeModels.add(mb);
        }

        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("routemodels", routeModels);
        return Response.ok().entity(response.build()).build();
    }

    /**
     * Add a route model.
     *
     * @api {put} /routemodel Add a route model
     * @apiName PutRouteModel
     * @apiGroup RouteModel
     * @apiParam {String} name Route model name
     * @apiParam {String} steps Steps data in JSON
     * @apiSuccess {String} id Route model ID
     * @apiError (client) ForbiddenError Access denied
     * @apiError (client) ValidationError Validation error
     * @apiPermission admin
     * @apiVersion 1.5.0
     *
     * @return Response
     */
    @PUT
    public Response add(@FormParam("name") String name,
                        @FormParam("category") String category,
                        @FormParam("header") String header,
                        @FormParam("footer") String footer,
                        @FormParam("steps") String steps,
                        @FormParam("form_fields") String formFields,
                        @FormParam("require_files") Boolean requireFiles) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkWorkflowManager();

        // Validate input
        name = ValidationUtil.validateLength(name, "name", 1, 50, false);
        category = normalizeCategory(category);
        header = normalizeHeaderFooter(header, "header");
        footer = normalizeHeaderFooter(footer, "footer");
        steps = ValidationUtil.validateLength(steps, "steps", 1, 5000, false);
        String normalizedFormFields;
        try {
            normalizedFormFields = WorkflowFormUtil.validateAndNormalizeFieldsJson(formFields);
        } catch (IllegalArgumentException e) {
            throw new ClientException("ValidationError", e.getMessage());
        }
        validateRouteModelSteps(steps, normalizedFormFields);

        // Create the route model
        RouteModelDao routeModelDao = new RouteModelDao();
        String id = routeModelDao.create(new RouteModel()
                .setName(name)
                .setCategory(category)
                .setHeader(header)
                .setFooter(footer)
                .setSteps(steps)
                .setFormFields(normalizedFormFields)
                .setRequireFiles(Boolean.TRUE.equals(requireFiles)), principal.getId());

        // Create read ACL
        AclDao aclDao = new AclDao();
        Acl acl = new Acl();
        acl.setPerm(PermType.READ);
        acl.setType(AclType.USER);
        acl.setSourceId(id);
        acl.setTargetId(principal.getId());
        aclDao.create(acl, principal.getId());

        // Create write ACL
        acl = new Acl();
        acl.setPerm(PermType.WRITE);
        acl.setType(AclType.USER);
        acl.setSourceId(id);
        acl.setTargetId(principal.getId());
        aclDao.create(acl, principal.getId());

        // Always return OK
        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("id", id);
        return Response.ok().entity(response.build()).build();
    }

    /**
     * Validate route model steps.
     *
     * @param steps Route model steps data
     */
    private void validateRouteModelSteps(String steps, String normalizedFormFields) {
        UserDao userDao = new UserDao();
        GroupDao groupDao = new GroupDao();
        java.util.Set<String> userPickerFieldKeys = new java.util.HashSet<>();
        java.util.Set<String> targetPickerFieldKeys = new java.util.HashSet<>();
        JsonArray initFieldsArr = WorkflowFormUtil.parseArrayOrEmpty(normalizedFormFields);
        for (int fi = 0; fi < initFieldsArr.size(); fi++) {
            JsonObject f = initFieldsArr.getJsonObject(fi);
            String fType = f.getString("type", "");
            if ("USER_PICKER".equals(fType)) {
                userPickerFieldKeys.add(f.getString("key", ""));
            } else if ("TARGET_PICKER".equals(fType)) {
                targetPickerFieldKeys.add(f.getString("key", ""));
            }
        }

        try (JsonReader reader = Json.createReader(new StringReader(steps))) {
            JsonArray stepsJson = reader.readArray();
            if (stepsJson.isEmpty()) {
                throw new ClientException("ValidationError", "At least one step is required");
            }
            for (int i = 0; i < stepsJson.size(); i++) {
                JsonObject step = stepsJson.getJsonObject(i);
                for (String key : step.keySet()) {
                    if (!"name".equals(key) && !"type".equals(key) && !"target".equals(key)
                            && !"transitions".equals(key) && !"allow_upload".equals(key)
                            && !"require_upload".equals(key) && !"skip_if_same_as_previous".equals(key)
                            && !"allow_reject".equals(key) && !"allow_reassign".equals(key)
                            && !"skip_if_unassigned".equals(key)
                            && !"form_fields".equals(key)
                            && !"step_condition".equals(key)
                            && !"target_rules".equals(key)
                            && !"multi_mode".equals(key)
                            && !"parallel_mode".equals(key)
                            && !"group_expand_mode".equals(key)) {
                        throw new ClientException("ValidationError", "Steps data not valid");
                    }
                }
                if (!step.containsKey("name") || !step.containsKey("type")
                        || !step.containsKey("target") || !step.containsKey("transitions")) {
                    throw new ClientException("ValidationError", "Steps data not valid");
                }
                if (step.containsKey("form_fields") && !step.isNull("form_fields")) {
                    if (step.get("form_fields").getValueType() != JsonValue.ValueType.ARRAY) {
                        throw new ClientException("ValidationError", "step.form_fields must be a JSON array");
                    }
                    try {
                        WorkflowFormUtil.validateAndNormalizeFieldsArray(step.getJsonArray("form_fields"));
                    } catch (IllegalArgumentException e) {
                        throw new ClientException("ValidationError", e.getMessage());
                    }
                }
                boolean allowUpload = false;
                boolean requireUpload = false;
                if (step.containsKey("allow_upload")) {
                    JsonValue val = step.get("allow_upload");
                    if (val.getValueType() != JsonValue.ValueType.TRUE && val.getValueType() != JsonValue.ValueType.FALSE) {
                        throw new ClientException("ValidationError", "step.allow_upload must be a boolean");
                    }
                    allowUpload = step.getBoolean("allow_upload");
                }
                if (step.containsKey("require_upload")) {
                    JsonValue val = step.get("require_upload");
                    if (val.getValueType() != JsonValue.ValueType.TRUE && val.getValueType() != JsonValue.ValueType.FALSE) {
                        throw new ClientException("ValidationError", "step.require_upload must be a boolean");
                    }
                    requireUpload = step.getBoolean("require_upload");
                }
                if (requireUpload && !allowUpload) {
                    throw new ClientException("ValidationError", "require_upload requires allow_upload to be enabled");
                }
                if (step.containsKey("skip_if_same_as_previous")) {
                    JsonValue val = step.get("skip_if_same_as_previous");
                    if (val.getValueType() != JsonValue.ValueType.TRUE && val.getValueType() != JsonValue.ValueType.FALSE) {
                        throw new ClientException("ValidationError", "step.skip_if_same_as_previous must be a boolean");
                    }
                }
                if (step.containsKey("skip_if_unassigned")) {
                    JsonValue val = step.get("skip_if_unassigned");
                    if (val.getValueType() != JsonValue.ValueType.TRUE && val.getValueType() != JsonValue.ValueType.FALSE) {
                        throw new ClientException("ValidationError", "step.skip_if_unassigned must be a boolean");
                    }
                }
                Boolean allowRejectVal = null;
                if (step.containsKey("allow_reject")) {
                    JsonValue val = step.get("allow_reject");
                    if (val.getValueType() != JsonValue.ValueType.TRUE && val.getValueType() != JsonValue.ValueType.FALSE) {
                        throw new ClientException("ValidationError", "step.allow_reject must be a boolean");
                    }
                    allowRejectVal = step.getBoolean("allow_reject");
                }
                if (step.containsKey("allow_reassign")) {
                    JsonValue val = step.get("allow_reassign");
                    if (val.getValueType() != JsonValue.ValueType.TRUE && val.getValueType() != JsonValue.ValueType.FALSE) {
                        throw new ClientException("ValidationError", "step.allow_reassign must be a boolean");
                    }
                }

                // Name
                ValidationUtil.validateLength(step.getString("name"), "step.name", 1, 200, false);

                // Type
                String typeStr = step.getString("type");
                RouteStepType type;
                try {
                    type = RouteStepType.valueOf(typeStr);
                } catch (IllegalArgumentException e) {
                    throw new ClientException("ValidationError", typeStr + "is not a valid route step type");
                }

                // Target
                JsonObject target = step.getJsonObject("target");
                validateStepTargetObject(target, userPickerFieldKeys, targetPickerFieldKeys, userDao, groupDao);
                validateMultiTargetOptions(step);

                // Conditional step_condition & target_rules
                if (step.containsKey("step_condition") && !step.isNull("step_condition")) {
                    if (step.get("step_condition").getValueType() != JsonValue.ValueType.OBJECT) {
                        throw new ClientException("ValidationError", "step.step_condition must be a JSON object");
                    }
                    try {
                        com.sismics.docs.core.util.WorkflowRoutingRuleEvaluator.validateAndNormalizeConditionGroup(step.getJsonObject("step_condition"));
                    } catch (IllegalArgumentException e) {
                        throw new ClientException("ValidationError", e.getMessage());
                    }
                }
                if (step.containsKey("target_rules") && !step.isNull("target_rules")) {
                    if (step.get("target_rules").getValueType() != JsonValue.ValueType.ARRAY) {
                        throw new ClientException("ValidationError", "step.target_rules must be a JSON array");
                    }
                    JsonArray rulesArr = step.getJsonArray("target_rules");
                    if (rulesArr.size() > 20) {
                        throw new ClientException("ValidationError", "step.target_rules cannot exceed 20 rules");
                    }
                    for (int ri = 0; ri < rulesArr.size(); ri++) {
                        if (rulesArr.get(ri).getValueType() != JsonValue.ValueType.OBJECT) {
                            throw new ClientException("ValidationError", "Each target rule must be a JSON object");
                        }
                        JsonObject rule = rulesArr.getJsonObject(ri);
                        if (!rule.containsKey("condition") || rule.isNull("condition")
                                || rule.get("condition").getValueType() != JsonValue.ValueType.OBJECT) {
                            throw new ClientException("ValidationError", "Each target rule must define a condition");
                        }
                        try {
                            JsonObject normCond = com.sismics.docs.core.util.WorkflowRoutingRuleEvaluator.validateAndNormalizeConditionGroup(rule.getJsonObject("condition"));
                            if (normCond == null) {
                                throw new ClientException("ValidationError", "Each target rule condition must have at least one clause");
                            }
                        } catch (IllegalArgumentException e) {
                            throw new ClientException("ValidationError", e.getMessage());
                        }
                        if (!rule.containsKey("target") || rule.isNull("target")
                                || rule.get("target").getValueType() != JsonValue.ValueType.OBJECT) {
                            throw new ClientException("ValidationError", "Each target rule must define a target");
                        }
                        validateStepTargetObject(rule.getJsonObject("target"), userPickerFieldKeys, targetPickerFieldKeys, userDao, groupDao);
                        validateMultiTargetOptions(rule);
                    }
                }

                // Register this step's own USER_PICKER / TARGET_PICKER keys so subsequent steps may reference them
                if (step.containsKey("form_fields") && !step.isNull("form_fields") && step.get("form_fields").getValueType() == JsonValue.ValueType.ARRAY) {
                    JsonArray stepFf = step.getJsonArray("form_fields");
                    for (int sfi = 0; sfi < stepFf.size(); sfi++) {
                        JsonObject sf = stepFf.getJsonObject(sfi);
                        String sfType = sf.getString("type", "");
                        if ("USER_PICKER".equals(sfType)) {
                            userPickerFieldKeys.add(sf.getString("key", ""));
                        } else if ("TARGET_PICKER".equals(sfType)) {
                            targetPickerFieldKeys.add(sf.getString("key", ""));
                        }
                    }
                }

                // Transitions
                List<RouteStepTransition> transitionsNames = Lists.newArrayList();
                JsonArray transitions = step.getJsonArray("transitions");
                if (type == RouteStepType.VALIDATE) {
                    if (Boolean.TRUE.equals(allowRejectVal)) {
                        throw new ClientException("ValidationError", "Only APPROVE steps may enable allow_reject");
                    }
                    if (transitions.size() != 1) {
                        throw new ClientException("ValidationError", "VALIDATE steps should have one transition");
                    }
                    transitionsNames.add(RouteStepTransition.VALIDATED);
                } else if (type == RouteStepType.APPROVE) {
                    boolean effectiveAllowReject = allowRejectVal == null || allowRejectVal;
                    if (effectiveAllowReject) {
                        if (transitions.size() != 2) {
                            throw new ClientException("ValidationError", "APPROVE steps should have two transition");
                        }
                        transitionsNames.add(RouteStepTransition.APPROVED);
                        transitionsNames.add(RouteStepTransition.REJECTED);
                    } else {
                        if (transitions.size() != 1 && transitions.size() != 2) {
                            throw new ClientException("ValidationError", "APPROVE steps should have one or two transitions");
                        }
                        transitionsNames.add(RouteStepTransition.APPROVED);
                        transitionsNames.add(RouteStepTransition.REJECTED);
                    }
                }

                for (int j = 0; j < transitions.size(); j++) {
                    // Transition
                    JsonObject transition = transitions.getJsonObject(j);
                    if (transition.size() != 2) {
                        throw new ClientException("ValidationError", "Transition data is not valid");
                    }

                    // Transition name
                    String routeStepTransitionStr = transition.getString("name");
                    ValidationUtil.validateRequired(routeStepTransitionStr, "step.transitions.name");
                    RouteStepTransition routeStepTransition;
                    try {
                        routeStepTransition = RouteStepTransition.valueOf(routeStepTransitionStr);
                    } catch (IllegalArgumentException e) {
                        throw new ClientException("ValidationError", routeStepTransitionStr + " is not a valid route step transition type");
                    }
                    if (!transitionsNames.contains(routeStepTransition)) {
                        throw new ClientException("ValidationError", routeStepTransitionStr + " is not allowed for this step type");
                    }

                    // Actions
                    JsonArray actions = transition.getJsonArray("actions");
                    for (int k = 0; k < actions.size(); k++) {
                        JsonObject action = actions.getJsonObject(k);

                        // Action type
                        String actionTypeStr = action.getString("type");
                        ActionType actionType;
                        ValidationUtil.validateRequired(routeStepTransitionStr, "step.transitions.actions.type");
                        try {
                            actionType = ActionType.valueOf(actionTypeStr);
                        } catch (IllegalArgumentException e) {
                            throw new ClientException("ValidationError", actionTypeStr + " is not a valid action type");
                        }

                        // Validate action
                        try {
                            ActionUtil.validateAction(actionType, action);
                        } catch (Exception e) {
                            throw new ClientException("ValidationError", e.getMessage());
                        }
                    }
                }
            }
        } catch (JsonException e) {
            throw new ClientException("ValidationError", "Steps data not valid");
        }
    }

    private String normalizeCategory(String category) {
        if (category == null) {
            return null;
        }
        String trimmed = category.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        return ValidationUtil.validateLength(trimmed, "category", 1, 100, false);
    }

    private String normalizeHeaderFooter(String text, String fieldName) {
        if (text == null) {
            return null;
        }
        String trimmed = text.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        return ValidationUtil.validateLength(trimmed, fieldName, 1, 500, false);
    }

    /**
     * Update a route model.
     *
     * @api {post} /routemodel/:id Update a route model
     * @apiName PostRouteModel
     * @apiGroup RouteModel
     * @apiParam {String} name Route model name
     * @apiParam {String} steps Steps data in JSON
     * @apiSuccess {String} status Status OK
     * @apiError (client) ForbiddenError Access denied
     * @apiError (client) ValidationError Validation error
     * @apiError (client) NotFound Route model not found
     * @apiPermission admin
     * @apiVersion 1.5.0
     *
     * @return Response
     */
    @POST
    @Path("{id: [a-z0-9\\-]+}")
    public Response update(@PathParam("id") String id,
                           @FormParam("name") String name,
                           @FormParam("category") String category,
                           @FormParam("header") String header,
                           @FormParam("footer") String footer,
                           @FormParam("steps") String steps,
                           @FormParam("form_fields") String formFields,
                           @FormParam("require_files") Boolean requireFiles) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkWorkflowManager();

        // Validate input
        name = ValidationUtil.validateLength(name, "name", 1, 50, false);
        category = normalizeCategory(category);
        header = normalizeHeaderFooter(header, "header");
        footer = normalizeHeaderFooter(footer, "footer");
        steps = ValidationUtil.validateLength(steps, "steps", 1, 5000, false);
        String normalizedFormFields;
        try {
            normalizedFormFields = WorkflowFormUtil.validateAndNormalizeFieldsJson(formFields);
        } catch (IllegalArgumentException e) {
            throw new ClientException("ValidationError", e.getMessage());
        }
        validateRouteModelSteps(steps, normalizedFormFields);

        // Get the route model
        RouteModelDao routeModelDao = new RouteModelDao();
        RouteModel routeModel = routeModelDao.getActiveById(id);
        if (routeModel == null) {
            throw new NotFoundException();
        }

        // Update the route model
        RouteModel updated = routeModelDao.update(routeModel.setName(name)
                .setCategory(category)
                .setHeader(header)
                .setFooter(footer)
                .setSteps(steps)
                .setFormFields(normalizedFormFields)
                .setRequireFiles(Boolean.TRUE.equals(requireFiles)), principal.getId());

        // Always return OK
        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("status", "ok")
                .add("version", updated.getVersion());
        return Response.ok().entity(response.build()).build();
    }

    /**
     * Delete a route model.
     *
     * @api {delete} /routemodel/:id Delete a route model
     * @apiName DeleteRouteModel
     * @apiGroup RouteModel
     * @apiParam {String} id Route model ID
     * @apiSuccess {String} status Status OK
     * @apiError (client) ForbiddenError Access denied
     * @apiError (client) NotFound Route model not found
     * @apiPermission admin
     * @apiVersion 1.5.0
     *
     * @return Response
     */
    @DELETE
    @Path("{id: [a-z0-9\\-]+}")
    public Response delete(@PathParam("id") String id) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkWorkflowManager();

        // Get the route model
        RouteModelDao routeModelDao = new RouteModelDao();
        RouteModel routeModel = routeModelDao.getActiveById(id);
        if (routeModel == null) {
            throw new NotFoundException();
        }

        // Delete the route model
        routeModelDao.delete(routeModel.getId(), principal.getId());

        // Always return OK
        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("status", "ok");
        return Response.ok().entity(response.build()).build();
    }

    /**
     * Get a route model.
     *
     * @api {get} /routemodel/:id Get a route model
     * @apiName GetRouteModel
     * @apiGroup RouteModel
     * @apiParam {String} id Route model ID
     * @apiSuccess {String} id Route model ID
     * @apiSuccess {String} name Route model name
     * @apiSuccess {String} create_date Create date (timestamp)
     * @apiSuccess {String} steps Steps data in JSON
     * @apiError (client) ForbiddenError Access denied
     * @apiError (client) NotFound Route model not found
     * @apiPermission admin
     * @apiVersion 1.5.0
     *
     * @param id RouteModel name
     * @return Response
     */
    @GET
    @Path("{id: [a-z0-9\\-]+}")
    public Response get(@PathParam("id") String id) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkWorkflowManager();

        // Get the route model
        RouteModelDao routeModelDao = new RouteModelDao();
        RouteModel routeModel = routeModelDao.getActiveById(id);
        if (routeModel == null) {
            throw new NotFoundException();
        }

        // Build the response
        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("id", routeModel.getId())
                .add("name", routeModel.getName())
                .add("category", Strings.nullToEmpty(routeModel.getCategory()))
                .add("header", Strings.nullToEmpty(routeModel.getHeader()))
                .add("footer", Strings.nullToEmpty(routeModel.getFooter()))
                .add("version", routeModel.getVersion())
                .add("create_date", routeModel.getCreateDate().getTime())
                .add("steps", routeModel.getSteps())
                .add("require_files", routeModel.isRequireFiles())
                .add("form_fields", WorkflowFormUtil.parseArrayOrEmpty(routeModel.getFormFields()));

        // Add ACL
        AclUtil.addAcls(response, id, getTargetIdList(null));

        return Response.ok().entity(response.build()).build();
    }

    /**
     * Exports a single workflow model as a portable JSON file (without ACLs).
     */
    @GET
    @Path("{id: [a-z0-9\\-]+}/export")
    @Produces("application/json; charset=UTF-8")
    public Response exportJson(@PathParam("id") String id) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkWorkflowManager();

        RouteModelDao routeModelDao = new RouteModelDao();
        RouteModel routeModel = routeModelDao.getActiveById(id);
        if (routeModel == null) {
            throw new NotFoundException();
        }

        JsonArray stepsArray;
        try (JsonReader sr = Json.createReader(new StringReader(routeModel.getSteps()))) {
            stepsArray = sr.readArray();
        } catch (Exception e) {
            stepsArray = Json.createArrayBuilder().build();
        }

        JsonObject workflowObj = Json.createObjectBuilder()
                .add("name", routeModel.getName())
                .add("category", Strings.nullToEmpty(routeModel.getCategory()))
                .add("header", Strings.nullToEmpty(routeModel.getHeader()))
                .add("footer", Strings.nullToEmpty(routeModel.getFooter()))
                .add("require_files", routeModel.isRequireFiles())
                .add("form_fields", WorkflowFormUtil.parseArrayOrEmpty(routeModel.getFormFields()))
                .add("steps", stepsArray)
                .build();

        JsonObject exportObj = Json.createObjectBuilder()
                .add("schema_version", 1)
                .add("exported_at", java.time.Instant.now().toString())
                .add("workflow", workflowObj)
                .build();

        java.io.StringWriter sw = new java.io.StringWriter();
        java.util.Map<String, Object> writerConfig = java.util.Collections.singletonMap(
                jakarta.json.stream.JsonGenerator.PRETTY_PRINTING, Boolean.TRUE);
        try (JsonWriter jw = Json.createWriterFactory(writerConfig).createWriter(sw)) {
            jw.writeObject(exportObj);
        }

        String safeName = routeModel.getName().replaceAll("[\\\\/:*?\"<>|\\r\\n]+", "_").trim();
        if (safeName.isEmpty()) {
            safeName = "workflow";
        }
        String encodedFilename;
        try {
            encodedFilename = java.net.URLEncoder.encode(safeName + ".json", "UTF-8").replace("+", "%20");
        } catch (Exception e) {
            encodedFilename = "workflow.json";
        }
        String asciiFallback = safeName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (asciiFallback.replace("_", "").isEmpty()) {
            asciiFallback = "workflow";
        }

        return Response.ok(sw.toString())
                .header("Content-Disposition", "attachment; filename=\"" + asciiFallback + ".json\"; filename*=UTF-8''" + encodedFilename)
                .build();
    }

    /**
     * Parses and validates an imported workflow JSON without saving it to the database.
     * Reports any missing static users/groups and name conflicts so the Workflow Designer
     * can highlight them and allow creating missing targets in a new tab before re-checking.
     */
    @POST
    @Path("import/preview")
    public Response previewImport(@FormParam("json") String jsonStr) {
        if (!authenticate()) {
            throw new ForbiddenClientException();
        }
        checkWorkflowManager();

        if (Strings.isNullOrEmpty(jsonStr) || jsonStr.trim().isEmpty()) {
            throw new ClientException("ValidationError", "JSON content is required");
        }
        if (jsonStr.length() > 1024 * 1024) {
            throw new ClientException("ValidationError", "JSON file exceeds the 1 MB size limit");
        }

        JsonObject root;
        try (JsonReader reader = Json.createReader(new StringReader(jsonStr))) {
            root = reader.readObject();
        } catch (Exception e) {
            throw new ClientException("ValidationError", "Invalid JSON format");
        }

        if (root.containsKey("schema_version") && !root.isNull("schema_version")) {
            int schemaVersion;
            try {
                schemaVersion = root.getInt("schema_version");
            } catch (Exception e) {
                throw new ClientException("ValidationError", "Invalid schema_version");
            }
            if (schemaVersion != 1) {
                throw new ClientException("ValidationError", "Unsupported schema_version: " + schemaVersion);
            }
        }

        JsonObject wfObj = (root.containsKey("workflow") && !root.isNull("workflow")
                && root.get("workflow").getValueType() == JsonValue.ValueType.OBJECT)
                ? root.getJsonObject("workflow")
                : root;

        String rawName = wfObj.containsKey("name") && !wfObj.isNull("name") ? wfObj.getString("name", "").trim() : "";
        if (rawName.isEmpty()) {
            throw new ClientException("ValidationError", "Workflow name is required in JSON");
        }
        if (rawName.length() > 50) {
            rawName = rawName.substring(0, 50);
        }

        if (!wfObj.containsKey("steps") || wfObj.isNull("steps")
                || wfObj.get("steps").getValueType() != JsonValue.ValueType.ARRAY) {
            throw new ClientException("ValidationError", "Workflow steps array is required in JSON");
        }
        JsonArray stepsArray = wfObj.getJsonArray("steps");
        if (stepsArray.isEmpty()) {
            throw new ClientException("ValidationError", "Workflow must contain at least one step");
        }

        String category = wfObj.containsKey("category") && !wfObj.isNull("category") ? wfObj.getString("category", "").trim() : "";
        if (category.length() > 100) category = category.substring(0, 100);
        String header = wfObj.containsKey("header") && !wfObj.isNull("header") ? wfObj.getString("header", "") : "";
        if (header.length() > 500) header = header.substring(0, 500);
        String footer = wfObj.containsKey("footer") && !wfObj.isNull("footer") ? wfObj.getString("footer", "") : "";
        if (footer.length() > 500) footer = footer.substring(0, 500);
        boolean requireFiles = wfObj.containsKey("require_files") && !wfObj.isNull("require_files") && wfObj.getBoolean("require_files");
        JsonArray formFields = (wfObj.containsKey("form_fields") && !wfObj.isNull("form_fields")
                && wfObj.get("form_fields").getValueType() == JsonValue.ValueType.ARRAY)
                ? wfObj.getJsonArray("form_fields")
                : Json.createArrayBuilder().build();

        // Check name conflict against existing route models
        RouteModelDao routeModelDao = new RouteModelDao();
        List<RouteModelDto> existingModels = routeModelDao.findByCriteria(new RouteModelCriteria(), null);
        java.util.Set<String> existingNames = new java.util.HashSet<>();
        for (RouteModelDto m : existingModels) {
            if (m.getName() != null) {
                existingNames.add(m.getName().trim().toLowerCase(java.util.Locale.ROOT));
            }
        }
        boolean nameConflict = existingNames.contains(rawName.toLowerCase(java.util.Locale.ROOT));
        String suggestedName = rawName;
        if (nameConflict) {
            String suffix = " (Imported)";
            String base = rawName.length() + suffix.length() > 50 ? rawName.substring(0, 50 - suffix.length()) : rawName;
            suggestedName = base + suffix;
        }

        // Check all static targets (USER / GROUP / GROUP_MANAGER) across steps, fallback_target, and target_rules
        UserDao userDao = new UserDao();
        GroupDao groupDao = new GroupDao();
        JsonArrayBuilder missingTargets = Json.createArrayBuilder();
        java.util.Set<String> seenMissing = new java.util.HashSet<>();

        for (int i = 0; i < stepsArray.size(); i++) {
            JsonValue sv = stepsArray.get(i);
            if (sv.getValueType() != JsonValue.ValueType.OBJECT) {
                continue;
            }
            JsonObject stepObj = sv.asJsonObject();
            String stepName = stepObj.containsKey("name") && !stepObj.isNull("name") ? stepObj.getString("name", "") : ("#" + (i + 1));

            if (stepObj.containsKey("target") && !stepObj.isNull("target")
                    && stepObj.get("target").getValueType() == JsonValue.ValueType.OBJECT) {
                checkImportTargetObject(stepObj.getJsonObject("target"), i, stepName, "target",
                        userDao, groupDao, missingTargets, seenMissing);
            }
            if (stepObj.containsKey("fallback_target") && !stepObj.isNull("fallback_target")
                    && stepObj.get("fallback_target").getValueType() == JsonValue.ValueType.OBJECT) {
                checkImportTargetObject(stepObj.getJsonObject("fallback_target"), i, stepName, "fallback_target",
                        userDao, groupDao, missingTargets, seenMissing);
            }
            if (stepObj.containsKey("target_rules") && !stepObj.isNull("target_rules")
                    && stepObj.get("target_rules").getValueType() == JsonValue.ValueType.ARRAY) {
                JsonArray rules = stepObj.getJsonArray("target_rules");
                for (int r = 0; r < rules.size(); r++) {
                    JsonValue rv = rules.get(r);
                    if (rv.getValueType() == JsonValue.ValueType.OBJECT) {
                        JsonObject ruleObj = rv.asJsonObject();
                        if (ruleObj.containsKey("target") && !ruleObj.isNull("target")
                                && ruleObj.get("target").getValueType() == JsonValue.ValueType.OBJECT) {
                            checkImportTargetObject(ruleObj.getJsonObject("target"), i, stepName, "target_rule_" + (r + 1),
                                    userDao, groupDao, missingTargets, seenMissing);
                        }
                    }
                }
            }
        }

        JsonObject normalizedWorkflow = Json.createObjectBuilder()
                .add("name", rawName)
                .add("category", category)
                .add("header", header)
                .add("footer", footer)
                .add("require_files", requireFiles)
                .add("form_fields", formFields)
                .add("steps", stepsArray)
                .build();

        JsonObjectBuilder response = Json.createObjectBuilder()
                .add("workflow", normalizedWorkflow)
                .add("name_conflict", nameConflict)
                .add("suggested_name", suggestedName)
                .add("missing_targets", missingTargets);
        return Response.ok().entity(response.build()).build();
    }

    private void checkImportTargetObject(JsonObject target, int stepIndex, String stepName, String location,
                                         UserDao userDao, GroupDao groupDao,
                                         JsonArrayBuilder missingTargets, java.util.Set<String> seenMissing) {
        if (target == null) return;
        String targetType = target.containsKey("type") && !target.isNull("type") ? target.getString("type", "").trim() : "";
        String targetName = target.containsKey("name") && !target.isNull("name") ? target.getString("name", "").trim() : "";
        if (targetType.isEmpty() || targetName.isEmpty()) {
            return;
        }
        String missingEntityType = null;
        if ("USER".equals(targetType)) {
            User u = userDao.getActiveByUsername(targetName);
            if (u == null || u.getDisableDate() != null) {
                missingEntityType = "USER";
            }
        } else if ("GROUP".equals(targetType) || "GROUP_MANAGER".equals(targetType)) {
            Group g = groupDao.getActiveByName(targetName);
            if (g == null) {
                missingEntityType = "GROUP";
            }
        }
        if (missingEntityType != null) {
            String key = stepIndex + "|" + location + "|" + missingEntityType + "|" + targetName;
            if (seenMissing.add(key)) {
                missingTargets.add(Json.createObjectBuilder()
                        .add("step_index", stepIndex)
                        .add("step_name", stepName)
                        .add("location", location)
                        .add("type", missingEntityType)
                        .add("name", targetName));
            }
        }
    }

    private JsonObject parseJsonObjectOrEmpty(String raw) {
        if (Strings.isNullOrEmpty(raw)) {
            return Json.createObjectBuilder().build();
        }
        try (JsonReader reader = Json.createReader(new StringReader(raw))) {
            return reader.readObject();
        } catch (Exception e) {
            return Json.createObjectBuilder().build();
        }
    }

    private void validateStepTargetObject(JsonObject target, java.util.Set<String> userPickerFieldKeys,
                                          java.util.Set<String> targetPickerFieldKeys, UserDao userDao, GroupDao groupDao) {
        if (target == null || target.size() != 2) {
            throw new ClientException("ValidationError", "Step target is not valid");
        }
        String targetTypeStr = target.getString("type");
        String targetName = target.getString("name");
        ValidationUtil.validateRequired(targetName, "step.target.name");
        ValidationUtil.validateRequired(targetTypeStr, "step.target.type");
        if ("DIRECT_MANAGER".equals(targetTypeStr) || "DEPARTMENT_MANAGER".equals(targetTypeStr)) {
            return;
        }
        if ("ORG_MANAGER".equals(targetTypeStr)) {
            try {
                int lvl = Integer.parseInt(targetName);
                if (lvl < 1 || lvl > 4) {
                    throw new ClientException("ValidationError", "ORG_MANAGER target level must be between 1 and 4");
                }
            } catch (NumberFormatException e) {
                throw new ClientException("ValidationError", "ORG_MANAGER target level must be an integer between 1 and 4");
            }
            return;
        }
        if ("RANK_MANAGER".equals(targetTypeStr)) {
            try {
                int rank = Integer.parseInt(targetName);
                if (rank < 1 || rank > 10) {
                    throw new ClientException("ValidationError", "RANK_MANAGER target rank must be between 1 and 10");
                }
            } catch (NumberFormatException e) {
                throw new ClientException("ValidationError", "RANK_MANAGER target rank must be an integer between 1 and 10");
            }
            return;
        }
        if ("GROUP_MANAGER".equals(targetTypeStr)) {
            Group grp = groupDao.getActiveByName(targetName);
            if (grp == null) {
                throw new ClientException("ValidationError", targetName + " is not a valid group");
            }
            return;
        }
        if ("FORM_USER".equals(targetTypeStr)) {
            if (!userPickerFieldKeys.contains(targetName)) {
                throw new ClientException("ValidationError", "FORM_USER target '" + targetName + "' must reference a USER_PICKER form field");
            }
            return;
        }
        if ("FORM_TARGETS".equals(targetTypeStr)) {
            if (!targetPickerFieldKeys.contains(targetName)) {
                throw new ClientException("ValidationError", "FORM_TARGETS target '" + targetName + "' must reference a TARGET_PICKER form field");
            }
            return;
        }
        AclTargetType targetType;
        try {
            targetType = AclTargetType.valueOf(targetTypeStr);
        } catch (IllegalArgumentException e) {
            throw new ClientException("ValidationError", targetTypeStr + " is not a valid ACL target type");
        }
        switch (targetType) {
            case USER:
                User user = userDao.getActiveByUsername(targetName);
                if (user == null) {
                    throw new ClientException("ValidationError", targetName + " is not a valid user");
                }
                break;
            case GROUP:
                Group group = groupDao.getActiveByName(targetName);
                if (group == null) {
                    throw new ClientException("ValidationError", targetName + " is not a valid group");
                }
                break;
        }
    }

    private void validateMultiTargetOptions(JsonObject obj) {
        if (obj.containsKey("multi_mode") && !obj.isNull("multi_mode")) {
            String mm = obj.getString("multi_mode", "").trim().toUpperCase(java.util.Locale.ROOT);
            if (!"PARALLEL".equals(mm) && !"SEQUENTIAL".equals(mm)) {
                throw new ClientException("ValidationError", "multi_mode must be PARALLEL or SEQUENTIAL");
            }
        }
        if (obj.containsKey("parallel_mode") && !obj.isNull("parallel_mode")) {
            String pm = obj.getString("parallel_mode", "").trim().toUpperCase(java.util.Locale.ROOT);
            if (!"ALL".equals(pm) && !"ANY".equals(pm)) {
                throw new ClientException("ValidationError", "parallel_mode must be ALL or ANY");
            }
        }
        if (obj.containsKey("group_expand_mode") && !obj.isNull("group_expand_mode")) {
            String gm = obj.getString("group_expand_mode", "").trim().toUpperCase(java.util.Locale.ROOT);
            if (!"GROUP_MANAGER".equals(gm) && !"GROUP".equals(gm)) {
                throw new ClientException("ValidationError", "group_expand_mode must be GROUP_MANAGER or GROUP");
            }
        }
    }
}
