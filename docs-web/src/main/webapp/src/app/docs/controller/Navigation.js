'use strict';

/**
 * Navigation controller.
 */
angular.module('docs').controller('Navigation', function($scope, $state, $stateParams, $rootScope, User, Restangular, $dialog, $translate, $uibModal, $interval, $window) {
  var encryptPromptShown = false;
  var workflowPollTimer = null;
  $rootScope.pendingWorkflowCount = 0;
  $rootScope.unassignedWorkflowCount = 0;
  $rootScope.totalWorkflowBadgeCount = 0;

  var refreshPendingWorkflowCount = function(userData) {
    var u = userData || $rootScope.userInfo;
    if (!u || u.anonymous || u.username === 'guest') {
      $rootScope.pendingWorkflowCount = 0;
      $rootScope.unassignedWorkflowCount = 0;
      $rootScope.totalWorkflowBadgeCount = 0;
      return;
    }
    Restangular.one('route/summary').get().then(function(res) {
      $rootScope.pendingWorkflowCount = (res && res.pending_count) ? res.pending_count : 0;
      $rootScope.unassignedWorkflowCount = (res && res.unassigned_count) ? res.unassigned_count : 0;
      $rootScope.totalWorkflowBadgeCount = $rootScope.pendingWorkflowCount + $rootScope.unassignedWorkflowCount;
    }, function() {
      // Ignore transient network errors
    });
  };

  var startWorkflowPolling = function() {
    if (workflowPollTimer) {
      return;
    }
    workflowPollTimer = $interval(function() {
      refreshPendingWorkflowCount($rootScope.userInfo);
    }, 60000);
  };

  $rootScope.$on('workflow:updated', function() {
    refreshPendingWorkflowCount($rootScope.userInfo);
  });

  $scope.$on('$destroy', function() {
    if (workflowPollTimer) {
      $interval.cancel(workflowPollTimer);
      workflowPollTimer = null;
    }
  });

  var checkFirstTimeFileEncrypt = function(userData) {
    if (encryptPromptShown || !userData || userData.anonymous) {
      return;
    }
    if (!userData.base_functions || userData.base_functions.indexOf('ADMIN') === -1) {
      return;
    }
    Restangular.one('app').get().then(function(appData) {
      $rootScope.app = appData;
      if (appData && appData.file_encrypt_locked === false && !encryptPromptShown) {
        encryptPromptShown = true;
        $rootScope._encryptPromptActive = true;
        $translate('settings.config.first_time_encrypt_title').then(function() {
          var title = $translate.instant('settings.config.first_time_encrypt_title');
          var msg = $translate.instant('settings.config.first_time_encrypt_message');
          var btns = [
            { result: false, label: $translate.instant('settings.config.lock_unencrypted_btn'), cssClass: 'btn-primary' },
            { result: true, label: $translate.instant('settings.config.lock_encrypted_btn'), cssClass: 'btn-warning' }
          ];
          $dialog.messageBox(title, msg, btns, function(encryptChoice) {
            if (encryptChoice === true || encryptChoice === false) {
              var processingModal = $uibModal.open({
                template: '<div class="modal-body text-center" style="padding: 25px;">'
                  + '<span class="fas fa-circle-notch fa-spin fa-2x text-primary"></span>'
                  + '<p style="margin-top: 12px; margin-bottom: 0;">'
                  + $translate.instant('settings.config.file_encrypt_processing')
                  + '</p></div>',
                backdrop: 'static',
                keyboard: false,
                size: 'sm'
              });
              Restangular.one('app').post('file_encrypt', {
                enabled: encryptChoice
              }).then(function() {
                if ($rootScope.app) {
                  $rootScope.app.file_encrypt = encryptChoice;
                  $rootScope.app.file_encrypt_locked = true;
                }
                $rootScope._encryptPromptActive = false;
                $rootScope._encryptPromptDone = true;
                processingModal.close();
                $rootScope.$broadcast('encryptPrompt:closed');
                $state.reload();
              }, function() {
                $rootScope._encryptPromptActive = false;
                processingModal.close();
                encryptPromptShown = false;
              });
            } else {
              $rootScope._encryptPromptActive = false;
              $rootScope._encryptPromptDone = true;
              encryptPromptShown = false;
              $rootScope.$broadcast('encryptPrompt:closed');
            }
          });
        });
      }
    });
  };

  var updateTagManagePermission = function(userData) {
    var canManage = false;
    if (userData && !userData.anonymous) {
      if (userData.base_functions && userData.base_functions.indexOf('ADMIN') !== -1) {
        canManage = true;
      }
      if (userData.groups && _.isArray(userData.groups)) {
        _.each(userData.groups, function(g) {
          if (g === 'administrators' || g === 'tag_editor') {
            canManage = true;
          }
        });
      }
    }
    $rootScope.canManageTags = canManage;
    checkFirstTimeFileEncrypt(userData);
    refreshPendingWorkflowCount(userData);
    if (userData && !userData.anonymous && userData.username !== 'guest') {
      startWorkflowPolling();
    }
  };

  $rootScope.$watch('userInfo', function(newVal) {
    updateTagManagePermission(newVal);
  });

  User.userInfo().then(function(data) {
    $rootScope.userInfo = data;
    updateTagManagePermission(data);
    if (data.anonymous) {
      if($state.current.name !== 'login') {
        $state.go('login', {
          redirectState: $state.current.name,
          redirectParams: JSON.stringify($stateParams),
        }, {
          location: 'replace'
        });
      }
    }
  });

  /**
   * Revert an active admin impersonation session back to the original administrator.
   */
  $rootScope.revertImpersonation = function() {
    if ($rootScope.isRevertingImpersonation) {
      return;
    }
    $rootScope.isRevertingImpersonation = true;
    Restangular.one('user/impersonate/revert').post('').then(function() {
      $window.location.href = '#/settings/user';
      $window.location.reload();
    }, function() {
      $rootScope.isRevertingImpersonation = false;
      var title = $translate.instant('impersonation.revert_error_title');
      var msg = $translate.instant('impersonation.revert_error_message');
      var btns = [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }];
      $dialog.messageBox(title, msg, btns);
    });
  };

  /**
   * User logout.
   */
  $scope.logout = function($event) {
    User.logout().then(function() {
      User.userInfo(true).then(function(data) {
        $rootScope.userInfo = data;
      });
      $state.go('main');
    });
    $event.preventDefault();
  };
});