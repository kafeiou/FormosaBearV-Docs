
'use strict';

/**
 * Settings workflow edition page controller.
 */
angular.module('docs').controller('SettingsWorkflowEdit', function($scope, $rootScope, $dialog, $uibModal, $state, $stateParams, Restangular, $translate, $q, $window, UserTargetDirectory) {
  /**
   * UI sortable options.
   */
  $scope.sortableOptions = {
    forceHelperSize: true,
    forcePlaceholderSize: true,
    tolerance: 'pointer',
    handle: '.handle'
  };

  $scope.allTargets = [];
  $scope.allGroups = [];
  $scope.loadAllTargets = function() {
    Restangular.one('acl/target/search')
      .get({ search: '' })
      .then(function(data) {
        var output = [];
        output.push.apply(output, _.map(data.users, function(user) {
          user.type = 'USER';
          return user;
        }));
        var groups = _.map(data.groups, function(group) {
          group.type = 'GROUP';
          return group;
        });
        output.push.apply(output, groups);
        $scope.allTargets = output;
        $scope.allGroups = groups;
      });
  };
  $scope.loadAllTargets();

  /**
   * Auto-complete on ACL target.
   */
  $scope.getTargetAclTypeahead = function($viewValue) {
    var deferred = $q.defer();
    Restangular.one('acl/target/search')
      .get({
        search: $viewValue || ''
      }).then(function(data) {
      var output = [];

      // Add the type to use later
      output.push.apply(output,  _.map(data.users, function(user) {
        user.type = 'USER';
        return user;
      }));
      output.push.apply(output, _.map(data.groups, function(group) {
        group.type = 'GROUP';
        return group;
      }));

      // Send the data to the typeahead directive
      deferred.resolve(output, true);
    });
    return deferred.promise;
  };

  /**
   * Add a workflow step.
   */
  $scope.addStep = function () {
    var step = {
      type: 'VALIDATE',
      allow_upload: false,
      require_upload: false,
      skip_if_same_as_previous: false,
      skip_if_unassigned: false,
      allow_reject: false,
      allow_reassign: false,
      form_fields: [],
      _targetMode: 'STATIC',
      _formUserKey: '',
      _formTargetsKey: '',
      _orgLevel: '2',
      _jobRank: '6',
      _groupManagerName: '',
      multi_mode: 'PARALLEL',
      parallel_mode: 'ALL',
      group_expand_mode: 'GROUP_MANAGER',
      _showRules: false,
      _stepCondLogic: 'AND',
      _stepCondClauses: [],
      _targetRules: [],
      _availFields: [],
      _userPickerFields: [],
      _targetPickerFields: []
    };
    $scope.updateTransitions(step);
    $scope.workflow.steps.push(step);
    $scope.rebuildStepFieldCaches();
  };

  $scope.CONDITION_OPERATORS = [
    'EQ', 'NEQ', 'GT', 'GTE', 'LT', 'LTE', 'CONTAINS', 'NOT_CONTAINS', 'IS_EMPTY', 'IS_NOT_EMPTY'
  ];

  $scope.rebuildStepFieldCaches = function () {
    if (!$scope.workflow || !$scope.workflow.steps) return;
    var initFields = [];
    _.each($scope.workflow.form_fields || [], function (f) {
      if (f && f.key && f.type !== 'GRID') initFields.push({ key: f.key, label: f.label || f.key, type: f.type });
    });
    var cumulative = initFields.slice();
    _.each($scope.workflow.steps, function (step, idx) {
      var avail = cumulative.slice();
      step._availFields = avail;
      step._userPickerFields = _.filter(avail, function (f) { return f.type === 'USER_PICKER'; });
      step._targetPickerFields = _.filter(avail, function (f) { return f.type === 'TARGET_PICKER'; });
      _.each(step.form_fields || [], function (sf) {
        if (sf && sf.key && sf.type !== 'GRID') {
          cumulative.push({ key: sf.key, label: (sf.label || sf.key) + ' [' + (step.name || ('#' + (idx + 1))) + ']', type: sf.type });
        }
      });
    });
  };

  $scope.$watch(function () {
    if (!$scope.workflow) return '';
    var sig = _.map($scope.workflow.form_fields || [], function (f) { return (f.key || '') + ':' + (f.type || '') + ':' + (f.label || ''); }).join('|');
    sig += '||' + _.map($scope.workflow.steps || [], function (s) {
      return (s.name || '') + '(' + _.map(s.form_fields || [], function (f) { return (f.key || '') + ':' + (f.type || ''); }).join(',') + ')';
    }).join('|');
    return sig;
  }, function () {
    $scope.rebuildStepFieldCaches();
  });

  $scope.getAvailableFieldsForStep = function (stepIdx) {
    var steps = ($scope.workflow && $scope.workflow.steps) || [];
    if (typeof stepIdx === 'number' && steps[stepIdx] && steps[stepIdx]._availFields) {
      return steps[stepIdx]._availFields;
    }
    return [];
  };

  $scope.getUserPickerFields = function (stepIdx) {
    var steps = ($scope.workflow && $scope.workflow.steps) || [];
    if (typeof stepIdx === 'number' && steps[stepIdx] && steps[stepIdx]._userPickerFields) {
      return steps[stepIdx]._userPickerFields;
    }
    return [];
  };

  $scope.getTargetPickerFields = function (stepIdx) {
    var steps = ($scope.workflow && $scope.workflow.steps) || [];
    if (typeof stepIdx === 'number' && steps[stepIdx] && steps[stepIdx]._targetPickerFields) {
      return steps[stepIdx]._targetPickerFields;
    }
    return [];
  };

  $scope.getStepRulesCount = function (step) {
    if (!step) return 0;
    var c = (step._stepCondClauses && step._stepCondClauses.length > 0) ? 1 : 0;
    return c + ((step._targetRules && step._targetRules.length) || 0);
  };

  $scope.addStepCondClause = function (step, stepIdx) {
    if (!step._stepCondClauses) step._stepCondClauses = [];
    var avail = $scope.getAvailableFieldsForStep(stepIdx);
    step._stepCondClauses.push({
      field: avail.length > 0 ? avail[0].key : '',
      operator: 'EQ',
      value: ''
    });
  };

  $scope.removeStepCondClause = function (step, idx) {
    step._stepCondClauses.splice(idx, 1);
  };

  $scope.addTargetRule = function (step, stepIdx) {
    if (!step._targetRules) step._targetRules = [];
    var avail = $scope.getAvailableFieldsForStep(stepIdx);
    step._targetRules.push({
      logic: 'AND',
      clauses: [{ field: avail.length > 0 ? avail[0].key : '', operator: 'EQ', value: '' }],
      _targetMode: 'STATIC',
      target: null,
      _orgLevel: '2',
      _jobRank: '6',
      _groupManagerName: '',
      _formUserKey: '',
      _formTargetsKey: ''
    });
  };

  $scope.removeTargetRule = function (step, idx) {
    step._targetRules.splice(idx, 1);
  };

  $scope.addRuleClause = function (rule, stepIdx) {
    if (!rule.clauses) rule.clauses = [];
    var avail = $scope.getAvailableFieldsForStep(stepIdx);
    rule.clauses.push({ field: avail.length > 0 ? avail[0].key : '', operator: 'EQ', value: '' });
  };

  $scope.removeRuleClause = function (rule, idx) {
    rule.clauses.splice(idx, 1);
  };

  $scope.onRuleTargetModeChange = function (rule, stepIdx) {
    if (rule._targetMode === 'DIRECT_MANAGER') {
      rule.target = { type: 'DIRECT_MANAGER', name: 'DIRECT_MANAGER' };
    } else if (rule._targetMode === 'ORG_MANAGER') {
      rule._orgLevel = rule._orgLevel || '2';
      rule.target = { type: 'ORG_MANAGER', name: String(rule._orgLevel) };
    } else if (rule._targetMode === 'RANK_MANAGER') {
      rule._jobRank = rule._jobRank || '6';
      rule.target = { type: 'RANK_MANAGER', name: String(rule._jobRank) };
    } else if (rule._targetMode === 'GROUP_MANAGER') {
      rule._groupManagerName = rule._groupManagerName || '';
      rule.target = rule._groupManagerName ? { type: 'GROUP_MANAGER', name: rule._groupManagerName } : null;
    } else if (rule._targetMode === 'FORM_USER') {
      var up = $scope.getUserPickerFields(stepIdx);
      rule._formUserKey = rule._formUserKey || (up.length > 0 ? up[0].key : '');
      rule.target = rule._formUserKey ? { type: 'FORM_USER', name: rule._formUserKey } : null;
    } else if (rule._targetMode === 'FORM_TARGETS') {
      var tp = $scope.getTargetPickerFields(stepIdx);
      rule._formTargetsKey = rule._formTargetsKey || (tp.length > 0 ? tp[0].key : '');
      rule.target = rule._formTargetsKey ? { type: 'FORM_TARGETS', name: rule._formTargetsKey } : null;
    } else {
      rule.target = null;
    }
  };

  $scope.onTargetModeChange = function (step, stepIdx) {
    if (step._targetMode === 'DIRECT_MANAGER') {
      step.target = { type: 'DIRECT_MANAGER', name: 'DIRECT_MANAGER' };
    } else if (step._targetMode === 'ORG_MANAGER') {
      step._orgLevel = step._orgLevel || '2';
      step.target = { type: 'ORG_MANAGER', name: String(step._orgLevel) };
    } else if (step._targetMode === 'RANK_MANAGER') {
      step._jobRank = step._jobRank || '6';
      step.target = { type: 'RANK_MANAGER', name: String(step._jobRank) };
    } else if (step._targetMode === 'GROUP_MANAGER') {
      step._groupManagerName = step._groupManagerName || '';
      step.target = step._groupManagerName ? { type: 'GROUP_MANAGER', name: step._groupManagerName } : null;
    } else if (step._targetMode === 'FORM_USER') {
      var pickers = $scope.getUserPickerFields(stepIdx);
      step._formUserKey = step._formUserKey || (pickers.length > 0 ? pickers[0].key : '');
      step.target = step._formUserKey ? { type: 'FORM_USER', name: step._formUserKey } : null;
    } else if (step._targetMode === 'FORM_TARGETS') {
      var tPickers = $scope.getTargetPickerFields(stepIdx);
      step._formTargetsKey = step._formTargetsKey || (tPickers.length > 0 ? tPickers[0].key : '');
      step.multi_mode = step.multi_mode || 'PARALLEL';
      step.parallel_mode = step.parallel_mode || 'ALL';
      step.group_expand_mode = step.group_expand_mode || 'GROUP_MANAGER';
      step.target = step._formTargetsKey ? { type: 'FORM_TARGETS', name: step._formTargetsKey } : null;
    } else {
      step.target = null;
    }
  };

  $scope.onFormTargetsKeyChange = function (step) {
    step.target = step._formTargetsKey ? { type: 'FORM_TARGETS', name: step._formTargetsKey } : null;
  };

  $scope.onOrgLevelTargetChange = function (step) {
    step.target = step._orgLevel ? { type: 'ORG_MANAGER', name: String(step._orgLevel) } : null;
  };

  $scope.onRankTargetChange = function (step) {
    step.target = step._jobRank ? { type: 'RANK_MANAGER', name: String(step._jobRank) } : null;
  };

  $scope.onGroupManagerTargetChange = function (step) {
    step.target = step._groupManagerName ? { type: 'GROUP_MANAGER', name: step._groupManagerName } : null;
  };

  $scope.onFormUserKeyChange = function (step) {
    step.target = step._formUserKey ? { type: 'FORM_USER', name: step._formUserKey } : null;
  };

  $scope.onAllowUploadChange = function (step) {
    if (!step.allow_upload) {
      step.require_upload = false;
    }
  };

  $scope.onRequireUploadChange = function (step) {
    if (step.require_upload) {
      step.allow_upload = true;
    }
  };

  /**
   * Returns true if in edit mode (false in add mode).
   */
  $scope.isEdit = function () {
    return $stateParams.id;
  };
  
  /**
   * Update the current workflow.
   */
  $scope.edit = function () {
    var promise = null;

    var cleanFields = function (list) {
      var res = [];
      _.each(list || [], function (f) {
        var copy = angular.copy(f);
        delete copy._optionsText;
        delete copy._editMode;
        delete copy._visMode;
        delete copy._editMap;
        delete copy._visMap;
        if (copy.type === 'GRID') {
          if (angular.isArray(copy.columns)) {
            _.each(copy.columns, function (col) {
              if (col) delete col._optionsText;
            });
          }
          if (copy.max_rows !== undefined && copy.max_rows !== null && copy.max_rows !== '') {
            copy.max_rows = Number(copy.max_rows);
          } else {
            copy.max_rows = 200;
          }
        }
        res.push(copy);
      });
      return res;
    };

    // Cleanup the workflow data
    var workflow = angular.copy($scope.workflow);
    workflow.category = workflow.category ? String(workflow.category).trim() : '';
    workflow.header = workflow.header ? String(workflow.header).trim() : '';
    workflow.footer = workflow.footer ? String(workflow.footer).trim() : '';
    workflow.require_files = !!workflow.require_files;
    workflow.api_enabled = !!workflow.api_enabled;
    workflow.api_slug = workflow.api_slug ? String(workflow.api_slug).trim().toLowerCase() : '';
    workflow.form_fields = JSON.stringify(cleanFields(workflow.form_fields));
    _.each(workflow.steps, function (step, idx) {
      if (step._targetMode === 'DIRECT_MANAGER') {
        step.target = { type: 'DIRECT_MANAGER', name: 'DIRECT_MANAGER' };
      } else if (step._targetMode === 'ORG_MANAGER') {
        step.target = { type: 'ORG_MANAGER', name: String(step._orgLevel || '2') };
      } else if (step._targetMode === 'RANK_MANAGER') {
        step.target = { type: 'RANK_MANAGER', name: String(step._jobRank || '6') };
      } else if (step._targetMode === 'GROUP_MANAGER') {
        step.target = { type: 'GROUP_MANAGER', name: step._groupManagerName || '' };
      } else if (step._targetMode === 'FORM_USER') {
        step.target = { type: 'FORM_USER', name: step._formUserKey || '' };
      } else if (step._targetMode === 'FORM_TARGETS') {
        step.target = { type: 'FORM_TARGETS', name: step._formTargetsKey || '' };
      } else if (step.target && step.target.type && step.target.name) {
        step.target = { type: step.target.type, name: step.target.name };
      }
      if (step._targetMode !== 'FORM_TARGETS') {
        delete step.multi_mode;
        delete step.parallel_mode;
        delete step.group_expand_mode;
      } else {
        step.multi_mode = step.multi_mode || 'PARALLEL';
        step.parallel_mode = step.parallel_mode || 'ALL';
        step.group_expand_mode = step.group_expand_mode || 'GROUP_MANAGER';
      }

      // Serialize step_condition
      var cleanClauses = function (clauses) {
        var out = [];
        _.each(clauses || [], function (c) {
          if (c && c.field && c.operator) {
            out.push({ field: String(c.field).trim(), operator: c.operator, value: c.value != null ? String(c.value).trim() : '' });
          }
        });
        return out;
      };
      var scClauses = cleanClauses(step._stepCondClauses);
      if (scClauses.length > 0) {
        step.step_condition = { logic: step._stepCondLogic || 'AND', clauses: scClauses };
      } else {
        delete step.step_condition;
      }

      // Serialize target_rules
      var cleanRules = [];
      _.each(step._targetRules || [], function (r) {
        var rClauses = cleanClauses(r.clauses);
        if (rClauses.length === 0) return;
        var rTarget = null;
        if (r._targetMode === 'DIRECT_MANAGER') {
          rTarget = { type: 'DIRECT_MANAGER', name: 'DIRECT_MANAGER' };
        } else if (r._targetMode === 'ORG_MANAGER') {
          rTarget = { type: 'ORG_MANAGER', name: String(r._orgLevel || '2') };
        } else if (r._targetMode === 'RANK_MANAGER') {
          rTarget = { type: 'RANK_MANAGER', name: String(r._jobRank || '6') };
        } else if (r._targetMode === 'GROUP_MANAGER') {
          rTarget = { type: 'GROUP_MANAGER', name: r._groupManagerName || '' };
        } else if (r._targetMode === 'FORM_USER') {
          rTarget = { type: 'FORM_USER', name: r._formUserKey || '' };
        } else if (r._targetMode === 'FORM_TARGETS') {
          rTarget = { type: 'FORM_TARGETS', name: r._formTargetsKey || '' };
        } else if (r.target && r.target.type && r.target.name) {
          rTarget = { type: r.target.type, name: r.target.name };
        }
        if (rTarget && rTarget.name) {
          cleanRules.push({
            condition: { logic: r.logic || 'AND', clauses: rClauses },
            target: rTarget
          });
        }
      });
      if (cleanRules.length > 0) {
        step.target_rules = cleanRules;
      } else {
        delete step.target_rules;
      }

      delete step._targetMode;
      delete step._formUserKey;
      delete step._formTargetsKey;
      delete step._orgLevel;
      delete step._jobRank;
      delete step._groupManagerName;
      delete step._showRules;
      delete step._stepCondLogic;
      delete step._stepCondClauses;
      delete step._targetRules;
      delete step._availFields;
      delete step._userPickerFields;
      delete step._targetPickerFields;
      step.allow_upload = !!step.allow_upload;
      step.require_upload = step.allow_upload && !!step.require_upload;
      step.skip_if_same_as_previous = idx > 0 && !!step.skip_if_same_as_previous;
      var isDynamicMgr = step.target && (step.target.type === 'DIRECT_MANAGER' || step.target.type === 'DEPARTMENT_MANAGER'
        || step.target.type === 'ORG_MANAGER' || step.target.type === 'RANK_MANAGER' || step.target.type === 'GROUP_MANAGER'
        || step.target.type === 'FORM_TARGETS');
      step.skip_if_unassigned = isDynamicMgr && !!step.skip_if_unassigned;
      step.allow_reject = step.type === 'APPROVE' && !!step.allow_reject;
      step.allow_reassign = !!step.allow_reassign;
      step.form_fields = cleanFields(step.form_fields);
      _.each(step.transitions, function (transition) {
        delete transition.actionType;
      });
    });
    workflow.steps = JSON.stringify(workflow.steps);
    var selectedEvents = [];
    _.each(['ROUTE_COMPLETED', 'ROUTE_REJECTED', 'ROUTE_CANCELLED', 'STEP_PROGRESS'], function (ev) {
      if ($scope.webhookEvents && $scope.webhookEvents[ev]) {
        selectedEvents.push(ev);
      }
    });
    workflow.webhook_url = workflow.webhook_url || '';
    workflow.webhook_secret = workflow.webhook_secret || '';
    workflow.webhook_events = selectedEvents.join(',');
    workflow.webhook_api_only = !!workflow.webhook_api_only;


    if ($scope.isEdit()) {
      promise = Restangular
        .one('routemodel', $stateParams.id)
        .post('', workflow);
    } else {
      promise = Restangular
        .one('routemodel')
        .put(workflow);
    }
    
    $scope.saveSuccess = false;
    $scope.saveError = '';
    promise.then(function (resp) {
      $scope.loadWorkflows();
      if ($scope.isEdit()) {
        $scope.saveSuccess = true;
        Restangular.one('routemodel', $stateParams.id).get().then(function (fresh) {
          $scope.workflow.version = fresh.version;
          $scope.workflow.header = fresh.header || '';
          $scope.workflow.footer = fresh.footer || '';
          if ($scope.editWorkflowForm) {
            $scope.editWorkflowForm.$setPristine();
          }
        });
      } else if (resp && resp.id) {
        $state.go('workflow.manage.edit', { id: resp.id });
      } else {
        $state.go('workflow.manage');
      }
    }, function (err) {
      $scope.saveError = (err && err.data && err.data.message) || $translate.instant('workflow_center.quick_start_error');
    });
  };

  /**
   * Delete the current workflow.
   */
  $scope.remove = function () {
    var title = $translate.instant('settings.workflow.edit.delete_workflow_title');
    var msg = $translate.instant('settings.workflow.edit.delete_workflow_message');
    var btns = [
      { result:'cancel', label: $translate.instant('cancel') },
      { result:'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }
    ];

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        Restangular.one('routemodel', $stateParams.id).remove().then(function () {
          $scope.loadWorkflows();
          $state.go('workflow.manage');
        }, function() {
          $state.go('workflow.manage');
        });
      }
    });
  };

  /**
   * Remove a route step.
   */
  $scope.removeStep = function (step) {
    $scope.workflow.steps.splice($scope.workflow.steps.indexOf(step), 1);
  };

  /**
   * Update transitions on a step.
   */
  $scope.updateTransitions = function (step) {
    if (step.type === 'VALIDATE') {
      step.allow_reject = false;
      step.transitions = [{
        name: 'VALIDATED',
        actions: [],
        actionType: 'ADD_TAG'
      }];
    } else if (step.type === 'APPROVE') {
      step.allow_reject = true;
      step.transitions = [{
        name: 'APPROVED',
        actions: [],
        actionType: 'ADD_TAG'
      }, {
        name: 'REJECTED',
        actions: [],
        actionType: 'ADD_TAG'
      }];
    }
  };

  /**
   * Add an action.
   */
  $scope.addAction = function (transition) {
    if (_.isUndefined(transition.actionType)) {
      return;
    }

    transition.actions.push({
      type: transition.actionType
    });
  };

  /**
   * Remove an action.
   */
  $scope.removeAction = function (actions, action) {
    actions.splice(actions.indexOf(action), 1);
  };

  // Fetch tags
  Restangular.one('tag/list').get().then(function(data) {
    $scope.tags = data.tags;
  });

  /**
   * Export the current workflow model as a downloadable JSON file.
   */
  /**
   * Open the live API Integration Guide modal (dynamically fetched from latest saved RouteModel).
   */
  $scope.openApiGuideModal = function () {
    if (!$scope.isEdit()) {
      return;
    }
    var modelId = $stateParams.id;
    $uibModal.open({
      templateUrl: 'partial/docs/settings.workflow.apiguide.html',
      size: 'lg',
      controller: function ($scope, $uibModalInstance, $timeout, Restangular) {
        $scope.loading = true;
        $scope.spec = null;
        $scope.ui = {
          mode: 'self',       // 'self' | 'on_behalf'
          contentType: 'json', // 'json' | 'multipart'
          lang: 'curl',       // 'curl' | 'java' | 'python' | 'js'
          copied: false
        };
        $scope.snippet = '';

        var getBaseUrl = function () {
          return window.location.origin + window.location.pathname.replace(/\/[^\/]*$/, '');
        };

        $scope.rebuildSnippet = function () {
          if (!$scope.spec) return;
          var base = getBaseUrl();
          var url = base + $scope.spec.trigger_path;
          var payload = angular.copy($scope.spec.sample_payload || {});
          if ($scope.ui.mode === 'on_behalf') {
            payload.initiator_username = 'alice_chang';
          } else {
            delete payload.initiator_username;
          }
          var prettyJson = JSON.stringify(payload, null, 2);
          var compactJson = JSON.stringify(payload);
          var isMp = $scope.ui.contentType === 'multipart';

          if ($scope.ui.lang === 'curl') {
            if (!isMp) {
              $scope.snippet = 'curl -X POST "' + url + '" \\\n'
                + '  -H "Authorization: Bearer fbv_YOUR_API_KEY" \\\n'
                + '  -H "Content-Type: application/json" \\\n'
                + '  -d \'' + prettyJson + '\'';
            } else {
              $scope.snippet = 'curl -X POST "' + url + '" \\\n'
                + '  -H "Authorization: Bearer fbv_YOUR_API_KEY" \\\n'
                + '  -F \'payload=' + compactJson + '\' \\\n'
                + '  -F "files=@./attachment.pdf"';
            }
          } else if ($scope.ui.lang === 'java') {
            $scope.snippet = '// Using standalone FormosaBearWorkflowClient (JDK 21, zero dependencies):\n'
              + 'java -jar formosabearv-workflow-client.jar \\\n'
              + '  --url "' + base + '" \\\n'
              + '  --api-key "fbv_YOUR_API_KEY" \\\n'
              + '  --trigger "' + ($scope.spec.api_slug || $scope.spec.id) + '" \\\n'
              + ($scope.ui.mode === 'on_behalf' ? '  --initiator "alice_chang" \\\n' : '')
              + '  --title "' + (payload.title || 'API Request') + '" \\\n'
              + '  --form-json \'' + JSON.stringify($scope.spec.sample_form_data || {}) + '\''
              + (isMp ? ' \\\n  --file "./attachment.pdf"' : '');
          } else if ($scope.ui.lang === 'python') {
            if (!isMp) {
              $scope.snippet = 'import requests\n\n'
                + 'resp = requests.post(\n'
                + '    "' + url + '",\n'
                + '    headers={"Authorization": "Bearer fbv_YOUR_API_KEY"},\n'
                + '    json=' + prettyJson + ',\n'
                + ')\nprint(resp.status_code, resp.json())';
            } else {
              $scope.snippet = 'import json, requests\n\n'
                + 'payload = ' + prettyJson + '\n'
                + 'with open("attachment.pdf", "rb") as f:\n'
                + '    resp = requests.post(\n'
                + '        "' + url + '",\n'
                + '        headers={"Authorization": "Bearer fbv_YOUR_API_KEY"},\n'
                + '        data={"payload": json.dumps(payload)},\n'
                + '        files=[("files", ("attachment.pdf", f, "application/pdf"))],\n'
                + '    )\nprint(resp.status_code, resp.json())';
            }
          } else {
            if (!isMp) {
              $scope.snippet = 'const resp = await fetch("' + url + '", {\n'
                + '  method: "POST",\n'
                + '  headers: {\n'
                + '    "Authorization": "Bearer fbv_YOUR_API_KEY",\n'
                + '    "Content-Type": "application/json"\n'
                + '  },\n'
                + '  body: JSON.stringify(' + prettyJson + ')\n'
                + '});\nconsole.log(await resp.json());';
            } else {
              $scope.snippet = 'const fd = new FormData();\n'
                + 'fd.append("payload", JSON.stringify(' + prettyJson + '));\n'
                + 'fd.append("files", fileInput.files[0]);\n'
                + 'const resp = await fetch("' + url + '", {\n'
                + '  method: "POST",\n'
                + '  headers: { "Authorization": "Bearer fbv_YOUR_API_KEY" },\n'
                + '  body: fd\n'
                + '});\nconsole.log(await resp.json());';
            }
          }
        };

        $scope.copySnippet = function () {
          if (!$scope.snippet) return;
          var done = function () {
            $scope.ui.copied = true;
            $timeout(function () { $scope.ui.copied = false; }, 1800);
          };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText($scope.snippet).then(function () { $scope.$applyAsync(done); });
          } else {
            var ta = document.createElement('textarea');
            ta.value = $scope.snippet;
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); done(); } finally { document.body.removeChild(ta); }
          }
        };

        $scope.getOpenApiUrl = function () {
          return '../api/routemodel/' + encodeURIComponent(modelId) + '/api-spec?format=openapi';
        };

        $scope.close = function () {
          $uibModalInstance.dismiss('close');
        };

        Restangular.one('routemodel', modelId).one('api-spec').get().then(function (data) {
          $scope.spec = data;
          if (data.require_files) {
            $scope.ui.contentType = 'multipart';
          }
          $scope.loading = false;
          $scope.rebuildSnippet();
        }, function () {
          $scope.loading = false;
        });
      }
    });
  };

  $scope.exportWorkflowJson = function () {
    if (!$scope.isEdit()) {
      return;
    }
    $window.location.href = '../api/routemodel/' + encodeURIComponent($stateParams.id) + '/export';
  };

  $scope.importMeta = null;
  $scope.missingStepMap = {};
  $scope.isRecheckingTargets = false;
  $scope.recheckAllResolved = false;

  var updateMissingStepMap = function (missingList) {
    var map = {};
    _.each(missingList || [], function (item) {
      if (angular.isNumber(item.step_index)) {
        map[item.step_index] = true;
      }
    });
    $scope.missingStepMap = map;
  };

  var buildPreviewPayload = function () {
    var wf = angular.copy($scope.workflow);
    var serializedSteps = [];
    _.each(wf.steps || [], function (s) {
      var step = angular.copy(s);
      if (step._targetMode === 'DIRECT_MANAGER') {
        step.target = { type: 'DIRECT_MANAGER', name: 'DIRECT_MANAGER' };
      } else if (step._targetMode === 'ORG_MANAGER') {
        step.target = { type: 'ORG_MANAGER', name: String(step._orgLevel || '2') };
      } else if (step._targetMode === 'RANK_MANAGER') {
        step.target = { type: 'RANK_MANAGER', name: String(step._jobRank || '6') };
      } else if (step._targetMode === 'GROUP_MANAGER') {
        step.target = { type: 'GROUP_MANAGER', name: step._groupManagerName || '' };
      } else if (step._targetMode === 'FORM_USER') {
        step.target = { type: 'FORM_USER', name: step._formUserKey || '' };
      } else if (step._targetMode === 'FORM_TARGETS') {
        step.target = { type: 'FORM_TARGETS', name: step._formTargetsKey || '' };
      } else if (step.target && step.target.type && step.target.name) {
        step.target = { type: step.target.type, name: step.target.name };
      }
      var cleanRules = [];
      _.each(step._targetRules || [], function (r) {
        var rTarget = null;
        if (r._targetMode === 'DIRECT_MANAGER') rTarget = { type: 'DIRECT_MANAGER', name: 'DIRECT_MANAGER' };
        else if (r._targetMode === 'ORG_MANAGER') rTarget = { type: 'ORG_MANAGER', name: String(r._orgLevel || '2') };
        else if (r._targetMode === 'RANK_MANAGER') rTarget = { type: 'RANK_MANAGER', name: String(r._jobRank || '6') };
        else if (r._targetMode === 'GROUP_MANAGER') rTarget = { type: 'GROUP_MANAGER', name: r._groupManagerName || '' };
        else if (r._targetMode === 'FORM_USER') rTarget = { type: 'FORM_USER', name: r._formUserKey || '' };
        else if (r._targetMode === 'FORM_TARGETS') rTarget = { type: 'FORM_TARGETS', name: r._formTargetsKey || '' };
        else if (r.target && r.target.type && r.target.name) rTarget = { type: r.target.type, name: r.target.name };
        if (rTarget && rTarget.name) {
          cleanRules.push({ condition: { logic: r.logic || 'AND', clauses: r.clauses || [] }, target: rTarget });
        }
      });
      if (cleanRules.length > 0) {
        step.target_rules = cleanRules;
      } else {
        delete step.target_rules;
      }
      serializedSteps.push(step);
    });
    return JSON.stringify({
      schema_version: 1,
      workflow: {
        name: wf.name || 'Imported Workflow',
        category: wf.category || '',
        header: wf.header || '',
        footer: wf.footer || '',
        require_files: !!wf.require_files,
        form_fields: wf.form_fields || [],
        steps: serializedSteps
      }
    });
  };

  /**
   * Refresh users/groups directory and re-validate current draft targets without re-uploading JSON.
   */
  $scope.recheckImportTargets = function () {
    $scope.isRecheckingTargets = true;
    $scope.recheckAllResolved = false;
    UserTargetDirectory.invalidate();
    $scope.loadAllTargets();
    Restangular.one('routemodel/import/preview').post('', { json: buildPreviewPayload() }).then(function (preview) {
      $scope.isRecheckingTargets = false;
      if (!$scope.importMeta) {
        $scope.importMeta = { file_name: '' };
      }
      $scope.importMeta.name_conflict = !!preview.name_conflict;
      $scope.importMeta.missing_targets = preview.missing_targets || [];
      updateMissingStepMap($scope.importMeta.missing_targets);
      if ($scope.importMeta.missing_targets.length === 0) {
        $scope.recheckAllResolved = true;
      }
    }, function () {
      $scope.isRecheckingTargets = false;
    });
  };

  var hydrateSteps = function (rawSteps) {
    var parsedSteps = angular.isArray(rawSteps) ? angular.copy(rawSteps) : JSON.parse(rawSteps || '[]');
    _.each(parsedSteps, function (step) {
      step.allow_upload = !!step.allow_upload;
      step.require_upload = !!step.require_upload;
      step.skip_if_same_as_previous = !!step.skip_if_same_as_previous;
      step.skip_if_unassigned = !!step.skip_if_unassigned;
      step.allow_reject = step.type === 'APPROVE' ? (step.allow_reject !== false) : false;
      step.allow_reassign = !!step.allow_reassign;
      step.form_fields = step.form_fields || [];
      step._orgLevel = '2';
      step._jobRank = '6';
      step._groupManagerName = '';
      step._formTargetsKey = '';
      step.multi_mode = step.multi_mode || 'PARALLEL';
      step.parallel_mode = step.parallel_mode || 'ALL';
      step.group_expand_mode = step.group_expand_mode || 'GROUP_MANAGER';
      if (step.target && step.target.type === 'DIRECT_MANAGER') {
        step._targetMode = 'DIRECT_MANAGER';
        step._formUserKey = '';
      } else if (step.target && step.target.type === 'DEPARTMENT_MANAGER') {
        step._targetMode = 'ORG_MANAGER';
        step._orgLevel = '2';
        step._formUserKey = '';
      } else if (step.target && step.target.type === 'ORG_MANAGER') {
        step._targetMode = 'ORG_MANAGER';
        step._orgLevel = String(step.target.name || '2');
        step._formUserKey = '';
      } else if (step.target && step.target.type === 'RANK_MANAGER') {
        step._targetMode = 'RANK_MANAGER';
        step._jobRank = String(step.target.name || '6');
        step._formUserKey = '';
      } else if (step.target && step.target.type === 'GROUP_MANAGER') {
        step._targetMode = 'GROUP_MANAGER';
        step._groupManagerName = step.target.name || '';
        step._formUserKey = '';
      } else if (step.target && step.target.type === 'FORM_USER') {
        step._targetMode = 'FORM_USER';
        step._formUserKey = step.target.name || '';
      } else if (step.target && step.target.type === 'FORM_TARGETS') {
        step._targetMode = 'FORM_TARGETS';
        step._formTargetsKey = step.target.name || '';
        step._formUserKey = '';
      } else {
        step._targetMode = 'STATIC';
        step._formUserKey = '';
      }

      step._stepCondLogic = (step.step_condition && step.step_condition.logic) || 'AND';
      step._stepCondClauses = (step.step_condition && angular.isArray(step.step_condition.clauses))
        ? angular.copy(step.step_condition.clauses) : [];
      step._targetRules = [];
      _.each(step.target_rules || [], function (r) {
        var rt = r.target || {};
        var uiRule = {
          logic: (r.condition && r.condition.logic) || 'AND',
          clauses: (r.condition && angular.isArray(r.condition.clauses)) ? angular.copy(r.condition.clauses) : [],
          _targetMode: 'STATIC',
          target: null,
          _orgLevel: '2',
          _jobRank: '6',
          _groupManagerName: '',
          _formUserKey: '',
          _formTargetsKey: ''
        };
        if (rt.type === 'DIRECT_MANAGER') {
          uiRule._targetMode = 'DIRECT_MANAGER';
        } else if (rt.type === 'ORG_MANAGER' || rt.type === 'DEPARTMENT_MANAGER') {
          uiRule._targetMode = 'ORG_MANAGER';
          uiRule._orgLevel = rt.type === 'DEPARTMENT_MANAGER' ? '2' : String(rt.name || '2');
        } else if (rt.type === 'RANK_MANAGER') {
          uiRule._targetMode = 'RANK_MANAGER';
          uiRule._jobRank = String(rt.name || '6');
        } else if (rt.type === 'GROUP_MANAGER') {
          uiRule._targetMode = 'GROUP_MANAGER';
          uiRule._groupManagerName = rt.name || '';
        } else if (rt.type === 'FORM_USER') {
          uiRule._targetMode = 'FORM_USER';
          uiRule._formUserKey = rt.name || '';
        } else if (rt.type === 'FORM_TARGETS') {
          uiRule._targetMode = 'FORM_TARGETS';
          uiRule._formTargetsKey = rt.name || '';
        } else {
          uiRule._targetMode = 'STATIC';
          uiRule.target = { type: rt.type, name: rt.name };
        }
        step._targetRules.push(uiRule);
      });
      step._showRules = false;
      if (!step.transitions) {
        $scope.updateTransitions(step);
      }
    });
    return parsedSteps;
  };

  var applyPendingImportIfPresent = function () {
    var pending = $rootScope._pendingWorkflowImport;
    if (!pending || !pending.workflow) {
      return false;
    }
    $rootScope._pendingWorkflowImport = null;
    var wf = pending.workflow;
    $scope.workflow = {
      name: pending.suggested_name || wf.name || '',
      category: wf.category || '',
      header: wf.header || '',
      footer: wf.footer || '',
      require_files: !!wf.require_files,
      api_enabled: false,
      api_slug: wf.api_slug || '',
      form_fields: angular.copy(wf.form_fields || []),
      steps: hydrateSteps(wf.steps || [])
    };
    $scope.importMeta = {
      file_name: pending.file_name || '',
      name_conflict: !!pending.name_conflict,
      api_slug_conflict: !!pending.api_slug_conflict,
      original_api_slug: pending.original_api_slug || '',
      missing_targets: angular.copy(pending.missing_targets || [])
    };
    $scope.recheckAllResolved = false;
    updateMissingStepMap($scope.importMeta.missing_targets);
    $scope.rebuildStepFieldCaches();
    return true;
  };

  $scope.webhookUi = {
    showSecret: false,
    testing: false,
    testResult: null
  };
  $scope.webhookEvents = {
    ROUTE_COMPLETED: true,
    ROUTE_REJECTED: true,
    ROUTE_CANCELLED: true,
    STEP_PROGRESS: false
  };

  var syncWebhookEventsFromString = function (eventsStr) {
    var list = (eventsStr && eventsStr.trim())
      ? eventsStr.split(',')
      : ['ROUTE_COMPLETED', 'ROUTE_REJECTED', 'ROUTE_CANCELLED'];
    var map = {};
    _.each(list, function (e) { map[e.trim().toUpperCase()] = true; });
    $scope.webhookEvents = {
      ROUTE_COMPLETED: !!map.ROUTE_COMPLETED,
      ROUTE_REJECTED: !!map.ROUTE_REJECTED,
      ROUTE_CANCELLED: !!map.ROUTE_CANCELLED,
      STEP_PROGRESS: !!map.STEP_PROGRESS
    };
  };

  $scope.generateWebhookSecret = function () {
    var chars = 'abcdef0123456789';
    var out = 'whsec_';
    for (var i = 0; i < 40; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    $scope.workflow.webhook_secret = out;
    $scope.webhookUi.showSecret = true;
  };

  $scope.testWebhook = function () {
    if (!$scope.isEdit() || !$scope.workflow.webhook_url) {
      return;
    }
    $scope.webhookUi.testing = true;
    $scope.webhookUi.testResult = null;
    Restangular.one('routemodel', $stateParams.id).one('webhook').post('test', {
      webhook_url: $scope.workflow.webhook_url,
      webhook_secret: $scope.workflow.webhook_secret || ''
    }).then(function (resp) {
      $scope.webhookUi.testing = false;
      $scope.webhookUi.testResult = resp;
    }, function (err) {
      $scope.webhookUi.testing = false;
      $scope.webhookUi.testResult = {
        status: 'FAILED',
        last_error: (err && err.data && err.data.message) || 'Test failed'
      };
    });
  };

  /**
   * In edit mode, load the current workflow.
   */
  if ($scope.isEdit()) {
    Restangular.one('routemodel', $stateParams.id).get().then(function (data) {
      $scope.workflow = data;
      $scope.workflow.require_files = !!data.require_files;
      $scope.workflow.api_enabled = !!data.api_enabled;
      $scope.workflow.api_slug = data.api_slug || '';
      $scope.workflow.webhook_url = data.webhook_url || '';
      $scope.workflow.webhook_secret = data.webhook_secret || '';
      $scope.workflow.webhook_api_only = !!data.webhook_api_only;
      syncWebhookEventsFromString(data.webhook_events);
      $scope.workflow.form_fields = data.form_fields || [];
      $scope.workflow.steps = hydrateSteps(data.steps);
      $scope.rebuildStepFieldCaches();
    });
  } else {
    if (!applyPendingImportIfPresent()) {
      $scope.workflow = {
        category: '',
        header: '',
        footer: '',
        require_files: false,
        api_enabled: false,
        api_slug: '',
        webhook_url: '',
        webhook_secret: '',
        webhook_api_only: false,
        form_fields: [],
        steps: []
      };
      syncWebhookEventsFromString('');
      $scope.addStep();
    }
    var unbindImport = $rootScope.$on('workflow:importLoaded', function () {
      applyPendingImportIfPresent();
    });
    $scope.$on('$destroy', unbindImport);
  }
});