'use strict';

/**
 * Settings official built-in plugins management controller.
 */
angular.module('docs').controller('SettingsPlugins', function($scope, $rootScope, Restangular, $dialog, $translate) {
  $scope.plugins = [];
  $scope.loading = true;
  $scope.busyId = null;
  $scope.actionSuccess = null;
  $scope.actionError = null;

  $scope.loadPlugins = function() {
    $scope.loading = true;
    Restangular.one('plugin/list').get().then(function(data) {
      $scope.loading = false;
      $scope.plugins = data.plugins || [];
    }, function() {
      $scope.loading = false;
    });
  };
  $scope.loadPlugins();

  var runAction = function(plugin, action, successKey, successParams) {
    $scope.busyId = plugin.id;
    $scope.actionSuccess = null;
    $scope.actionError = null;
    Restangular.one('plugin', plugin.id).post(action, {}).then(function() {
      $scope.busyId = null;
      if (successKey) {
        $scope.actionSuccess = $translate.instant(successKey, successParams || {});
      }
      $scope.loadPlugins();
      $rootScope.$broadcast('pluginsUpdated');
    }, function(err) {
      $scope.busyId = null;
      $scope.actionError = (err && err.data && err.data.message) || $translate.instant('settings.plugins.action_failed');
    });
  };

  $scope.toggleEnable = function(plugin, enabled) {
    if (enabled) {
      runAction(plugin, 'enable', 'settings.plugins.enable_success', { name: plugin.name, version: plugin.bundled_version || plugin.version });
      return;
    }

    var title = $translate.instant('settings.plugins.disable_title');
    var msgKey = plugin.purge_on_disable ? 'settings.plugins.disable_purge_message' : 'settings.plugins.disable_message';
    var msg = $translate.instant(msgKey, { name: plugin.name });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('settings.plugins.disable'), cssClass: plugin.purge_on_disable ? 'btn-danger' : 'btn-warning' }
    ];
    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        runAction(plugin, 'disable', 'settings.plugins.disable_success', { name: plugin.name });
      }
    });
  };

  $scope.upgradePlugin = function(plugin) {
    var title = $translate.instant('settings.plugins.upgrade_title');
    var msg = $translate.instant('settings.plugins.upgrade_message', {
      name: plugin.name,
      from: plugin.version,
      to: plugin.bundled_version
    });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('settings.plugins.upgrade', { version: plugin.bundled_version }), cssClass: 'btn-info' }
    ];
    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        runAction(plugin, 'upgrade', 'settings.plugins.upgrade_success', {
          name: plugin.name,
          version: plugin.bundled_version
        });
      }
    });
  };
});
