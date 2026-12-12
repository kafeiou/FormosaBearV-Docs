'use strict';

/**
 * Settings workflow page controller.
 */
angular.module('docs').controller('SettingsWorkflow', function($scope, $state, Restangular, WorkflowPickerStorage) {
  $scope.filter = { query: '', category: '' };
  $scope.categories = [];

  /**
   * Load workflows from server.
   */
  $scope.loadWorkflows = function() {
    Restangular.one('routemodel').get({
      sort_column: 1,
      asc: true
    }).then(function(data) {
      $scope.workflows = data.routemodels || [];
      $scope.categories = WorkflowPickerStorage.extractCategories($scope.workflows);
    });
  };
  
  $scope.loadWorkflows();

  $scope.matchesWorkflowFilter = function(wf) {
    if (!wf) return false;
    var cat = (wf.category || '').trim();
    if ($scope.filter.category === '__uncategorized__') {
      if (cat !== '') return false;
    } else if ($scope.filter.category) {
      if (cat !== $scope.filter.category) return false;
    }
    var q = ($scope.filter.query || '').trim().toLowerCase();
    if (q) {
      var hay = ((wf.name || '') + ' ' + cat).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  };
  
  /**
   * Edit a workflow.
   */
  $scope.editWorkflow = function(workflow) {
    $state.go('settings.workflow.edit', { id: workflow.id });
  };
});