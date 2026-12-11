'use strict';

/**
 * Workflow Center controller (#/workflow).
 */
angular.module('docs').controller('Workflow', function ($scope, $rootScope, $state, Restangular, $translate) {
  $scope.scope = 'pending';
  $scope.dateFrom = '';
  $scope.dateTo = '';
  $scope.keyword = '';
  $scope.items = [];
  $scope.total = 0;
  $scope.offset = 0;
  $scope.limit = 50;
  $scope.loading = false;
  $scope.errorMsg = '';

  $scope.isAdmin = function () {
    return $rootScope.userInfo && $rootScope.userInfo.base_functions
      && $rootScope.userInfo.base_functions.indexOf('ADMIN') !== -1;
  };

  $scope.selectScope = function (newScope) {
    if ($scope.scope === newScope && $scope.items.length > 0) {
      return;
    }
    $scope.scope = newScope;
    $scope.offset = 0;
    $scope.loadList();
  };

  $scope.clearFilters = function () {
    $scope.dateFrom = '';
    $scope.dateTo = '';
    $scope.keyword = '';
    $scope.offset = 0;
    $scope.loadList();
  };

  $scope.search = function () {
    $scope.offset = 0;
    $scope.loadList();
  };

  $scope.loadList = function () {
    $scope.errorMsg = '';
    if ($scope.dateFrom && $scope.dateTo && $scope.dateFrom > $scope.dateTo) {
      $scope.errorMsg = $translate.instant('workflow_center.invalid_date_range');
      return;
    }
    $scope.loading = true;
    var params = {
      scope: $scope.scope,
      offset: $scope.offset,
      limit: $scope.limit,
      tz_offset: new Date().getTimezoneOffset()
    };
    if ($scope.dateFrom) {
      params.dateFrom = $scope.dateFrom;
    }
    if ($scope.dateTo) {
      params.dateTo = $scope.dateTo;
    }
    if ($scope.keyword && $scope.keyword.trim()) {
      params.q = $scope.keyword.trim();
    }
    Restangular.one('route/list').get(params).then(function (data) {
      $scope.items = data.items || [];
      $scope.total = data.total || 0;
      $scope.loading = false;
      if ($scope.scope === 'pending') {
        $rootScope.$broadcast('workflow:updated');
      }
    }, function (err) {
      $scope.loading = false;
      $scope.errorMsg = (err && err.data && err.data.message) || $translate.instant('workflow_center.load_error');
    });
  };

  $scope.prevPage = function () {
    if ($scope.offset <= 0) return;
    $scope.offset = Math.max(0, $scope.offset - $scope.limit);
    $scope.loadList();
  };

  $scope.nextPage = function () {
    if ($scope.offset + $scope.limit >= $scope.total) return;
    $scope.offset += $scope.limit;
    $scope.loadList();
  };

  $scope.openDocument = function (item) {
    if (!item || !item.document_id) return;
    $state.go('document.view.content', { id: item.document_id });
  };

  $scope.exportPdf = function (item, $event) {
    if ($event) {
      $event.stopPropagation();
    }
    if (!item || !item.document_id) return;
    var lang = $translate.use() || 'en';
    var tz = new Date().getTimezoneOffset();
    window.open('../api/route/export?documentId=' + encodeURIComponent(item.document_id)
      + '&lang=' + encodeURIComponent(lang)
      + '&tz_offset=' + encodeURIComponent(tz), '_blank');
  };

  $scope.statusBadgeClass = function (status) {
    if (status === 'COMPLETED' || status === 'APPROVED' || status === 'VALIDATED') return 'label-success';
    if (status === 'REJECTED') return 'label-danger';
    if (status === 'CANCELLED') return 'label-default';
    return 'label-warning';
  };

  $scope.loadList();
});
