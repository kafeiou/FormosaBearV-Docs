'use strict';

/**
 * Workflow Center controller (#/workflow).
 */
angular.module('docs').controller('Workflow', function ($scope, $rootScope, $state, Restangular, $translate, $uibModal, Upload, WorkflowFormService, WorkflowPickerStorage, WorkflowMaintainService) {
  $scope.scope = 'pending';
  $scope.dateFrom = '';
  $scope.dateTo = '';
  $scope.keyword = '';
  $scope.filters = { unassignedOnly: false, category: '' };
  $scope.availableCategories = [];
  $scope.items = [];
  $scope.total = 0;
  $scope.offset = 0;
  $scope.limit = 50;
  $scope.pager = { currentPage: 1, totalPages: 1, jumpInput: '', pages: [] };
  $scope.loading = false;
  $scope.errorMsg = '';

  $scope.isAdmin = function () {
    return $rootScope.userInfo && (
      ($rootScope.userInfo.base_functions && $rootScope.userInfo.base_functions.indexOf('ADMIN') !== -1)
      || $rootScope.userInfo.can_manage_workflows === true
    );
  };

  $scope.isManageTab = function () {
    return $state.includes('workflow.manage');
  };

  $scope.openManageTab = function () {
    $state.go('workflow.manage');
  };

  $scope.selectScope = function (newScope) {
    var wasManage = $scope.isManageTab();
    if (!wasManage && $scope.scope === newScope && (newScope === 'webhooks' ? $scope.webhookDeliveries.length > 0 : $scope.items.length > 0)) {
      return;
    }
    $scope.scope = newScope;
    $scope.offset = 0;
    if (wasManage) {
      $state.go('workflow');
    }
    if (newScope === 'webhooks') {
      $scope.webhookOffset = 0;
      $scope.loadWebhookDeliveries();
    } else {
      $scope.loadList();
    }
  };

  $scope.clearFilters = function () {
    $scope.dateFrom = '';
    $scope.dateTo = '';
    $scope.keyword = '';
    $scope.filters.category = '';
    $scope.filters.unassignedOnly = false;
    $scope.offset = 0;
    $scope.loadList();
  };

  $scope.allWorkflowModels = [];
  $scope.loadCategories = function () {
    Restangular.one('routemodel').get({ sort_column: 1, asc: true }).then(function (data) {
      $scope.allWorkflowModels = data.routemodels || [];
      $scope.availableCategories = WorkflowPickerStorage.extractCategories($scope.allWorkflowModels);
    });
  };
  $scope.loadCategories();

  // Webhook deliveries monitor tab (Admin / Workflow Manager only)
  $scope.webhookFilters = { status: '', event: '', category: '', routeModelId: '', q: '', grouped: true };
  $scope.webhookDeliveries = [];
  $scope.webhookTotal = 0;
  $scope.webhookOffset = 0;
  $scope.webhookLimit = 20;
  $scope.webhookLoading = false;

  $scope.loadWebhookDeliveries = function () {
    $scope.webhookLoading = true;
    var params = {
      offset: $scope.webhookOffset,
      limit: $scope.webhookLimit,
      grouped: !!$scope.webhookFilters.grouped
    };
    if ($scope.webhookFilters.status) params.status = $scope.webhookFilters.status;
    if ($scope.webhookFilters.event) params.event = $scope.webhookFilters.event;
    if ($scope.webhookFilters.category) params.category = $scope.webhookFilters.category;
    if ($scope.webhookFilters.routeModelId) params.routeModelId = $scope.webhookFilters.routeModelId;
    if ($scope.webhookFilters.q && $scope.webhookFilters.q.trim()) params.q = $scope.webhookFilters.q.trim();

    Restangular.one('webhook').one('deliveries').get(params).then(function (data) {
      $scope.webhookDeliveries = data.deliveries || [];
      $scope.webhookTotal = data.total || 0;
      $scope.webhookLoading = false;
    }, function () {
      $scope.webhookDeliveries = [];
      $scope.webhookTotal = 0;
      $scope.webhookLoading = false;
    });
  };

  $scope.setWebhookGrouped = function (grouped) {
    if ($scope.webhookFilters.grouped === grouped) return;
    $scope.webhookFilters.grouped = grouped;
    $scope.webhookOffset = 0;
    $scope.loadWebhookDeliveries();
  };

  $scope.searchWebhooks = function () {
    $scope.webhookOffset = 0;
    $scope.loadWebhookDeliveries();
  };

  $scope.clearWebhookFilters = function () {
    var keepGrouped = $scope.webhookFilters.grouped;
    $scope.webhookFilters = { status: '', event: '', category: '', routeModelId: '', q: '', grouped: keepGrouped };
    $scope.webhookOffset = 0;
    $scope.loadWebhookDeliveries();
  };

  $scope.webhookCurrentPage = function () {
    return Math.floor($scope.webhookOffset / $scope.webhookLimit) + 1;
  };

  $scope.webhookTotalPages = function () {
    return Math.max(1, Math.ceil($scope.webhookTotal / $scope.webhookLimit));
  };

  $scope.webhookPrevPage = function () {
    if ($scope.webhookOffset > 0) {
      $scope.webhookOffset = Math.max(0, $scope.webhookOffset - $scope.webhookLimit);
      $scope.loadWebhookDeliveries();
    }
  };

  $scope.webhookNextPage = function () {
    if ($scope.webhookOffset + $scope.webhookLimit < $scope.webhookTotal) {
      $scope.webhookOffset += $scope.webhookLimit;
      $scope.loadWebhookDeliveries();
    }
  };

  $scope.retryWebhookDelivery = function (targetRow, parentGroup) {
    if (!targetRow || targetRow._retrying) return;
    var deliveryId = (!parentGroup && $scope.webhookFilters.grouped && targetRow.retry_target_id)
      ? targetRow.retry_target_id
      : targetRow.id;
    targetRow._retrying = true;
    Restangular.one('webhook').one('deliveries', deliveryId).post('retry').then(function (resp) {
      targetRow._retrying = false;
      var syncRow = function (row) {
        row.status = resp.status;
        row.http_status = resp.http_status;
        row.attempt_count = resp.attempt_count;
        row.last_error = resp.last_error || '';
        row.last_attempt_date = resp.last_attempt_date;
      };
      if (parentGroup && parentGroup.events) {
        syncRow(targetRow);
        var failed = 0;
        _.each(parentGroup.events, function (ev) {
          if (ev.status === 'FAILED') failed++;
        });
        parentGroup.failed_count = failed;
        if (parentGroup.id === targetRow.id) {
          syncRow(parentGroup);
        }
      } else if ($scope.webhookFilters.grouped && targetRow.events) {
        var failed2 = 0;
        _.each(targetRow.events, function (ev) {
          if (ev.id === deliveryId) syncRow(ev);
          if (ev.status === 'FAILED') failed2++;
        });
        targetRow.failed_count = failed2;
        if (targetRow.id === deliveryId) {
          syncRow(targetRow);
        }
      } else {
        syncRow(targetRow);
      }
    }, function () {
      targetRow._retrying = false;
    });
  };

  $scope.formatWebhookPayload = function (raw) {
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch (e) {
      return raw || '';
    }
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
    if ($scope.filters.category) {
      params.category = $scope.filters.category;
    }
    if ($scope.scope === 'all' && $scope.filters.unassignedOnly) {
      params.unassignedOnly = true;
    }
    Restangular.one('route/list').get(params).then(function (data) {
      $scope.items = data.items || [];
      $scope.total = data.total || 0;
      $scope.updatePager();
      $scope.loading = false;
      if ($scope.scope === 'pending') {
        $rootScope.$broadcast('workflow:updated');
      }
    }, function (err) {
      $scope.loading = false;
      $scope.errorMsg = (err && err.data && err.data.message) || $translate.instant('workflow_center.load_error');
    });
  };

  $scope.updatePager = function () {
    var totalPages = Math.max(1, Math.ceil(($scope.total || 0) / ($scope.limit || 50)));
    var currentPage = Math.min(totalPages, Math.floor(($scope.offset || 0) / ($scope.limit || 50)) + 1);
    var pages = [];
    if (totalPages <= 7) {
      for (var i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      pages.push(1);
      var start = Math.max(2, currentPage - 2);
      var end = Math.min(totalPages - 1, currentPage + 2);
      if (start > 2) {
        pages.push('...');
      }
      for (var j = start; j <= end; j++) {
        pages.push(j);
      }
      if (end < totalPages - 1) {
        pages.push('...');
      }
      pages.push(totalPages);
    }
    $scope.pager.currentPage = currentPage;
    $scope.pager.totalPages = totalPages;
    $scope.pager.pages = pages;
  };

  $scope.goToPage = function (page) {
    var p = parseInt(page, 10);
    if (isNaN(p)) return;
    p = Math.max(1, Math.min($scope.pager.totalPages || 1, p));
    var newOffset = (p - 1) * $scope.limit;
    if (newOffset === $scope.offset) return;
    $scope.offset = newOffset;
    $scope.loadList();
  };

  $scope.jumpToPage = function () {
    if ($scope.pager.jumpInput === '' || $scope.pager.jumpInput === null || $scope.pager.jumpInput === undefined) {
      return;
    }
    $scope.goToPage($scope.pager.jumpInput);
    $scope.pager.jumpInput = '';
  };

  $scope.onPageSizeChange = function () {
    $scope.offset = 0;
    $scope.loadList();
  };

  $scope.prevPage = function () {
    $scope.goToPage($scope.pager.currentPage - 1);
  };

  $scope.nextPage = function () {
    $scope.goToPage($scope.pager.currentPage + 1);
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

  $scope.openQuickStartModal = function () {
    var parentScope = $scope;
    $uibModal.open({
      size: 'lg',
      backdrop: 'static',
      template:
        '<div class="modal-header">'
        + '  <button type="button" class="close" ng-click="close()" ng-disabled="submitting">&times;</button>'
        + '  <h4 class="modal-title"><span class="fas fa-paper-plane"></span> {{ "workflow_center.quick_start_title" | translate }}</h4>'
        + '</div>'
        + '<form name="qsForm" class="wf-compact-form" ng-submit="submit()" novalidate>'
        + '  <div class="modal-body" style="padding: 12px 15px; max-height: calc(100vh - 180px); overflow-y: auto;">'
        + '    <div class="alert alert-danger" ng-show="error">{{ error }}</div>'
        + '    <div class="form-group" ng-style="pickingModel ? {\'margin-bottom\': \'0\'} : {}">'
        + '      <label>{{ "workflow_center.quick_start_model" | translate }} <span class="text-danger">*</span></label>'
        + '      <workflow-picker models="routeModels" selected-id="form.routeModelId" picking="pickingModel"></workflow-picker>'
        + '    </div>'
        + '    <div ng-show="!pickingModel && form.routeModelId">'
        + '      <div class="wf-header-banner" ng-if="selectedModelHeader">{{ selectedModelHeader }}</div>'
        + '      <div class="form-group">'
        + '        <label>{{ "workflow_center.quick_start_doc_title" | translate }} <span class="text-danger">*</span></label>'
        + '        <input type="text" class="form-control" ng-model="form.title" required maxlength="100" ng-attr-placeholder="{{ \'workflow_center.quick_start_doc_title_placeholder\' | translate }}" />'
        + '      </div>'
        + '      <div class="form-group" ng-if="selectedModelUsesDeptManager && userDepartments.length >= 2">'
        + '        <label><span class="fas fa-building"></span> {{ "workflow_center.applicant_department" | translate }} <span class="text-danger">*</span></label>'
        + '        <select class="form-control" ng-model="form.departmentGroupId" required>'
        + '          <option value="" disabled hidden>{{ "workflow_center.applicant_department_placeholder" | translate }}</option>'
        + '          <option ng-repeat="d in userDepartments" value="{{ d.id }}">{{ $root.formatGroupDisplay(d.name, d.display_names) }}</option>'
        + '        </select>'
        + '      </div>'
        + '      <workflow-form-renderer fields="selectedModelFields" data="formData" readonly="false"></workflow-form-renderer>'
        + '      <div class="form-group">'
        + '        <label>{{ "workflow_center.quick_start_description" | translate }} <span class="text-danger" ng-if="selectedModelFields.length === 0">*</span></label>'
        + '        <pell-editor ng-model="form.description" ng-maxlength="4000"></pell-editor>'
        + '      </div>'
        + '      <div class="form-group">'
        + '        <label>{{ "workflow_center.quick_start_files" | translate }} <span class="text-danger" ng-if="selectedModelRequireFiles">*</span></label>'
        + '        <div>'
        + '          <button type="button" class="btn btn-default btn-sm" ngf-select="uploadTempFiles($files)" ngf-multiple="true" ng-disabled="uploading || submitting">'
        + '            <span class="fas fa-upload"></span> {{ "workflow_center.quick_start_upload_btn" | translate }}'
        + '          </button>'
        + '          <span class="text-muted small" style="margin-left: 8px;" ng-if="!selectedModelRequireFiles">{{ "workflow_center.quick_start_files_hint" | translate }}</span>'
        + '          <span class="text-warning small" style="margin-left: 8px;" ng-if="selectedModelRequireFiles && uploadedFiles.length === 0"><span class="fas fa-exclamation-circle"></span> {{ "workflow_error.route_files_required" | translate }}</span>'
        + '        </div>'
        + '        <div class="text-muted small" ng-show="uploading" style="margin-top: 6px;"><span class="fas fa-circle-notch fa-spin"></span> {{ "loading" | translate }}</div>'
        + '        <ul class="list-group" ng-show="uploadedFiles.length > 0" style="margin-top: 8px; margin-bottom: 0;">'
        + '          <li class="list-group-item" style="padding: 6px 10px;" ng-repeat="f in uploadedFiles">'
        + '            <span class="fas fa-file"></span> {{ f.name }}'
        + '            <button type="button" class="btn btn-xs btn-link text-danger pull-right" style="padding: 0;" ng-click="removeTempFile($index)"><span class="fas fa-times"></span></button>'
        + '          </li>'
        + '        </ul>'
        + '      </div>'
        + '      <div class="form-group" ng-if="availableTags.length > 0">'
        + '        <label ng-class="{ \'text-muted\': uploadedFiles.length === 0 }">'
        + '          {{ "workflow_center.quick_start_tags" | translate }}'
        + '          <span class="fas fa-info-circle text-muted" style="margin-left: 4px; cursor: help;" uib-tooltip="{{ \'workflow_center.quick_start_tags_hint\' | translate }}" tooltip-append-to-body="true"></span>'
        + '        </label>'
        + '        <div class="text-muted small" ng-show="uploadedFiles.length === 0" style="margin-bottom: 4px;">'
        + '          <span class="fas fa-lock"></span> {{ "workflow_center.quick_start_tags_require_file" | translate }}'
        + '        </div>'
        + '        <div class="wf-tags-box" ng-class="{ \'wf-tags-disabled\': uploadedFiles.length === 0 }">'
        + '          <label class="checkbox-inline" ng-repeat="tag in availableTags" style="margin-left: 0; margin-right: 12px; margin-bottom: 4px;">'
        + '            <input type="checkbox" ng-disabled="uploadedFiles.length === 0" ng-checked="isTagSelected(tag.id)" ng-click="toggleTag(tag.id)" />'
        + '            <span class="label" ng-style="{ \'background\': tag.color }">{{ tag.name }}</span>'
        + '          </label>'
        + '        </div>'
        + '      </div>'
        + '      <div class="wf-footer-banner" ng-if="selectedModelFooter">{{ selectedModelFooter }}</div>'
        + '    </div>'
        + '  </div>'
        + '  <div class="modal-footer">'
        + '    <button type="button" class="btn btn-default" ng-click="close()" ng-disabled="submitting">{{ "cancel" | translate }}</button>'
        + '    <button type="submit" class="btn btn-primary" ng-if="!pickingModel && form.routeModelId" ng-disabled="!form.routeModelId || qsForm.$invalid || (selectedModelRequireFiles && uploadedFiles.length === 0) || (selectedModelFields.length === 0 && isDescriptionEmpty(form.description)) || uploading || submitting">'
        + '      <span class="fas fa-circle-notch fa-spin" ng-show="submitting"></span> '
        + '      {{ "workflow_center.quick_start_submit" | translate }}'
        + '    </button>'
        + '  </div>'
        + '</form>',
      controller: ['$scope', '$uibModalInstance', function ($mScope, $uibModalInstance) {
        $mScope.form = { routeModelId: '', title: '', description: '', departmentGroupId: '' };
        $mScope.pickingModel = true;
        $mScope.routeModels = [];
        $mScope.selectedModelFields = [];
        $mScope.selectedModelUsesDeptManager = false;
        $mScope.selectedModelRequireFiles = false;
        $mScope.userDepartments = ($rootScope.userInfo && $rootScope.userInfo.departments) ? $rootScope.userInfo.departments : [];
        $mScope.formData = {};
        $mScope.availableTags = [];
        $mScope.selectedTagIds = [];
        $mScope.uploadedFiles = [];
        $mScope.uploading = false;
        $mScope.submitting = false;
        $mScope.error = '';

        $mScope.$watch('form.routeModelId', function (newId) {
          var found = _.findWhere($mScope.routeModels, { id: newId });
          $mScope.selectedModelFields = (found && found.form_fields)
            ? WorkflowFormService.filterInitiatorFields(angular.copy(found.form_fields))
            : [];
          $mScope.selectedModelHeader = (found && found.header) || '';
          $mScope.selectedModelFooter = (found && found.footer) || '';
          $mScope.selectedModelUsesDeptManager = !!(found && found.uses_department_manager);
          $mScope.selectedModelRequireFiles = !!(found && found.require_files);
          $mScope.form.departmentGroupId = '';
          $mScope.formData = {};
        });

        Restangular.one('routemodel').get({ sort_column: 1, asc: true }).then(function (data) {
          $mScope.routeModels = data.routemodels || [];
        });
        Restangular.one('tag/list').get().then(function (data) {
          $mScope.availableTags = _.filter(data.tags || [], function (t) { return t.writable !== false; });
        });

        $mScope.isDescriptionEmpty = function (html) {
          if (!html) return true;
          var plain = String(html).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
          return plain.length === 0;
        };

        $mScope.isTagSelected = function (tagId) {
          return $mScope.selectedTagIds.indexOf(tagId) !== -1;
        };
        $mScope.toggleTag = function (tagId) {
          if ($mScope.uploadedFiles.length === 0) return;
          var idx = $mScope.selectedTagIds.indexOf(tagId);
          if (idx === -1) $mScope.selectedTagIds.push(tagId);
          else $mScope.selectedTagIds.splice(idx, 1);
        };

        $mScope.uploadTempFiles = function (files) {
          if (!files || !files.length) return;
          $mScope.error = '';
          $mScope.uploading = true;
          var remaining = files.length;
          _.each(files, function (file) {
            Upload.upload({
              method: 'PUT',
              url: '../api/file',
              file: file
            }).then(function (resp) {
              if (resp.data && resp.data.id) {
                $mScope.uploadedFiles.push({ id: resp.data.id, name: file.name });
              }
            }, function (err) {
              $mScope.error = (err && err.data && err.data.message) || $translate.instant('workflow_center.quick_start_upload_error');
            })['finally'](function () {
              remaining--;
              if (remaining <= 0) {
                $mScope.uploading = false;
              }
            });
          });
        };

        $mScope.removeTempFile = function (index) {
          $mScope.uploadedFiles.splice(index, 1);
          if ($mScope.uploadedFiles.length === 0) {
            $mScope.selectedTagIds = [];
          }
        };

        $mScope.close = function () {
          $uibModalInstance.dismiss('cancel');
        };

        $mScope.submit = function () {
          if (!$mScope.form.routeModelId || !$mScope.form.title) return;
          if ($mScope.selectedModelFields.length === 0 && $mScope.isDescriptionEmpty($mScope.form.description)) return;
          var formErr = WorkflowFormService.validateClient($mScope.selectedModelFields, $mScope.formData);
          if (formErr) {
            $mScope.error = formErr;
            return;
          }
          $mScope.error = '';
          $mScope.submitting = true;
          var payload = {
            routeModelId: $mScope.form.routeModelId,
            title: $mScope.form.title.trim()
          };
          if ($mScope.form.description && !$mScope.isDescriptionEmpty($mScope.form.description)) {
            payload.description = $mScope.form.description;
          }
          if ($mScope.selectedModelFields.length > 0) {
            payload.formData = WorkflowFormService.serializeData($mScope.selectedModelFields, $mScope.formData);
          }
          if ($mScope.selectedModelUsesDeptManager && $mScope.userDepartments.length >= 2 && $mScope.form.departmentGroupId) {
            payload.departmentGroupId = $mScope.form.departmentGroupId;
          }
          if ($mScope.uploadedFiles.length > 0) {
            payload.files = _.pluck($mScope.uploadedFiles, 'id').join(',');
            if ($mScope.selectedTagIds.length > 0) {
              payload.tags = $mScope.selectedTagIds.join(',');
            }
          }
          Restangular.one('route').post('quick_start', payload).then(function (resp) {
            $mScope.submitting = false;
            $rootScope.$broadcast('workflow:updated');
            $uibModalInstance.close(resp);
            if (resp && resp.document_id) {
              $state.go('document.view.content', { id: resp.document_id });
            } else {
              parentScope.loadList();
            }
          }, function (err) {
            $mScope.submitting = false;
            $mScope.error = WorkflowFormService.translateError(err, 'workflow_center.quick_start_error', $mScope.selectedModelFields);
          });
        };
      }]
    });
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
        + '    <div class="wf-header-banner" ng-if="detail.header">{{ detail.header }}</div>'
        + '    <p class="text-muted small" style="margin-bottom: 12px;">'
        + '      <strong>{{ "workflow_center.col_initiator" | translate }}:</strong> {{ detail.creator_name || detail.creator_username || "-" }}'
        + '      <span ng-if="detail.department_name"> &nbsp;|&nbsp; <strong>{{ "workflow_center.applicant_department" | translate }}:</strong> <span class="label label-info">{{ $root.formatGroupDisplay(detail.department_name) }}</span></span>'
        + '      &nbsp;|&nbsp; <strong>{{ "workflow_center.col_date" | translate }}:</strong> {{ detail.create_date | date: dateTimeFormat }}'
        + '    </p>'
        + '    <div class="well well-sm" ng-if="detail.description" style="margin-bottom: 12px;">'
        + '      <div class="text-muted small" style="margin-bottom: 4px;"><strong>{{ "workflow_center.quick_start_description" | translate }}</strong></div>'
        + '      <div ng-bind-html="detail.description"></div>'
        + '    </div>'
        + '    <workflow-form-renderer ng-if="detail.form_fields && detail.form_fields.length > 0" fields="detail.form_fields" data="detail.form_data" readonly="true"></workflow-form-renderer>'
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
        + '          <tr ng-repeat="s in detail.steps" ng-class="{\'wf-current-step-row\': isCurrentStep(s), \'wf-skipped-row\': s.transition == \'SKIPPED\', \'success\': s.transition == \'APPROVED\' || s.transition == \'VALIDATED\', \'danger\': s.transition == \'REJECTED\', \'active text-muted\': s.transition == \'CANCELLED\'}">'
        + '            <td>{{ $index + 1 }}</td>'
        + '            <td>'
        + '              <span class="wf-current-step-badge" ng-if="isCurrentStep(s)"><span class="fas fa-play-circle"></span> {{ "workflow_center.current_step_badge" | translate }}</span> '
        + '              <strong>{{ s.name }}</strong> <span class="text-muted small">({{ ("workflow_type." + s.type) | translate }})</span>'
        + '            </td>'
        + '            <td>'
        + '              <span ng-if="s.target.type === \'USER\'" uib-tooltip="{{ $root.getUserTooltip(s.target.name) }}" tooltip-append-to-body="true">{{ $root.formatUserDisplay(s.target.name) }}</span>'
        + '              <span ng-if="s.target.type === \'GROUP\'" uib-tooltip="{{ $root.getGroupTooltip(s.target.name) }}" tooltip-append-to-body="true">{{ $root.formatGroupDisplay(s.target.name) }}</span>'
        + '              <span ng-if="s.target.type !== \'USER\' && s.target.type !== \'GROUP\' && s.target.type !== \'UNASSIGNED\'">{{ s.target.name }}</span>'
        + '              <span class="label label-danger" ng-if="s.target.type === \'UNASSIGNED\' && !s.end_date"><span class="fas fa-exclamation-triangle"></span> {{ "workflow_center.unassigned_badge" | translate }}</span>'
        + '              <span ng-if="s.target.type === \'UNASSIGNED\' && s.end_date">-</span>'
        + '              <button type="button" class="btn btn-xs" ng-class="s.target.type === \'UNASSIGNED\' ? \'btn-warning\' : \'btn-default\'" style="margin-left: 6px;" ng-if="detail.status === \'PENDING\' && s.can_reassign && editingStepId !== s.id"'
        + '                      ng-click="startReassign(s)">'
        + '                <span class="fas fa-user-edit"></span> {{ "workflow_reassign.btn_reassign" | translate }}'
        + '              </button>'
        + '              <div class="wf-reassign-box" ng-if="s.can_reassign && editingStepId === s.id">'
        + '                <div class="alert alert-danger" style="padding: 4px 8px; margin-bottom: 6px; font-size: 12px;" ng-show="reassignError">{{ reassignError }}</div>'
        + '                <div style="margin-bottom: 5px;">'
        + '                  <user-target-picker selected-value="reassignForm.targetKey" allow-groups="true" allow-clear="false" compact="true"'
        + '                                      placeholder="{{ \'workflow_reassign.select_target\' | translate }}"></user-target-picker>'
        + '                </div>'
        + '                <input type="text" class="form-control input-sm" style="margin-bottom: 5px;" maxlength="500"'
        + '                       ng-model="reassignForm.reason" ng-attr-placeholder="{{ \'workflow_reassign.reason_placeholder\' | translate }}" />'
        + '                <div>'
        + '                  <button type="button" class="btn btn-xs btn-primary" ng-click="submitReassign(s)"'
        + '                          ng-disabled="reassignSubmitting || !reassignForm.targetKey || !reassignForm.reason || !reassignForm.reason.trim()">'
        + '                    <span class="fas fa-circle-notch fa-spin" ng-show="reassignSubmitting"></span> {{ "save" | translate }}'
        + '                  </button>'
        + '                  <button type="button" class="btn btn-xs btn-default" ng-click="cancelReassign()" ng-disabled="reassignSubmitting">{{ "cancel" | translate }}</button>'
        + '                </div>'
        + '              </div>'
        + '            </td>'
        + '            <td>'
        + '              <span ng-if="s.validator_username" uib-tooltip="{{ $root.getUserTooltip(s.validator_username) }}" tooltip-append-to-body="true">{{ $root.formatUserDisplay(s.validator_username) }}</span>'
        + '              <span ng-if="!s.validator_username">-</span>'
        + '            </td>'
        + '            <td><span class="label" ng-class="statusBadgeClass(s.transition || \'PENDING\')">{{ ("workflow_center.status_" + (s.transition || "PENDING").toLowerCase()) | translate }}</span></td>'
        + '            <td>{{ s.end_date ? (s.end_date | date: dateTimeFormat) : "-" }}</td>'
        + '            <td style="white-space: pre-wrap;">'
        + '              <div ng-if="s.comment">{{ $root.formatStepComment(s.comment) }}</div>'
        + '              <workflow-form-renderer ng-if="s.end_date && s.form_fields && s.form_fields.length > 0" fields="s.form_fields" data="s.form_data" readonly="true"></workflow-form-renderer>'
        + '              <div class="wf-reassign-log" ng-repeat="rl in s.reassign_logs">'
        + '                <span class="fas fa-exchange-alt"></span> '
        + '                <strong>{{ "workflow_reassign.log_badge" | translate }}</strong> '
        + '                {{ rl.from_name === \'UNASSIGNED\' ? ("workflow_center.unassigned_badge" | translate) : rl.from_name }} &rarr; {{ rl.to_name }} '
        + '                <span class="text-muted">({{ rl.by }}, {{ rl.at | date: dateTimeFormat }})</span>'
        + '                <div ng-if="rl.reason">{{ rl.reason }}</div>'
        + '              </div>'
        + '              <span ng-if="!s.comment && (!s.end_date || !s.form_fields || s.form_fields.length === 0) && (!s.reassign_logs || s.reassign_logs.length === 0)">-</span>'
        + '            </td>'
        + '          </tr>'
        + '        </tbody>'
        + '      </table>'
        + '    </div>'
        + '    <div class="wf-footer-banner" ng-if="detail.footer">{{ detail.footer }}</div>'
        + '    <div class="wf-share-bar" ng-if="detail.can_manage_share">'
        + '      <label class="checkbox-inline" style="margin: 0; font-weight: 600;">'
        + '        <input type="checkbox" ng-checked="!!detail.share_token" ng-disabled="shareToggling" ng-click="toggleDetailShare()" />'
        + '        <span class="fas fa-link"></span> {{ "workflow_share.toggle_label" | translate }}'
        + '      </label>'
        + '      <div class="input-group input-group-sm" ng-if="detail.share_token" style="margin-top: 6px;">'
        + '        <input type="text" class="form-control" readonly ng-value="buildShareUrl(detail.share_token)" onclick="this.select();" />'
        + '        <span class="input-group-btn">'
        + '          <button type="button" class="btn btn-default" ng-click="copyShareUrl(detail.share_token)">'
        + '            <span class="fas" ng-class="shareCopied ? \'fa-check text-success\' : \'fa-copy\'"></span> '
        + '            {{ (shareCopied ? "workflow_share.copied" : "workflow_share.copy") | translate }}'
        + '          </button>'
        + '        </span>'
        + '      </div>'
        + '    </div>'
        + '  </div>'
        + '</div>'
        + '<div class="modal-footer">'
        + '  <button type="button" class="btn btn-default pull-left" ng-if="detail" ng-click="exportRoundPdf()">'
        + '    <span class="fas fa-file-pdf text-danger"></span> {{ "workflow_center.btn_export_pdf" | translate }}'
        + '  </button>'
        + '  <button type="button" class="btn btn-danger pull-left" style="margin-left: 8px;" ng-if="detail && detail.can_cancel" ng-click="cancelRoute()" ng-disabled="cancelling">'
        + '    <span class="fas fa-ban"></span> {{ "document.view.workflow.cancel_workflow" | translate }}'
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
        $mScope.isAdmin = parentScope.isAdmin();
        $mScope.editingStepId = null;
        $mScope.reassignForm = { targetKey: '', reason: '' };
        $mScope.reassignError = '';
        $mScope.reassignSubmitting = false;
        $mScope.shareToggling = false;
        $mScope.shareCopied = false;

        $mScope.isCurrentStep = function (step) {
          if (!$mScope.detail || $mScope.detail.status !== 'PENDING' || !$mScope.detail.steps || !step || step.end_date) {
            return false;
          }
          for (var i = 0; i < $mScope.detail.steps.length; i++) {
            if (!$mScope.detail.steps[i].end_date) {
              return $mScope.detail.steps[i].id === step.id;
            }
          }
          return false;
        };

        $mScope.buildShareUrl = function (token) {
          if (!token) return '';
          var lang = $translate.use() || 'en';
          var tz = new Date().getTimezoneOffset();
          var base = window.location.origin + window.location.pathname.replace(/\/[^\/]*$/, '');
          return base + '/api/route/export?shareToken=' + encodeURIComponent(token)
            + '&lang=' + encodeURIComponent(lang) + '&tz_offset=' + encodeURIComponent(tz);
        };

        $mScope.toggleDetailShare = function () {
          if (!$mScope.detail || $mScope.shareToggling) return;
          var nextEnabled = !$mScope.detail.share_token;
          $mScope.shareToggling = true;
          $mScope.shareCopied = false;
          Restangular.one('route', $mScope.detail.route_id).post('share', { enabled: nextEnabled }).then(function (resp) {
            $mScope.shareToggling = false;
            $mScope.detail.share_token = (resp && resp.share_token) || '';
          }, function () {
            $mScope.shareToggling = false;
          });
        };

        $mScope.copyShareUrl = function (token) {
          var url = $mScope.buildShareUrl(token);
          if (!url) return;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url);
          }
          $mScope.shareCopied = true;
        };
        $mScope.reassignTargets = { users: [], groups: [] };

        if ($mScope.isAdmin) {
          Restangular.one('acl/target/search').get({ search: '' }).then(function (tData) {
            $mScope.reassignTargets = {
              users: (tData && tData.users) || [],
              groups: (tData && tData.groups) || []
            };
          });
        }

        $mScope.startReassign = function (step) {
          $mScope.editingStepId = step.id;
          $mScope.reassignForm = {
            targetKey: (step.target && step.target.type !== 'UNASSIGNED') ? (step.target.type + ':' + step.target.name) : '',
            reason: ''
          };
          $mScope.reassignError = '';
        };

        $mScope.cancelReassign = function () {
          $mScope.editingStepId = null;
          $mScope.reassignError = '';
        };

        $mScope.submitReassign = function (step) {
          if (!$mScope.reassignForm.targetKey || !$mScope.reassignForm.reason || !$mScope.reassignForm.reason.trim()) return;
          var idx = $mScope.reassignForm.targetKey.indexOf(':');
          var tType = $mScope.reassignForm.targetKey.substring(0, idx);
          var tName = $mScope.reassignForm.targetKey.substring(idx + 1);
          $mScope.reassignSubmitting = true;
          $mScope.reassignError = '';
          Restangular.one('route/step', step.id).post('reassign', {
            targetType: tType,
            targetName: tName,
            reason: $mScope.reassignForm.reason.trim()
          }).then(function (resp) {
            $mScope.reassignSubmitting = false;
            $mScope.editingStepId = null;
            if (resp && resp.step) {
              step.target = resp.step.target;
              step.reassign_logs = resp.step.reassign_logs || [];
            }
            $rootScope.$broadcast('workflow:updated');
            parentScope.loadList();
            Restangular.one('route', item.route_id).one('detail').get().then(function (refreshed) {
              $mScope.detail = refreshed;
            });
          }, function (err) {
            $mScope.reassignSubmitting = false;
            $mScope.reassignError = WorkflowFormService.translateError(err, 'workflow_reassign.error');
          });
        };
        $mScope.close = function () { $uibModalInstance.dismiss('close'); };
        $mScope.goToDoc = function () {
          $uibModalInstance.close();
          parentScope.openDocument(item);
        };
        $mScope.exportRoundPdf = function () {
          parentScope.exportPdf(item, null, true);
        };
        $mScope.cancelling = false;
        $mScope.cancelRoute = function () {
          if (!$mScope.detail || !$mScope.detail.can_cancel || $mScope.cancelling) return;
          var confirmModal = $uibModal.open({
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
            controller: ['$scope', '$uibModalInstance', function ($cScope, $cModal) {
              $cScope.model = { comment: '' };
              $cScope.dismiss = function () { $cModal.dismiss('cancel'); };
              $cScope.confirm = function () { $cModal.close($cScope.model.comment || ''); };
            }]
          });
          confirmModal.result.then(function (reason) {
            $mScope.cancelling = true;
            var params = { documentId: $mScope.detail.document_id };
            if (reason && reason.trim()) {
              params.comment = reason.trim();
            }
            Restangular.one('route').remove(params).then(function () {
              $mScope.cancelling = false;
              $rootScope.$broadcast('workflow:updated');
              parentScope.loadList();
              Restangular.one('route', item.route_id).one('detail').get().then(function (refreshed) {
                $mScope.detail = refreshed;
              });
            }, function (err) {
              $mScope.cancelling = false;
              $mScope.error = (err && err.data && err.data.message) || $translate.instant('workflow_center.load_error');
            });
          });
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

  $scope.exportPdf = function (item, $event) {
    if ($event) {
      $event.stopPropagation();
    }
    if (!item || !item.document_id) return;
    var lang = $translate.use() || 'en';
    var tz = new Date().getTimezoneOffset();
    var url = '../api/route/export?documentId=' + encodeURIComponent(item.document_id)
      + '&lang=' + encodeURIComponent(lang)
      + '&tz_offset=' + encodeURIComponent(tz);
    if (item.route_id) {
      url += '&routeId=' + encodeURIComponent(item.route_id);
    }
    window.open(url, '_blank');
  };

  $scope.statusBadgeClass = function (status) {
    if (status === 'COMPLETED' || status === 'APPROVED' || status === 'VALIDATED') return 'label-success';
    if (status === 'REJECTED') return 'label-danger';
    if (status === 'CANCELLED' || status === 'SKIPPED') return 'label-default';
    return 'label-warning';
  };

  $scope.canMaintainRoute = function (it) {
    return WorkflowMaintainService.canMaintain(it);
  };

  $scope.openMaintainModal = function (it, $event) {
    if ($event) {
      $event.stopPropagation();
    }
    WorkflowMaintainService.open(it.route_id).then(function () {
      $scope.loadList();
      $rootScope.$broadcast('workflow:updated');
    });
  };

  // Refresh app flags on Workflow Center entry
  Restangular.one('app').get().then(function (appData) {
    if ($rootScope.app) {
      $rootScope.app.file_swap = appData.file_swap;
    } else {
      $rootScope.app = appData;
    }
  });

  if ($scope.isAdmin() && $rootScope.pendingWorkflowCount === 0 && $rootScope.unassignedWorkflowCount > 0) {
    $scope.scope = 'all';
    $scope.filters.unassignedOnly = true;
  }
  if (!$scope.isManageTab()) {
    $scope.loadList();
  }
});
