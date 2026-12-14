'use strict';

/**
 * Document view activity controller (server-side paginated audit log).
 */
angular.module('docs').controller('DocumentViewActivity', function ($scope, $stateParams, Restangular) {
  $scope.logs = [];
  $scope.logsPage = 1;
  $scope.logsPageSize = 20;
  $scope.logsTotal = 0;
  $scope.logsType = '';
  $scope.logsLoading = false;

  $scope.loadAuditLogs = function (page, type) {
    $scope.logsPage = page || 1;
    $scope.logsType = angular.isDefined(type) ? type : $scope.logsType;
    $scope.logsLoading = true;
    var params = {
      document: $stateParams.id,
      limit: $scope.logsPageSize,
      offset: ($scope.logsPage - 1) * $scope.logsPageSize
    };
    if ($scope.logsType) {
      params.type = $scope.logsType;
    }
    Restangular.one('auditlog').get(params).then(function(data) {
      $scope.logs = data.logs || [];
      $scope.logsTotal = angular.isNumber(data.total) ? data.total : $scope.logs.length;
      $scope.logsLoading = false;
    }, function() {
      $scope.logsLoading = false;
    });
  };

  $scope.loadAuditLogs(1, '');
});