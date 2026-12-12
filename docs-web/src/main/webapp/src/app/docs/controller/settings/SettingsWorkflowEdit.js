
'use strict';

/**
 * Settings workflow edition page controller.
 */
angular.module('docs').controller('SettingsWorkflowEdit', function($scope, $dialog, $state, $stateParams, Restangular, $translate, $q) {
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
      _orgLevel: '2',
      _jobRank: '6',
      _groupManagerName: ''
    };
    $scope.updateTransitions(step);
    $scope.workflow.steps.push(step);
  };

  $scope.getUserPickerFields = function () {
    return _.filter(($scope.workflow && $scope.workflow.form_fields) || [], function (f) {
      return f.type === 'USER_PICKER' && f.key;
    });
  };

  $scope.onTargetModeChange = function (step) {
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
      var pickers = $scope.getUserPickerFields();
      step._formUserKey = step._formUserKey || (pickers.length > 0 ? pickers[0].key : '');
      step.target = step._formUserKey ? { type: 'FORM_USER', name: step._formUserKey } : null;
    } else {
      step.target = null;
    }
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
      }
      delete step._targetMode;
      delete step._formUserKey;
      delete step._orgLevel;
      delete step._jobRank;
      delete step._groupManagerName;
      step.allow_upload = !!step.allow_upload;
      step.require_upload = step.allow_upload && !!step.require_upload;
      step.skip_if_same_as_previous = idx > 0 && !!step.skip_if_same_as_previous;
      var isDynamicMgr = step.target && (step.target.type === 'DIRECT_MANAGER' || step.target.type === 'DEPARTMENT_MANAGER'
        || step.target.type === 'ORG_MANAGER' || step.target.type === 'RANK_MANAGER' || step.target.type === 'GROUP_MANAGER');
      step.skip_if_unassigned = isDynamicMgr && !!step.skip_if_unassigned;
      step.allow_reject = step.type === 'APPROVE' && !!step.allow_reject;
      step.allow_reassign = !!step.allow_reassign;
      step.form_fields = cleanFields(step.form_fields);
      _.each(step.transitions, function (transition) {
        delete transition.actionType;
      });
    });
    workflow.steps = JSON.stringify(workflow.steps);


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
        $state.go('settings.workflow.edit', { id: resp.id });
      } else {
        $state.go('settings.workflow');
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
          $state.go('settings.workflow');
        }, function() {
          $state.go('settings.workflow');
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
   * In edit mode, load the current workflow.
   */
  if ($scope.isEdit()) {
    Restangular.one('routemodel', $stateParams.id).get().then(function (data) {
      $scope.workflow = data;
      $scope.workflow.require_files = !!data.require_files;
      $scope.workflow.form_fields = data.form_fields || [];
      $scope.workflow.steps = JSON.parse(data.steps);
      _.each($scope.workflow.steps, function (step) {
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
        } else {
          step._targetMode = 'STATIC';
          step._formUserKey = '';
        }
        if (!step.transitions) {
          // Patch for old route models
          $scope.updateTransitions(step);
        }
      });
    });
  } else {
    $scope.workflow = {
      category: '',
      header: '',
      footer: '',
      require_files: false,
      form_fields: [],
      steps: []
    };
    $scope.addStep();
  }
});