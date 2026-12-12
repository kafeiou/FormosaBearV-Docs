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

  /**
   * In edit mode, load the current group.
   */
  if ($scope.isEdit()) {
    Restangular.one('group', $stateParams.name).get().then(function(data) {
      $scope.group = data;
    });
  } else {
    $scope.group = { is_department: false, manager_username: '' };
  }

  $scope.onDepartmentToggle = function() {
    if ($scope.group && !$scope.group.is_department) {
      $scope.group.manager_username = '';
    }
  };

  /**
   * Update the current group.
   */
  $scope.edit = function() {
    var promise = null;
    var group = angular.copy($scope.group);
    group.is_department = !!group.is_department;
    group.manager_username = group.is_department ? (group.manager_username || '') : '';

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
            $scope.group = data;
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
