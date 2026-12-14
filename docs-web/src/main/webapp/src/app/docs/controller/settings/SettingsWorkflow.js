'use strict';

/**
 * Settings workflow management controller with category filter, ACL chips, pagination, and JSON import.
 */
angular.module('docs').controller('SettingsWorkflow', function($scope, $rootScope, $state, $translate, $dialog, $timeout, Restangular, WorkflowPickerStorage) {
  $scope.workflows = [];
  $scope.filteredWorkflows = [];
  $scope.pagedWorkflows = [];
  $scope.filter = { query: '', category: '' };
  $scope.categories = [];
  $scope.currentPage = 1;
  $scope.pageSize = 20;
  $scope.totalPages = 1;
  $scope.pageStart = 0;
  $scope.pageEnd = 0;
  $scope.isImporting = false;

  var getAclLabel = function(acl) {
    if (!acl) {
      return '';
    }
    if (acl.type === 'GROUP') {
      var dn = acl.display_names;
      if (dn && angular.isObject(dn)) {
        var lang = $translate.use() || 'en';
        if (dn[lang] && dn[lang].trim()) {
          return dn[lang].trim();
        }
        var shortLang = lang.split('_')[0];
        if (dn[shortLang] && dn[shortLang].trim()) {
          return dn[shortLang].trim();
        }
        if (dn.en && dn.en.trim()) {
          return dn.en.trim();
        }
      }
      return acl.name;
    }
    return (acl.display_name && acl.display_name.trim()) ? acl.display_name.trim() : acl.name;
  };

  var decorateWorkflowAcls = function() {
    var list = $scope.workflows || [];
    for (var i = 0; i < list.length; i++) {
      var wf = list[i];
      var acls = wf.acls || [];
      var chips = [];
      var fullNames = [];
      var searchParts = [];
      for (var j = 0; j < acls.length; j++) {
        var a = acls[j];
        var lbl = getAclLabel(a);
        chips.push({
          type: a.type,
          label: lbl,
          raw: a.name
        });
        fullNames.push(lbl);
        searchParts.push(lbl.toLowerCase());
        if (a.name) {
          searchParts.push(a.name.toLowerCase());
        }
      }
      wf._aclChips = chips.slice(0, 3);
      wf._aclOverflowCount = chips.length > 3 ? (chips.length - 3) : 0;
      wf._aclAllTooltip = fullNames.join(', ');
      wf._aclSearchText = searchParts.join(' ');
    }
  };

  $scope.applyWorkflowFilters = function(resetPage) {
    var list = $scope.workflows || [];
    var catFilter = $scope.filter.category || '';
    var q = ($scope.filter.query || '').trim().toLowerCase();
    var filtered = [];
    for (var i = 0; i < list.length; i++) {
      var wf = list[i];
      var cat = (wf.category || '').trim();
      if (catFilter === '__uncategorized__') {
        if (cat !== '') continue;
      } else if (catFilter) {
        if (cat !== catFilter) continue;
      }
      if (q) {
        var hay = ((wf.name || '') + ' ' + cat + ' ' + (wf._aclSearchText || '')).toLowerCase();
        if (hay.indexOf(q) === -1) continue;
      }
      filtered.push(wf);
    }

    filtered.sort(function(a, b) {
      return (a.name || '').localeCompare(b.name || '');
    });

    $scope.filteredWorkflows = filtered;
    $scope.totalPages = Math.max(1, Math.ceil(filtered.length / $scope.pageSize));
    if (resetPage || $scope.currentPage > $scope.totalPages) {
      $scope.currentPage = 1;
    }
    var start = ($scope.currentPage - 1) * $scope.pageSize;
    $scope.pagedWorkflows = filtered.slice(start, start + $scope.pageSize);
    $scope.pageStart = filtered.length > 0 ? (start + 1) : 0;
    $scope.pageEnd = Math.min(start + $scope.pageSize, filtered.length);
  };

  $scope.prevPage = function() {
    if ($scope.currentPage > 1) {
      $scope.currentPage--;
      $scope.applyWorkflowFilters(false);
    }
  };

  $scope.nextPage = function() {
    if ($scope.currentPage < $scope.totalPages) {
      $scope.currentPage++;
      $scope.applyWorkflowFilters(false);
    }
  };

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
      decorateWorkflowAcls();
      $scope.applyWorkflowFilters(false);
    });
  };

  $scope.loadWorkflows();

  var unbindLang = $rootScope.$on('$translateChangeSuccess', function() {
    decorateWorkflowAcls();
    $scope.applyWorkflowFilters(false);
  });
  $scope.$on('$destroy', unbindLang);

  /**
   * Edit a workflow.
   */
  $scope.editWorkflow = function(workflow) {
    $state.go('workflow.manage.edit', { id: workflow.id });
  };

  /**
   * Trigger hidden JSON file input for workflow import.
   */
  $scope.triggerImportJson = function() {
    var input = document.getElementById('workflowJsonImportInput');
    if (input) {
      input.value = '';
      input.click();
    }
  };

  /**
   * Handle selected JSON file and preview import before opening the Workflow Designer.
   */
  $scope.handleImportFile = function(files) {
    if (!files || !files.length) {
      return;
    }
    var file = files[0];
    if (file.size > 1024 * 1024) {
      var sizeTitle = $translate.instant('settings.workflow.import_error_title');
      var sizeMsg = $translate.instant('settings.workflow.import_file_too_large');
      $dialog.messageBox(sizeTitle, sizeMsg, [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }]);
      return;
    }
    var reader = new FileReader();
    reader.onload = function(e) {
      var text = e.target.result;
      $scope.$apply(function() {
        $scope.isImporting = true;
        Restangular.one('routemodel/import/preview').post('', { json: text }).then(function(preview) {
          $scope.isImporting = false;
          $rootScope._pendingWorkflowImport = {
            workflow: preview.workflow,
            name_conflict: !!preview.name_conflict,
            suggested_name: preview.suggested_name,
            missing_targets: preview.missing_targets || [],
            file_name: file.name
          };
          if ($state.is('workflow.manage.add')) {
            $rootScope.$broadcast('workflow:importLoaded');
          } else {
            $state.go('workflow.manage.add');
          }
        }, function(err) {
          $scope.isImporting = false;
          var errTitle = $translate.instant('settings.workflow.import_error_title');
          var errMsg = (err && err.data && err.data.message) ? err.data.message : $translate.instant('settings.workflow.import_error_invalid');
          $dialog.messageBox(errTitle, errMsg, [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }]);
        });
      });
    };
    reader.readAsText(file, 'UTF-8');
  };
});
