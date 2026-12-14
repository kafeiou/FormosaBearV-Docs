'use strict';

/**
 * User/group directory controller with localized org hierarchy, conditional Company filter, and pagination.
 */
angular.module('docs').controller('UserGroup', function(Restangular, $scope, $rootScope, $state, $translate) {
  $scope.users = [];
  $scope.allGroups = [];
  $scope.displayGroups = [];
  $scope.filteredGroups = [];
  $scope.filteredUsers = [];
  $scope.pagedUsers = [];
  $scope.hasCompanyGroups = false;
  $scope.hasUnassignedUsers = false;
  $scope.orgFilterOptions = [];
  $scope.filters = {
    searchGroup: '',
    searchUser: '',
    orgFilter: ''
  };
  $scope.currentPage = 1;
  $scope.pageSize = 20;
  $scope.totalPages = 1;
  $scope.pageStart = 0;
  $scope.pageEnd = 0;

  var descendantIdsByGroupId = {};
  var orgPathByGroupId = {};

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

  var buildOrgAndGroupList = function(groups) {
    var orgGroups = [];
    var funcGroups = [];
    var hasCompany = false;
    var byName = {};
    var childrenByParentId = {};

    for (var i = 0; i < (groups || []).length; i++) {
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
    descendantIdsByGroupId = {};
    orgPathByGroupId = {};
    $scope.orgFilterOptions = [];

    for (var j = 0; j < orgGroups.length; j++) {
      var og = orgGroups[j];
      var parentGroup = (og.parent && byName[og.parent]) ? byName[og.parent] : null;
      var pid = parentGroup ? parentGroup.id : '__ROOT__';
      if (!childrenByParentId[pid]) {
        childrenByParentId[pid] = [];
      }
      childrenByParentId[pid].push(og);
    }

    var sortNodes = function(arr) {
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
      if (visited[gid]) {
        return [];
      }
      visited[gid] = true;
      var ids = [gid];
      var kids = childrenByParentId[gid] || [];
      for (var k = 0; k < kids.length; k++) {
        ids = ids.concat(collectDescendants(kids[k].id, visited));
      }
      return ids;
    };

    var orderedGroups = [];
    var options = [];
    var walk = function(parentId, depth, pathNames) {
      var kids = childrenByParentId[parentId] || [];
      sortNodes(kids);
      for (var k = 0; k < kids.length; k++) {
        var node = kids[k];
        var label = getGroupLabel(node);
        var nextPath = pathNames.concat([label]);

        if (nextPath.length > 2) {
          orgPathByGroupId[node.id] = nextPath[0] + ' / ' + nextPath[nextPath.length - 1];
        } else {
          orgPathByGroupId[node.id] = nextPath.join(' / ');
        }

        var indent = '';
        for (var d = 0; d < depth; d++) {
          indent += '\u00A0\u00A0';
        }
        var prefix = depth === 0 ? '' : '└ ';

        orderedGroups.push({
          id: node.id,
          name: node.name,
          description: node.description,
          org_level: node.org_level,
          _displayLabel: label,
          _indentedLabel: indent + prefix + label
        });

        if (hasCompany) {
          options.push({
            id: node.id,
            label: indent + prefix + label
          });
        }

        var descList = collectDescendants(node.id, {});
        var descMap = {};
        for (var m = 0; m < descList.length; m++) {
          descMap[descList[m]] = true;
        }
        descendantIdsByGroupId[node.id] = descMap;

        walk(node.id, depth + 1, nextPath);
      }
    };

    walk('__ROOT__', 0, []);

    funcGroups.sort(function(a, b) {
      return getGroupLabel(a).localeCompare(getGroupLabel(b));
    });
    for (var f = 0; f < funcGroups.length; f++) {
      var fg = funcGroups[f];
      var flabel = getGroupLabel(fg);
      orderedGroups.push({
        id: fg.id,
        name: fg.name,
        description: fg.description,
        org_level: 0,
        _displayLabel: flabel,
        _indentedLabel: flabel
      });
    }

    $scope.displayGroups = orderedGroups;
    $scope.orgFilterOptions = options;
    if (!hasCompany) {
      $scope.filters.orgFilter = '';
    }
  };

  var decorateUserOrgLabels = function() {
    var list = $scope.users || [];
    var hasUnassigned = false;
    for (var i = 0; i < list.length; i++) {
      var u = list[i];
      if (!u.org_group_ids || u.org_group_ids.length === 0) {
        hasUnassigned = true;
        u._orgLabel = '';
        continue;
      }
      if (!$scope.hasCompanyGroups) {
        u._orgLabel = '';
        continue;
      }
      var seen = {};
      var labels = [];
      for (var j = 0; j < u.org_group_ids.length; j++) {
        var lbl = orgPathByGroupId[u.org_group_ids[j]];
        if (lbl && !seen[lbl]) {
          seen[lbl] = true;
          labels.push(lbl);
        }
      }
      u._orgLabel = labels.slice(0, 2).join(' · ');
    }
    $scope.hasUnassignedUsers = hasUnassigned;
  };

  $scope.applyGroupFilter = function() {
    var q = ($scope.filters.searchGroup || '').trim().toLowerCase();
    var list = $scope.displayGroups || [];
    if (!q) {
      $scope.filteredGroups = list;
      return;
    }
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      var lbl = (g._displayLabel || '').toLowerCase();
      var raw = (g.name || '').toLowerCase();
      var desc = (g.description || '').toLowerCase();
      if (lbl.indexOf(q) !== -1 || raw.indexOf(q) !== -1 || desc.indexOf(q) !== -1) {
        out.push(g);
      }
    }
    $scope.filteredGroups = out;
  };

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
      if (!matchesOrgFilter(u)) {
        continue;
      }
      if (q) {
        var uname = (u.username || '').toLowerCase();
        var dname = (u.name || '').toLowerCase();
        var email = (u.email || '').toLowerCase();
        var orgLbl = (u._orgLabel || '').toLowerCase();
        if (uname.indexOf(q) === -1 && dname.indexOf(q) === -1 && email.indexOf(q) === -1 && orgLbl.indexOf(q) === -1) {
          continue;
        }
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

  // Load users
  Restangular.one('user/list').get({
    sort_column: 1,
    asc: true
  }).then(function(data) {
    $scope.users = data.users || [];
    decorateUserOrgLabels();
    $scope.applyUserFilters(false);
  });

  // Load groups (blocked for guest account)
  if (!$rootScope.userInfo || $rootScope.userInfo.username !== 'guest') {
    Restangular.one('group').get({
      sort_column: 1,
      asc: true
    }).then(function(data) {
      $scope.allGroups = data.groups || [];
      buildOrgAndGroupList($scope.allGroups);
      $scope.applyGroupFilter();
      decorateUserOrgLabels();
      $scope.applyUserFilters(false);
    }, function() {
      $scope.allGroups = [];
      $scope.displayGroups = [];
      $scope.filteredGroups = [];
    });
  }

  var unbindLangWatch = $rootScope.$on('$translateChangeSuccess', function() {
    if ($scope.allGroups && $scope.allGroups.length > 0) {
      buildOrgAndGroupList($scope.allGroups);
      $scope.applyGroupFilter();
      decorateUserOrgLabels();
      $scope.applyUserFilters(false);
    }
  });
  $scope.$on('$destroy', unbindLangWatch);

  // Open a user
  $scope.openUser = function(user) {
    $state.go('user.profile', { username: user.username });
  };

  // Open a group
  $scope.openGroup = function(group) {
    $state.go('group.profile', { name: group.name });
  };
});
