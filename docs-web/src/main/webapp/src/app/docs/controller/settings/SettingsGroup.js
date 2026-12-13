'use strict';

/**
 * Settings group page controller with dual-section hierarchy tree
 * (Org Architecture L4->L3->L2->L1 + nested L0 roles, and standalone Functional/Role L0 groups).
 */
angular.module('docs').controller('SettingsGroup', function($scope, $rootScope, $state, $stateParams, Restangular) {
  $scope.groups = [];
  $scope.treeFilter = { query: '' };
  $scope.sections = { orgOpen: true, roleOpen: true };
  $scope.expandedMap = {};
  $scope.visibleOrgNodes = [];
  $scope.visibleRoleNodes = [];
  $scope.orgGroupCount = 0;
  $scope.roleGroupCount = 0;

  var initializedExpand = false;
  var byName = {};

  function getOrgLevel(g) {
    if (!g) return 0;
    return angular.isNumber(g.org_level) ? g.org_level : (g.is_department ? 2 : 0);
  }

  function matchesQuery(g, q) {
    if (!q) return true;
    var parts = [
      g.name || '',
      g.description || '',
      g.manager_name || '',
      g.manager_username || ''
    ];
    if (g.display_names && angular.isObject(g.display_names)) {
      angular.forEach(g.display_names, function(v) {
        if (v) parts.push(String(v));
      });
    }
    return parts.join(' ').toLowerCase().indexOf(q) !== -1;
  }

  function sortGroupList(list) {
    return list.slice().sort(function(a, b) {
      var la = getOrgLevel(a);
      var lb = getOrgLevel(b);
      if (la !== lb) return lb - la; // L4 -> L3 -> L2 -> L1 -> L0
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }

  function expandAncestorsOf(groupName) {
    if (!groupName || !byName[groupName]) return;
    var cur = byName[groupName].parent;
    var guard = 0;
    while (cur && byName[cur] && guard++ < 30) {
      $scope.expandedMap[cur] = true;
      cur = byName[cur].parent;
    }
  }

  $scope.rebuildTree = function() {
    var list = $scope.groups || [];
    byName = {};
    var childrenMap = {};
    angular.forEach(list, function(g) {
      byName[g.name] = g;
      childrenMap[g.name] = [];
    });

    // Build cycle-safe parent-child links
    var roots = [];
    angular.forEach(list, function(g) {
      var p = g.parent;
      if (!p || !byName[p] || p === g.name) {
        roots.push(g);
        return;
      }
      // Cycle check up to 30 hops
      var cur = p;
      var seen = {};
      seen[g.name] = true;
      var isCycle = false;
      var hops = 0;
      while (cur && byName[cur] && hops++ < 30) {
        if (seen[cur]) {
          isCycle = true;
          break;
        }
        seen[cur] = true;
        cur = byName[cur].parent;
      }
      if (isCycle) {
        roots.push(g);
      } else {
        childrenMap[p].push(g);
      }
    });

    // Sort roots and children consistently
    roots = sortGroupList(roots);
    angular.forEach(childrenMap, function(arr, k) {
      childrenMap[k] = sortGroupList(arr);
    });

    // Partition root subtrees into Org Tree (contains any org_level > 0) vs Functional/Role Tree (pure L0)
    function subtreeHasOrgUnit(g, visited) {
      if (visited[g.name]) return false;
      visited[g.name] = true;
      if (getOrgLevel(g) > 0) return true;
      var kids = childrenMap[g.name] || [];
      for (var i = 0; i < kids.length; i++) {
        if (subtreeHasOrgUnit(kids[i], visited)) return true;
      }
      return false;
    }

    function countSubtree(g, visited) {
      if (visited[g.name]) return 0;
      visited[g.name] = true;
      var total = 1;
      angular.forEach(childrenMap[g.name] || [], function(c) {
        total += countSubtree(c, visited);
      });
      return total;
    }

    var orgRoots = [];
    var roleRoots = [];
    var orgTotal = 0;
    var roleTotal = 0;
    angular.forEach(roots, function(r) {
      if (subtreeHasOrgUnit(r, {})) {
        orgRoots.push(r);
        orgTotal += countSubtree(r, {});
      } else {
        roleRoots.push(r);
        roleTotal += countSubtree(r, {});
      }
    });
    $scope.orgGroupCount = orgTotal;
    $scope.roleGroupCount = roleTotal;

    // Default initial state: all collapsed (only expand ancestors if deep-linking directly to a nested group on first load)
    if (!initializedExpand && list.length > 0) {
      initializedExpand = true;
      if ($state.params && $state.params.name) {
        expandAncestorsOf($state.params.name);
      }
    }

    var q = ($scope.treeFilter.query || '').trim().toLowerCase();

    function buildVisible(rootList) {
      var out = [];
      function subtreeMatches(g, visited) {
        if (visited[g.name]) return false;
        visited[g.name] = true;
        if (matchesQuery(g, q)) return true;
        var kids = childrenMap[g.name] || [];
        for (var i = 0; i < kids.length; i++) {
          if (subtreeMatches(kids[i], visited)) return true;
        }
        return false;
      }

      function walk(g, depth, visited) {
        if (visited[g.name]) return;
        visited[g.name] = true;
        if (q && !subtreeMatches(g, {})) return;
        var kids = childrenMap[g.name] || [];
        var visibleKids = q ? kids.filter(function(c) { return subtreeMatches(c, {}); }) : kids;
        var hasChildren = visibleKids.length > 0;
        var isExpanded = q ? true : !!$scope.expandedMap[g.name];
        out.push({
          group: g,
          orgLevel: getOrgLevel(g),
          depth: depth,
          hasChildren: hasChildren,
          expanded: isExpanded,
          directMatch: q ? matchesQuery(g, q) : false
        });
        if (hasChildren && isExpanded) {
          angular.forEach(visibleKids, function(c) {
            walk(c, depth + 1, visited);
          });
        }
      }

      var visited = {};
      angular.forEach(rootList, function(r) {
        walk(r, 0, visited);
      });
      return out;
    }

    $scope.visibleOrgNodes = buildVisible(orgRoots);
    $scope.visibleRoleNodes = buildVisible(roleRoots);
  };

  $scope.toggleNode = function(groupName, $event) {
    if ($event) {
      $event.stopPropagation();
    }
    $scope.expandedMap[groupName] = !$scope.expandedMap[groupName];
    $scope.rebuildTree();
  };

  $scope.expandAll = function() {
    angular.forEach($scope.groups || [], function(g) {
      $scope.expandedMap[g.name] = true;
    });
    $scope.sections.orgOpen = true;
    $scope.sections.roleOpen = true;
    $scope.rebuildTree();
  };

  $scope.collapseAll = function() {
    $scope.expandedMap = {};
    $scope.rebuildTree();
  };

  $scope.addChildGroup = function(group, $event) {
    if ($event) {
      $event.stopPropagation();
    }
    var lvl = getOrgLevel(group);
    var nextLevel = lvl > 1 ? (lvl - 1) : 0;
    $scope.expandedMap[group.name] = true;
    $state.go('settings.group.add', { parent: group.name, org_level: nextLevel });
  };

  /**
   * Load groups from server.
   */
  $scope.loadGroups = function() {
    Restangular.one('group').get().then(function(data) {
      $scope.groups = data.groups || [];
      $scope.rebuildTree();
    });
  };

  $scope.loadGroups();

  $rootScope.$on('$stateChangeSuccess', function(ev, toState, toParams) {
    if (toState && toState.name === 'settings.group.edit' && toParams && toParams.name) {
      $scope.rebuildTree();
    }
  });

  /**
   * Edit a group.
   */
  $scope.editGroup = function(group) {
    $state.go('settings.group.edit', { name: group.name });
  };
});
