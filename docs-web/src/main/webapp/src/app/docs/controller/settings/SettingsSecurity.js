'use strict';

/**
 * Settings security controller.
 */
angular.module('docs').controller('SettingsSecurity', function($scope, $rootScope, User, $dialog, $uibModal, Restangular, $translate, $timeout) {
  User.userInfo().then(function(data) {
    $scope.user = data;
  });

  // --- Standalone API Keys ---
  $scope.apiKeys = [];
  $scope.apiKeysMax = 20;
  $scope.apiKeysLoading = false;
  $scope.newApiKey = { name: '', expires_in_days: '' };
  $scope.createdApiKeyPlaintext = null;
  $scope.createdApiKeyCopied = false;
  $scope.apiKeyError = null;

  $scope.loadApiKeys = function() {
    if ($rootScope.userInfo && $rootScope.userInfo.impersonating) {
      return;
    }
    $scope.apiKeysLoading = true;
    Restangular.one('apikey').get().then(function(data) {
      $scope.apiKeys = data.keys || [];
      $scope.apiKeysMax = data.max_keys || 20;
      $scope.apiKeysLoading = false;
    }, function() {
      $scope.apiKeysLoading = false;
    });
  };

  $scope.createApiKey = function() {
    if (!$scope.newApiKey.name || !$scope.newApiKey.name.trim()) {
      return;
    }
    $scope.apiKeyError = null;
    $scope.createdApiKeyPlaintext = null;
    var payload = { name: $scope.newApiKey.name.trim() };
    if ($scope.newApiKey.expires_in_days) {
      payload.expires_in_days = $scope.newApiKey.expires_in_days;
    }
    Restangular.one('apikey').post('', payload).then(function(data) {
      $scope.createdApiKeyPlaintext = data.key;
      $scope.createdApiKeyCopied = false;
      $scope.newApiKey.name = '';
      $scope.newApiKey.expires_in_days = '';
      $scope.loadApiKeys();
    }, function(err) {
      $scope.apiKeyError = (err && err.data && err.data.message) || $translate.instant('error');
    });
  };

  $scope.copyCreatedApiKey = function() {
    if (!$scope.createdApiKeyPlaintext) return;
    var text = $scope.createdApiKeyPlaintext;
    var onDone = function() {
      $scope.createdApiKeyCopied = true;
      $timeout(function() { $scope.createdApiKeyCopied = false; }, 2000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function() { $scope.$applyAsync(onDone); });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); onDone(); } finally { document.body.removeChild(ta); }
    }
  };

  $scope.revokeApiKey = function(key) {
    var title = $translate.instant('settings.security.apikey_revoke_title');
    var msg = $translate.instant('settings.security.apikey_revoke_confirm', { name: key.name });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('settings.security.apikey_revoke_btn'), cssClass: 'btn-danger' }
    ];
    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        Restangular.one('apikey', key.id).remove().then(function() {
          $scope.loadApiKeys();
        });
      }
    });
  };

  $scope.loadApiKeys();

  /**
   * Enable TOTP.
   */
  $scope.enableTotp = function () {
    var title = $translate.instant('settings.security.enable_totp');
    var msg = $translate.instant('settings.security.enable_totp_message');
    var btns = [
      { result:'cancel', label: $translate.instant('cancel') },
      { result:'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }
    ];

    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        Restangular.one('user/enable_totp').post().then(function(data) {
          $scope.secret = data.secret;
          User.userInfo(true).then(function(data) {
            $scope.user = data;
          })
        });
      }
    });
  };

  /**
   * Disable TOTP.
   */
  $scope.disableTotp = function () {
    $uibModal.open({
      templateUrl: 'partial/docs/settings.security.disabletotp.html',
      controller: 'SettingsSecurityModalDisableTotp'
    }).result.then(function (password) {
      if (password === null) {
        return;
      }

      // Disable TOTP
      Restangular.one('user/disable_totp').post('', {
        password: password
      }).then(function() {
        User.userInfo(true).then(function(data) {
          $scope.user = data;
        })
      });
    });
  };

  /**
   * Test TOTP.
   */
  $scope.testValidationCodeSuccess = null;
  $scope.testTotp = function (code) {
    Restangular.one('user/test_totp').post('', {
      code: code
    }).then(function() {
      $scope.testValidationCodeSuccess = true;
    }, function () {
      $scope.testValidationCodeSuccess = false;
    });
  };
});