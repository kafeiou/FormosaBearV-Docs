'use strict';

/**
 * Document view workflow controller.
 */
angular.module('docs').controller('DocumentViewWorkflow', function ($scope, $rootScope, $stateParams, Restangular, $translate, $uibModal, WorkflowFormService, WorkflowMaintainService) {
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
    $scope.selectedModelFields = (found && found.form_fields)
      ? WorkflowFormService.filterInitiatorFields(angular.copy(found.form_fields))
      : [];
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

  $scope.canMaintainRoute = function (route) {
    return WorkflowMaintainService.canMaintain(route);
  };

  $scope.openMaintainModal = function (route, $event) {
    if ($event) {
      $event.stopPropagation();
    }
    WorkflowMaintainService.open(route.id).then(function (newTitle) {
      if (newTitle && $scope.document) {
        $scope.document.title = newTitle;
      }
      $scope.loadRoutes();
      $rootScope.$broadcast('workflow:updated');
    });
  };

  $scope.routeStatusClass = function (status) {
    if (status === 'COMPLETED') return 'label-success';
    if (status === 'REJECTED') return 'label-danger';
    if (status === 'CANCELLED') return 'label-default';
    return 'label-warning';
  };

  // Refresh app flags on tab entry so external server.properties changes reflect immediately
  Restangular.one('app').get().then(function (appData) {
    if ($rootScope.app) {
      $rootScope.app.file_swap = appData.file_swap;
    } else {
      $rootScope.app = appData;
    }
  });

  // Load route models
  Restangular.one('routemodel').get().then(function(data) {
    $scope.routemodels = data.routemodels;
  });

  // Load routes
  $scope.loadRoutes();
})
.factory('WorkflowMaintainService', function ($rootScope, $http, $uibModal, WorkflowFormService) {
  return {
    canMaintain: function (route) {
      return $rootScope.app && $rootScope.app.file_swap === true
        && $rootScope.userInfo
        && $rootScope.userInfo.base_functions
        && $rootScope.userInfo.base_functions.indexOf('ADMIN') !== -1
        && !$rootScope.userInfo.impersonating
        && route && route.status && route.status !== 'PENDING';
    },
    open: function (routeId) {
      var modalInstance = $uibModal.open({
        size: 'lg',
        backdrop: 'static',
        template:
          '<div class="modal-header">'
          + '  <button type="button" class="close" ng-click="dismiss()">&times;</button>'
          + '  <h4 class="modal-title"><span class="fas fa-pencil-alt"></span> {{ \'edit\' | translate }}</h4>'
          + '</div>'
          + '<div class="modal-body" style="max-height: 75vh; overflow-y: auto;">'
          + '  <div class="alert alert-danger" ng-if="error">{{ error }}</div>'
          + '  <div ng-if="loading" class="text-center text-muted" style="padding: 20px;"><span class="fas fa-circle-notch fa-spin"></span></div>'
          + '  <div ng-if="!loading && m">'
          + '    <ul class="nav nav-tabs" style="margin-bottom: 12px;">'
          + '      <li ng-class="{ active: tab === \'form\' }"><a href="" ng-click="tab = \'form\'">{{ \'document.view.content.content\' | translate }}</a></li>'
          + '      <li ng-class="{ active: tab === \'steps\' }"><a href="" ng-click="tab = \'steps\'">{{ \'document.view.workflow.workflow\' | translate }} ({{ m.steps.length }})</a></li>'
          + '      <li ng-class="{ active: tab === \'files\' }"><a href="" ng-click="tab = \'files\'">{{ \'workflow_center.quick_start_files\' | translate }} ({{ m.files.length }})</a></li>'
          + '      <li ng-class="{ active: tab === \'logs\' }"><a href="" ng-click="tab = \'logs\'">{{ \'document.view.activity.activity\' | translate }} ({{ m.audit_logs.length }})</a></li>'
          + '    </ul>'
          + '    <div ng-if="tab === \'form\'">'
          + '      <div class="form-group">'
          + '        <label>{{ \'document.title\' | translate }}</label>'
          + '        <input type="text" class="form-control" ng-model="m.title" maxlength="100" />'
          + '      </div>'
          + '      <div class="row">'
          + '        <div class="col-sm-6 form-group">'
          + '          <label>{{ \'document.creation_date\' | translate }}</label>'
          + '          <input type="datetime-local" class="form-control" ng-model="m._createDate" />'
          + '        </div>'
          + '        <div class="col-sm-6 form-group">'
          + '          <label>{{ \'document.view.workflow.cancel_reason_label\' | translate }}</label>'
          + '          <input type="text" class="form-control" ng-model="m.cancel_reason" maxlength="500" />'
          + '        </div>'
          + '      </div>'
          + '      <div class="form-group">'
          + '        <label>{{ \'workflow_center.quick_start_description\' | translate }}</label>'
          + '        <textarea class="form-control" rows="3" ng-model="m.description" maxlength="4000"></textarea>'
          + '      </div>'
          + '      <div ng-if="m.form_fields && m.form_fields.length > 0">'
          + '        <workflow-form-renderer fields="m.form_fields" data="m.form_data" readonly="false"></workflow-form-renderer>'
          + '      </div>'
          + '    </div>'
          + '    <div ng-if="tab === \'steps\'">'
          + '      <div class="panel panel-default" ng-repeat="s in m.steps" style="margin-bottom: 10px;">'
          + '        <div class="panel-heading"><strong>#{{ $index + 1 }} {{ s.name }}</strong></div>'
          + '        <div class="panel-body">'
          + '          <div class="row">'
          + '            <div class="col-sm-4 form-group">'
          + '              <label>Transition</label>'
          + '              <select class="form-control input-sm" ng-model="s.transition">'
          + '                <option ng-repeat="t in transitions" value="{{ t }}">{{ t }}</option>'
          + '              </select>'
          + '            </div>'
          + '            <div class="col-sm-4 form-group">'
          + '              <label>Validator</label>'
          + '              <user-target-picker selected-value="s.validator_username" allow-groups="false" allow-clear="true" compact="true"></user-target-picker>'
          + '            </div>'
          + '            <div class="col-sm-4 form-group">'
          + '              <label>Date</label>'
          + '              <input type="datetime-local" class="form-control input-sm" ng-model="s._endDate" />'
          + '            </div>'
          + '          </div>'
          + '          <div class="form-group">'
          + '            <label>Comment</label>'
          + '            <textarea class="form-control input-sm" rows="2" ng-model="s.comment" maxlength="500"></textarea>'
          + '          </div>'
          + '          <div ng-if="s.form_fields && s.form_fields.length > 0">'
          + '            <workflow-form-renderer fields="s.form_fields" data="s.form_data" readonly="false" compact="true"></workflow-form-renderer>'
          + '          </div>'
          + '        </div>'
          + '      </div>'
          + '    </div>'
          + '    <div ng-if="tab === \'files\'">'
          + '      <div style="margin-bottom: 10px;">'
          + '        <input type="file" id="wfMaintainFileInput" style="display: inline-block;" />'
          + '        <button type="button" class="btn btn-xs btn-primary" ng-click="uploadSilentFile()" ng-disabled="uploading">'
          + '          <span class="fas fa-upload"></span> {{ \'upload\' | translate }}'
          + '        </button>'
          + '      </div>'
          + '      <table class="table table-condensed table-bordered">'
          + '        <tbody>'
          + '          <tr ng-if="m.files.length === 0"><td class="text-muted text-center">-</td></tr>'
          + '          <tr ng-repeat="f in m.files">'
          + '            <td>{{ f.name }} <small class="text-muted">({{ f.size }} B)</small></td>'
          + '            <td style="width: 60px;" class="text-center">'
          + '              <button type="button" class="btn btn-xs btn-danger" ng-click="deleteSilentFile(f, $index)"><span class="fas fa-trash"></span></button>'
          + '            </td>'
          + '          </tr>'
          + '        </tbody>'
          + '      </table>'
          + '    </div>'
          + '    <div ng-if="tab === \'logs\'">'
          + '      <table class="table table-condensed table-bordered" style="font-size: 12px;">'
          + '        <thead><tr><th style="width: 90px;">Entity</th><th style="width: 80px;">Type</th><th style="width: 175px;">Date</th><th style="width: 110px;">User</th><th>Message</th><th style="width: 55px;">Del</th></tr></thead>'
          + '        <tbody>'
          + '          <tr ng-repeat="l in m.audit_logs" ng-class="{ danger: l.delete }">'
          + '            <td>{{ l.class_entity }}</td>'
          + '            <td>{{ l.type }}</td>'
          + '            <td><input type="datetime-local" class="form-control input-sm" ng-model="l._createDate" ng-disabled="l.delete" /></td>'
          + '            <td><input type="text" class="form-control input-sm" ng-model="l.username" ng-disabled="l.delete" /></td>'
          + '            <td><input type="text" class="form-control input-sm" ng-model="l.message" ng-disabled="l.delete" /></td>'
          + '            <td class="text-center"><input type="checkbox" ng-model="l.delete" /></td>'
          + '          </tr>'
          + '        </tbody>'
          + '      </table>'
          + '    </div>'
          + '  </div>'
          + '</div>'
          + '<div class="modal-footer">'
          + '  <button type="button" class="btn btn-default" ng-click="dismiss()">{{ \'cancel\' | translate }}</button>'
          + '  <button type="button" class="btn btn-primary" ng-click="save()" ng-disabled="saving || loading">{{ \'save\' | translate }}</button>'
          + '</div>',
        controller: ['$scope', '$uibModalInstance', function ($mScope, $uibModalInstance) {
          $mScope.tab = 'form';
          $mScope.loading = true;
          $mScope.saving = false;
          $mScope.uploading = false;
          $mScope.error = '';
          $mScope.transitions = ['APPROVED', 'VALIDATED', 'REJECTED', 'CANCELLED', 'SKIPPED'];

          function parseIsoDateToLocal(s) {
            if (!s || typeof s !== 'string') return s;
            var p = s.split('-');
            if (p.length === 3) {
              return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
            }
            return s;
          }

          function hydrateFormData(fields, raw) {
            var data = angular.copy(raw || {});
            _.each(fields || [], function (f) {
              var v = data[f.key];
              if (f.type === 'DATE' && typeof v === 'string') {
                data[f.key] = parseIsoDateToLocal(v);
              } else if (f.type === 'DATE_RANGE' && v && angular.isObject(v)) {
                data[f.key] = { start: parseIsoDateToLocal(v.start), end: parseIsoDateToLocal(v.end) };
              } else if (f.type === 'CHECKBOX_GROUP' && angular.isArray(v)) {
                var map = {};
                _.each(v, function (opt) { map[opt] = true; });
                data[f.key] = map;
              } else if (f.type === 'GRID' && angular.isArray(v)) {
                _.each(v, function (row) {
                  _.each(f.columns || [], function (col) {
                    if (col.type === 'DATE' && row && typeof row[col.key] === 'string') {
                      row[col.key] = parseIsoDateToLocal(row[col.key]);
                    }
                  });
                });
              }
            });
            return data;
          }

          function toMinuteDate(ts) {
            if (!ts) return null;
            var dt = new Date(ts);
            dt.setSeconds(0, 0);
            return dt;
          }

          $http.get('../api/route/' + encodeURIComponent(routeId) + '/maintain').then(function (resp) {
            var d = resp.data || {};
            d._createDate = toMinuteDate(d.create_date);
            d.form_data = hydrateFormData(d.form_fields, d.form_data);
            _.each(d.steps || [], function (s) {
              s._endDate = toMinuteDate(s.end_date);
              s.form_data = hydrateFormData(s.form_fields, s.form_data);
            });
            _.each(d.audit_logs || [], function (l) {
              l._createDate = toMinuteDate(l.create_date);
              l.delete = false;
            });
            $mScope.m = d;
            $mScope.loading = false;
          }, function (err) {
            $mScope.loading = false;
            $mScope.error = (err && err.data && err.data.message) || 'Error';
          });

          $mScope.uploadSilentFile = function () {
            var input = document.getElementById('wfMaintainFileInput');
            if (!input || !input.files || !input.files.length) return;
            var fd = new FormData();
            fd.append('id', $mScope.m.document_id);
            fd.append('silent', 'true');
            fd.append('file', input.files[0]);
            $mScope.uploading = true;
            $http.put('../api/file', fd, {
              transformRequest: angular.identity,
              headers: { 'Content-Type': undefined }
            }).then(function (resp) {
              $mScope.uploading = false;
              var fileObj = input.files[0];
              $mScope.m.files.push({
                id: resp.data.id,
                name: fileObj.name,
                size: resp.data.size || fileObj.size
              });
              input.value = '';
            }, function (err) {
              $mScope.uploading = false;
              $mScope.error = (err && err.data && err.data.message) || 'Upload error';
            });
          };

          $mScope.deleteSilentFile = function (f, idx) {
            $http.delete('../api/file/' + encodeURIComponent(f.id) + '?silent=true').then(function () {
              $mScope.m.files.splice(idx, 1);
            }, function (err) {
              $mScope.error = (err && err.data && err.data.message) || 'Delete error';
            });
          };

          $mScope.dismiss = function () { $uibModalInstance.dismiss('cancel'); };

          $mScope.save = function () {
            $mScope.saving = true;
            $mScope.error = '';
            var m = $mScope.m;
            var body = {
              title: m.title,
              description: m.description,
              cancel_reason: m.cancel_reason,
              create_date: m._createDate ? m._createDate.getTime() : null,
              form_data: (m.form_fields && m.form_fields.length > 0)
                ? WorkflowFormService.serializeData(m.form_fields, m.form_data)
                : null,
              steps: _.map(m.steps || [], function (s) {
                return {
                  id: s.id,
                  transition: s.transition,
                  validator_username: s.validator_username || '',
                  end_date: s._endDate ? s._endDate.getTime() : null,
                  comment: s.comment || '',
                  form_data: (s.form_fields && s.form_fields.length > 0)
                    ? WorkflowFormService.serializeData(s.form_fields, s.form_data)
                    : null
                };
              }),
              audit_logs: _.map(m.audit_logs || [], function (l) {
                return {
                  id: l.id,
                  create_date: l._createDate ? l._createDate.getTime() : null,
                  username: l.username || '',
                  message: l.message || '',
                  delete: !!l.delete
                };
              })
            };
            $http.post('../api/route/' + encodeURIComponent(routeId) + '/maintain', JSON.stringify(body), {
              headers: { 'Content-Type': 'application/json' },
              transformRequest: angular.identity
            }).then(function () {
              $mScope.saving = false;
              $uibModalInstance.close(m.title);
            }, function (err) {
              $mScope.saving = false;
              $mScope.error = (err && err.data && err.data.message) || 'Save failed';
            });
          };
        }]
      });
      return modalInstance.result;
    }
  };
});