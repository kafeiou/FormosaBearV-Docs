package com.sismics.docs.rest.resource;

import com.google.common.base.Strings;
import com.google.common.collect.Lists;
import com.sismics.docs.core.dao.ShareDao;
import com.sismics.docs.core.model.jpa.Share;
import com.sismics.docs.rest.constant.BaseFunction;
import com.sismics.rest.exception.ForbiddenClientException;
import com.sismics.security.IPrincipal;
import com.sismics.security.UserPrincipal;
import com.sismics.util.filter.SecurityFilter;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;

import java.security.Principal;
import java.util.List;
import java.util.Set;

/**
 * Base class of REST resources.
 * 
 * @author jtremeaux
 */
@Consumes(MediaType.APPLICATION_FORM_URLENCODED)
@Produces(MediaType.APPLICATION_JSON)
public abstract class BaseResource {
    /**
     * @apiDefine admin Admin
     * Only the admin user can access this resource
     */

    /**
     * @apiDefine user Authenticated user
     * All authenticated users can access this resource
     */

    /**
     * @apiDefine none Anonymous user
     * This resource can be accessed anonymously
     */

    /**
     * @apiDefine server Server error
     */

    /**
     * @apiDefine client Client error
     */

    /**
     * Injects the HTTP request.
     */
    @Context
    protected HttpServletRequest request;
    
    /**
     * Application key.
     */
    @QueryParam("app_key")
    protected String appKey;
    
    /**
     * Principal of the authenticated user.
     */
    protected IPrincipal principal;

    /**
     * This method is used to check if the user is authenticated.
     * 
     * @return True if the user is authenticated and not anonymous
     */
    protected boolean authenticate() {
        Principal principal = (Principal) request.getAttribute(SecurityFilter.PRINCIPAL_ATTRIBUTE);
        if (principal instanceof IPrincipal) {
            this.principal = (IPrincipal) principal;
            return !this.principal.isAnonymous();
        } else {
            return false;
        }
    }
    
    /**
     * Checks if the user has a base function. Throw an exception if the check fails.
     * 
     * @param baseFunction Base function to check
     */
    void checkBaseFunction(BaseFunction baseFunction) {
        if (!hasBaseFunction(baseFunction)) {
            throw new ForbiddenClientException();
        }
    }
    
    /**
     * Checks if the user has a base function.
     * 
     * @param baseFunction Base function to check
     * @return True if the user has the base function
     */
    boolean hasBaseFunction(BaseFunction baseFunction) {
        if (!(principal instanceof UserPrincipal)) {
            return false;
        }
        Set<String> baseFunctionSet = ((UserPrincipal) principal).getBaseFunctionSet();
        return baseFunctionSet != null && baseFunctionSet.contains(baseFunction.name());
    }

    /**
     * Checks whether the current user is an administrator or belongs to a configured
     * Workflow Manager group (recursively).
     */
    boolean canManageWorkflows() {
        if (hasBaseFunction(BaseFunction.ADMIN)) {
            return true;
        }
        if (!(principal instanceof UserPrincipal) || principal.isGuest()) {
            return false;
        }
        com.sismics.docs.core.model.jpa.Config cfg = new com.sismics.docs.core.dao.ConfigDao()
                .getById(com.sismics.docs.core.constant.ConfigType.WORKFLOW_MANAGER_GROUPS);
        if (cfg == null || Strings.isNullOrEmpty(cfg.getValue())) {
            return false;
        }
        Set<String> userGroups = principal.getGroupIdSet();
        if (userGroups == null || userGroups.isEmpty()) {
            return false;
        }
        for (String gid : cfg.getValue().split(",")) {
            String trimmed = gid.trim();
            if (!trimmed.isEmpty() && userGroups.contains(trimmed)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Enforces workflow management permission (ADMIN or configured Workflow Manager group).
     */
    void checkWorkflowManager() {
        if (!canManageWorkflows()) {
            throw new ForbiddenClientException();
        }
    }
    
    /**
     * Returns a list of ACL target ID.
     * 
     * @param shareId Share ID (optional)
     * @return List of ACL target ID
     */
    List<String> getTargetIdList(String shareId) {
        List<String> targetIdList = Lists.newArrayList(principal.getGroupIdSet());
        if (principal.getId() != null) {
            targetIdList.add(principal.getId());
        }
        if (!Strings.isNullOrEmpty(shareId)) {
            Share share = new ShareDao().getActiveById(shareId);
            if (share != null) {
                targetIdList.add(share.getId());
            }
        }
        return targetIdList;
    }
}
