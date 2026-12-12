'use strict';

/**
 * Login controller.
 */
angular.module('docs').controller('Login', function(Restangular, $scope, $rootScope, $state, $stateParams, $dialog, User, $translate, $uibModal) {
  $scope.codeRequired = false;

  // Get the app configuration
  Restangular.one('app').get().then(function(data) {
    $rootScope.app = data;
  });

  // Login as guest
  $scope.loginAsGuest = function() {
    $scope.user = {
      username: 'guest',
      password: ''
    };
    $scope.login();
  };
  
  // Login
  $scope.login = function() {
    User.login($scope.user).then(function() {
      User.userInfo(true).then(function(data) {
        $rootScope.userInfo = data;

        // First-time login: go straight to Document Search so the onboarding tour completes immediately
        if (data && data.onboarding) {
          $state.go('document.default');
          return;
        }

        if ($stateParams.redirectState !== undefined && $stateParams.redirectParams !== undefined) {
          $state.go($stateParams.redirectState, JSON.parse($stateParams.redirectParams))
            .catch(function() {
              $state.go('tagadmin.default');
            });
        } else {
          $state.go('tagadmin.default');
        }
      });
    }, function(data) {
      if (data && data.data && data.data.type === 'ValidationCodeRequired') {
        // A TOTP validation code is required to login
        $scope.codeRequired = true;
      } else if (data && data.data && data.data.type === 'ReindexingInProgress') {
        if ($rootScope.app && data.data.reindexing) {
          $rootScope.app.reindexing = data.data.reindexing;
        }
        var maintTitle = $translate.instant('maintenance.reindex_title');
        var maintMsg = $translate.instant('maintenance.reindex_login_blocked');
        var maintBtns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
        $dialog.messageBox(maintTitle, maintMsg, maintBtns);
      } else {
        // Login truly failed
        var title = $translate.instant('login.login_failed_title');
        var msg = $translate.instant('login.login_failed_message');
        var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
        $dialog.messageBox(title, msg, btns);
      }
    });
  };

  // Password lost
  $scope.openPasswordLost = function () {
    $uibModal.open({
      templateUrl: 'partial/docs/passwordlost.html',
      controller: 'ModalPasswordLost'
    }).result.then(function (username) {
      if (username === null) {
        return;
      }

      // Send a password lost email
      Restangular.one('user').post('password_lost', {
        username: username
      }).then(function () {
        var title = $translate.instant('login.password_lost_sent_title');
        var msg = $translate.instant('login.password_lost_sent_message', { username: username });
        var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
        $dialog.messageBox(title, msg, btns);
      }, function (err) {
        var title = $translate.instant('login.password_lost_error_title');
        var msg = $translate.instant('login.password_lost_error_message');
        if (err && err.data && err.data.type === 'LdapUserPasswordResetForbidden') {
          msg = $translate.instant('login.password_lost_ldap_forbidden');
        }
        var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
        $dialog.messageBox(title, msg, btns);
      });
    });
  };
});