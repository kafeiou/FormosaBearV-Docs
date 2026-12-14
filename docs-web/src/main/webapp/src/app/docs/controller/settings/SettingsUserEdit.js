'use strict';

/**
 * Settings user edition page controller.
 */
angular.module('docs').controller('SettingsUserEdit', function($scope, $rootScope, $dialog, $state, $stateParams, Restangular, $translate, User, UserTargetDirectory, $window) {
  /**
   * Returns true if in edit mode (false in add mode).
   */
  $scope.isEdit = function () {
    return $stateParams.username;
  };
  
  /**
   * In edit mode, load the current user.
   */
  $scope.transferData = { targetUsername: '' };
  $scope.isTransferring = false;

  $scope.lastAutoFilledTitle = '';

  $scope.onJobRankChange = function () {
    if (!$scope.user || !$scope.user.job_rank) {
      return;
    }
    var currentTitle = ($scope.user.job_title || '').trim();
    var defaultTitle = $rootScope.getJobRankDefaultTitle($scope.user.job_rank) || '';
    if (!currentTitle || currentTitle === $scope.lastAutoFilledTitle) {
      $scope.user.job_title = defaultTitle;
      $scope.lastAutoFilledTitle = defaultTitle;
    }
  };

  $scope.reloadCurrentUser = function () {
    return Restangular.one('user', $stateParams.username).get().then(function (data) {
      data.storage_quota /= 1000000;
      data.manager_username = data.manager_username || '';
      data.job_title = data.job_title || '';
      data.job_rank = angular.isNumber(data.job_rank) ? data.job_rank : null;
      $scope.lastAutoFilledTitle = data.job_rank ? ($rootScope.getJobRankDefaultTitle(data.job_rank) || '') : '';
      $scope.user = data;
      if ($scope.editUserForm) {
        $scope.editUserForm.$setPristine();
      }
    });
  };

  if ($scope.isEdit()) {
    $scope.reloadCurrentUser();
  } else {
    $scope.user = { manager_username: '', job_title: '', job_rank: null }; // Very important otherwise ng-if in template will make a new scope variable
  }

  /**
   * Update the current user.
   */
  $scope.edit = function () {
    var promise = null;
    var user = angular.copy($scope.user);
    user.storage_quota *= 1000000;
    if (user.manager_username === undefined || user.manager_username === null) {
      user.manager_username = '';
    }
    if (user.job_title === undefined || user.job_title === null) {
      user.job_title = '';
    }
    if (user.job_rank === undefined || user.job_rank === null) {
      user.job_rank = '';
    }
    
    if ($scope.isEdit()) {
      promise = Restangular
        .one('user', $stateParams.username)
        .post('', user);
    } else {
      promise = Restangular
        .one('user')
        .put(user);
    }
    
    promise.then(function () {
      UserTargetDirectory.invalidate();
      $scope.loadUsers();
      if ($rootScope.refreshUserDisplayMap) {
        $rootScope.refreshUserDisplayMap();
      }
      if ($rootScope.userInfo && $scope.user && $rootScope.userInfo.username === $scope.user.username) {
        User.userInfo(true).then(function(userData) {
          $rootScope.userInfo = userData;
        });
      }
      if ($scope.isEdit()) {
        $scope.reloadCurrentUser();
      } else {
        $state.go('settings.user');
      }
    }, function (e) {
      var title = $translate.instant('settings.user.edit.edit_user_failed_title');
      var msg = $translate.instant('settings.user.edit.edit_user_failed_message');
      if (e && e.data && e.data.type !== 'AlreadyExistingUsername') {
        msg = e.data.message || $translate.instant('error.general');
      }
      var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
      $dialog.messageBox(title, msg, btns);
    });
  };

  /**
   * Delete the current user.
   */
  $scope.remove = function () {
    var title = $translate.instant('settings.user.edit.delete_user_title');
    var msg = $translate.instant('settings.user.edit.delete_user_message');
    var btns = [
      { result:'cancel', label: $translate.instant('cancel') },
      { result:'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }
    ];

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        Restangular.one('user', $stateParams.username).remove().then(function () {
          UserTargetDirectory.invalidate();
          $scope.loadUsers();
          $state.go('settings.user');
        }, function(e) {
          if (e.data.type === 'UserUsedInRouteModel') {
            var title = $translate.instant('settings.user.edit.user_used_title');
            var msg = $translate.instant('settings.user.edit.user_used_message', { name: e.data.message });
            var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
            $dialog.messageBox(title, msg, btns);
          } else if (e.data.type === 'UserHasAssets') {
            var parts = (e.data.message || '0,0,0').split(',');
            var title = $translate.instant('settings.user.edit.user_has_assets_title');
            var msg = $translate.instant('settings.user.edit.user_has_assets_message', {
              documents: parts[0] || 0,
              tags: parts[1] || 0,
              files: parts[2] || 0
            });
            var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
            $dialog.messageBox(title, msg, btns);
          }
        });
      }
    });
  };

  /**
   * Returns active users eligible to receive transferred assets.
   */
  $scope.getTransferTargets = function () {
    if (!$scope.users) {
      return [];
    }
    return $scope.users.filter(function (u) {
      return !u.disabled && u.username !== 'guest' && u.username !== $stateParams.username;
    });
  };

  /**
   * Transfer all owned tags, documents, files, and workflow steps to another active user.
   */
  $scope.transferAssets = function () {
    if (!$scope.transferData.targetUsername) {
      return;
    }
    var targetUsername = $scope.transferData.targetUsername;
    var title = $translate.instant('settings.user.edit.transfer_confirm_title');
    var msg = $translate.instant('settings.user.edit.transfer_confirm_message', {
      source: $stateParams.username,
      target: targetUsername,
      documents: ($scope.user && $scope.user.document_count) || 0,
      tags: ($scope.user && $scope.user.tag_count) || 0,
      files: ($scope.user && $scope.user.file_count) || 0
    });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-warning' }
    ];

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        $scope.isTransferring = true;
        Restangular.one('user/' + $stateParams.username + '/transfer').post('', {
          target_username: targetUsername
        }).then(function (res) {
          $scope.isTransferring = false;
          $scope.transferData.targetUsername = '';
          $scope.loadUsers();
          $scope.reloadCurrentUser();
          var doneTitle = $translate.instant('settings.user.edit.transfer_success_title');
          var doneMsg = $translate.instant('settings.user.edit.transfer_success_message', {
            source: $stateParams.username,
            target: targetUsername,
            documents: res.transferred_documents || 0,
            tags: res.transferred_tags || 0,
            files: res.transferred_files || 0,
            routes: res.transferred_routes || 0
          });
          var okBtns = [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }];
          $dialog.messageBox(doneTitle, doneMsg, okBtns);
        }, function (err) {
          $scope.isTransferring = false;
          var errTitle = $translate.instant('settings.user.edit.transfer_error_title');
          var errMsg = (err && err.data && err.data.message) ? err.data.message : $translate.instant('settings.user.edit.transfer_error_message');
          var okBtns = [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }];
          $dialog.messageBox(errTitle, errMsg, okBtns);
        });
      }
    });
  };

  /**
   * Send a password reset email.
   */
  $scope.passwordReset = function () {
      Restangular.one('user').post('password_lost', {
          username: $stateParams.username
      }).then(function () {
          var title = $translate.instant('settings.user.edit.password_lost_sent_title');
          var msg = $translate.instant('settings.user.edit.password_lost_sent_message', { username: $stateParams.username });
          var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
          $dialog.messageBox(title, msg, btns);
      }, function(err) {
          var title = $translate.instant('settings.user.edit.password_lost_sent_title');
          var msg = $translate.instant('settings.user.edit.password_lost_error');
          if (err && err.data && err.data.type === 'LdapUserPasswordResetForbidden') {
              msg = $translate.instant('login.password_lost_ldap_forbidden');
          }
          var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
          $dialog.messageBox(title, msg, btns);
      });
  };

  $scope.disableTotp = function () {
    var title = $translate.instant('settings.user.edit.disable_totp_title');
    var msg = $translate.instant('settings.user.edit.disable_totp_message');
    var btns = [
      { result:'cancel', label: $translate.instant('cancel') },
      { result:'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }
    ];

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        Restangular.one('user/' + $stateParams.username + '/disable_totp').post('').then(function() {
          $scope.user.totp_enabled = false;
        });
      }
    });
  };

  /**
   * Returns true if the current admin can impersonate the viewed user.
   */
  $scope.canImpersonateUser = function () {
    if (!$scope.user || !$rootScope.userInfo || $rootScope.userInfo.impersonating) {
      return false;
    }
    var isAdmin = $rootScope.userInfo.base_functions && $rootScope.userInfo.base_functions.indexOf('ADMIN') !== -1;
    if (!isAdmin) {
      return false;
    }
    if ($scope.user.disabled || $scope.user.is_admin) {
      return false;
    }
    if ($scope.user.username === 'guest' || $scope.user.username === $rootScope.userInfo.username) {
      return false;
    }
    return true;
  };

  /**
   * Impersonate the viewed user after confirmation.
   */
  $scope.impersonateUser = function () {
    if (!$scope.canImpersonateUser()) {
      return;
    }
    var targetLabel = $rootScope.formatUserFull($scope.user.username, $scope.user.name);
    var title = $translate.instant('settings.user.edit.impersonate_confirm_title');
    var msg = $translate.instant('settings.user.edit.impersonate_confirm_message', { target: targetLabel });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('settings.user.edit.impersonate_btn'), cssClass: 'btn-warning' }
    ];

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        Restangular.one('user/' + encodeURIComponent($scope.user.username) + '/impersonate').post('').then(function () {
          $window.location.href = '#/tagadmin';
          $window.location.reload();
        }, function (err) {
          var errTitle = $translate.instant('settings.user.edit.impersonate_error_title');
          var errMsg = (err && err.data && err.data.message) ? err.data.message : $translate.instant('error.general');
          var okBtns = [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }];
          $dialog.messageBox(errTitle, errMsg, okBtns);
        });
      }
    });
  };

  /**
   * Convert LDAP user to internal user.
   */
  $scope.convertToInternal = function () {
    var title = $translate.instant('settings.user.edit.convert_to_internal_title');
    var msg = $translate.instant('settings.user.edit.convert_to_internal_confirm');
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-warning' }
    ];

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        $scope.user.auth_source = 'INTERNAL';
        if ($scope.editUserForm) {
          $scope.editUserForm.$setDirty();
        }
      }
    });
  };

  // --- Admin view/revoke user's API keys ---
  $scope.userApiKeys = [];
  $scope.loadUserApiKeys = function () {
    if (!$scope.isEdit() || !$stateParams.username || $stateParams.username === 'guest') {
      return;
    }
    if ($rootScope.userInfo && $rootScope.userInfo.impersonating) {
      return;
    }
    Restangular.one('apikey').get({ username: $stateParams.username }).then(function (data) {
      $scope.userApiKeys = data.keys || [];
    }, function () {
      $scope.userApiKeys = [];
    });
  };

  $scope.revokeUserApiKey = function (key) {
    var title = $translate.instant('settings.security.apikey_revoke_title');
    var msg = $translate.instant('settings.security.apikey_revoke_confirm', { name: key.name });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('settings.security.apikey_revoke_btn'), cssClass: 'btn-danger' }
    ];
    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        Restangular.one('apikey', key.id).remove().then(function () {
          $scope.loadUserApiKeys();
        });
      }
    });
  };

  if ($scope.isEdit()) {
    $scope.loadUserApiKeys();
  }
});