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
      'SELECT', 'CHECKBOX_GROUP', 'CHECKBOX', 'USER_PICKER'
    ],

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
          default: {
            if (f.required && (!v || !String(v).trim())) {
              return $translate.instant('workflow_form.err_required', { label: f.label });
            }
            break;
          }
        }
      }
      return null;
    }
  };
})

.directive('workflowFormBuilder', function (WorkflowFormService) {
  return {
    restrict: 'E',
    scope: {
      fields: '=',
      titleKey: '@'
    },
    template:
      '<div class="workflow-form-builder">'
      + '  <div ng-repeat="f in fields track by $index" style="background: #fafafa; border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 10px; margin-bottom: 8px;">'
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
      + '  </div>'
      + '  <button type="button" class="btn btn-xs btn-default" ng-click="addField()">'
      + '    <span class="fas fa-plus text-primary"></span> {{ \'workflow_form.add_field\' | translate }}'
      + '  </button>'
      + '</div>',
    link: function ($scope) {
      $scope.fieldTypes = WorkflowFormService.FIELD_TYPES;
      if (!$scope.fields) {
        $scope.fields = [];
      }

      var initOptionsText = function () {
        _.each($scope.fields || [], function (f) {
          if ((f.type === 'SELECT' || f.type === 'CHECKBOX_GROUP') && f._optionsText === undefined) {
            f._optionsText = (f.options || []).join('\n');
          }
        });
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

.directive('workflowFormRenderer', function ($rootScope, Restangular, $translate) {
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
      + '  <table class="table table-condensed table-bordered" ng-if="isReadonly()" style="margin-bottom: 10px; background: #fff;">'
      + '    <tbody>'
      + '      <tr ng-repeat="f in fields">'
      + '        <th style="width: 30%; background: #f8fafc; font-weight: 600;">{{ f.label }}</th>'
      + '        <td style="white-space: pre-wrap;">{{ formatValue(f) }}</td>'
      + '      </tr>'
      + '    </tbody>'
      + '  </table>'
      /* EDITABLE MODE */
      + '  <div ng-if="!isReadonly()" ng-class="{ \'text-left\': isCompact() }">'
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
      /* DATETIME_RANGE */
      + '      <div ng-if="f.type === \'DATETIME_RANGE\'">'
      + '        <div ng-if="!isCompact()" class="input-group">'
      + '          <input type="datetime-local" class="form-control" ng-model="data[f.key].start" onchange="if(this.value){this.blur();}" />'
      + '          <span class="input-group-addon">~</span>'
      + '          <input type="datetime-local" class="form-control" ng-model="data[f.key].end" onchange="if(this.value){this.blur();}" />'
      + '        </div>'
      + '        <div ng-if="isCompact()">'
      + '          <input type="datetime-local" class="form-control input-sm" ng-model="data[f.key].start" onchange="if(this.value){this.blur();}" style="margin-bottom: 4px;" />'
      + '          <input type="datetime-local" class="form-control input-sm" ng-model="data[f.key].end" onchange="if(this.value){this.blur();}" />'
      + '        </div>'
      + '      </div>'
      /* SELECT */
      + '      <select ng-if="f.type === \'SELECT\'" class="form-control" ng-class="{ \'input-sm\': isCompact() }" ng-model="data[f.key]" onchange="this.blur();">'
      + '        <option value="" disabled hidden>{{ \'workflow_form.select_placeholder\' | translate }}</option>'
      + '        <option ng-repeat="opt in f.options" value="{{ opt }}">{{ opt }}</option>'
      + '      </select>'
      /* CHECKBOX_GROUP */
      + '      <div ng-if="f.type === \'CHECKBOX_GROUP\'" style="padding: 4px 8px; border: 1px solid #ddd; border-radius: 4px; background: #fff;">'
      + '        <label class="checkbox-inline" ng-repeat="opt in f.options" style="margin-left: 0; margin-right: 12px; font-weight: normal;">'
      + '          <input type="checkbox" ng-model="data[f.key][opt]" /> {{ opt }}'
      + '        </label>'
      + '      </div>'
      /* CHECKBOX */
      + '      <div ng-if="f.type === \'CHECKBOX\'" class="checkbox" style="margin-top: 2px; margin-bottom: 2px;">'
      + '        <label><input type="checkbox" ng-model="data[f.key]" /> {{ f.placeholder || f.label }}</label>'
      + '      </div>'
      /* USER_PICKER */
      + '      <select ng-if="f.type === \'USER_PICKER\'" class="form-control" ng-class="{ \'input-sm\': isCompact() }" ng-model="data[f.key]" onchange="this.blur();">'
      + '        <option value="" disabled hidden>{{ \'workflow_form.select_user_placeholder\' | translate }}</option>'
      + '        <option ng-repeat="u in activeUsers" value="{{ u.name }}">{{ u.name }}</option>'
      + '      </select>'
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

      var ensureDataObjects = function () {
        if ($scope.isReadonly() || !$scope.fields) return;
        if (!$scope.data) $scope.data = {};
        var needsUsers = false;
        _.each($scope.fields, function (f) {
          if ((f.type === 'DATE_RANGE' || f.type === 'DATETIME_RANGE') && !angular.isObject($scope.data[f.key])) {
            $scope.data[f.key] = { start: null, end: null };
          } else if (f.type === 'CHECKBOX_GROUP' && !angular.isObject($scope.data[f.key])) {
            $scope.data[f.key] = {};
          } else if (f.type === 'USER_PICKER') {
            needsUsers = true;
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
        return String(v);
      };
    }
  };
});
