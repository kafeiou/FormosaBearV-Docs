'use strict';

/**
 * Workflow Center controller (#/workflow).
 */
angular.module('docs').controller('Workflow', function ($scope, $rootScope, $state, Restangular, $translate, $uibModal, Upload, WorkflowFormService) {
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

  $scope.openQuickStartModal = function () {
    var parentScope = $scope;
    $uibModal.open({
      size: 'md',
      backdrop: 'static',
      template:
        '<div class="modal-header">'
        + '  <button type="button" class="close" ng-click="close()" ng-disabled="submitting">&times;</button>'
        + '  <h4 class="modal-title"><span class="fas fa-paper-plane"></span> {{ "workflow_center.quick_start_title" | translate }}</h4>'
        + '</div>'
        + '<form name="qsForm" ng-submit="submit()" novalidate>'
        + '  <div class="modal-body">'
        + '    <div class="alert alert-danger" ng-show="error">{{ error }}</div>'
        + '    <div class="form-group">'
        + '      <label>{{ "workflow_center.quick_start_model" | translate }} <span class="text-danger">*</span></label>'
        + '      <select class="form-control" ng-model="form.routeModelId" required ng-options="m.id as (m.name + \' (v\' + m.version + \')\') for m in routeModels">'
        + '        <option value="" disabled hidden>{{ "workflow_center.quick_start_model_placeholder" | translate }}</option>'
        + '      </select>'
        + '    </div>'
        + '    <div class="form-group">'
        + '      <label>{{ "workflow_center.quick_start_doc_title" | translate }} <span class="text-danger">*</span></label>'
        + '      <input type="text" class="form-control" ng-model="form.title" required maxlength="100" ng-attr-placeholder="{{ \'workflow_center.quick_start_doc_title_placeholder\' | translate }}" />'
        + '    </div>'
        + '    <workflow-form-renderer fields="selectedModelFields" data="formData" readonly="false"></workflow-form-renderer>'
        + '    <div class="form-group">'
        + '      <label>{{ "workflow_center.quick_start_description" | translate }} <span class="text-danger" ng-if="selectedModelFields.length === 0">*</span></label>'
        + '      <pell-editor ng-model="form.description" ng-maxlength="4000"></pell-editor>'
        + '    </div>'
        + '    <div class="form-group">'
        + '      <label>{{ "workflow_center.quick_start_files" | translate }}</label>'
        + '      <div>'
        + '        <button type="button" class="btn btn-default btn-sm" ngf-select="uploadTempFiles($files)" ngf-multiple="true" ng-disabled="uploading || submitting">'
        + '          <span class="fas fa-upload"></span> {{ "workflow_center.quick_start_upload_btn" | translate }}'
        + '        </button>'
        + '        <span class="text-muted small" style="margin-left: 8px;">{{ "workflow_center.quick_start_files_hint" | translate }}</span>'
        + '      </div>'
        + '      <div class="text-muted small" ng-show="uploading" style="margin-top: 6px;"><span class="fas fa-circle-notch fa-spin"></span> {{ "loading" | translate }}</div>'
        + '      <ul class="list-group" ng-show="uploadedFiles.length > 0" style="margin-top: 8px; margin-bottom: 0;">'
        + '        <li class="list-group-item" style="padding: 6px 10px;" ng-repeat="f in uploadedFiles">'
        + '          <span class="fas fa-file"></span> {{ f.name }}'
        + '          <button type="button" class="btn btn-xs btn-link text-danger pull-right" style="padding: 0;" ng-click="removeTempFile($index)"><span class="fas fa-times"></span></button>'
        + '        </li>'
        + '      </ul>'
        + '    </div>'
        + '    <div class="form-group" ng-if="availableTags.length > 0">'
        + '      <label ng-class="{ \'text-muted\': uploadedFiles.length === 0 }">'
        + '        {{ "workflow_center.quick_start_tags" | translate }}'
        + '        <span class="fas fa-info-circle text-muted" style="margin-left: 4px; cursor: help;" uib-tooltip="{{ \'workflow_center.quick_start_tags_hint\' | translate }}" tooltip-append-to-body="true"></span>'
        + '      </label>'
        + '      <div class="text-muted small" ng-show="uploadedFiles.length === 0" style="margin-bottom: 4px;">'
        + '        <span class="fas fa-lock"></span> {{ "workflow_center.quick_start_tags_require_file" | translate }}'
        + '      </div>'
        + '      <div ng-style="uploadedFiles.length === 0 ? { \'opacity\': 0.5, \'pointer-events\': \'none\', \'background\': \'#f9f9f9\' } : {}" style="max-height: 110px; overflow-y: auto; border: 1px solid #ddd; border-radius: 4px; padding: 6px 8px;">'
        + '        <label class="checkbox-inline" ng-repeat="tag in availableTags" style="margin-left: 0; margin-right: 12px; margin-bottom: 4px;">'
        + '          <input type="checkbox" ng-disabled="uploadedFiles.length === 0" ng-checked="isTagSelected(tag.id)" ng-click="toggleTag(tag.id)" />'
        + '          <span class="label" ng-style="{ \'background\': tag.color }">{{ tag.name }}</span>'
        + '        </label>'
        + '      </div>'
        + '    </div>'
        + '  </div>'
        + '  <div class="modal-footer">'
        + '    <button type="button" class="btn btn-default" ng-click="close()" ng-disabled="submitting">{{ "cancel" | translate }}</button>'
        + '    <button type="submit" class="btn btn-primary" ng-disabled="qsForm.$invalid || (selectedModelFields.length === 0 && isDescriptionEmpty(form.description)) || uploading || submitting">'
        + '      <span class="fas fa-circle-notch fa-spin" ng-show="submitting"></span> '
        + '      {{ "workflow_center.quick_start_submit" | translate }}'
        + '    </button>'
        + '  </div>'
        + '</form>',
      controller: ['$scope', '$uibModalInstance', function ($mScope, $uibModalInstance) {
        $mScope.form = { routeModelId: '', title: '', description: '' };
        $mScope.routeModels = [];
        $mScope.selectedModelFields = [];
        $mScope.formData = {};
        $mScope.availableTags = [];
        $mScope.selectedTagIds = [];
        $mScope.uploadedFiles = [];
        $mScope.uploading = false;
        $mScope.submitting = false;
        $mScope.error = '';

        $mScope.$watch('form.routeModelId', function (newId) {
          var found = _.findWhere($mScope.routeModels, { id: newId });
          $mScope.selectedModelFields = (found && found.form_fields) ? angular.copy(found.form_fields) : [];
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
            $mScope.error = (err && err.data && err.data.message) || $translate.instant('workflow_center.quick_start_error');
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
        + '    <p class="text-muted small" style="margin-bottom: 12px;">'
        + '      <strong>{{ "workflow_center.col_initiator" | translate }}:</strong> {{ detail.creator_name || detail.creator_username || "-" }} &nbsp;|&nbsp; '
        + '      <strong>{{ "workflow_center.col_date" | translate }}:</strong> {{ detail.create_date | date: dateTimeFormat }}'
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
        + '          <tr ng-repeat="s in detail.steps" ng-class="{\'success\': s.transition == \'APPROVED\' || s.transition == \'VALIDATED\', \'danger\': s.transition == \'REJECTED\', \'active text-muted\': s.transition == \'CANCELLED\'}">'
        + '            <td>{{ $index + 1 }}</td>'
        + '            <td><strong>{{ s.name }}</strong> <span class="text-muted small">({{ ("workflow_type." + s.type) | translate }})</span></td>'
        + '            <td>{{ s.target.name }}</td>'
        + '            <td>{{ s.validator_username || "-" }}</td>'
        + '            <td><span class="label" ng-class="statusBadgeClass(s.transition || \'PENDING\')">{{ ("workflow_center.status_" + (s.transition || "PENDING").toLowerCase()) | translate }}</span></td>'
        + '            <td>{{ s.end_date ? (s.end_date | date: dateTimeFormat) : "-" }}</td>'
        + '            <td style="white-space: pre-wrap;">'
        + '              <div ng-if="s.comment">{{ s.comment }}</div>'
        + '              <workflow-form-renderer ng-if="s.end_date && s.form_fields && s.form_fields.length > 0" fields="s.form_fields" data="s.form_data" readonly="true"></workflow-form-renderer>'
        + '              <span ng-if="!s.comment && (!s.end_date || !s.form_fields || s.form_fields.length === 0)">-</span>'
        + '            </td>'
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
    if (status === 'CANCELLED') return 'label-default';
    return 'label-warning';
  };

  $scope.loadList();
});
