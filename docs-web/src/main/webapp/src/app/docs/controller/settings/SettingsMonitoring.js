'use strict';

/**
 * Settings monitoring controller.
 */
angular.module('docs').controller('SettingsMonitoring', function($scope, $interval, $translate, $dialog, Restangular) {
  var pollPromise = null;
  var wasRunning = false;

  $scope.ocrMode = 'NONE';
  $scope.reindexStatus = null;

  // Storage & DB integrity scan/clean state
  $scope.integrityScanning = false;
  $scope.integrityCleaning = false;
  $scope.integrityResult = null;
  $scope.integritySelectedFiles = {};
  $scope.integritySelectedDisk = {};
  $scope.integrityCleanMessage = null;
  $scope.integrityError = null;
  $scope.integrityPageSize = 20;
  $scope.integrityPaging = {
    orphaned_versions: { page: 1, totalPages: 1, start: 0, end: 0, items: [] },
    orphaned_disk_files: { page: 1, totalPages: 1, start: 0, end: 0, items: [] },
    missing_files: { page: 1, totalPages: 1, start: 0, end: 0, items: [] }
  };

  // Server logs pagination & filter state
  $scope.logs = [];
  $scope.logsLoading = false;
  $scope.logFilters = {
    level: '',
    message: '',
    pageSize: 20
  };
  $scope.logPageSizeOptions = [20, 50, 100];
  $scope.logPage = 1;
  $scope.logTotal = 0;
  $scope.logTotalPages = 1;
  $scope.logPageStart = 0;
  $scope.logPageEnd = 0;

  function updateIntegrityCategoryPage(category, resetPage) {
    var list = ($scope.integrityResult && $scope.integrityResult[category]) ? $scope.integrityResult[category] : [];
    var state = $scope.integrityPaging[category];
    var size = $scope.integrityPageSize;
    state.totalPages = Math.max(1, Math.ceil(list.length / size));
    if (resetPage || state.page > state.totalPages) {
      state.page = 1;
    }
    var start = (state.page - 1) * size;
    state.items = list.slice(start, start + size);
    state.start = list.length > 0 ? (start + 1) : 0;
    state.end = Math.min(start + size, list.length);
  }

  $scope.prevIntegrityPage = function(category) {
    var state = $scope.integrityPaging[category];
    if (state && state.page > 1) {
      state.page--;
      updateIntegrityCategoryPage(category, false);
    }
  };

  $scope.nextIntegrityPage = function(category) {
    var state = $scope.integrityPaging[category];
    if (state && state.page < state.totalPages) {
      state.page++;
      updateIntegrityCategoryPage(category, false);
    }
  };

  function loadAppInfo() {
    Restangular.one('app').get().then(function(data) {
      $scope.app = data;
    });
  }

  function loadLogs(resetPage) {
    if (resetPage) {
      $scope.logPage = 1;
    }
    $scope.logsLoading = true;
    var size = parseInt($scope.logFilters.pageSize, 10) || 20;
    var params = {
      limit: size,
      offset: ($scope.logPage - 1) * size
    };
    if ($scope.logFilters.level) {
      params.level = $scope.logFilters.level;
    }
    if ($scope.logFilters.message && $scope.logFilters.message.trim()) {
      params.message = $scope.logFilters.message.trim();
    }
    Restangular.one('app/log').get(params).then(function(data) {
      $scope.logs = data.logs || [];
      $scope.logTotal = angular.isNumber(data.total) ? data.total : $scope.logs.length;
      $scope.logTotalPages = Math.max(1, Math.ceil($scope.logTotal / size));
      if ($scope.logTotal === 0 || $scope.logs.length === 0) {
        $scope.logPageStart = 0;
        $scope.logPageEnd = 0;
      } else {
        var start = ($scope.logPage - 1) * size;
        $scope.logPageStart = start + 1;
        $scope.logPageEnd = Math.min(start + $scope.logs.length, $scope.logTotal);
      }
      $scope.logsLoading = false;
    }, function() {
      $scope.logsLoading = false;
    });
  }

  $scope.searchLogs = function() {
    loadLogs(true);
  };

  $scope.clearLogSearch = function() {
    $scope.logFilters.message = '';
    loadLogs(true);
  };

  $scope.prevLogPage = function() {
    if ($scope.logPage > 1) {
      $scope.logPage--;
      loadLogs(false);
    }
  };

  $scope.nextLogPage = function() {
    if ($scope.logPage < $scope.logTotalPages) {
      $scope.logPage++;
      loadLogs(false);
    }
  };

  function stopPolling() {
    if (pollPromise) {
      $interval.cancel(pollPromise);
      pollPromise = null;
    }
  }

  function startPolling() {
    if (pollPromise) {
      return;
    }
    pollPromise = $interval(function() {
      loadReindexStatus();
      loadAppInfo();
    }, 1500);
  }

  function loadReindexStatus() {
    Restangular.one('app/batch/reindex/status').get().then(function(data) {
      $scope.reindexStatus = data;
      if (data && data.running) {
        wasRunning = true;
        if (data.ocr_mode) {
          $scope.ocrMode = data.ocr_mode;
        }
        startPolling();
      } else {
        stopPolling();
        if (wasRunning) {
          wasRunning = false;
          loadAppInfo();
          loadLogs();
        }
      }
    });
  }

  $scope.startReindexing = function() {
    if ($scope.reindexStatus && $scope.reindexStatus.running) {
      return;
    }
    Restangular.one('app').post('batch/reindex', {
      ocr_mode: $scope.ocrMode
    }).then(function(data) {
      if (data && data.progress) {
        $scope.reindexStatus = data.progress;
      }
      wasRunning = true;
      startPolling();
      loadReindexStatus();
    });
  };

  $scope.scanIntegrity = function() {
    if ($scope.integrityScanning) {
      return;
    }
    $scope.integrityScanning = true;
    $scope.integrityError = null;
    $scope.integrityCleanMessage = null;
    Restangular.one('app/integrity/scan').get().then(function(data) {
      $scope.integrityResult = data;
      $scope.integritySelectedFiles = {};
      $scope.integritySelectedDisk = {};
      // Default-select orphaned historical versions and orphaned disk files
      _.each(data.orphaned_versions || [], function(item) {
        $scope.integritySelectedFiles[item.file_id] = true;
      });
      _.each(data.orphaned_disk_files || [], function(item) {
        $scope.integritySelectedDisk[item.relative_path] = true;
      });
      // Missing physical files: default-select only non-latest versions; leave latest_version unchecked for safety
      _.each(data.missing_files || [], function(item) {
        $scope.integritySelectedFiles[item.file_id] = !item.latest_version;
      });
      updateIntegrityCategoryPage('orphaned_versions', true);
      updateIntegrityCategoryPage('orphaned_disk_files', true);
      updateIntegrityCategoryPage('missing_files', true);
      $scope.integrityScanning = false;
    }, function(err) {
      $scope.integrityScanning = false;
      $scope.integrityError = (err && err.data && err.data.message) || $translate.instant('error');
    });
  };

  $scope.getTotalIntegrityIssues = function() {
    if (!$scope.integrityResult) {
      return 0;
    }
    return ($scope.integrityResult.orphaned_versions ? $scope.integrityResult.orphaned_versions.length : 0)
      + ($scope.integrityResult.missing_files ? $scope.integrityResult.missing_files.length : 0)
      + ($scope.integrityResult.orphaned_disk_files ? $scope.integrityResult.orphaned_disk_files.length : 0);
  };

  $scope.getSelectedIntegrityCount = function() {
    var count = 0;
    _.each($scope.integritySelectedFiles, function(checked) {
      if (checked) count++;
    });
    _.each($scope.integritySelectedDisk, function(checked) {
      if (checked) count++;
    });
    return count;
  };

  $scope.toggleAllCategory = function(category, checked) {
    if (!$scope.integrityResult || !$scope.integrityResult[category]) {
      return;
    }
    if (category === 'orphaned_disk_files') {
      _.each($scope.integrityResult[category], function(item) {
        $scope.integritySelectedDisk[item.relative_path] = checked;
      });
    } else {
      _.each($scope.integrityResult[category], function(item) {
        $scope.integritySelectedFiles[item.file_id] = checked;
      });
    }
  };

  $scope.cleanSelectedIntegrity = function() {
    var fileIds = [];
    var diskPaths = [];
    _.each($scope.integritySelectedFiles, function(checked, id) {
      if (checked) fileIds.push(id);
    });
    _.each($scope.integritySelectedDisk, function(checked, p) {
      if (checked) diskPaths.push(p);
    });
    var total = fileIds.length + diskPaths.length;
    if (total === 0 || $scope.integrityCleaning) {
      return;
    }

    var title = $translate.instant('settings.monitoring.integrity_confirm_title');
    var msg = $translate.instant('settings.monitoring.integrity_confirm_message', {
      dbCount: fileIds.length,
      diskCount: diskPaths.length
    });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-danger' }
    ];
    $dialog.messageBox(title, msg, btns, function(result) {
      if (result !== 'ok') {
        return;
      }
      $scope.integrityCleaning = true;
      $scope.integrityError = null;
      $scope.integrityCleanMessage = null;
      Restangular.one('app/integrity').post('clean', {
        file_ids: fileIds,
        disk_paths: diskPaths
      }).then(function(res) {
        $scope.integrityCleaning = false;
        $scope.integrityCleanMessage = $translate.instant('settings.monitoring.integrity_clean_success', {
          dbCount: res.cleaned_db_files || 0,
          diskCount: res.cleaned_disk_files || 0
        });
        $scope.scanIntegrity();
        loadAppInfo();
      }, function(err) {
        $scope.integrityCleaning = false;
        $scope.integrityError = (err && err.data && err.data.message) || $translate.instant('error');
      });
    });
  };

  $scope.$on('$destroy', function() {
    stopPolling();
  });

  loadAppInfo();
  loadLogs();
  loadReindexStatus();
});
