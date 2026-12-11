'use strict';

/**
 * Workflow Center controller (#/workflow).
 */
angular.module('docs').controller('Workflow', function ($scope, $rootScope, $state, Restangular, $translate, $uibModal) {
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

  $scope.onRowClick = function (item) {
    if (!item) return;
    if ($scope.scope === 'pending') {
      $scope.openDocument(item);
    } else {
      $scope.openDetailModal(item);
    }
  };

  $scope.openDocument = function (item) {
    if (!item || !item.document_id) return;
    $state.go('document.view.content', { id: item.document_id });
  };

  $scope.openDetailModal = function (item, $event) {
    if ($event) {
      $event.stopPropagation();
    }
    if (!item || !item.route_id) return;
    var parentScope = $scope;
    $uibModal.open({
      size: 'lg',
      template:
        '<div class="modal-header">'
        + '  <button type="button" class="close" ng-click="close()">&times;</button>'
        + '  <h4 class="modal-title">'
        + '    <span class="fas fa-random"></span> '
        + '    {{ detail ? detail.document_title : item.document_title }}'
        + '    <small style="margin-left: 8px;" ng-if="detail">{{ detail.route_name }} '
        + '      <span class="label label-info">v{{ detail.route_version }}</span> '
        + '      <span class="label" ng-class="statusBadgeClass(detail.status)">{{ ("workflow_center.status_" + detail.status.toLowerCase()) | translate }}</span>'
        + '    </small>'
        + '  </h4>'
        + '</div>'
        + '<div class="modal-body">'
        + '  <div class="text-center" ng-show="loading" style="padding: 24px 0;"><span class="fas fa-circle-notch fa-spin fa-2x text-muted"></span></div>'
        + '  <div class="alert alert-danger" ng-show="error">{{ error }}</div>'
        + '  <div ng-if="detail && !loading">'
        + '    <p class="text-muted small" style="margin-bottom: 12px;">'
        + '      <strong>{{ "workflow_center.col_initiator" | translate }}:</strong> {{ detail.creator_name || detail.creator_username || "-" }} &nbsp;|&nbsp; '
        + '      <strong>{{ "workflow_center.col_date" | translate }}:</strong> {{ detail.create_date | date: dateTimeFormat }}'
        + '    </p>'
        + '    <div class="table-responsive">'
        + '      <table class="table table-bordered table-condensed">'
        + '        <thead><tr>'
        + '          <th style="width: 36px;">#</th>'
        + '          <th>{{ "workflow_center.col_step" | translate }}</th>'
        + '          <th>{{ "workflow_center.detail_target" | translate }}</th>'
        + '          <th>{{ "workflow_center.detail_reviewer" | translate }}</th>'
        + '          <th>{{ "workflow_center.col_status" | translate }}</th>'
        + '          <th>{{ "workflow_center.col_date" | translate }}</th>'
        + '          <th>{{ "workflow_center.col_comment" | translate }}</th>'
        + '        </tr></thead>'
        + '        <tbody>'
        + '          <tr ng-repeat="s in detail.steps" ng-class="{\'success\': s.transition == \'APPROVED\' || s.transition == \'VALIDATED\', \'danger\': s.transition == \'REJECTED\', \'active text-muted\': s.transition == \'CANCELLED\'}">'
        + '            <td>{{ $index + 1 }}</td>'
        + '            <td><strong>{{ s.name }}</strong> <span class="text-muted small">({{ ("workflow_type." + s.type) | translate }})</span></td>'
        + '            <td>{{ s.target.name }}</td>'
        + '            <td>{{ s.validator_username || "-" }}</td>'
        + '            <td><span class="label" ng-class="statusBadgeClass(s.transition || \'PENDING\')">{{ ("workflow_center.status_" + (s.transition || "PENDING").toLowerCase()) | translate }}</span></td>'
        + '            <td>{{ s.end_date ? (s.end_date | date: dateTimeFormat) : "-" }}</td>'
        + '            <td style="white-space: pre-wrap;">{{ s.comment || "-" }}</td>'
        + '          </tr>'
        + '        </tbody>'
        + '      </table>'
        + '    </div>'
        + '  </div>'
        + '</div>'
        + '<div class="modal-footer">'
        + '  <button type="button" class="btn btn-default pull-left" ng-if="detail" ng-click="exportRoundPdf()">'
        + '    <span class="fas fa-file-pdf text-danger"></span> {{ "workflow_center.btn_export_pdf" | translate }}'
        + '  </button>'
        + '  <button type="button" class="btn btn-primary" ng-if="detail && detail.document_readable" ng-click="goToDoc()">'
        + '    <span class="fas fa-external-link-alt"></span> {{ "workflow_center.btn_open_doc" | translate }}'
        + '  </button>'
        + '  <button type="button" class="btn btn-default" ng-click="close()">{{ "close" | translate }}</button>'
        + '</div>',
      controller: ['$scope', '$uibModalInstance', function ($mScope, $uibModalInstance) {
        $mScope.item = item;
        $mScope.loading = true;
        $mScope.error = '';
        $mScope.dateTimeFormat = $rootScope.dateTimeFormat;
        $mScope.statusBadgeClass = parentScope.statusBadgeClass;
        $mScope.close = function () { $uibModalInstance.dismiss('close'); };
        $mScope.goToDoc = function () {
          $uibModalInstance.close();
          parentScope.openDocument(item);
        };
        $mScope.exportRoundPdf = function () {
          parentScope.exportPdf(item, null, true);
        };
        Restangular.one('route', item.route_id).one('detail').get().then(function (data) {
          $mScope.detail = data;
          $mScope.loading = false;
        }, function (err) {
          $mScope.loading = false;
          $mScope.error = (err && err.data && err.data.message) || $translate.instant('workflow_center.load_error');
        });
      }]
    });
  };

  $scope.exportPdf = function (item, $event, singleRound) {
    if ($event) {
      $event.stopPropagation();
    }
    if (!item || !item.document_id) return;
    var lang = $translate.use() || 'en';
    var tz = new Date().getTimezoneOffset();
    var url = '../api/route/export?documentId=' + encodeURIComponent(item.document_id)
      + '&lang=' + encodeURIComponent(lang)
      + '&tz_offset=' + encodeURIComponent(tz);
    if (singleRound || $scope.scope === 'reviewed') {
      url += '&routeId=' + encodeURIComponent(item.route_id);
    }
    window.open(url, '_blank');
  };

  $scope.statusBadgeClass = function (status) {
    if (status === 'COMPLETED' || status === 'APPROVED' || status === 'VALIDATED') return 'label-success';
    if (status === 'REJECTED') return 'label-danger';
    if (status === 'CANCELLED') return 'label-default';
    return 'label-warning';
  };

  $scope.loadList();
});
