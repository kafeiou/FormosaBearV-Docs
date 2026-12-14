'use strict';

/**
 * Settings user page controller with search, conditional Company/Org filter, status filter, and pagination.
 */
angular.module('docs').controller('SettingsUser', function($scope, $rootScope, $state, $translate, Restangular) {
  $scope.users = [];
  $scope.allGroups = [];
  $scope.filteredUsers = [];
  $scope.pagedUsers = [];
  $scope.filters = {
    searchQuery: '',
    statusFilter: 'active', // 'active' | 'disabled' | 'all'
    orgFilter: '' // '' | '__UNASSIGNED__' | groupId
  };
  $scope.hasCompanyGroups = false;
  $scope.orgFilterOptions = [];
  $scope.currentPage = 1;
  $scope.pageSize = 20;
  $scope.totalPages = 1;
  $scope.pageStart = 0;
  $scope.pageEnd = 0;
  $scope.counts = { active: 0, disabled: 0, all: 0 };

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

  var buildOrgHierarchy = function(groups) {
    var orgGroups = [];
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
      }
    }

    $scope.hasCompanyGroups = hasCompany;
    descendantIdsByGroupId = {};
    orgPathByGroupId = {};
    $scope.orgFilterOptions = [];

    if (!hasCompany) {
      $scope.filters.orgFilter = '';
      return;
    }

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
          return lb - la; // Company (4) -> Division (3) -> Department (2) -> Section (1)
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
        options.push({
          id: node.id,
          label: indent + prefix + label
        });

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
    $scope.orgFilterOptions = options;
  };

  var decorateUserOrgLabels = function() {
    var list = $scope.users || [];
    for (var i = 0; i < list.length; i++) {
      var u = list[i];
      if (!$scope.hasCompanyGroups || !u.org_group_ids || u.org_group_ids.length === 0) {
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
    var orgScoped = [];
    var activeCount = 0;
    var disabledCount = 0;
    for (var i = 0; i < list.length; i++) {
      if (!matchesOrgFilter(list[i])) {
        continue;
      }
      orgScoped.push(list[i]);
      if (list[i].disabled) {
        disabledCount++;
      } else {
        activeCount++;
      }
    }
    $scope.counts = {
      active: activeCount,
      disabled: disabledCount,
      all: orgScoped.length
    };

    var q = ($scope.filters.searchQuery || '').trim().toLowerCase();
    var statusFilter = $scope.filters.statusFilter;
    var filtered = [];
    for (var j = 0; j < orgScoped.length; j++) {
      var u = orgScoped[j];
      if (statusFilter === 'active' && u.disabled) {
        continue;
      }
      if (statusFilter === 'disabled' && !u.disabled) {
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

    // Active users first, disabled users last, then alphabetically by username
    filtered.sort(function(a, b) {
      var da = a.disabled ? 1 : 0;
      var db = b.disabled ? 1 : 0;
      if (da !== db) {
        return da - db;
      }
      return (a.username || '').toLowerCase().localeCompare((b.username || '').toLowerCase());
    });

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

  $scope.setStatusFilter = function(status) {
    if ($scope.filters.statusFilter !== status) {
      $scope.filters.statusFilter = status;
      $scope.applyUserFilters(true);
    }
  };

  $scope.onOrgFilterChange = function() {
    $scope.applyUserFilters(true);
  };

  $scope.onSearchChange = function() {
    $scope.applyUserFilters(true);
  };

  $scope.clearSearch = function() {
    $scope.filters.searchQuery = '';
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

  /**
   * Load users and org groups from server.
   */
  $scope.loadUsers = function() {
    Restangular.one('user/list').get({
      sort_column: 1,
      asc: true
    }).then(function(data) {
      $scope.users = data.users || [];
      decorateUserOrgLabels();
      $scope.applyUserFilters(false);
    });
  };

  Restangular.one('group').get().then(function(data) {
    $scope.allGroups = data.groups || [];
    buildOrgHierarchy($scope.allGroups);
    decorateUserOrgLabels();
    $scope.applyUserFilters(false);
  });

  var unbindLangWatch = $rootScope.$on('$translateChangeSuccess', function() {
    if ($scope.allGroups && $scope.allGroups.length > 0) {
      buildOrgHierarchy($scope.allGroups);
      decorateUserOrgLabels();
      $scope.applyUserFilters(false);
    }
  });
  $scope.$on('$destroy', unbindLangWatch);

  $scope.loadUsers();

  /**
   * Edit a user.
   */
  $scope.editUser = function(user) {
    $state.go('settings.user.edit', { username: user.username });
  };
});
