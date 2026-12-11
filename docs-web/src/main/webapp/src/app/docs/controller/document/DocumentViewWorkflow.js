'use strict';

/**
 * Document view workflow controller.
 */
angular.module('docs').controller('DocumentViewWorkflow', function ($scope, $rootScope, $stateParams, Restangular, $translate, $uibModal) {
  /**
   * Load routes.
   */
  $scope.loadRoutes = function () {
    Restangular.one('route').get({
      documentId: $stateParams.id
    }).then(function(data) {
      $scope.routes = data.routes;
    });
  };

  /**
   * Start the selected workflow
   */
  $scope.startWorkflow = function () {
    Restangular.one('route').post('start', {
      routeModelId: $scope.routemodel,
      documentId: $stateParams.id
    }).then(function (data) {
      $scope.document.route_step = data.route_step;
      $scope.loadRoutes();
      $rootScope.$broadcast('workflow:updated');
    });
  };

  /**
   * Cancel the current workflow (with optional cancellation reason; frozen in immutable history).
   */
  $scope.cancelWorkflow = function () {
    var modalInstance = $uibModal.open({
      template:
        '<div class="modal-header">'
        + '  <h4 class="modal-title">{{ "document.view.workflow.cancel_workflow_title" | translate }}</h4>'
        + '</div>'
        + '<div class="modal-body">'
        + '  <p>{{ "document.view.workflow.cancel_workflow_message" | translate }}</p>'
        + '  <div class="form-group" style="margin-bottom: 0;">'
        + '    <label>{{ "document.view.workflow.cancel_reason_label" | translate }}</label>'
        + '    <textarea class="form-control" rows="3" maxlength="500" ng-model="model.comment" '
        + '      ng-attr-placeholder="{{ \'document.view.workflow.cancel_reason_placeholder\' | translate }}"></textarea>'
        + '  </div>'
        + '</div>'
        + '<div class="modal-footer">'
        + '  <button type="button" class="btn btn-default" ng-click="dismiss()">{{ "cancel" | translate }}</button>'
        + '  <button type="button" class="btn btn-danger" ng-click="confirm()">{{ "ok" | translate }}</button>'
        + '</div>',
      controller: ['$scope', '$uibModalInstance', function ($mScope, $uibModalInstance) {
        $mScope.model = { comment: '' };
        $mScope.dismiss = function () { $uibModalInstance.dismiss('cancel'); };
        $mScope.confirm = function () { $uibModalInstance.close($mScope.model.comment || ''); };
      }]
    });

    modalInstance.result.then(function (reason) {
      var params = { documentId: $stateParams.id };
      if (reason && reason.trim()) {
        params.comment = reason.trim();
      }
      Restangular.one('route').remove(params).then(function () {
        delete $scope.document.route_step;
        $scope.loadRoutes();
        $rootScope.$broadcast('workflow:updated');
      });
    });
  };

  /**
   * Export this document's complete workflow approval history (all rounds & comments) as PDF.
   */
  $scope.exportWorkflowPdf = function () {
    var lang = $translate.use() || 'en';
    var tz = new Date().getTimezoneOffset();
    window.open('../api/route/export?documentId=' + encodeURIComponent($stateParams.id)
      + '&lang=' + encodeURIComponent(lang)
      + '&tz_offset=' + encodeURIComponent(tz), '_blank');
  };

  $scope.routeStatusClass = function (status) {
    if (status === 'COMPLETED') return 'label-success';
    if (status === 'REJECTED') return 'label-danger';
    if (status === 'CANCELLED') return 'label-default';
    return 'label-warning';
  };

  // Load route models
  Restangular.one('routemodel').get().then(function(data) {
    $scope.routemodels = data.routemodels;
  });

  // Load routes
  $scope.loadRoutes();
});