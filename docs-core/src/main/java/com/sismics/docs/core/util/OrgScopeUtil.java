package com.sismics.docs.core.util;

import com.sismics.util.context.ThreadLocalContext;
import jakarta.persistence.EntityManager;

import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Computes company-level visibility scope for non-admin users in the Users & Groups directory.
 *
 * Rules:
 * - If no Company-level group (org_level == 4) exists, visibility is UNRESTRICTED (single-company / flat org).
 * - If Company-level groups exist:
 *   - A non-admin user belonging to one or more Companies (directly or via child org units) can see
 *     their own Company tree(s) and active colleagues inside those Company tree(s), plus their own functional groups.
 *   - A non-admin user not assigned to any Company can see only unassigned active users and their own direct groups.
 *   - Cross-company visibility is strictly blocked for non-admin users.
 */
public class OrgScopeUtil {
    public static class OrgScope {
        public static final OrgScope UNRESTRICTED = new OrgScope(false, null, Collections.emptySet(),
                Collections.emptySet(), Collections.emptySet(), Collections.emptySet(), Collections.emptyMap());

        private final boolean restricted;
        private final String callerUserId;
        private final Set<String> callerCompanyIds;
        private final Set<String> allowedOrgGroupIds;
        private final Set<String> allCompanyTreeGroupIds;
        private final Set<String> callerDirectGroupIds;
        private final Map<String, Set<String>> userDirectOrgGroups;

        public OrgScope(boolean restricted,
                        String callerUserId,
                        Set<String> callerCompanyIds,
                        Set<String> allowedOrgGroupIds,
                        Set<String> allCompanyTreeGroupIds,
                        Set<String> callerDirectGroupIds,
                        Map<String, Set<String>> userDirectOrgGroups) {
            this.restricted = restricted;
            this.callerUserId = callerUserId;
            this.callerCompanyIds = callerCompanyIds;
            this.allowedOrgGroupIds = allowedOrgGroupIds;
            this.allCompanyTreeGroupIds = allCompanyTreeGroupIds;
            this.callerDirectGroupIds = callerDirectGroupIds;
            this.userDirectOrgGroups = userDirectOrgGroups;
        }

        public boolean isRestricted() {
            return restricted;
        }

        public boolean isUserVisible(String targetUserId) {
            if (!restricted || targetUserId == null) {
                return true;
            }
            if (targetUserId.equals(callerUserId)) {
                return true;
            }
            Set<String> targetOrgGroups = userDirectOrgGroups.getOrDefault(targetUserId, Collections.emptySet());
            if (!callerCompanyIds.isEmpty()) {
                for (String gid : targetOrgGroups) {
                    if (allowedOrgGroupIds.contains(gid)) {
                        return true;
                    }
                }
                return false;
            } else {
                // Caller is not in any company: can only see users who are also not in any company tree
                for (String gid : targetOrgGroups) {
                    if (allCompanyTreeGroupIds.contains(gid)) {
                        return false;
                    }
                }
                return true;
            }
        }

        public boolean isGroupVisible(String groupId, int orgLevel) {
            if (!restricted || groupId == null) {
                return true;
            }
            if (orgLevel == 0) {
                return callerDirectGroupIds.contains(groupId);
            }
            if (!callerCompanyIds.isEmpty()) {
                return allowedOrgGroupIds.contains(groupId);
            }
            return callerDirectGroupIds.contains(groupId) && !allCompanyTreeGroupIds.contains(groupId);
        }
    }

    @SuppressWarnings("unchecked")
    public static OrgScope computeForNonAdmin(String callerUserId) {
        EntityManager em = ThreadLocalContext.get().getEntityManager();
        List<Object[]> groupRows = em.createNativeQuery(
                "select g.GRP_ID_C, g.GRP_IDPARENT_C, g.GRP_ORGLEVEL_N from T_GROUP g where g.GRP_DELETEDATE_D is null")
                .getResultList();

        Map<String, String> parentById = new HashMap<>();
        Map<String, Integer> levelById = new HashMap<>();
        Set<String> companyIds = new HashSet<>();

        for (Object[] row : groupRows) {
            String gid = (String) row[0];
            String pid = (String) row[1];
            int lvl = row[2] != null ? ((Number) row[2]).intValue() : 0;
            parentById.put(gid, pid);
            levelById.put(gid, lvl);
            if (lvl == 4) {
                companyIds.add(gid);
            }
        }

        if (companyIds.isEmpty()) {
            return OrgScope.UNRESTRICTED;
        }

        // Map every ORG group to its root company ID (if it sits under a company)
        Map<String, String> rootCompanyByGroupId = new HashMap<>();
        Set<String> allCompanyTreeGroupIds = new HashSet<>();
        for (String gid : levelById.keySet()) {
            if (levelById.get(gid) <= 0) {
                continue;
            }
            String cursor = gid;
            int depth = 0;
            while (cursor != null && depth < 20) {
                if (companyIds.contains(cursor)) {
                    rootCompanyByGroupId.put(gid, cursor);
                    allCompanyTreeGroupIds.add(gid);
                    break;
                }
                cursor = parentById.get(cursor);
                depth++;
            }
        }

        // Load all active user-group memberships
        List<Object[]> ugRows = em.createNativeQuery(
                "select ug.UGP_IDUSER_C, ug.UGP_IDGROUP_C from T_USER_GROUP ug "
                        + "join T_GROUP g on g.GRP_ID_C = ug.UGP_IDGROUP_C "
                        + "where ug.UGP_DELETEDATE_D is null and g.GRP_DELETEDATE_D is null")
                .getResultList();

        Set<String> callerDirectGroupIds = new HashSet<>();
        Set<String> callerCompanyIds = new HashSet<>();
        Map<String, Set<String>> userDirectOrgGroups = new HashMap<>();

        for (Object[] row : ugRows) {
            String uid = (String) row[0];
            String gid = (String) row[1];
            int lvl = levelById.getOrDefault(gid, 0);
            if (uid.equals(callerUserId)) {
                callerDirectGroupIds.add(gid);
                String comp = rootCompanyByGroupId.get(gid);
                if (comp != null) {
                    callerCompanyIds.add(comp);
                }
            }
            if (lvl > 0) {
                userDirectOrgGroups.computeIfAbsent(uid, k -> new HashSet<>()).add(gid);
            }
        }

        Set<String> allowedOrgGroupIds = new HashSet<>();
        if (!callerCompanyIds.isEmpty()) {
            for (Map.Entry<String, String> entry : rootCompanyByGroupId.entrySet()) {
                if (callerCompanyIds.contains(entry.getValue())) {
                    allowedOrgGroupIds.add(entry.getKey());
                }
            }
        }

        return new OrgScope(true, callerUserId, callerCompanyIds, allowedOrgGroupIds,
                allCompanyTreeGroupIds, callerDirectGroupIds, userDirectOrgGroups);
    }
}
