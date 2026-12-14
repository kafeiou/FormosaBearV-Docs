package com.sismics.docs.core.util;

import com.google.common.collect.Lists;
import com.sismics.docs.core.constant.AclTargetType;
import com.sismics.docs.core.constant.AclType;
import com.sismics.docs.core.constant.ConfigType;
import com.sismics.docs.core.constant.PermType;
import com.sismics.docs.core.dao.AclDao;
import com.sismics.docs.core.dao.ConfigDao;
import com.sismics.docs.core.dao.DocumentDao;
import com.sismics.docs.core.dao.RouteModelDao;
import com.sismics.docs.core.dao.UserDao;
import com.sismics.docs.core.dao.criteria.UserCriteria;
import com.sismics.docs.core.dao.dto.RouteStepDto;
import com.sismics.docs.core.dao.dto.UserDto;
import com.sismics.docs.core.event.DocumentUpdatedAsyncEvent;
import com.sismics.docs.core.event.RouteStepValidateEvent;
import com.sismics.docs.core.model.context.AppContext;
import com.sismics.docs.core.model.jpa.Acl;
import com.sismics.docs.core.model.jpa.Config;
import com.sismics.docs.core.model.jpa.Document;
import com.sismics.docs.core.model.jpa.RouteModel;
import com.sismics.util.context.ThreadLocalContext;

import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonObject;
import jakarta.json.JsonReader;
import java.io.StringReader;
import java.util.List;

/**
 * Routing utilities.
 *
 * @author bgamard
 */
public class RoutingUtil {
    /**
     * Sentinel target ID used when a dynamic step target (e.g. DIRECT_MANAGER or DEPARTMENT_MANAGER)
     * cannot be resolved at workflow initiation and awaits manual assignment by an administrator
     * or workflow manager.
     */
    public static final String UNASSIGNED_TARGET_ID = "UNASSIGNED";

    /**
     * Update routing ACLs according to the current route step.
     *
     * @param documentId Document ID
     * @param currentStep Current route step
     * @param previousStep Previous route step
     * @param userId User ID
     */
    public static void updateAcl(String documentId, RouteStepDto currentStep, RouteStepDto previousStep, String userId) {
        updateAclBatch(documentId,
                currentStep == null ? java.util.Collections.emptyList() : java.util.Collections.singletonList(currentStep),
                previousStep == null ? java.util.Collections.emptyList() : java.util.Collections.singletonList(previousStep),
                userId);
    }

    /**
     * Update routing ACLs for single or parallel active route steps.
     */
    public static void updateAclBatch(String documentId, List<RouteStepDto> currentSteps,
                                      List<RouteStepDto> previousSteps, String userId) {
        AclDao aclDao = new AclDao();
        java.util.Set<String> nextTargets = new java.util.LinkedHashSet<>();
        if (currentSteps != null) {
            for (RouteStepDto s : currentSteps) {
                if (s != null && s.getTargetId() != null && !UNASSIGNED_TARGET_ID.equals(s.getTargetId())) {
                    nextTargets.add(s.getTargetId());
                }
            }
        }
        java.util.Set<String> prevTargets = new java.util.LinkedHashSet<>();
        if (previousSteps != null) {
            for (RouteStepDto s : previousSteps) {
                if (s != null && s.getTargetId() != null && !UNASSIGNED_TARGET_ID.equals(s.getTargetId())) {
                    prevTargets.add(s.getTargetId());
                }
            }
        }

        for (String prevId : prevTargets) {
            if (!nextTargets.contains(prevId)) {
                aclDao.delete(documentId, PermType.READ, prevId, userId, AclType.ROUTING);
            }
        }
        for (String nextId : nextTargets) {
            if (!prevTargets.contains(nextId)) {
                Acl acl = new Acl();
                acl.setPerm(PermType.READ);
                acl.setType(AclType.ROUTING);
                acl.setSourceId(documentId);
                acl.setTargetId(nextId);
                aclDao.create(acl, userId);
            }
        }

        // Raise a document updated event
        DocumentUpdatedAsyncEvent event = new DocumentUpdatedAsyncEvent();
        event.setUserId(userId);
        event.setDocumentId(documentId);
        ThreadLocalContext.get().addAsyncEvent(event);
    }

    /**
     * Send notification emails for all active steps in a batch.
     */
    public static void sendRouteStepsEmail(String documentId, List<RouteStepDto> steps) {
        if (steps == null || steps.isEmpty()) {
            return;
        }
        for (RouteStepDto s : steps) {
            sendRouteStepEmail(documentId, s);
        }
    }

    /**
     * Send an email when a route step is validated.
     *
     * @param documentId Document ID
     * @param routeStepDto Route step DTO
     */
    public static void sendRouteStepEmail(String documentId, RouteStepDto routeStepDto) {
        if (routeStepDto == null || routeStepDto.getTargetId() == null
                || UNASSIGNED_TARGET_ID.equals(routeStepDto.getTargetId())
                || routeStepDto.getTargetType() == null
                || UNASSIGNED_TARGET_ID.equals(routeStepDto.getTargetType())) {
            return;
        }
        Config wfEmailCfg = new ConfigDao().getById(ConfigType.WORKFLOW_EMAIL_ENABLED);
        if (wfEmailCfg == null || !"true".equalsIgnoreCase(wfEmailCfg.getValue())) {
            return;
        }
        DocumentDao documentDao = new DocumentDao();
        Document document = documentDao.getById(documentId);

        List<UserDto> userDtoList = Lists.newArrayList();
                UserDao userDao = new UserDao();
        switch (AclTargetType.valueOf(routeStepDto.getTargetType())) {
            case USER:
                userDtoList.addAll(userDao.findByCriteria(new UserCriteria().setUserId(routeStepDto.getTargetId()), null));
                break;
            case GROUP:
                userDtoList.addAll(userDao.findByCriteria(new UserCriteria().setGroupId(routeStepDto.getTargetId()), null));
                break;
        }

        // Fire route step validate events
        for (UserDto userDto : userDtoList) {
            RouteStepValidateEvent routeStepValidateEvent = new RouteStepValidateEvent();
            routeStepValidateEvent.setUser(userDto);
            routeStepValidateEvent.setDocument(document);
            AppContext.getInstance().getMailEventBus().post(routeStepValidateEvent);
        }
    }

    /**
     * Find the first route model name matching a target type and name.
     *
     * @param targetType Target type
     * @param targetName Target name
     * @return Route model name or null if none is matching
     */
    public static String findRouteModelNameByTargetName(AclTargetType targetType, String targetName) {
        RouteModelDao routeModelDao = new RouteModelDao();
        List<RouteModel> routeModelList = routeModelDao.findAll();
        for (RouteModel routeModel : routeModelList) {
            try (JsonReader reader = Json.createReader(new StringReader(routeModel.getSteps()))) {
                JsonArray stepsJson = reader.readArray();
                for (int order = 0; order < stepsJson.size(); order++) {
                    JsonObject step = stepsJson.getJsonObject(order);
                    JsonObject target = step.getJsonObject("target");
                    String routeTargetTypeStr = target != null ? target.getString("type", "") : "";
                    String routeTargetName = target != null ? target.getString("name", "") : "";
                    boolean typeMatches = targetType.name().equals(routeTargetTypeStr)
                            || (targetType == AclTargetType.GROUP && "GROUP_MANAGER".equals(routeTargetTypeStr));
                    if (typeMatches && targetName.equals(routeTargetName)) {
                        return routeModel.getName();
                    }
                }
            }
        }
        return null;
    }

    /**
     * Transfers workflow route models and active route steps from sourceUser to targetUser.
     *
     * @param sourceUser Source user
     * @param targetUser Target user
     * @param actorUserId Admin user ID performing the transfer
     * @return Number of updated route models and active route steps
     */
    public static int transferUserInRoutes(com.sismics.docs.core.model.jpa.User sourceUser, com.sismics.docs.core.model.jpa.User targetUser, String actorUserId) {
        int updatedCount = 0;
        RouteModelDao routeModelDao = new RouteModelDao();
        AclDao aclDao = new AclDao();
        List<RouteModel> routeModelList = routeModelDao.findAll();
        for (RouteModel routeModel : routeModelList) {
            boolean modified = false;
            jakarta.json.JsonArrayBuilder newStepsBuilder = Json.createArrayBuilder();
            try (JsonReader reader = Json.createReader(new StringReader(routeModel.getSteps()))) {
                JsonArray stepsJson = reader.readArray();
                for (int order = 0; order < stepsJson.size(); order++) {
                    JsonObject step = stepsJson.getJsonObject(order);
                    JsonObject target = step.getJsonObject("target");
                    String routeTargetTypeStr = target != null ? target.getString("type", "") : "";
                    String routeTargetName = target != null ? target.getString("name", "") : "";
                    if (AclTargetType.USER.name().equals(routeTargetTypeStr) && sourceUser.getUsername().equals(routeTargetName)) {
                        jakarta.json.JsonObjectBuilder stepBuilder = Json.createObjectBuilder();
                        for (String key : step.keySet()) {
                            if ("target".equals(key)) {
                                stepBuilder.add("target", Json.createObjectBuilder()
                                        .add("type", AclTargetType.USER.name())
                                        .add("name", targetUser.getUsername()));
                            } else {
                                stepBuilder.add(key, step.get(key));
                            }
                        }
                        newStepsBuilder.add(stepBuilder);
                        modified = true;
                    } else {
                        newStepsBuilder.add(step);
                    }
                }
            }
            if (modified) {
                routeModel.setSteps(newStepsBuilder.build().toString());
                routeModelDao.update(routeModel, actorUserId);
                updatedCount++;
            }

            // If sourceUser had ACL on this RouteModel, ensure targetUser also gets READ/WRITE ACL
            if (aclDao.checkPermission(routeModel.getId(), PermType.WRITE, Lists.newArrayList(sourceUser.getId()))) {
                aclDao.ensureDirectUserReadWriteAcl(routeModel.getId(), targetUser.getId(), actorUserId);
            }
        }

        // Update active route steps where RTP_IDTARGET_C == sourceUser.getId() and RTP_ENDDATE_D is null
        jakarta.persistence.EntityManager em = ThreadLocalContext.get().getEntityManager();
        jakarta.persistence.Query stepQuery = em.createNativeQuery(
                "update T_ROUTE_STEP set RTP_IDTARGET_C = :targetId where RTP_IDTARGET_C = :sourceId and RTP_ENDDATE_D is null and RTP_DELETEDATE_D is null");
        stepQuery.setParameter("targetId", targetUser.getId());
        stepQuery.setParameter("sourceId", sourceUser.getId());
        updatedCount += stepQuery.executeUpdate();

        // Update temporary ROUTING ACLs from sourceUser to targetUser
        jakarta.persistence.Query routingAclQuery = em.createNativeQuery(
                "update T_ACL set ACL_TARGETID_C = :targetId where ACL_TARGETID_C = :sourceId and ACL_TYPE_C = 'ROUTING' and ACL_DELETEDATE_D is null");
        routingAclQuery.setParameter("targetId", targetUser.getId());
        routingAclQuery.setParameter("sourceId", sourceUser.getId());
        routingAclQuery.executeUpdate();

        return updatedCount;
    }
}
