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

  var SUPPORTED_SETUP_LOCALES = [
    { code: 'zh_TW', label: '繁體中文 (Traditional Chinese)' },
    { code: 'zh_CN', label: '简体中文 (Simplified Chinese)' },
    { code: 'en', label: 'English' },
    { code: 'ja', label: '日本語 (Japanese)' },
    { code: 'vi', label: 'Tiếng Việt (Vietnamese)' },
    { code: 'de', label: 'Deutsch (German)' },
    { code: 'fr', label: 'Français (French)' },
    { code: 'es', label: 'Español (Spanish)' },
    { code: 'it', label: 'Italiano (Italian)' },
    { code: 'pt', label: 'Português (Portuguese)' },
    { code: 'pt_BR', label: 'Português do Brasil (Brazilian Portuguese)' },
    { code: 'pl', label: 'Polski (Polish)' },
    { code: 'ru', label: 'Русский (Russian)' },
    { code: 'el', label: 'Ελληνικά (Greek)' },
    { code: 'sq_AL', label: 'Shqip (Albanian)' },
    { code: 'sr', label: 'Srpski (Serbian)' }
  ];

  var detectInitialLocale = function() {
    var cur = ($translate.use() || navigator.language || 'en').replace('-', '_');
    var exact = _.findWhere(SUPPORTED_SETUP_LOCALES, { code: cur });
    if (exact) return exact.code;
    var low = cur.toLowerCase();
    for (var i = 0; i < SUPPORTED_SETUP_LOCALES.length; i++) {
      if (SUPPORTED_SETUP_LOCALES[i].code.toLowerCase() === low) {
        return SUPPORTED_SETUP_LOCALES[i].code;
      }
    }
    if (low.indexOf('zh') === 0) {
      return (low.indexOf('cn') !== -1 || low.indexOf('hans') !== -1) ? 'zh_CN' : 'zh_TW';
    }
    var prefix = low.split('_')[0];
    var byPrefix = _.findWhere(SUPPORTED_SETUP_LOCALES, { code: prefix });
    return byPrefix ? byPrefix.code : 'en';
  };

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
        var wizardModal = $uibModal.open({
          backdrop: 'static',
          keyboard: false,
          size: 'md',
          template:
            '<div class="modal-header">'
            + '  <h4 class="modal-title"><span class="fas fa-cogs text-primary"></span> {{ \'settings.config.initial_setup_title\' | translate }}</h4>'
            + '</div>'
            + '<div class="modal-body">'
            + '  <p class="text-muted" style="margin-bottom: 14px;">{{ \'settings.config.initial_setup_desc\' | translate }}</p>'
            + '  <div class="alert alert-danger" ng-if="w.error">{{ w.error }}</div>'
            + '  <div class="panel panel-default" style="margin-bottom: 14px;">'
            + '    <div class="panel-heading"><strong>1. {{ \'settings.config.initial_setup_lang_title\' | translate }}</strong></div>'
            + '    <div class="panel-body">'
            + '      <p class="small text-muted" style="margin-bottom: 8px;">{{ \'settings.config.initial_setup_lang_hint\' | translate }}</p>'
            + '      <select class="form-control" ng-model="w.locale" ng-change="onLocaleChange()" ng-disabled="w.submitting">'
            + '        <option ng-repeat="loc in locales" value="{{ loc.code }}">{{ loc.label }}</option>'
            + '      </select>'
            + '    </div>'
            + '  </div>'
            + '  <div class="panel panel-default" style="margin-bottom: 0;">'
            + '    <div class="panel-heading"><strong>2. {{ \'settings.config.first_time_encrypt_title\' | translate }}</strong></div>'
            + '    <div class="panel-body">'
            + '      <p class="small text-muted" style="margin-bottom: 10px;" ng-bind-html="\'settings.config.first_time_encrypt_message\' | translate"></p>'
            + '      <div class="radio" style="margin-top: 0;">'
            + '        <label style="font-weight: 600;">'
            + '          <input type="radio" name="initFileEncrypt" ng-model="w.fileEncrypt" ng-value="false" ng-disabled="w.submitting" /> '
            + '          {{ \'settings.config.lock_unencrypted_btn\' | translate }}'
            + '        </label>'
            + '      </div>'
            + '      <div class="radio" style="margin-bottom: 0;">'
            + '        <label style="font-weight: 600;">'
            + '          <input type="radio" name="initFileEncrypt" ng-model="w.fileEncrypt" ng-value="true" ng-disabled="w.submitting" /> '
            + '          {{ \'settings.config.lock_encrypted_btn\' | translate }}'
            + '        </label>'
            + '      </div>'
            + '    </div>'
            + '  </div>'
            + '  <div ng-if="w.submitting" class="text-center text-primary" style="margin-top: 12px;">'
            + '    <span class="fas fa-circle-notch fa-spin"></span> {{ \'settings.config.file_encrypt_processing\' | translate }}'
            + '  </div>'
            + '</div>'
            + '<div class="modal-footer">'
            + '  <button type="button" class="btn btn-link pull-left text-muted" ng-click="logoutFromWizard()" ng-disabled="w.submitting">'
            + '    <span class="fas fa-power-off"></span> {{ \'index.logout\' | translate }}'
            + '  </button>'
            + '  <button type="button" class="btn btn-primary" ng-click="submitSetup()" ng-disabled="w.submitting || !w.locale || (w.fileEncrypt !== true && w.fileEncrypt !== false)">'
            + '    <span class="fas fa-check"></span> {{ \'settings.config.initial_setup_submit\' | translate }}'
            + '  </button>'
            + '</div>',
          controller: ['$scope', '$uibModalInstance', function($mScope, $uibModalInstance) {
            $mScope.locales = SUPPORTED_SETUP_LOCALES;
            $mScope.w = {
              locale: detectInitialLocale(),
              fileEncrypt: null,
              submitting: false,
              error: ''
            };

            $mScope.onLocaleChange = function() {
              if ($mScope.w.locale) {
                $translate.use($mScope.w.locale);
              }
            };

            $mScope.logoutFromWizard = function() {
              $uibModalInstance.dismiss('logout');
              User.logout().then(function() {
                $rootScope.userInfo = { anonymous: true };
                $rootScope._encryptPromptActive = false;
                encryptPromptShown = false;
                $state.go('login');
              });
            };

            $mScope.submitSetup = function() {
              if ($mScope.w.submitting || !$mScope.w.locale || ($mScope.w.fileEncrypt !== true && $mScope.w.fileEncrypt !== false)) {
                return;
              }
              $mScope.w.submitting = true;
              $mScope.w.error = '';
              Restangular.one('app').post('initial_setup', {
                locale: $mScope.w.locale,
                file_encrypt: $mScope.w.fileEncrypt
              }).then(function(res) {
                if ($rootScope.app) {
                  $rootScope.app.file_encrypt = $mScope.w.fileEncrypt;
                  $rootScope.app.file_encrypt_locked = true;
                  $rootScope.app.initial_setup_required = false;
                  if (res && res.default_language) {
                    $rootScope.app.default_language = res.default_language;
                  }
                }
                $translate.use($mScope.w.locale);
                $rootScope._encryptPromptActive = false;
                $rootScope._encryptPromptDone = true;
                $mScope.w.submitting = false;
                $uibModalInstance.close(res);
                $rootScope.$broadcast('encryptPrompt:closed');
                $state.reload();
              }, function(err) {
                $mScope.w.submitting = false;
                $mScope.w.error = (err && err.data && err.data.message) || 'Setup failed';
              });
            };
          }]
        });
        wizardModal.result.catch(function() {
          $rootScope._encryptPromptActive = false;
          encryptPromptShown = false;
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