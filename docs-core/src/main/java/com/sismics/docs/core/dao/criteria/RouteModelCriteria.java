package com.sismics.docs.core.dao.criteria;


import java.util.List;

/**
 * Route model criteria.
 *
 * @author bgamard
 */
public class RouteModelCriteria {
    /**
     * ACL target ID list.
     */
    private List<String> targetIdList;

    /**
     * Restrict results to models with external API trigger enabled.
     */
    private boolean apiOnly;

    public List<String> getTargetIdList() {
        return targetIdList;
    }

    public RouteModelCriteria setTargetIdList(List<String> targetIdList) {
        this.targetIdList = targetIdList;
        return this;
    }

    public boolean isApiOnly() {
        return apiOnly;
    }

    public RouteModelCriteria setApiOnly(boolean apiOnly) {
        this.apiOnly = apiOnly;
        return this;
    }
}
