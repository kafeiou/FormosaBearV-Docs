'use strict';

/**
 * Document view workflow controller.
 */
angular.module('docs').controller('DocumentViewWorkflow', function ($scope, $rootScope, $stateParams, Restangular, $translate, $uibModal, WorkflowFormService) {
  $scope.workflowDescription = '';
  $scope.selectedModelFields = [];
  $scope.initFormData = {};
  $scope.startError = '';
  $scope.expandedRoutes = {};
  $scope.pickingModel = true;
  $scope.editingStepId = null;
  $scope.reassignForm = { targetKey: '', reason: '' };
  $scope.reassignError = '';
  $scope.reassignSubmitting = false;
  $scope.reassignTargets = { users: [], groups: [] };

  $scope.isAdmin = function () {
    return $rootScope.userInfo && (
      ($rootScope.userInfo.base_functions && $rootScope.userInfo.base_functions.indexOf('ADMIN') !== -1)
      || $rootScope.userInfo.can_manage_workflows === true
    );
  };

  $scope.shareCopiedMap = {};
  $scope.buildShareUrl = function (token) {
    if (!token) return '';
    var lang = $translate.use() || 'en';
    var tz = new Date().getTimezoneOffset();
    var base = window.location.origin + window.location.pathname.replace(/\/[^\/]*$/, '');
    return base + '/api/route/export?shareToken=' + encodeURIComponent(token)
      + '&lang=' + encodeURIComponent(lang) + '&tz_offset=' + encodeURIComponent(tz);
  };
  $scope.toggleRouteShare = function (route) {
    if (!route || route._shareToggling) return;
    var nextEnabled = !route.share_token;
    route._shareToggling = true;
    $scope.shareCopiedMap[route.id] = false;
    Restangular.one('route', route.id).post('share', { enabled: nextEnabled }).then(function (resp) {
      route._shareToggling = false;
      route.share_token = (resp && resp.share_token) || '';
    }, function () {
      route._shareToggling = false;
    });
  };
  $scope.copyRouteShareUrl = function (route) {
    var url = $scope.buildShareUrl(route.share_token);
    if (!url) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url);
    }
    $scope.shareCopiedMap[route.id] = true;
  };

  $scope.getCurrentStep = function (route) {
    if (!route || route.status !== 'PENDING' || !route.steps) {
      return null;
    }
    for (var i = 0; i < route.steps.length; i++) {
      if (!route.steps[i].end_date) {
        return route.steps[i];
      }
    }
    return null;
  };

  $scope.isCurrentStep = function (route, step) {
    var cur = $scope.getCurrentStep(route);
    if (!cur || !step || step.end_date) {
      return false;
    }
    if (cur.id === step.id) {
      return true;
    }
    return !!(cur.parallel_group && cur.parallel_group === step.parallel_group);
  };

  if ($scope.isAdmin()) {
    Restangular.one('acl/target/search').get({ search: '' }).then(function (tData) {
      $scope.reassignTargets = {
        users: (tData && tData.users) || [],
        groups: (tData && tData.groups) || []
      };
    });
  }

  $scope.startReassign = function (step) {
    $scope.editingStepId = step.id;
    $scope.reassignForm = {
      targetKey: (step.target && step.target.type !== 'UNASSIGNED') ? (step.target.type + ':' + step.target.name) : '',
      reason: ''
    };
    $scope.reassignError = '';
  };

  $scope.cancelReassign = function () {
    $scope.editingStepId = null;
    $scope.reassignError = '';
  };

  $scope.submitReassign = function (step) {
    if (!$scope.reassignForm.targetKey || !$scope.reassignForm.reason || !$scope.reassignForm.reason.trim()) return;
    var idx = $scope.reassignForm.targetKey.indexOf(':');
    var tType = $scope.reassignForm.targetKey.substring(0, idx);
    var tName = $scope.reassignForm.targetKey.substring(idx + 1);
    $scope.reassignSubmitting = true;
    $scope.reassignError = '';
    Restangular.one('route/step', step.id).post('reassign', {
      targetType: tType,
      targetName: tName,
      reason: $scope.reassignForm.reason.trim()
    }).then(function (resp) {
      $scope.reassignSubmitting = false;
      $scope.editingStepId = null;
      if (resp && resp.step) {
        step.target = resp.step.target;
        step.reassign_logs = resp.step.reassign_logs || [];
        if (resp.is_current_step && $scope.document && $scope.document.route_step) {
          $scope.document.route_step.target = resp.step.target;
          // Refresh document so transitionable flag reflects the new target accurately
          Restangular.one('document', $stateParams.id).get().then(function (docData) {
            if (docData && docData.route_step) {
              $scope.document.route_step = docData.route_step;
            }
          });
        }
      }
      $rootScope.$broadcast('workflow:updated');
    }, function (err) {
      $scope.reassignSubmitting = false;
      $scope.reassignError = WorkflowFormService.translateError(err, 'workflow_reassign.error');
    });
  };

  $scope.userDepartments = ($rootScope.userInfo && $rootScope.userInfo.departments) ? $rootScope.userInfo.departments : [];
  $scope.selectedModelUsesDeptManager = false;
  $scope.selectedModelRequireFiles = false;
  $scope.selectedDepartmentGroupId = '';

  $scope.canCancelActiveRoute = function () {
    var active = _.find($scope.routes || [], function (r) { return r.status === 'PENDING'; });
    return !!(active && active.can_cancel);
  };

  $scope.$watch('routemodel', function (newId) {
    var found = _.findWhere($scope.routemodels || [], { id: newId });
    $scope.selectedModelFields = (found && found.form_fields) ? angular.copy(found.form_fields) : [];
    $scope.selectedModelHeader = (found && found.header) || '';
    $scope.selectedModelFooter = (found && found.footer) || '';
    $scope.selectedModelUsesDeptManager = !!(found && found.uses_department_manager);
    $scope.selectedModelRequireFiles = !!(found && found.require_files);
    $scope.selectedDepartmentGroupId = '';
    $scope.initFormData = {};
    $scope.startError = '';
  });

  $scope.isDescriptionEmpty = function (html) {
    if (!html) return true;
    var plain = String(html).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
    return plain.length === 0;
  };

  $scope.toggleRouteExpand = function (routeId) {
    $scope.expandedRoutes[routeId] = !$scope.expandedRoutes[routeId];
  };

  $scope.isRouteExpanded = function (routeId) {
    return !!$scope.expandedRoutes[routeId];
  };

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

  var unbindWorkflowUpdated = $rootScope.$on('workflow:updated', function () {
    $scope.loadRoutes();
  });
  $scope.$on('$destroy', unbindWorkflowUpdated);

  /**
   * Start the selected workflow
   */
  $scope.startWorkflow = function () {
    $scope.startError = '';
    if ($scope.selectedModelFields.length === 0 && $scope.isDescriptionEmpty($scope.workflowDescription)) {
      return;
    }
    var formErr = WorkflowFormService.validateClient($scope.selectedModelFields, $scope.initFormData);
    if (formErr) {
      $scope.startError = formErr;
      return;
    }
    var payload = {
      routeModelId: $scope.routemodel,
      documentId: $stateParams.id
    };
    if ($scope.workflowDescription && !$scope.isDescriptionEmpty($scope.workflowDescription)) {
      payload.description = $scope.workflowDescription;
    }
    if ($scope.selectedModelFields.length > 0) {
      payload.formData = WorkflowFormService.serializeData($scope.selectedModelFields, $scope.initFormData);
    }
    if ($scope.selectedModelUsesDeptManager && $scope.userDepartments.length >= 2 && $scope.selectedDepartmentGroupId) {
      payload.departmentGroupId = $scope.selectedDepartmentGroupId;
    }
    Restangular.one('route').post('start', payload).then(function (data) {
      $scope.workflowDescription = '';
      $scope.initFormData = {};
      $scope.routemodel = '';
      $scope.pickingModel = true;
      $scope.document.route_step = data.route_step;
      $scope.loadRoutes();
      $rootScope.$broadcast('workflow:updated');
    }, function (err) {
      $scope.startError = WorkflowFormService.translateError(err, 'workflow_center.quick_start_error', $scope.selectedModelFields);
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
        + '    <label>{{ "document.view.workflow.cancel_reason_label" | translate }} <span class="text-danger">*</span></label>'
        + '    <textarea class="form-control" rows="3" maxlength="500" ng-model="model.comment" required '
        + '      ng-attr-placeholder="{{ \'document.view.workflow.cancel_reason_placeholder\' | translate }}"></textarea>'
        + '  </div>'
        + '</div>'
        + '<div class="modal-footer">'
        + '  <button type="button" class="btn btn-default" ng-click="dismiss()">{{ "cancel" | translate }}</button>'
        + '  <button type="button" class="btn btn-danger" ng-click="confirm()" ng-disabled="!model.comment || !model.comment.trim()">{{ "ok" | translate }}</button>'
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
   * Export this document's workflow approval history as PDF.
   * When routeId is provided, exports only that single round; otherwise exports all rounds on this document.
   */
  $scope.exportWorkflowPdf = function (routeId, $event) {
    if ($event) {
      $event.stopPropagation();
    }
    var lang = $translate.use() || 'en';
    var tz = new Date().getTimezoneOffset();
    var url = '../api/route/export?documentId=' + encodeURIComponent($stateParams.id)
      + '&lang=' + encodeURIComponent(lang)
      + '&tz_offset=' + encodeURIComponent(tz);
    if (routeId) {
      url += '&routeId=' + encodeURIComponent(routeId);
    }
    window.open(url, '_blank');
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