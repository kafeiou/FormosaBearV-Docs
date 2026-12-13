'use strict';

/**
 * Settings group edition page controller.
 */
angular.module('docs').controller('SettingsGroupEdit', function($scope, $rootScope, $dialog, $state, $stateParams, Restangular, $q, $translate, UserTargetDirectory) {
  /**
   * Returns true if in edit mode (false in add mode).
   */
  $scope.isEdit = function() {
    return $stateParams.name;
  };
  
  /**
   * Ensure groups list is loaded for parent group dropdown.
   */
  if (!$scope.groups || !$scope.groups.length) {
    Restangular.one('group').get().then(function(data) {
      $scope.groups = data.groups || [];
    });
  }

  /**
   * Load all users for the direct user selection dropdown.
   */
  $scope.allUsers = [];
  $scope.loadAllUsers = function() {
    Restangular.one('user/list').get({ sort_column: 1, asc: true }).then(function(data) {
      $scope.allUsers = data.users || [];
    });
  };
  $scope.loadAllUsers();

  $scope.showDisplayNames = false;
  $scope.displayNameRows = [];
  $scope.newDisplayName = { lang: '', value: '' };

  function syncDisplayNameRowsFromGroup(groupData) {
    var rows = [];
    if (groupData && groupData.display_names && angular.isObject(groupData.display_names)) {
      angular.forEach(groupData.display_names, function(val, lang) {
        if (val && String(val).trim()) {
          rows.push({ lang: lang, value: String(val) });
        }
      });
    }
    $scope.displayNameRows = rows;
  }

  $scope.getLangLabel = function(code) {
    var found = _.find($rootScope.SUPPORTED_I18N_LANGS || [], function(l) { return l.code === code; });
    return found ? found.label : code;
  };

  $scope.getAvailableLangs = function() {
    var used = {};
    angular.forEach($scope.displayNameRows, function(r) { used[r.lang] = true; });
    return _.filter($rootScope.SUPPORTED_I18N_LANGS || [], function(l) { return !used[l.code]; });
  };

  $scope.addDisplayNameRow = function() {
    if (!$scope.newDisplayName.lang || !$scope.newDisplayName.value || !$scope.newDisplayName.value.trim()) {
      return;
    }
    $scope.displayNameRows.push({
      lang: $scope.newDisplayName.lang,
      value: $scope.newDisplayName.value.trim()
    });
    $scope.newDisplayName = { lang: '', value: '' };
  };

  $scope.removeDisplayNameRow = function(idx) {
    $scope.displayNameRows.splice(idx, 1);
  };

  /**
   * In edit mode, load the current group.
   */
  if ($scope.isEdit()) {
    Restangular.one('group', $stateParams.name).get().then(function(data) {
      data.org_level = angular.isNumber(data.org_level) ? data.org_level : (data.is_department ? 2 : 0);
      $scope.group = data;
      syncDisplayNameRowsFromGroup(data);
    });
  } else {
    var initLevel = parseInt($stateParams.org_level, 10);
    if (isNaN(initLevel) || initLevel < 0 || initLevel > 4) {
      initLevel = 0;
    }
    $scope.group = {
      parent: $stateParams.parent || '',
      org_level: initLevel,
      is_department: initLevel > 0,
      manager_username: '',
      display_names: {}
    };
  }

  $scope.onOrgLevelChange = function() {
    if ($scope.group) {
      $scope.group.is_department = $scope.group.org_level > 0;
      if ($scope.group.org_level <= 0) {
        $scope.group.manager_username = '';
      }
    }
  };

  /**
   * Update the current group.
   */
  $scope.edit = function() {
    var promise = null;
    var group = angular.copy($scope.group);
    var orgLevel = parseInt(group.org_level, 10);
    if (isNaN(orgLevel) || orgLevel < 0 || orgLevel > 4) {
      orgLevel = 0;
    }
    group.org_level = orgLevel;
    group.is_department = orgLevel > 0;
    group.manager_username = orgLevel > 0 ? (group.manager_username || '') : '';

    var dnMap = {};
    angular.forEach($scope.displayNameRows, function(row) {
      if (row.lang && row.value && row.value.trim()) {
        dnMap[row.lang] = row.value.trim();
      }
    });
    if ($scope.newDisplayName.lang && $scope.newDisplayName.value && $scope.newDisplayName.value.trim()) {
      dnMap[$scope.newDisplayName.lang] = $scope.newDisplayName.value.trim();
    }
    group.display_names = JSON.stringify(dnMap);

    if ($scope.isEdit()) {
      promise = Restangular
        .one('group', $stateParams.name)
        .post('', group);
    } else {
      promise = Restangular
        .one('group')
        .put(group);
    }
    
    promise.then(function() {
      UserTargetDirectory.invalidate();
      $scope.loadGroups();
      if ($rootScope.refreshGroupDescriptionMap) {
        $rootScope.refreshGroupDescriptionMap();
      }
      if ($scope.isEdit()) {
        if ($stateParams.name !== group.name) {
          $state.go('settings.group.edit', { name: group.name });
        } else {
          Restangular.one('group', $stateParams.name).get().then(function(data) {
            data.org_level = angular.isNumber(data.org_level) ? data.org_level : (data.is_department ? 2 : 0);
            $scope.group = data;
            syncDisplayNameRowsFromGroup(data);
            $scope.newDisplayName = { lang: '', value: '' };
            if ($scope.editGroupForm) {
              $scope.editGroupForm.$setPristine();
            }
          });
        }
      } else {
        // Go to edit this group to add members
        $state.go('settings.group.edit', { name: group.name });
      }
    }, function (e) {
      if (e.data.type === 'GroupAlreadyExists') {
        var title = $translate.instant('settings.group.edit.edit_group_failed_title');
        var msg = $translate.instant('settings.group.edit.edit_group_failed_message');
        var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
        $dialog.messageBox(title, msg, btns);
      } else if (e.data.type === 'GroupUsedInRouteModel') {
        var title = $translate.instant('settings.group.edit.group_used_title');
        var msg = $translate.instant('settings.group.edit.group_used_message', { name: e.data.message });
        var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
        $dialog.messageBox(title, msg, btns);
      } else if (e.data.type === 'GroupCycleNotAllowed') {
        var title = $translate.instant('settings.group.edit.edit_group_failed_title');
        var msg = $translate.instant('settings.group.edit.group_cycle_error');
        var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
        $dialog.messageBox(title, msg, btns);
      } else if (e.data.type === 'ManagerNotFound') {
        var title = $translate.instant('settings.group.edit.edit_group_failed_title');
        var msg = $translate.instant('settings.group.edit.manager_not_found_error');
        var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
        $dialog.messageBox(title, msg, btns);
      } else if (e.data.type === 'InvalidOrgHierarchy') {
        var title = $translate.instant('settings.group.edit.edit_group_failed_title');
        var msg = $translate.instant('settings.group.edit.invalid_org_hierarchy_error');
        var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
        $dialog.messageBox(title, msg, btns);
      }
    });
  };

  /**
   * Delete the current group.
   */
  $scope.remove = function() {
    var title = $translate.instant('settings.group.edit.delete_group_title');
    var msg = $translate.instant('settings.group.edit.delete_group_message');
    var btns = [
      { result:'cancel', label: $translate.instant('cancel') },
      { result:'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }
    ];

    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        Restangular.one('group', $stateParams.name).remove().then(function() {
          $scope.loadGroups();
          if ($rootScope.refreshGroupDescriptionMap) {
            $rootScope.refreshGroupDescriptionMap();
          }
          $state.go('settings.group');
        }, function(e) {
          if (e.data.type === 'GroupUsedInRouteModel') {
            var title = $translate.instant('settings.group.edit.group_used_title');
            var msg = $translate.instant('settings.group.edit.group_used_message', { name: e.data.message });
            var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
            $dialog.messageBox(title, msg, btns);
          }
        });
      }
    });
  };

  /**
   * Returns a promise for typeahead group.
   */
  $scope.getGroupTypeahead = function($viewValue) {
    var deferred = $q.defer();
    Restangular.one('group')
        .get({
          sort_column: 1,
          asc: true
        }).then(function(data) {
      deferred.resolve(_.pluck(_.filter(data.groups, function(group) {
        return group.name.indexOf($viewValue) !== -1;
      }), 'name'));
    });
    return deferred.promise;
  };

  /**
   * Returns a promise for typeahead user.
   */
  $scope.getUserTypeahead = function($viewValue) {
    var deferred = $q.defer();
    var q = ($viewValue || '').toLowerCase();
    Restangular.one('user/list')
        .get({
          sort_column: 1,
          asc: true
        }).then(function(data) {
      deferred.resolve(_.filter(data.users, function(user) {
        return (user.username && user.username.toLowerCase().indexOf(q) !== -1) ||
               (user.name && user.name.toLowerCase().indexOf(q) !== -1);
      }));
    });
    return deferred.promise;
  };

  /**
   * Add a new member.
   */
  $scope.addMember = function(member) {
    $scope.member = '';
    Restangular.one('group/' + $stateParams.name).put({
      username: member
    }).then(function() {
      if (!$scope.group.members) {
        $scope.group.members = [];
      }
      if ($scope.group.members.indexOf(member) === -1) {
        $scope.group.members.push(member);
      }
    });
  };

  /**
   * Handle direct selection from user dropdown.
   */
  $scope.onSelectUserToAdd = function(username) {
    if (username) {
      $scope.addMember(username);
      $scope.selectedUserToAdd = '';
    }
  };

  /**
   * Remove a member.
   */
  $scope.removeMember = function(member) {
    Restangular.one('group/' + $stateParams.name, member).remove().then(function() {
      $scope.group.members.splice($scope.group.members.indexOf(member), 1);
    });
  };
});
