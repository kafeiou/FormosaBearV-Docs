'use strict';

/**
 * Shared service & directives for Workflow Dynamic Form Fields:
 * - WorkflowFormService: client-side validation & ISO serialization
 * - <workflow-form-builder fields="...">: form schema builder for SettingsWorkflowEdit
 * - <workflow-form-renderer fields="..." data="..." readonly="..." compact="...">:
 *     editable (normal & compact narrow sidebar) + read-only table display
 */
angular.module('docs')
.factory('WorkflowFormService', function ($translate) {
  function pad2(n) {
    return n < 10 ? ('0' + n) : String(n);
  }

  function toIsoDate(val) {
    if (!val) return '';
    if (angular.isDate(val)) {
      if (isNaN(val.getTime())) return '';
      return val.getFullYear() + '-' + pad2(val.getMonth() + 1) + '-' + pad2(val.getDate());
    }
    return String(val).trim();
  }

  function toIsoDateTime(val) {
    if (!val) return '';
    if (angular.isDate(val)) {
      if (isNaN(val.getTime())) return '';
      return val.getFullYear() + '-' + pad2(val.getMonth() + 1) + '-' + pad2(val.getDate())
        + 'T' + pad2(val.getHours()) + ':' + pad2(val.getMinutes());
    }
    return String(val).trim();
  }

  return {
    FIELD_TYPES: [
      'TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'DATE_RANGE', 'DATETIME_RANGE',
      'SELECT', 'CHECKBOX_GROUP', 'CHECKBOX', 'USER_PICKER', 'TARGET_PICKER', 'GRID'
    ],

    GRID_COLUMN_TYPES: [
      'TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'SELECT', 'CHECKBOX'
    ],

    isFieldEditableByInitiator: function (f) {
      if (!f || !angular.isArray(f.editable_by) || f.editable_by.length === 0) {
        return true;
      }
      return f.editable_by.indexOf('ALL') !== -1 || f.editable_by.indexOf('INITIATOR') !== -1;
    },

    filterInitiatorFields: function (fields) {
      var self = this;
      return _.filter(fields || [], function (f) {
        return self.isFieldEditableByInitiator(f);
      });
    },

    hydrateFormData: function (fields, raw) {
      var parseIsoDate = function (s) {
        if (!s || typeof s !== 'string') return s;
        var p = s.split('-');
        if (p.length === 3) {
          return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
        }
        return s;
      };
      var data = angular.copy(raw || {});
      _.each(fields || [], function (f) {
        var v = data[f.key];
        if (f.type === 'DATE' && typeof v === 'string') {
          data[f.key] = parseIsoDate(v);
        } else if (f.type === 'DATE_RANGE' && v && angular.isObject(v)) {
          data[f.key] = { start: parseIsoDate(v.start), end: parseIsoDate(v.end) };
        } else if (f.type === 'CHECKBOX_GROUP' && angular.isArray(v)) {
          var map = {};
          _.each(v, function (opt) { map[opt] = true; });
          data[f.key] = map;
        } else if (f.type === 'GRID' && angular.isArray(v)) {
          _.each(v, function (row) {
            _.each(f.columns || [], function (col) {
              if (col.type === 'DATE' && row && typeof row[col.key] === 'string') {
                row[col.key] = parseIsoDate(row[col.key]);
              }
            });
          });
        }
      });
      return data;
    },

    serializeData: function (fields, rawData) {
      if (!fields || !fields.length) return null;
      var data = rawData || {};
      var out = {};
      _.each(fields, function (f) {
        var v = data[f.key];
        if (v === undefined || v === null) return;
        switch (f.type) {
          case 'DATE': {
            var ds = toIsoDate(v);
            if (ds) out[f.key] = ds;
            break;
          }
          case 'DATE_RANGE': {
            if (angular.isObject(v)) {
              var s = toIsoDate(v.start);
              var e = toIsoDate(v.end);
              if (s || e) out[f.key] = { start: s, end: e };
            }
            break;
          }
          case 'DATETIME_RANGE': {
            if (angular.isObject(v)) {
              var st = toIsoDateTime(v.start);
              var en = toIsoDateTime(v.end);
              if (st || en) out[f.key] = { start: st, end: en };
            }
            break;
          }
          case 'NUMBER': {
            if (v !== '' && !isNaN(Number(v))) {
              out[f.key] = Number(v);
            }
            break;
          }
          case 'CHECKBOX_GROUP': {
            if (angular.isObject(v) && !angular.isArray(v)) {
              var arr = [];
              _.each(f.options || [], function (opt) {
                if (v[opt]) arr.push(opt);
              });
              if (arr.length > 0) out[f.key] = arr;
            } else if (angular.isArray(v) && v.length > 0) {
              out[f.key] = v;
            }
            break;
          }
          case 'CHECKBOX': {
            if (v === true) out[f.key] = true;
            break;
          }
          case 'TARGET_PICKER': {
            if (angular.isArray(v) && v.length > 0) {
              var cleanTargets = [];
              _.each(v, function (item) {
                if (item && item.type && item.name) {
                  cleanTargets.push({ type: item.type, name: item.name });
                }
              });
              if (cleanTargets.length > 0) out[f.key] = cleanTargets;
            }
            break;
          }
          case 'GRID': {
            if (angular.isArray(v) && v.length > 0) {
              var cleanRows = [];
              _.each(v, function (row) {
                if (!row || !angular.isObject(row)) return;
                var cleanRow = {};
                _.each(f.columns || [], function (col) {
                  var cv = row[col.key];
                  if (cv === undefined || cv === null) return;
                  if (col.type === 'DATE') {
                    var ds = toIsoDate(cv);
                    if (ds) cleanRow[col.key] = ds;
                  } else if (col.type === 'NUMBER') {
                    if (cv !== '' && !isNaN(Number(cv))) {
                      cleanRow[col.key] = Number(cv);
                    }
                  } else if (col.type === 'CHECKBOX') {
                    if (cv === true) cleanRow[col.key] = true;
                  } else {
                    var cs = String(cv).trim();
                    if (cs) cleanRow[col.key] = cs;
                  }
                });
                cleanRows.push(cleanRow);
              });
              if (cleanRows.length > 0) out[f.key] = cleanRows;
            }
            break;
          }
          default: {
            var str = String(v).trim();
            if (str) out[f.key] = str;
            break;
          }
        }
      });
      return JSON.stringify(out);
    },

    validateClient: function (fields, rawData) {
      if (!fields || !fields.length) return null;
      var data = rawData || {};
      for (var i = 0; i < fields.length; i++) {
        var f = fields[i];
        var v = data[f.key];
        switch (f.type) {
          case 'DATE': {
            var ds = toIsoDate(v);
            if (f.required && !ds) {
              return $translate.instant('workflow_form.err_required', { label: f.label });
            }
            break;
          }
          case 'DATE_RANGE':
          case 'DATETIME_RANGE': {
            var s = (v && angular.isObject(v)) ? (f.type === 'DATE_RANGE' ? toIsoDate(v.start) : toIsoDateTime(v.start)) : '';
            var e = (v && angular.isObject(v)) ? (f.type === 'DATE_RANGE' ? toIsoDate(v.end) : toIsoDateTime(v.end)) : '';
            if (!s && !e) {
              if (f.required) return $translate.instant('workflow_form.err_required', { label: f.label });
            } else if (!s || !e) {
              return $translate.instant('workflow_form.err_range_both', { label: f.label });
            } else if (e < s) {
              return $translate.instant('workflow_form.err_range_order', { label: f.label });
            }
            break;
          }
          case 'NUMBER': {
            if (v === undefined || v === null || String(v).trim() === '') {
              if (f.required) return $translate.instant('workflow_form.err_required', { label: f.label });
            } else {
              var num = Number(v);
              if (isNaN(num)) return $translate.instant('workflow_form.err_number', { label: f.label });
              if (f.min !== undefined && f.min !== null && num < f.min) {
                return $translate.instant('workflow_form.err_min', { label: f.label, min: f.min });
              }
              if (f.max !== undefined && f.max !== null && num > f.max) {
                return $translate.instant('workflow_form.err_max', { label: f.label, max: f.max });
              }
            }
            break;
          }
          case 'CHECKBOX_GROUP': {
            var count = 0;
            if (angular.isObject(v) && !angular.isArray(v)) {
              _.each(v, function (checked) { if (checked) count++; });
            } else if (angular.isArray(v)) {
              count = v.length;
            }
            if (f.required && count === 0) {
              return $translate.instant('workflow_form.err_required', { label: f.label });
            }
            break;
          }
          case 'CHECKBOX': {
            if (f.required && v !== true) {
              return $translate.instant('workflow_form.err_required', { label: f.label });
            }
            break;
          }
          case 'TARGET_PICKER': {
            if (f.required && (!angular.isArray(v) || v.length === 0)) {
              return $translate.instant('workflow_form.err_required', { label: f.label });
            }
            break;
          }
          case 'GRID': {
            var rows = angular.isArray(v) ? v : [];
            var maxRows = (f.max_rows && f.max_rows > 0) ? Number(f.max_rows) : 200;
            if (f.required && rows.length === 0) {
              return $translate.instant('workflow_form.err_required', { label: f.label });
            }
            if (rows.length > maxRows) {
              return $translate.instant('workflow_form.err_grid_max_rows', { label: f.label, max: maxRows });
            }
            var cols = f.columns || [];
            for (var rIdx = 0; rIdx < rows.length; rIdx++) {
              var row = rows[rIdx] || {};
              for (var cIdx = 0; cIdx < cols.length; cIdx++) {
                var col = cols[cIdx];
                var cv = row[col.key];
                var colLabel = col.label || col.key;
                if (col.type === 'DATE') {
                  var cds = toIsoDate(cv);
                  if (col.required && !cds) {
                    return $translate.instant('workflow_form.err_grid_cell_required', { label: f.label, row: rIdx + 1, col: colLabel });
                  }
                } else if (col.type === 'NUMBER') {
                  if (cv === undefined || cv === null || String(cv).trim() === '') {
                    if (col.required) {
                      return $translate.instant('workflow_form.err_grid_cell_required', { label: f.label, row: rIdx + 1, col: colLabel });
                    }
                  } else if (isNaN(Number(cv))) {
                    return $translate.instant('workflow_form.err_number', { label: f.label + ' #' + (rIdx + 1) + ' ' + colLabel });
                  }
                } else if (col.type === 'CHECKBOX') {
                  if (col.required && cv !== true) {
                    return $translate.instant('workflow_form.err_grid_cell_required', { label: f.label, row: rIdx + 1, col: colLabel });
                  }
                } else {
                  if (col.required && (!cv || !String(cv).trim())) {
                    return $translate.instant('workflow_form.err_grid_cell_required', { label: f.label, row: rIdx + 1, col: colLabel });
                  }
                }
              }
            }
            break;
          }
          default: {
            if (f.required && (!v || !String(v).trim())) {
              return $translate.instant('workflow_form.err_required', { label: f.label });
            }
            break;
          }
        }
      }
      return null;
    },

    /**
     * Translates backend workflow REST error responses into localized user-facing messages.
     */
    translateError: function (err, fallbackKey, fields) {
      var data = (err && err.data) || {};
      var type = data.type || '';
      var msg = data.message || '';

      function resolveFieldLabel(rawKey) {
        if (!rawKey) return '';
        var f = _.findWhere(fields || [], { key: rawKey });
        return (f && f.label) ? f.label : rawKey;
      }

      if (type === 'SelfAssignmentNotAllowed') {
        var mSelf = msg.match(/field\s+'([^']+)'/i);
        var fieldLabel = resolveFieldLabel(mSelf ? mSelf[1] : '');
        return $translate.instant('workflow_error.self_assignment', { field: fieldLabel || '-' });
      }
      if (type === 'ManagerNotConfigured') {
        return $translate.instant('workflow_error.manager_not_configured');
      }
      if (type === 'DepartmentRequired') {
        return $translate.instant('workflow_error.department_required');
      }
      if (type === 'StepUnassigned') {
        return $translate.instant('workflow_error.step_unassigned');
      }
      if (type === 'ProxyCommentRequired') {
        return $translate.instant('workflow_error.proxy_comment_required');
      }
      if (type === 'NoExecutableSteps') {
        return $translate.instant('workflow_error.no_executable_steps');
      }
      if (type === 'UploadRequired') {
        return $translate.instant('document.view.workflow_upload_required_error');
      }
      if (type === 'RunningRoute') {
        return $translate.instant('workflow_error.running_route');
      }
      if (type === 'StepAlreadyCompleted') {
        return $translate.instant('workflow_error.step_already_completed');
      }
      if (type === 'SameTargetNotAllowed') {
        return $translate.instant('workflow_error.same_target_not_allowed');
      }
      if (type === 'InvalidRouteModel') {
        return $translate.instant('workflow_error.invalid_route_model');
      }
      if (msg) {
        var mReq = msg.match(/^Field\s+'([^']+)'\s+is required$/i);
        if (mReq) {
          return $translate.instant('workflow_form.err_required', { label: mReq[1] });
        }
        var mFormUserReq = msg.match(/^Form user field\s+'([^']+)'\s+is required/i);
        if (mFormUserReq) {
          return $translate.instant('workflow_form.err_required', { label: resolveFieldLabel(mFormUserReq[1]) });
        }
        var mEndBefore = msg.match(/^Field\s+'([^']+)'\s+end date(?:-time)? cannot be before start/i);
        if (mEndBefore) {
          return $translate.instant('workflow_form.err_range_order', { label: mEndBefore[1] });
        }
        var mBoth = msg.match(/^Field\s+'([^']+)'\s+requires both start and end/i);
        if (mBoth) {
          return $translate.instant('workflow_form.err_range_incomplete', { label: mBoth[1] });
        }
        var mInactive = msg.match(/^Selected user\s+'([^']+)'\s+is not active$/i);
        if (mInactive) {
          return $translate.instant('workflow_error.selected_user_inactive', { user: mInactive[1] });
        }
        if (/^description must not be empty$/i.test(msg)) {
          return $translate.instant('workflow_error.description_required');
        }
        if (/^Reassignment reason is required$/i.test(msg)) {
          return $translate.instant('workflow_error.reassign_reason_required');
        }
        if (/^Cancellation reason is required$/i.test(msg)) {
          return $translate.instant('workflow_error.cancel_reason_required');
        }
        if (/^Rejection reason is required$/i.test(msg)) {
          return $translate.instant('workflow_error.reject_reason_required');
        }
        if (errType === 'ReturnToSelfNotAllowed') {
          return $translate.instant('workflow_error.return_to_self_not_allowed');
        }
        if (errType === 'RouteFilesRequired') {
          return $translate.instant('workflow_error.route_files_required');
        }
        if (errType === 'RejectNotAllowed') {
          return $translate.instant('workflow_error.reject_not_allowed');
        }
        return msg;
      }
      return fallbackKey ? $translate.instant(fallbackKey) : '';
    }
  };
})

.directive('workflowFormBuilder', function (WorkflowFormService) {
  return {
    restrict: 'E',
    scope: {
      fields: '=',
      titleKey: '@',
      allowSummary: '@',
      allowStagePermissions: '@',
      steps: '='
    },
    template:
      '<div class="workflow-form-builder">'
      + '  <div ng-repeat="f in fields track by $index" class="wf-builder-card">'
      + '    <div class="row" style="margin-left: -4px; margin-right: -4px;">'
      + '      <div class="col-sm-3" style="padding: 0 4px; margin-bottom: 6px;">'
      + '        <select class="form-control input-sm" ng-model="f.type" ng-change="onTypeChange(f)">'
      + '          <option ng-repeat="t in fieldTypes" value="{{ t }}">{{ (\'workflow_form.type_\' + t.toLowerCase()) | translate }}</option>'
      + '        </select>'
      + '      </div>'
      + '      <div class="col-sm-4" style="padding: 0 4px; margin-bottom: 6px;">'
      + '        <input type="text" class="form-control input-sm" ng-model="f.label" maxlength="100" required '
      + '               ng-attr-placeholder="{{ \'workflow_form.label_placeholder\' | translate }}" />'
      + '      </div>'
      + '      <div class="col-sm-2" style="padding: 0 4px; margin-bottom: 6px;">'
      + '        <input type="text" class="form-control input-sm" ng-model="f.key" maxlength="64" '
      + '               ng-attr-placeholder="{{ \'workflow_form.key_placeholder\' | translate }}" '
      + '               uib-tooltip="{{ \'workflow_form.key_hint\' | translate }}" tooltip-append-to-body="true" />'
      + '      </div>'
      + '      <div class="col-sm-3 text-right" style="padding: 0 4px; margin-bottom: 6px; white-space: nowrap;">'
      + '        <label class="checkbox-inline" style="margin-right: 6px; font-weight: normal; font-size: 12px;">'
      + '          <input type="checkbox" ng-model="f.required" /> {{ \'workflow_form.required\' | translate }}'
      + '        </label>'
      + '        <button type="button" class="btn btn-xs btn-default" ng-click="moveUp($index)" ng-disabled="$index === 0"><span class="fas fa-arrow-up"></span></button>'
      + '        <button type="button" class="btn btn-xs btn-default" ng-click="moveDown($index)" ng-disabled="$index === fields.length - 1"><span class="fas fa-arrow-down"></span></button>'
      + '        <button type="button" class="btn btn-xs btn-link text-danger" ng-click="removeField($index)"><span class="fas fa-trash"></span></button>'
      + '      </div>'
      + '    </div>'
      + '    <div class="row" ng-if="f.type === \'SELECT\' || f.type === \'CHECKBOX_GROUP\'" style="margin-left: -4px; margin-right: -4px;">'
      + '      <div class="col-xs-12" style="padding: 0 4px;">'
      + '        <textarea class="form-control input-sm" rows="2" ng-model="f._optionsText" ng-change="syncOptions(f)" '
      + '                  ng-attr-placeholder="{{ \'workflow_form.options_placeholder\' | translate }}"></textarea>'
      + '      </div>'
      + '    </div>'
      + '    <div class="row" ng-if="f.type === \'NUMBER\'" style="margin-left: -4px; margin-right: -4px;">'
      + '      <div class="col-sm-4" style="padding: 0 4px;">'
      + '        <input type="text" class="form-control input-sm" ng-model="f.unit" maxlength="20" ng-attr-placeholder="{{ \'workflow_form.unit_placeholder\' | translate }}" />'
      + '      </div>'
      + '      <div class="col-sm-4" style="padding: 0 4px;">'
      + '        <input type="number" class="form-control input-sm" ng-model="f.min" ng-attr-placeholder="{{ \'workflow_form.min_placeholder\' | translate }}" />'
      + '      </div>'
      + '      <div class="col-sm-4" style="padding: 0 4px;">'
      + '        <input type="number" class="form-control input-sm" ng-model="f.max" ng-attr-placeholder="{{ \'workflow_form.max_placeholder\' | translate }}" />'
      + '      </div>'
      + '    </div>'
      + '    <div class="row" ng-if="f.type === \'TEXT\' || f.type === \'TEXTAREA\'" style="margin-left: -4px; margin-right: -4px;">'
      + '      <div class="col-xs-12" style="padding: 0 4px;">'
      + '        <input type="text" class="form-control input-sm" ng-model="f.placeholder" maxlength="200" ng-attr-placeholder="{{ \'workflow_form.hint_placeholder\' | translate }}" />'
      + '      </div>'
      + '    </div>'
      + '    <div ng-if="f.type === \'GRID\'" class="wf-grid-builder-box">'
      + '      <div class="row" style="margin-left: -4px; margin-right: -4px; margin-bottom: 6px;">'
      + '        <div class="col-sm-6" style="padding: 0 4px;">'
      + '          <strong style="font-size: 12px;"><span class="fas fa-table text-primary"></span> {{ \'workflow_form.grid_columns\' | translate }} ({{ (f.columns || []).length }}/20)</strong>'
      + '        </div>'
      + '        <div class="col-sm-6 text-right" style="padding: 0 4px;">'
      + '          <label style="font-weight: normal; font-size: 12px; margin-bottom: 0;">'
      + '            {{ \'workflow_form.grid_max_rows\' | translate }}: '
      + '            <input type="number" class="form-control input-sm" style="display: inline-block; width: 76px;" min="1" max="500" ng-model="f.max_rows" />'
      + '          </label>'
      + '        </div>'
      + '      </div>'
      + '      <div ng-repeat="col in f.columns track by $index" class="wf-grid-builder-col">'
      + '        <div class="row" style="margin-left: -4px; margin-right: -4px;">'
      + '          <div class="col-sm-3" style="padding: 0 4px; margin-bottom: 4px;">'
      + '            <select class="form-control input-sm" ng-model="col.type" ng-change="onGridColTypeChange(col)">'
      + '              <option ng-repeat="ct in gridColumnTypes" value="{{ ct }}">{{ (\'workflow_form.type_\' + ct.toLowerCase()) | translate }}</option>'
      + '            </select>'
      + '          </div>'
      + '          <div class="col-sm-3" style="padding: 0 4px; margin-bottom: 4px;">'
      + '            <input type="text" class="form-control input-sm" ng-model="col.label" maxlength="100" required '
      + '                   ng-attr-placeholder="{{ \'workflow_form.grid_col_label_placeholder\' | translate }}" />'
      + '          </div>'
      + '          <div class="col-sm-3" style="padding: 0 4px; margin-bottom: 4px;">'
      + '            <input type="text" class="form-control input-sm" ng-model="col.key" maxlength="64" '
      + '                   ng-attr-placeholder="{{ \'workflow_form.grid_col_key_placeholder\' | translate }}" />'
      + '          </div>'
      + '          <div class="col-sm-3 text-right" style="padding: 0 4px; margin-bottom: 4px; white-space: nowrap;">'
      + '            <label class="checkbox-inline" style="margin-right: 4px; font-weight: normal; font-size: 11px;">'
      + '              <input type="checkbox" ng-model="col.required" /> {{ \'workflow_form.required\' | translate }}'
      + '            </label>'
      + '            <button type="button" class="btn btn-xs btn-default" ng-click="moveGridColUp(f, $index)" ng-disabled="$index === 0"><span class="fas fa-arrow-up"></span></button>'
      + '            <button type="button" class="btn btn-xs btn-default" ng-click="moveGridColDown(f, $index)" ng-disabled="$index === f.columns.length - 1"><span class="fas fa-arrow-down"></span></button>'
      + '            <button type="button" class="btn btn-xs btn-link text-danger" ng-click="removeGridCol(f, $index)" ng-disabled="f.columns.length <= 1"><span class="fas fa-trash"></span></button>'
      + '          </div>'
      + '        </div>'
      + '        <div class="row" ng-if="col.type === \'SELECT\'" style="margin-left: -4px; margin-right: -4px;">'
      + '          <div class="col-xs-12" style="padding: 0 4px;">'
      + '            <textarea class="form-control input-sm" rows="2" ng-model="col._optionsText" ng-change="syncOptions(col)" '
      + '                      ng-attr-placeholder="{{ \'workflow_form.options_placeholder\' | translate }}"></textarea>'
      + '          </div>'
      + '        </div>'
      + '      </div>'
      + '      <button type="button" class="btn btn-xs btn-default" ng-click="addGridCol(f)" ng-disabled="f.columns && f.columns.length >= 20">'
      + '        <span class="fas fa-plus text-primary"></span> {{ \'workflow_form.grid_add_column\' | translate }}'
      + '      </button>'
      + '    </div>'
      + '    <div ng-if="allowSummary === \'true\'" style="margin-top: 4px;">'
      + '      <label class="checkbox-inline" style="font-weight: normal; font-size: 12px; padding-left: 18px;">'
      + '        <input type="checkbox" ng-model="f.show_in_summary" /> '
      + '        <span class="fas fa-eye text-muted" style="margin-right: 3px;"></span>{{ \'workflow_form.show_in_summary\' | translate }}'
      + '      </label>'
      + '    </div>'
      + '    <div ng-if="allowStagePermissions === \'true\'" style="margin-top: 6px; padding-top: 6px; border-top: 1px dashed #d5dce4;">'
      + '      <div class="row" style="margin-left: -4px; margin-right: -4px;">'
      + '        <div class="col-sm-6" style="padding: 0 4px; margin-bottom: 4px;">'
      + '          <label style="font-size: 11px; font-weight: 600; margin-bottom: 2px; display: block;">'
      + '            <span class="fas fa-edit text-primary"></span> {{ \'workflow_form.editable_by\' | translate }}'
      + '          </label>'
      + '          <select class="form-control input-sm" ng-model="f._editMode" ng-change="syncStagePerms(f)">'
      + '            <option value="INITIATOR">{{ \'workflow_form.stage_initiator_only\' | translate }}</option>'
      + '            <option value="ALL">{{ \'workflow_form.stage_all\' | translate }}</option>'
      + '            <option value="CUSTOM">{{ \'workflow_form.stage_custom\' | translate }}</option>'
      + '          </select>'
      + '          <div ng-if="f._editMode === \'CUSTOM\'" style="margin-top: 4px; display: flex; flex-wrap: wrap; gap: 6px;">'
      + '            <label class="checkbox-inline" style="margin: 0; font-size: 11px; font-weight: normal;">'
      + '              <input type="checkbox" ng-model="f._editMap.INITIATOR" ng-change="syncStagePerms(f)" /> {{ \'workflow_form.stage_initiator\' | translate }}'
      + '            </label>'
      + '            <label class="checkbox-inline" ng-repeat="st in steps track by $index" style="margin: 0; font-size: 11px; font-weight: normal;">'
      + '              <input type="checkbox" ng-model="f._editMap[\'STEP:\' + ($index + 1)]" ng-change="syncStagePerms(f)" /> #{{ $index + 1 }} {{ st.name || (\'Step \' + ($index + 1)) }}'
      + '            </label>'
      + '          </div>'
      + '        </div>'
      + '        <div class="col-sm-6" style="padding: 0 4px; margin-bottom: 4px;">'
      + '          <label style="font-size: 11px; font-weight: 600; margin-bottom: 2px; display: block;">'
      + '            <span class="fas fa-eye-slash text-warning"></span> {{ \'workflow_form.visible_to\' | translate }}'
      + '          </label>'
      + '          <select class="form-control input-sm" ng-model="f._visMode" ng-change="syncStagePerms(f)">'
      + '            <option value="ALL">{{ \'workflow_form.vis_all\' | translate }}</option>'
      + '            <option value="EDITABLE_ONLY">{{ \'workflow_form.vis_editable_only\' | translate }}</option>'
      + '            <option value="CUSTOM">{{ \'workflow_form.stage_custom\' | translate }}</option>'
      + '          </select>'
      + '          <div ng-if="f._visMode === \'CUSTOM\'" style="margin-top: 4px; display: flex; flex-wrap: wrap; gap: 6px;">'
      + '            <label class="checkbox-inline" style="margin: 0; font-size: 11px; font-weight: normal;">'
      + '              <input type="checkbox" ng-model="f._visMap.INITIATOR" ng-change="syncStagePerms(f)" /> {{ \'workflow_form.stage_initiator\' | translate }}'
      + '            </label>'
      + '            <label class="checkbox-inline" ng-repeat="st in steps track by $index" style="margin: 0; font-size: 11px; font-weight: normal;">'
      + '              <input type="checkbox" ng-model="f._visMap[\'STEP:\' + ($index + 1)]" ng-change="syncStagePerms(f)" /> #{{ $index + 1 }} {{ st.name || (\'Step \' + ($index + 1)) }}'
      + '            </label>'
      + '          </div>'
      + '        </div>'
      + '      </div>'
      + '    </div>'
      + '  </div>'
      + '  <button type="button" class="btn btn-xs btn-default" ng-click="addField()">'
      + '    <span class="fas fa-plus text-primary"></span> {{ \'workflow_form.add_field\' | translate }}'
      + '  </button>'
      + '</div>',
    link: function ($scope) {
      $scope.fieldTypes = WorkflowFormService.FIELD_TYPES;
      $scope.gridColumnTypes = WorkflowFormService.GRID_COLUMN_TYPES;
      if (!$scope.fields) {
        $scope.fields = [];
      }

      var initOptionsText = function () {
        _.each($scope.fields || [], function (f) {
          if ((f.type === 'SELECT' || f.type === 'CHECKBOX_GROUP') && f._optionsText === undefined) {
            f._optionsText = (f.options || []).join('\n');
          }
          if (f.type === 'GRID') {
            if (!angular.isArray(f.columns) || f.columns.length === 0) {
              f.columns = [{ key: 'col_1', type: 'TEXT', label: '', required: false, options: [], _optionsText: '' }];
            }
            if (!f.max_rows) {
              f.max_rows = 200;
            }
            _.each(f.columns, function (col) {
              if (col && col.type === 'SELECT' && col._optionsText === undefined) {
                col._optionsText = (col.options || []).join('\n');
              }
            });
          }
          if ($scope.allowStagePermissions === 'true') {
            if (!f._editMode) {
              f._editMap = {};
              if (!angular.isArray(f.editable_by) || f.editable_by.length === 0) {
                f._editMode = 'INITIATOR';
              } else if (f.editable_by.indexOf('ALL') !== -1) {
                f._editMode = 'ALL';
              } else if (f.editable_by.length === 1 && f.editable_by[0] === 'INITIATOR') {
                f._editMode = 'INITIATOR';
              } else {
                f._editMode = 'CUSTOM';
                _.each(f.editable_by, function (tok) { f._editMap[tok] = true; });
              }
            }
            if (!f._visMode) {
              f._visMap = {};
              if (!angular.isArray(f.visible_to) || f.visible_to.length === 0 || f.visible_to.indexOf('ALL') !== -1) {
                f._visMode = 'ALL';
              } else if (f.visible_to.indexOf('EDITABLE_ONLY') !== -1) {
                f._visMode = 'EDITABLE_ONLY';
              } else {
                f._visMode = 'CUSTOM';
                _.each(f.visible_to, function (tok) { f._visMap[tok] = true; });
              }
            }
          }
        });
      };

      $scope.syncStagePerms = function (f) {
        if (f._editMode === 'ALL') {
          f.editable_by = ['ALL'];
        } else if (f._editMode === 'CUSTOM') {
          var eArr = [];
          _.each(f._editMap || {}, function (checked, tok) { if (checked) eArr.push(tok); });
          f.editable_by = eArr.length > 0 ? eArr : ['INITIATOR'];
        } else {
          delete f.editable_by;
        }
        if (f._visMode === 'EDITABLE_ONLY') {
          f.visible_to = ['EDITABLE_ONLY'];
        } else if (f._visMode === 'CUSTOM') {
          var vArr = [];
          _.each(f._visMap || {}, function (checked, tok) { if (checked) vArr.push(tok); });
          if (vArr.length > 0) {
            f.visible_to = vArr;
          } else {
            delete f.visible_to;
          }
        } else {
          delete f.visible_to;
        }
      };
      initOptionsText();
      $scope.$watchCollection('fields', initOptionsText);

      $scope.addField = function () {
        if (!$scope.fields) $scope.fields = [];
        var idx = $scope.fields.length + 1;
        $scope.fields.push({
          key: 'field_' + idx,
          type: 'TEXT',
          label: '',
          required: false,
          options: [],
          _optionsText: ''
        });
      };

      $scope.onTypeChange = function (f) {
        if ((f.type === 'SELECT' || f.type === 'CHECKBOX_GROUP') && !f._optionsText) {
          f._optionsText = (f.options || []).join('\n');
        }
        if (f.type === 'GRID') {
          if (!angular.isArray(f.columns) || f.columns.length === 0) {
            f.columns = [{ key: 'col_1', type: 'TEXT', label: '', required: false, options: [], _optionsText: '' }];
          }
          if (!f.max_rows) {
            f.max_rows = 200;
          }
        }
      };

      $scope.onGridColTypeChange = function (col) {
        if (col.type === 'SELECT' && col._optionsText === undefined) {
          col._optionsText = (col.options || []).join('\n');
        }
      };

      $scope.addGridCol = function (f) {
        if (!angular.isArray(f.columns)) f.columns = [];
        if (f.columns.length >= 20) return;
        var idx = f.columns.length + 1;
        f.columns.push({
          key: 'col_' + idx,
          type: 'TEXT',
          label: '',
          required: false,
          options: [],
          _optionsText: ''
        });
      };

      $scope.removeGridCol = function (f, idx) {
        if (!angular.isArray(f.columns) || f.columns.length <= 1) return;
        f.columns.splice(idx, 1);
      };

      $scope.moveGridColUp = function (f, idx) {
        if (idx <= 0 || !angular.isArray(f.columns)) return;
        var tmp = f.columns[idx - 1];
        f.columns[idx - 1] = f.columns[idx];
        f.columns[idx] = tmp;
      };

      $scope.moveGridColDown = function (f, idx) {
        if (!angular.isArray(f.columns) || idx >= f.columns.length - 1) return;
        var tmp = f.columns[idx + 1];
        f.columns[idx + 1] = f.columns[idx];
        f.columns[idx] = tmp;
      };

      $scope.syncOptions = function (f) {
        var lines = (f._optionsText || '').split(/\r?\n/);
        var opts = [];
        _.each(lines, function (ln) {
          var t = ln.trim();
          if (t && opts.indexOf(t) === -1) opts.push(t);
        });
        f.options = opts;
      };

      $scope.removeField = function (idx) {
        $scope.fields.splice(idx, 1);
      };

      $scope.moveUp = function (idx) {
        if (idx <= 0) return;
        var tmp = $scope.fields[idx - 1];
        $scope.fields[idx - 1] = $scope.fields[idx];
        $scope.fields[idx] = tmp;
      };

      $scope.moveDown = function (idx) {
        if (idx >= $scope.fields.length - 1) return;
        var tmp = $scope.fields[idx + 1];
        $scope.fields[idx + 1] = $scope.fields[idx];
        $scope.fields[idx] = tmp;
      };
    }
  };
})

.directive('workflowFormRenderer', function ($rootScope, Restangular, $translate, $uibModal) {
  return {
    restrict: 'E',
    scope: {
      fields: '=',
      data: '=',
      readonly: '@',
      compact: '@'
    },
    template:
      '<div ng-if="fields && fields.length > 0">'
      /* READ-ONLY DISPLAY MODE */
      + '  <table class="table table-condensed table-bordered wf-readonly-table" ng-if="isReadonly()">'
      + '    <tbody>'
      + '      <tr ng-repeat="f in fields">'
      + '        <th ng-if="f.type !== \'GRID\'" style="width: 30%; font-weight: 600;">{{ f.label }}</th>'
      + '        <td ng-if="f.type !== \'GRID\'" style="white-space: pre-wrap;">{{ formatValue(f) }}</td>'
      + '        <td ng-if="f.type === \'GRID\'" colspan="2" class="wf-grid-readonly-cell">'
      + '          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; gap: 8px;">'
      + '            <div>'
      + '              <strong>{{ f.label }}</strong>'
      + '              <span class="label label-default" style="margin-left: 6px;">{{ \'workflow_form.grid_row_count\' | translate:{ count: getGridRows(f).length } }}</span>'
      + '            </div>'
      + '            <button type="button" class="btn btn-xs btn-default" ng-if="getGridRows(f).length > 0" ng-click="exportGridCsv(f)">'
      + '              <span class="fas fa-file-csv text-success"></span> {{ \'workflow_form.grid_export_csv\' | translate }}'
      + '            </button>'
      + '          </div>'
      + '          <div ng-if="getGridRows(f).length === 0" class="text-muted">-</div>'
      + '          <div ng-if="getGridRows(f).length > 0" class="wf-grid-scroll-wrap">'
      + '            <table class="table table-condensed table-bordered wf-grid-table">'
      + '              <thead>'
      + '                <tr>'
      + '                  <th style="width: 38px; text-align: center;">#</th>'
      + '                  <th ng-repeat="col in f.columns" style="min-width: 110px;">{{ col.label || col.key }}</th>'
      + '                </tr>'
      + '              </thead>'
      + '              <tbody>'
      + '                <tr ng-repeat="row in getGridRows(f) track by $index">'
      + '                  <td class="text-center text-muted">{{ $index + 1 }}</td>'
      + '                  <td ng-repeat="col in f.columns" style="white-space: pre-wrap; word-break: break-word;">{{ formatGridCell(col, row) }}</td>'
      + '                </tr>'
      + '              </tbody>'
      + '            </table>'
      + '          </div>'
      + '        </td>'
      + '      </tr>'
      + '    </tbody>'
      + '  </table>'
      /* EDITABLE MODE */
      + '  <div ng-if="!isReadonly()" class="wf-form-renderer-box" ng-class="{ \'text-left wf-form-renderer-box-compact\': isCompact() }">'
      + '    <div class="form-group" ng-repeat="f in fields" ng-style="isCompact() ? { \'margin-bottom\': \'8px\' } : {}">'
      + '      <label ng-style="isCompact() ? { \'font-size\': \'12px\', \'margin-bottom\': \'3px\' } : {}">'
      + '        {{ f.label }} <span class="text-danger" ng-if="f.required">*</span>'
      + '      </label>'
      /* TEXT */
      + '      <input ng-if="f.type === \'TEXT\'" type="text" class="form-control" ng-class="{ \'input-sm\': isCompact() }" '
      + '             ng-model="data[f.key]" maxlength="500" ng-attr-placeholder="{{ f.placeholder || \'\' }}" />'
      /* TEXTAREA */
      + '      <textarea ng-if="f.type === \'TEXTAREA\'" class="form-control" ng-class="{ \'input-sm\': isCompact() }" '
      + '                rows="{{ isCompact() ? 2 : 3 }}" ng-model="data[f.key]" maxlength="4000" ng-attr-placeholder="{{ f.placeholder || \'\' }}"></textarea>'
      /* NUMBER */
      + '      <div ng-if="f.type === \'NUMBER\'" ng-class="{ \'input-group\': !!f.unit, \'input-group-sm\': !!f.unit && isCompact() }">'
      + '        <input type="number" step="any" class="form-control" ng-class="{ \'input-sm\': isCompact() && !f.unit }" '
      + '               ng-model="data[f.key]" ng-attr-min="{{ f.min }}" ng-attr-max="{{ f.max }}" />'
      + '        <span class="input-group-addon" ng-if="f.unit">{{ f.unit }}</span>'
      + '      </div>'
      /* DATE */
      + '      <input ng-if="f.type === \'DATE\'" type="date" class="form-control" ng-class="{ \'input-sm\': isCompact() }" ng-model="data[f.key]" onchange="if(this.value){this.blur();}" />'
      /* DATE_RANGE */
      + '      <div ng-if="f.type === \'DATE_RANGE\'">'
      + '        <div ng-if="!isCompact()" class="input-group">'
      + '          <input type="date" class="form-control" ng-model="data[f.key].start" onchange="if(this.value){this.blur();}" />'
      + '          <span class="input-group-addon">~</span>'
      + '          <input type="date" class="form-control" ng-model="data[f.key].end" onchange="if(this.value){this.blur();}" />'
      + '        </div>'
      + '        <div ng-if="isCompact()">'
      + '          <input type="date" class="form-control input-sm" ng-model="data[f.key].start" onchange="if(this.value){this.blur();}" style="margin-bottom: 4px;" />'
      + '          <input type="date" class="form-control input-sm" ng-model="data[f.key].end" onchange="if(this.value){this.blur();}" />'
      + '        </div>'
      + '      </div>'
      /* DATETIME_RANGE (split into date + 30-min time select so pickers always auto-close) */
      + '      <div ng-if="f.type === \'DATETIME_RANGE\'">'
      + '        <div ng-if="!isCompact()" style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">'
      + '          <input type="date" class="form-control" style="flex: 1 1 135px; min-width: 130px;" ng-model="dtParts[f.key].startDate" ng-change="syncDateTimeRange(f.key)" onchange="if(this.value){this.blur();}" />'
      + '          <select class="form-control" style="width: 92px; flex: 0 0 92px;" ng-model="dtParts[f.key].startTime" ng-change="syncDateTimeRange(f.key)" onchange="this.blur();">'
      + '            <option ng-repeat="t in timeOptions" value="{{ t }}">{{ t }}</option>'
      + '          </select>'
      + '          <span class="text-muted" style="padding: 0 2px;">~</span>'
      + '          <input type="date" class="form-control" style="flex: 1 1 135px; min-width: 130px;" ng-model="dtParts[f.key].endDate" ng-change="syncDateTimeRange(f.key)" onchange="if(this.value){this.blur();}" />'
      + '          <select class="form-control" style="width: 92px; flex: 0 0 92px;" ng-model="dtParts[f.key].endTime" ng-change="syncDateTimeRange(f.key)" onchange="this.blur();">'
      + '            <option ng-repeat="t in timeOptions" value="{{ t }}">{{ t }}</option>'
      + '          </select>'
      + '        </div>'
      + '        <div ng-if="isCompact()">'
      + '          <div style="display: flex; gap: 4px; margin-bottom: 4px;">'
      + '            <input type="date" class="form-control input-sm" style="flex: 1;" ng-model="dtParts[f.key].startDate" ng-change="syncDateTimeRange(f.key)" onchange="if(this.value){this.blur();}" />'
      + '            <select class="form-control input-sm" style="width: 78px; flex: 0 0 78px;" ng-model="dtParts[f.key].startTime" ng-change="syncDateTimeRange(f.key)" onchange="this.blur();">'
      + '              <option ng-repeat="t in timeOptions" value="{{ t }}">{{ t }}</option>'
      + '            </select>'
      + '          </div>'
      + '          <div style="display: flex; gap: 4px;">'
      + '            <input type="date" class="form-control input-sm" style="flex: 1;" ng-model="dtParts[f.key].endDate" ng-change="syncDateTimeRange(f.key)" onchange="if(this.value){this.blur();}" />'
      + '            <select class="form-control input-sm" style="width: 78px; flex: 0 0 78px;" ng-model="dtParts[f.key].endTime" ng-change="syncDateTimeRange(f.key)" onchange="this.blur();">'
      + '              <option ng-repeat="t in timeOptions" value="{{ t }}">{{ t }}</option>'
      + '            </select>'
      + '          </div>'
      + '        </div>'
      + '      </div>'
      /* SELECT */
      + '      <select ng-if="f.type === \'SELECT\'" class="form-control" ng-class="{ \'input-sm\': isCompact() }" ng-model="data[f.key]" onchange="this.blur();">'
      + '        <option value="" disabled hidden>{{ \'workflow_form.select_placeholder\' | translate }}</option>'
      + '        <option ng-repeat="opt in f.options" value="{{ opt }}">{{ opt }}</option>'
      + '      </select>'
      /* CHECKBOX_GROUP */
      + '      <div ng-if="f.type === \'CHECKBOX_GROUP\'" class="wf-checkbox-group-box">'
      + '        <label class="checkbox-inline" ng-repeat="opt in f.options" style="margin-left: 0; margin-right: 12px; font-weight: normal;">'
      + '          <input type="checkbox" ng-model="data[f.key][opt]" /> {{ opt }}'
      + '        </label>'
      + '      </div>'
      /* CHECKBOX */
      + '      <div ng-if="f.type === \'CHECKBOX\'" class="checkbox" style="margin-top: 2px; margin-bottom: 2px;">'
      + '        <label><input type="checkbox" ng-model="data[f.key]" /> {{ f.placeholder || f.label }}</label>'
      + '      </div>'
      /* USER_PICKER (searchable user picker with display name, username, email, and non-common groups) */
      + '      <user-target-picker ng-if="f.type === \'USER_PICKER\'" selected-value="data[f.key]" allow-groups="false" '
      + '                          allow-clear="{{ f.required ? \'false\' : \'true\' }}" compact="{{ isCompact() ? \'true\' : \'false\' }}" '
      + '                          placeholder="{{ \'workflow_form.select_user_placeholder\' | translate }}"></user-target-picker>'
      /* TARGET_PICKER (multi-select users and groups/departments for countersign routing) */
      + '      <div ng-if="f.type === \'TARGET_PICKER\'">'
      + '        <div ng-if="data[f.key] && data[f.key].length > 0" style="margin-bottom: 6px; display: flex; flex-wrap: wrap; gap: 4px;">'
      + '          <span class="label" ng-class="t.type === \'GROUP\' ? \'label-primary\' : \'label-info\'" '
      + '                ng-repeat="t in data[f.key] track by (t.type + \':\' + t.name)" style="font-size: 12px; padding: 4px 7px;">'
      + '            <span class="fas" ng-class="t.type === \'GROUP\' ? \'fa-users\' : \'fa-user\'"></span> '
      + '            {{ formatTargetChip(t) }}'
      + '            <a href="" ng-click="removeTargetChip(f.key, $index)" style="color: #fff; margin-left: 4px; text-decoration: none;">&times;</a>'
      + '          </span>'
      + '        </div>'
      + '        <user-target-picker selected-value="targetPickerDraft[f.key]" allow-groups="true" allow-clear="true" '
      + '                            compact="{{ isCompact() ? \'true\' : \'false\' }}" '
      + '                            on-change="addTargetChip(f.key, val)" '
      + '                            placeholder="{{ \'workflow_form.select_targets_placeholder\' | translate }}"></user-target-picker>'
      + '      </div>'
      /* GRID (fixed-column multi-row detail table with scroll + sticky header) */
      + '      <div ng-if="f.type === \'GRID\'">'
      + '        <div class="wf-grid-scroll-wrap" style="margin-bottom: 6px;">'
      + '          <table class="table table-condensed table-bordered wf-grid-table">'
      + '            <thead>'
      + '              <tr>'
      + '                <th style="width: 36px; text-align: center;">#</th>'
      + '                <th ng-repeat="col in f.columns" '
      + '                    ng-style="{ \'min-width\': col.type === \'TEXTAREA\' ? \'180px\' : (col.type === \'CHECKBOX\' ? \'68px\' : \'130px\') }">'
      + '                  {{ col.label || col.key }} <span class="text-danger" ng-if="col.required">*</span>'
      + '                </th>'
      + '                <th style="width: 38px;"></th>'
      + '              </tr>'
      + '            </thead>'
      + '            <tbody>'
      + '              <tr ng-if="!data[f.key] || data[f.key].length === 0">'
      + '                <td colspan="{{ (f.columns ? f.columns.length : 0) + 2 }}" class="text-center text-muted" style="padding: 12px;">'
      + '                  {{ \'workflow_form.grid_empty\' | translate }}'
      + '                </td>'
      + '              </tr>'
      + '              <tr ng-repeat="row in data[f.key] track by $index">'
      + '                <td class="text-center text-muted" style="vertical-align: middle;">{{ $index + 1 }}</td>'
      + '                <td ng-repeat="col in f.columns" style="vertical-align: middle;">'
      + '                  <input ng-if="col.type === \'TEXT\'" type="text" class="form-control input-sm" ng-model="row[col.key]" maxlength="500" />'
      + '                  <textarea ng-if="col.type === \'TEXTAREA\'" class="form-control input-sm" rows="2" ng-model="row[col.key]" maxlength="2000"></textarea>'
      + '                  <input ng-if="col.type === \'NUMBER\'" type="number" step="any" class="form-control input-sm" ng-model="row[col.key]" />'
      + '                  <input ng-if="col.type === \'DATE\'" type="date" class="form-control input-sm" ng-model="row[col.key]" onchange="if(this.value){this.blur();}" />'
      + '                  <select ng-if="col.type === \'SELECT\'" class="form-control input-sm" ng-model="row[col.key]" onchange="this.blur();">'
      + '                    <option value="">-</option>'
      + '                    <option ng-repeat="opt in col.options" value="{{ opt }}">{{ opt }}</option>'
      + '                  </select>'
      + '                  <div ng-if="col.type === \'CHECKBOX\'" class="text-center">'
      + '                    <input type="checkbox" ng-model="row[col.key]" />'
      + '                  </div>'
      + '                </td>'
      + '                <td class="text-center" style="vertical-align: middle;">'
      + '                  <button type="button" class="btn btn-xs btn-link text-danger" ng-click="removeGridRow(f.key, $index)"><span class="fas fa-trash"></span></button>'
      + '                </td>'
      + '              </tr>'
      + '            </tbody>'
      + '          </table>'
      + '        </div>'
      + '        <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;">'
      + '          <div>'
      + '            <button type="button" class="btn btn-xs btn-default" ng-click="addGridRow(f)" ng-disabled="(data[f.key] || []).length >= (f.max_rows || 200)">'
      + '              <span class="fas fa-plus text-primary"></span> {{ \'workflow_form.grid_add_row\' | translate }}'
      + '            </button>'
      + '            <button type="button" class="btn btn-xs btn-default" ng-if="isCompact()" ng-click="openGridExpandModal(f)" style="margin-left: 4px;">'
      + '              <span class="fas fa-expand-arrows-alt text-info"></span> {{ \'workflow_form.grid_expand\' | translate }}'
      + '            </button>'
      + '          </div>'
      + '          <small class="text-muted">{{ (data[f.key] || []).length }} / {{ f.max_rows || 200 }}</small>'
      + '        </div>'
      + '      </div>'
      + '    </div>'
      + '  </div>'
      + '</div>',
    link: function ($scope) {
      $scope.isReadonly = function () {
        return $scope.readonly === 'true';
      };
      $scope.isCompact = function () {
        return $scope.compact === 'true';
      };
      $scope.activeUsers = $rootScope._wfActiveUsers || [];
      $scope.dtParts = {};
      $scope.targetPickerDraft = {};

      $scope.formatTargetChip = function (t) {
        if (!t) return '';
        if (t.type === 'GROUP') {
          return $rootScope.formatGroupDisplay ? $rootScope.formatGroupDisplay(t.name) : t.name;
        }
        return $rootScope.formatUserDisplay ? $rootScope.formatUserDisplay(t.name) : t.name;
      };

      $scope.addTargetChip = function (fieldKey, rawVal) {
        var keyVal = rawVal || $scope.targetPickerDraft[fieldKey];
        if (!keyVal) return;
        var idx = String(keyVal).indexOf(':');
        if (idx <= 0) return;
        var tType = keyVal.substring(0, idx);
        var tName = keyVal.substring(idx + 1);
        if (!$scope.data) $scope.data = {};
        if (!angular.isArray($scope.data[fieldKey])) $scope.data[fieldKey] = [];
        if ($scope.data[fieldKey].length >= 30) {
          $scope.targetPickerDraft[fieldKey] = '';
          return;
        }
        var exists = _.some($scope.data[fieldKey], function (item) {
          return item.type === tType && item.name === tName;
        });
        if (!exists) {
          $scope.data[fieldKey].push({ type: tType, name: tName });
        }
        $scope.targetPickerDraft[fieldKey] = '';
      };

      $scope.removeTargetChip = function (fieldKey, index) {
        if ($scope.data && angular.isArray($scope.data[fieldKey])) {
          $scope.data[fieldKey].splice(index, 1);
        }
      };

      $scope.$watchCollection('targetPickerDraft', function (newMap) {
        if (!newMap) return;
        _.each(newMap, function (val, key) {
          if (val) {
            $scope.addTargetChip(key, val);
          }
        });
      });
      $scope.timeOptions = [];
      for (var h = 0; h < 24; h++) {
        var hh = h < 10 ? ('0' + h) : String(h);
        $scope.timeOptions.push(hh + ':00');
        $scope.timeOptions.push(hh + ':30');
      }

      var formatDateOnly = function (val) {
        if (!val) return '';
        if (angular.isDate(val)) {
          if (isNaN(val.getTime())) return '';
          var m = val.getMonth() + 1;
          var d = val.getDate();
          return val.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (d < 10 ? '0' + d : d);
        }
        return String(val).trim();
      };

      $scope.syncDateTimeRange = function (key) {
        if (!$scope.data) $scope.data = {};
        if (!angular.isObject($scope.data[key])) {
          $scope.data[key] = { start: null, end: null };
        }
        var p = $scope.dtParts[key] || {};
        var sd = formatDateOnly(p.startDate);
        var ed = formatDateOnly(p.endDate);
        $scope.data[key].start = sd ? (sd + 'T' + (p.startTime || '09:00')) : null;
        $scope.data[key].end = ed ? (ed + 'T' + (p.endTime || '17:00')) : null;
      };

      var ensureDataObjects = function () {
        if ($scope.isReadonly() || !$scope.fields) return;
        if (!$scope.data) $scope.data = {};
        var needsUsers = false;
        _.each($scope.fields, function (f) {
          if ((f.type === 'DATE_RANGE' || f.type === 'DATETIME_RANGE') && !angular.isObject($scope.data[f.key])) {
            $scope.data[f.key] = { start: null, end: null };
          } else if (f.type === 'CHECKBOX_GROUP' && !angular.isObject($scope.data[f.key])) {
            $scope.data[f.key] = {};
          } else if (f.type === 'TARGET_PICKER' && !angular.isArray($scope.data[f.key])) {
            $scope.data[f.key] = [];
          } else if (f.type === 'GRID' && !angular.isArray($scope.data[f.key])) {
            $scope.data[f.key] = [];
          } else if (f.type === 'USER_PICKER') {
            needsUsers = true;
          }
          if (f.type === 'DATETIME_RANGE') {
            $scope.dtParts[f.key] = {
              startDate: null,
              startTime: '09:00',
              endDate: null,
              endTime: '17:00'
            };
          }
        });
        if (needsUsers && !$rootScope._wfActiveUsers) {
          Restangular.one('acl/target/search').get({ search: '' }).then(function (res) {
            $rootScope._wfActiveUsers = (res && res.users) || [];
            $scope.activeUsers = $rootScope._wfActiveUsers;
          });
        }
      };

      $scope.$watch('fields', ensureDataObjects, true);

      $scope.getGridRows = function (f) {
        var d = $scope.data || {};
        var v = d[f.key];
        return angular.isArray(v) ? v : [];
      };

      $scope.addGridRow = function (f) {
        if (!$scope.data) $scope.data = {};
        if (!angular.isArray($scope.data[f.key])) $scope.data[f.key] = [];
        var maxRows = (f.max_rows && f.max_rows > 0) ? Number(f.max_rows) : 200;
        if ($scope.data[f.key].length >= maxRows) return;
        var row = {};
        _.each(f.columns || [], function (col) {
          if (col.type === 'CHECKBOX') {
            row[col.key] = false;
          }
        });
        $scope.data[f.key].push(row);
      };

      $scope.removeGridRow = function (fieldKey, index) {
        if ($scope.data && angular.isArray($scope.data[fieldKey])) {
          $scope.data[fieldKey].splice(index, 1);
        }
      };

      $scope.openGridExpandModal = function (gridField) {
        $uibModal.open({
          size: 'lg',
          template:
            '<div class="modal-header">'
            + '  <button type="button" class="close" ng-click="close()">&times;</button>'
            + '  <h4 class="modal-title"><span class="fas fa-table text-primary"></span> {{ field.label }}</h4>'
            + '</div>'
            + '<div class="modal-body">'
            + '  <workflow-form-renderer fields="[field]" data="sharedData" readonly="false" compact="false"></workflow-form-renderer>'
            + '</div>'
            + '<div class="modal-footer">'
            + '  <button type="button" class="btn btn-primary" ng-click="close()">{{ \'ok\' | translate }}</button>'
            + '</div>',
          controller: ['$scope', '$uibModalInstance', function ($mScope, $uibModalInstance) {
            $mScope.field = gridField;
            $mScope.sharedData = $scope.data;
            $mScope.close = function () { $uibModalInstance.close(); };
          }]
        });
      };

      $scope.formatGridCell = function (col, row) {
        if (!row) return '-';
        var v = row[col.key];
        if (v === undefined || v === null || v === '') {
          return col.type === 'CHECKBOX' ? $translate.instant('no') : '-';
        }
        if (col.type === 'CHECKBOX') {
          return v === true ? $translate.instant('yes') : $translate.instant('no');
        }
        return String(v);
      };

      $scope.exportGridCsv = function (f) {
        var rows = $scope.getGridRows(f);
        var cols = f.columns || [];
        if (rows.length === 0 || cols.length === 0) return;

        var csvEscape = function (raw) {
          var s = (raw === undefined || raw === null) ? '' : String(raw);
          // Formula-injection protection for Excel / Calc
          if (/^[=+\-@\t\r]/.test(s)) {
            s = "'" + s;
          }
          if (/[",\r\n]/.test(s)) {
            s = '"' + s.replace(/"/g, '""') + '"';
          }
          return s;
        };

        var lines = [];
        lines.push(_.map(cols, function (c) { return csvEscape(c.label || c.key); }).join(','));
        _.each(rows, function (row) {
          var cells = _.map(cols, function (col) {
            var v = row ? row[col.key] : '';
            if (col.type === 'CHECKBOX') {
              return csvEscape(v === true ? $translate.instant('yes') : $translate.instant('no'));
            }
            return csvEscape(v === undefined || v === null ? '' : v);
          });
          lines.push(cells.join(','));
        });

        var csvContent = '\uFEFF' + lines.join('\r\n');
        var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = (f.key || 'grid') + '.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      };

      $scope.formatValue = function (f) {
        var d = $scope.data || {};
        var v = d[f.key];
        if (v === undefined || v === null || v === '') return '-';
        if (f.type === 'DATE_RANGE' || f.type === 'DATETIME_RANGE') {
          if (angular.isObject(v) && (v.start || v.end)) {
            return String(v.start || '').replace('T', ' ') + ' ~ ' + String(v.end || '').replace('T', ' ');
          }
          return '-';
        }
        if (f.type === 'NUMBER') {
          return f.unit ? (v + ' ' + f.unit) : String(v);
        }
        if (f.type === 'CHECKBOX_GROUP') {
          return angular.isArray(v) && v.length > 0 ? v.join(', ') : '-';
        }
        if (f.type === 'CHECKBOX') {
          return v === true ? $translate.instant('yes') : $translate.instant('no');
        }
        if (f.type === 'TARGET_PICKER') {
          if (!angular.isArray(v) || v.length === 0) return '-';
          return _.map(v, function (item) { return $scope.formatTargetChip(item); }).join(', ');
        }
        return String(v);
      };
    }
  };
});
