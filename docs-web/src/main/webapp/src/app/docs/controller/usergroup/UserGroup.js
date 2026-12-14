'use strict';

/**
 * User/group directory controller with collapsible Org Directory Tree (groups + expandable members)
 * and a paginated People List tab.
 */
angular.module('docs').controller('UserGroup', function(Restangular, $scope, $rootScope, $state, $translate) {
  $scope.users = [];
  $scope.allGroups = [];
  $scope.treeRows = [];
  $scope.filteredUsers = [];
  $scope.pagedUsers = [];
  $scope.hasCompanyGroups = false;
  $scope.hasUnassignedUsers = false;
  $scope.orgFilterOptions = [];
  $scope.ui = {
    activeTab: 'tree' // 'tree' | 'users'
  };
  $scope.setActiveTab = function(tab) {
    $scope.ui.activeTab = tab;
  };
  $scope.filters = {
    treeSearch: '',
    searchUser: '',
    orgFilter: ''
  };
  $scope.currentPage = 1;
  $scope.pageSize = 20;
  $scope.totalPages = 1;
  $scope.pageStart = 0;
  $scope.pageEnd = 0;

  var expandedMap = {}; // All nodes default collapsed
  var descendantIdsByGroupId = {};
  var orgPathByGroupId = {};
  var orgRootNodes = [];
  var childrenByParentId = {};
  var funcGroupNodes = [];
  var directUsersByGroupId = {};
  var unassignedUsersList = [];

  var getGroupLabel = function(g) {
    if (!g) {
      return '';
    }
    var dn = g.display_names;
    if (dn && angular.isObject(dn)) {
      var lang = $translate.use() || 'en';
      if (dn[lang] && dn[lang].trim()) {
        return dn[lang].trim();
      }
      var shortLang = lang.split('_')[0];
      if (dn[shortLang] && dn[shortLang].trim()) {
        return dn[shortLang].trim();
      }
      if (dn.en && dn.en.trim()) {
        return dn.en.trim();
      }
    }
    return g.name;
  };

  var userMatchesQuery = function(u, q) {
    if (!q) return true;
    var uname = (u.username || '').toLowerCase();
    var dname = (u.name || '').toLowerCase();
    var email = (u.email || '').toLowerCase();
    var title = (u.job_title || '').toLowerCase();
    return uname.indexOf(q) !== -1 || dname.indexOf(q) !== -1 || email.indexOf(q) !== -1 || title.indexOf(q) !== -1;
  };

  var groupMatchesQuery = function(g, q) {
    if (!q) return true;
    var lbl = getGroupLabel(g).toLowerCase();
    var raw = (g.name || '').toLowerCase();
    var desc = (g.description || '').toLowerCase();
    return lbl.indexOf(q) !== -1 || raw.indexOf(q) !== -1 || desc.indexOf(q) !== -1;
  };

  var buildIndexes = function() {
    var groups = $scope.allGroups || [];
    var users = $scope.users || [];

    var orgGroups = [];
    var funcGroups = [];
    var hasCompany = false;
    var byName = {};
    childrenByParentId = {};
    descendantIdsByGroupId = {};
    orgPathByGroupId = {};
    directUsersByGroupId = {};
    unassignedUsersList = [];

    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      if (g.org_level && g.org_level > 0) {
        orgGroups.push(g);
        byName[g.name] = g;
        if (g.org_level === 4) {
          hasCompany = true;
        }
      } else {
        funcGroups.push(g);
      }
    }

    $scope.hasCompanyGroups = hasCompany;
    for (var j = 0; j < orgGroups.length; j++) {
      var og = orgGroups[j];
      var parentGroup = (og.parent && byName[og.parent]) ? byName[og.parent] : null;
      var pid = parentGroup ? parentGroup.id : '__ROOT__';
      if (!childrenByParentId[pid]) {
        childrenByParentId[pid] = [];
      }
      childrenByParentId[pid].push(og);
    }

    var sortGroups = function(arr) {
      arr.sort(function(a, b) {
        var la = a.org_level || 0;
        var lb = b.org_level || 0;
        if (la !== lb) {
          return lb - la;
        }
        return getGroupLabel(a).localeCompare(getGroupLabel(b));
      });
    };

    var collectDescendants = function(gid, visited) {
      if (visited[gid]) return [];
      visited[gid] = true;
      var ids = [gid];
      var kids = childrenByParentId[gid] || [];
      for (var k = 0; k < kids.length; k++) {
        ids = ids.concat(collectDescendants(kids[k].id, visited));
      }
      return ids;
    };

    var options = [];
    var walkMeta = function(parentId, depth, pathNames) {
      var kids = childrenByParentId[parentId] || [];
      sortGroups(kids);
      for (var k = 0; k < kids.length; k++) {
        var node = kids[k];
        var label = getGroupLabel(node);
        var nextPath = pathNames.concat([label]);
        if (nextPath.length > 2) {
          orgPathByGroupId[node.id] = nextPath[0] + ' / ' + nextPath[nextPath.length - 1];
        } else {
          orgPathByGroupId[node.id] = nextPath.join(' / ');
        }

        if (hasCompany) {
          var indent = '';
          for (var d = 0; d < depth; d++) indent += '\u00A0\u00A0';
          options.push({
            id: node.id,
            label: indent + (depth === 0 ? '' : '└ ') + label
          });
        }

        var descList = collectDescendants(node.id, {});
        var descMap = {};
        for (var m = 0; m < descList.length; m++) {
          descMap[descList[m]] = true;
        }
        descendantIdsByGroupId[node.id] = descMap;
        walkMeta(node.id, depth + 1, nextPath);
      }
    };
    walkMeta('__ROOT__', 0, []);

    orgRootNodes = childrenByParentId['__ROOT__'] || [];
    sortGroups(funcGroups);
    funcGroupNodes = funcGroups;
    $scope.orgFilterOptions = options;
    if (!hasCompany) {
      $scope.filters.orgFilter = '';
    }

    // Index users by group_ids and decorate org labels
    var sortedUsers = users.slice().sort(function(a, b) {
      var da = a.disabled ? 1 : 0;
      var db = b.disabled ? 1 : 0;
      if (da !== db) return da - db;
      return (a.name || a.username || '').localeCompare(b.name || b.username || '');
    });

    for (var uIdx = 0; uIdx < sortedUsers.length; uIdx++) {
      var u = sortedUsers[uIdx];
      var gids = u.group_ids || u.org_group_ids || [];
      for (var gIdx = 0; gIdx < gids.length; gIdx++) {
        var gid = gids[gIdx];
        if (!directUsersByGroupId[gid]) {
          directUsersByGroupId[gid] = [];
        }
        directUsersByGroupId[gid].push(u);
      }

      var orgIds = u.org_group_ids || [];
      if (orgIds.length === 0) {
        unassignedUsersList.push(u);
        u._orgLabel = '';
      } else if (hasCompany) {
        var seen = {};
        var labels = [];
        for (var oIdx = 0; oIdx < orgIds.length; oIdx++) {
          var lbl = orgPathByGroupId[orgIds[oIdx]];
          if (lbl && !seen[lbl]) {
            seen[lbl] = true;
            labels.push(lbl);
          }
        }
        u._orgLabel = labels.slice(0, 2).join(' · ');
      } else {
        u._orgLabel = '';
      }
    }
    $scope.hasUnassignedUsers = unassignedUsersList.length > 0;
  };

  var countRecursiveMembers = function(gid) {
    var descMap = descendantIdsByGroupId[gid];
    if (!descMap) {
      return (directUsersByGroupId[gid] || []).length;
    }
    var seenUsers = {};
    var count = 0;
    for (var id in descMap) {
      if (!descMap.hasOwnProperty(id)) continue;
      var members = directUsersByGroupId[id] || [];
      for (var i = 0; i < members.length; i++) {
        if (!seenUsers[members[i].username]) {
          seenUsers[members[i].username] = true;
          count++;
        }
      }
    }
    return count;
  };

  $scope.rebuildTreeRows = function() {
    var q = ($scope.filters.treeSearch || '').trim().toLowerCase();
    var rows = [];

    var buildOrgSubtree = function(node, depth, ancestorMatched) {
      var nodeSelfMatches = groupMatchesQuery(node, q);
      var showAllInside = !q || ancestorMatched || nodeSelfMatches;
      var kids = childrenByParentId[node.id] || [];
      var directMembers = directUsersByGroupId[node.id] || [];

      var matchingChildRows = [];
      for (var k = 0; k < kids.length; k++) {
        var sub = buildOrgSubtree(kids[k], depth + 1, showAllInside);
        if (sub.length > 0) {
          matchingChildRows = matchingChildRows.concat(sub);
        }
      }

      var matchingMembers = [];
      for (var m = 0; m < directMembers.length; m++) {
        if (showAllInside || userMatchesQuery(directMembers[m], q)) {
          matchingMembers.push(directMembers[m]);
        }
      }

      if (q && !nodeSelfMatches && !ancestorMatched && matchingChildRows.length === 0 && matchingMembers.length === 0) {
        return [];
      }

      var key = 'org:' + node.id;
      var hasChildren = kids.length > 0 || directMembers.length > 0;
      var isExpanded = q ? true : !!expandedMap[key];

      var out = [{
        rowType: 'GROUP',
        key: key,
        id: node.id,
        name: node.name,
        label: getGroupLabel(node),
        org_level: node.org_level,
        depth: depth,
        hasChildren: hasChildren,
        expanded: isExpanded,
        memberCount: countRecursiveMembers(node.id)
      }];

      if (isExpanded) {
        out = out.concat(matchingChildRows);
        for (var uIdx = 0; uIdx < matchingMembers.length; uIdx++) {
          var mu = matchingMembers[uIdx];
          out.push({
            rowType: 'USER',
            key: key + ':u:' + mu.username,
            username: mu.username,
            name: mu.name,
            job_title: mu.job_title,
            disabled: mu.disabled,
            depth: depth + 1
          });
        }
      }
      return out;
    };

    // 1. Organization Hierarchy section
    if (orgRootNodes.length > 0) {
      var orgRows = [];
      for (var r = 0; r < orgRootNodes.length; r++) {
        orgRows = orgRows.concat(buildOrgSubtree(orgRootNodes[r], 0, false));
      }
      if (orgRows.length > 0) {
        rows.push({ rowType: 'SECTION', key: 'sec:org', labelKey: 'usergroup.section_org_hierarchy' });
        rows = rows.concat(orgRows);
      }
    }

    // 2. Functional / Role Groups section
    if (funcGroupNodes.length > 0) {
      var funcRows = [];
      for (var f = 0; f < funcGroupNodes.length; f++) {
        var fg = funcGroupNodes[f];
        var fSelf = groupMatchesQuery(fg, q);
        var fMembers = directUsersByGroupId[fg.id] || [];
        var fMatchedMembers = [];
        for (var fm = 0; fm < fMembers.length; fm++) {
          if (!q || fSelf || userMatchesQuery(fMembers[fm], q)) {
            fMatchedMembers.push(fMembers[fm]);
          }
        }
        if (q && !fSelf && fMatchedMembers.length === 0) {
          continue;
        }
        var fKey = 'func:' + fg.id;
        var fExpanded = q ? (fMatchedMembers.length > 0 && !fSelf) || !!expandedMap[fKey] : !!expandedMap[fKey];
        funcRows.push({
          rowType: 'GROUP',
          key: fKey,
          id: fg.id,
          name: fg.name,
          label: getGroupLabel(fg),
          org_level: 0,
          depth: 0,
          hasChildren: fMembers.length > 0,
          expanded: fExpanded,
          memberCount: fMembers.length
        });
        if (fExpanded) {
          for (var fu = 0; fu < fMatchedMembers.length; fu++) {
            var uObj = fMatchedMembers[fu];
            funcRows.push({
              rowType: 'USER',
              key: fKey + ':u:' + uObj.username,
              username: uObj.username,
              name: uObj.name,
              job_title: uObj.job_title,
              disabled: uObj.disabled,
              depth: 1
            });
          }
        }
      }
      if (funcRows.length > 0) {
        rows.push({ rowType: 'SECTION', key: 'sec:func', labelKey: 'usergroup.section_functional_groups' });
        rows = rows.concat(funcRows);
      }
    }

    // 3. Unassigned Organization users bucket (only when org groups exist and unassigned users are visible)
    if (orgRootNodes.length > 0 && unassignedUsersList.length > 0) {
      var matchedUnassigned = [];
      for (var ui = 0; ui < unassignedUsersList.length; ui++) {
        if (!q || userMatchesQuery(unassignedUsersList[ui], q)) {
          matchedUnassigned.push(unassignedUsersList[ui]);
        }
      }
      if (matchedUnassigned.length > 0) {
        var uKey = 'unassigned:root';
        var uExpanded = q ? true : !!expandedMap[uKey];
        rows.push({
          rowType: 'UNASSIGNED_GROUP',
          key: uKey,
          labelKey: 'settings.user.filter_org_unassigned',
          depth: 0,
          hasChildren: true,
          expanded: uExpanded,
          memberCount: matchedUnassigned.length
        });
        if (uExpanded) {
          for (var uu = 0; uu < matchedUnassigned.length; uu++) {
            var uItem = matchedUnassigned[uu];
            rows.push({
              rowType: 'USER',
              key: uKey + ':u:' + uItem.username,
              username: uItem.username,
              name: uItem.name,
              job_title: uItem.job_title,
              disabled: uItem.disabled,
              depth: 1
            });
          }
        }
      }
    }

    $scope.treeRows = rows;
  };

  $scope.toggleTreeRow = function(row, $event) {
    if ($event) {
      $event.stopPropagation();
    }
    if (!row || !row.hasChildren) return;
    expandedMap[row.key] = !expandedMap[row.key];
    $scope.rebuildTreeRows();
  };

  $scope.expandAllTree = function() {
    var groups = $scope.allGroups || [];
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      expandedMap[(g.org_level && g.org_level > 0 ? 'org:' : 'func:') + g.id] = true;
    }
    expandedMap['unassigned:root'] = true;
    $scope.rebuildTreeRows();
  };

  $scope.collapseAllTree = function() {
    expandedMap = {};
    $scope.rebuildTreeRows();
  };

  $scope.clearTreeSearch = function() {
    $scope.filters.treeSearch = '';
    $scope.rebuildTreeRows();
  };

  $scope.onTreeRowClick = function(row) {
    if (row.rowType === 'GROUP') {
      $state.go('group.profile', { name: row.name });
    } else if (row.rowType === 'USER') {
      $state.go('user.profile', { username: row.username });
    } else if (row.rowType === 'UNASSIGNED_GROUP') {
      $scope.toggleTreeRow(row);
    }
  };

  // --- Tab 2: Paginated People List ---
  var matchesOrgFilter = function(u) {
    var orgFilter = $scope.filters.orgFilter;
    if (!$scope.hasCompanyGroups || !orgFilter) {
      return true;
    }
    var gids = u.org_group_ids || [];
    if (orgFilter === '__UNASSIGNED__') {
      return gids.length === 0;
    }
    var allowed = descendantIdsByGroupId[orgFilter];
    if (!allowed) {
      return true;
    }
    for (var i = 0; i < gids.length; i++) {
      if (allowed[gids[i]]) {
        return true;
      }
    }
    return false;
  };

  $scope.applyUserFilters = function(resetPage) {
    var list = $scope.users || [];
    var q = ($scope.filters.searchUser || '').trim().toLowerCase();
    var filtered = [];
    for (var i = 0; i < list.length; i++) {
      var u = list[i];
      if (!matchesOrgFilter(u)) continue;
      if (q) {
        var orgLbl = (u._orgLabel || '').toLowerCase();
        if (!userMatchesQuery(u, q) && orgLbl.indexOf(q) === -1) continue;
      }
      filtered.push(u);
    }

    $scope.filteredUsers = filtered;
    $scope.totalPages = Math.max(1, Math.ceil(filtered.length / $scope.pageSize));
    if (resetPage || $scope.currentPage > $scope.totalPages) {
      $scope.currentPage = 1;
    }
    var start = ($scope.currentPage - 1) * $scope.pageSize;
    $scope.pagedUsers = filtered.slice(start, start + $scope.pageSize);
    $scope.pageStart = filtered.length > 0 ? (start + 1) : 0;
    $scope.pageEnd = Math.min(start + $scope.pageSize, filtered.length);
  };

  $scope.clearUserSearch = function() {
    $scope.filters.searchUser = '';
    $scope.applyUserFilters(true);
  };

  $scope.prevPage = function() {
    if ($scope.currentPage > 1) {
      $scope.currentPage--;
      $scope.applyUserFilters(false);
    }
  };

  $scope.nextPage = function() {
    if ($scope.currentPage < $scope.totalPages) {
      $scope.currentPage++;
      $scope.applyUserFilters(false);
    }
  };

  $scope.openUser = function(user) {
    $state.go('user.profile', { username: user.username });
  };

  var refreshAll = function() {
    buildIndexes();
    $scope.rebuildTreeRows();
    $scope.applyUserFilters(false);
  };

  // Load users
  Restangular.one('user/list').get({
    sort_column: 1,
    asc: true
  }).then(function(data) {
    $scope.users = data.users || [];
    refreshAll();
  });

  // Load groups (blocked for guest account)
  if (!$rootScope.userInfo || $rootScope.userInfo.username !== 'guest') {
    Restangular.one('group').get({
      sort_column: 1,
      asc: true
    }).then(function(data) {
      $scope.allGroups = data.groups || [];
      refreshAll();
    }, function() {
      $scope.allGroups = [];
      refreshAll();
    });
  }

  var unbindLangWatch = $rootScope.$on('$translateChangeSuccess', function() {
    refreshAll();
  });
  $scope.$on('$destroy', unbindLangWatch);
});
