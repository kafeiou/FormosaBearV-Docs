'use strict';

/**
 * Settings shared links controller.
 */
angular.module('docs').controller('SettingsShare', function($scope, $rootScope, $location, $dialog, $translate, $timeout, Restangular, User) {
  $scope.activeTab = 'document';
  $scope.shares = [];
  $scope.workflowShares = [];
  $scope.filteredShares = [];
  $scope.pagedShares = [];
  $scope.sharePage = 1;
  $scope.sharePageSize = 20;
  $scope.shareTotalPages = 1;
  $scope.sharePageStart = 0;
  $scope.sharePageEnd = 0;
  $scope.filteredWorkflowShares = [];
  $scope.pagedWorkflowShares = [];
  $scope.wfPage = 1;
  $scope.wfPageSize = 20;
  $scope.wfTotalPages = 1;
  $scope.wfPageStart = 0;
  $scope.wfPageEnd = 0;
  $scope.loading = true;
  $scope.loadingWorkflowShares = true;
  $scope.scopeMode = 'mine';
  $scope.filters = {
    searchQuery: ''
  };
  $scope.copiedShareId = null;
  $scope.copiedWfShareId = null;
  $scope.isAdmin = false;
  $scope.canManageWorkflows = false;

  User.userInfo().then(function(data) {
    $scope.isAdmin = !!(data.base_functions && data.base_functions.indexOf('ADMIN') !== -1);
    $scope.canManageWorkflows = $scope.isAdmin || data.can_manage_workflows === true;
  });

  $scope.canSwitchAllScope = function() {
    return $scope.activeTab === 'workflow' ? $scope.canManageWorkflows : $scope.isAdmin;
  };

  $scope.setTab = function(tab) {
    if ($scope.activeTab === tab) {
      return;
    }
    $scope.activeTab = tab;
    if (tab === 'document' && !$scope.isAdmin && $scope.scopeMode === 'all') {
      $scope.scopeMode = 'mine';
      $scope.loadShares();
    }
  };

  $scope.loadShares = function() {
    $scope.loading = true;
    var docScope = $scope.isAdmin ? $scope.scopeMode : 'mine';
    Restangular.one('share/list').get({ scope: docScope }).then(function(data) {
      $scope.shares = data.shares || [];
      $scope.applyShareFilters(false);
      $scope.loading = false;
    }, function() {
      $scope.shares = [];
      $scope.applyShareFilters(true);
      $scope.loading = false;
    });
  };

  $scope.loadWorkflowShares = function() {
    $scope.loadingWorkflowShares = true;
    var wfScope = $scope.canManageWorkflows ? $scope.scopeMode : 'mine';
    Restangular.one('route/share/list').get({ scope: wfScope }).then(function(data) {
      $scope.workflowShares = data.shares || [];
      $scope.applyWorkflowShareFilters(false);
      $scope.loadingWorkflowShares = false;
    }, function() {
      $scope.workflowShares = [];
      $scope.applyWorkflowShareFilters(true);
      $scope.loadingWorkflowShares = false;
    });
  };

  $scope.refreshCurrentTab = function() {
    if ($scope.activeTab === 'workflow') {
      $scope.loadWorkflowShares();
    } else {
      $scope.loadShares();
    }
  };

  $scope.setScope = function(mode) {
    if ($scope.scopeMode === mode) {
      return;
    }
    $scope.scopeMode = mode;
    $scope.loadShares();
    $scope.loadWorkflowShares();
  };

  var copyTextHelper = function(text, onDone) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function() {
        $scope.$applyAsync(onDone);
      });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        onDone();
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  $scope.getShareUrl = function(share) {
    var base = $location.absUrl().split('#')[0];
    return base + 'share.html#/share/' + share.document_id + '/' + share.id;
  };

  $scope.copyShareUrl = function(share) {
    copyTextHelper($scope.getShareUrl(share), function() {
      $scope.copiedShareId = share.id;
      $timeout(function() {
        if ($scope.copiedShareId === share.id) {
          $scope.copiedShareId = null;
        }
      }, 2000);
    });
  };

  $scope.getWorkflowShareUrl = function(ws) {
    if (!ws || !ws.share_token) return '';
    var lang = $translate.use() || 'en';
    var tz = new Date().getTimezoneOffset();
    var base = window.location.origin + window.location.pathname.replace(/\/[^\/]*$/, '');
    return base + '/api/route/export?shareToken=' + encodeURIComponent(ws.share_token)
      + '&lang=' + encodeURIComponent(lang) + '&tz_offset=' + encodeURIComponent(tz);
  };

  $scope.copyWorkflowShareUrl = function(ws) {
    var url = $scope.getWorkflowShareUrl(ws);
    if (!url) return;
    copyTextHelper(url, function() {
      $scope.copiedWfShareId = ws.route_id;
      $timeout(function() {
        if ($scope.copiedWfShareId === ws.route_id) {
          $scope.copiedWfShareId = null;
        }
      }, 2000);
    });
  };

  $scope.revokeWorkflowShare = function(ws) {
    var title = $translate.instant('settings.share.revoke_title');
    var msg = $translate.instant('settings.share.wf_revoke_confirm', {
      workflow: ws.route_name,
      title: ws.document_title || ws.document_id
    });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-danger' }
    ];
    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        Restangular.one('route', ws.route_id).post('share', { enabled: false }).then(function() {
          $scope.workflowShares = _.reject($scope.workflowShares, function(item) {
            return item.route_id === ws.route_id;
          });
          $scope.applyWorkflowShareFilters(false);
        });
      }
    });
  };

  $scope.toggleAllowExport = function(share) {
    var nextVal = !share.allow_export;
    Restangular.one('share', share.id).post('', {
      allow_export: nextVal
    }).then(function() {
      share.allow_export = nextVal;
    });
  };

  $scope.deleteShare = function(share) {
    var title = $translate.instant('settings.share.revoke_title');
    var msg = $translate.instant('settings.share.revoke_confirm', {
      title: share.document_title || share.document_id,
      name: share.name || $translate.instant('settings.share.unnamed')
    });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-danger' }
    ];
    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        Restangular.one('share', share.id).remove().then(function() {
          $scope.shares = _.reject($scope.shares, function(s) {
            return s.id === share.id;
          });
          $scope.applyShareFilters(false);
        });
      }
    });
  };

  $scope.matchesQuery = function(share) {
    if (!$scope.filters.searchQuery || !$scope.filters.searchQuery.trim()) {
      return true;
    }
    var q = $scope.filters.searchQuery.trim().toLowerCase();
    var text = (
      (share.document_title || '') + ' ' +
      (share.name || '') + ' ' +
      (share.owner || '') + ' ' +
      ($rootScope.formatUserFull ? $rootScope.formatUserFull(share.owner) : '')
    ).toLowerCase();
    return text.indexOf(q) !== -1;
  };

  $scope.matchesWorkflowQuery = function(ws) {
    if (!$scope.filters.searchQuery || !$scope.filters.searchQuery.trim()) {
      return true;
    }
    var q = $scope.filters.searchQuery.trim().toLowerCase();
    var text = (
      (ws.route_name || '') + ' ' +
      (ws.document_title || '') + ' ' +
      (ws.creator_username || '') + ' ' +
      (ws.creator_name || '') + ' ' +
      (ws.department_name || '')
    ).toLowerCase();
    return text.indexOf(q) !== -1;
  };

  $scope.applyShareFilters = function(resetPage) {
    var matched = [];
    for (var i = 0; i < $scope.shares.length; i++) {
      if ($scope.matchesQuery($scope.shares[i])) {
        matched.push($scope.shares[i]);
      }
    }
    $scope.filteredShares = matched;
    $scope.shareTotalPages = Math.max(1, Math.ceil(matched.length / $scope.sharePageSize));
    if (resetPage || $scope.sharePage > $scope.shareTotalPages) {
      $scope.sharePage = 1;
    }
    var start = ($scope.sharePage - 1) * $scope.sharePageSize;
    $scope.pagedShares = matched.slice(start, start + $scope.sharePageSize);
    $scope.sharePageStart = matched.length > 0 ? (start + 1) : 0;
    $scope.sharePageEnd = Math.min(start + $scope.sharePageSize, matched.length);
  };

  $scope.applyWorkflowShareFilters = function(resetPage) {
    var matched = [];
    for (var i = 0; i < $scope.workflowShares.length; i++) {
      if ($scope.matchesWorkflowQuery($scope.workflowShares[i])) {
        matched.push($scope.workflowShares[i]);
      }
    }
    $scope.filteredWorkflowShares = matched;
    $scope.wfTotalPages = Math.max(1, Math.ceil(matched.length / $scope.wfPageSize));
    if (resetPage || $scope.wfPage > $scope.wfTotalPages) {
      $scope.wfPage = 1;
    }
    var start = ($scope.wfPage - 1) * $scope.wfPageSize;
    $scope.pagedWorkflowShares = matched.slice(start, start + $scope.wfPageSize);
    $scope.wfPageStart = matched.length > 0 ? (start + 1) : 0;
    $scope.wfPageEnd = Math.min(start + $scope.wfPageSize, matched.length);
  };

  $scope.onSearchChange = function() {
    $scope.applyShareFilters(true);
    $scope.applyWorkflowShareFilters(true);
  };

  $scope.clearSearch = function() {
    $scope.filters.searchQuery = '';
    $scope.onSearchChange();
  };

  $scope.prevSharePage = function() {
    if ($scope.sharePage > 1) {
      $scope.sharePage--;
      $scope.applyShareFilters(false);
    }
  };

  $scope.nextSharePage = function() {
    if ($scope.sharePage < $scope.shareTotalPages) {
      $scope.sharePage++;
      $scope.applyShareFilters(false);
    }
  };

  $scope.prevWfPage = function() {
    if ($scope.wfPage > 1) {
      $scope.wfPage--;
      $scope.applyWorkflowShareFilters(false);
    }
  };

  $scope.nextWfPage = function() {
    if ($scope.wfPage < $scope.wfTotalPages) {
      $scope.wfPage++;
      $scope.applyWorkflowShareFilters(false);
    }
  };

  $scope.loadShares();
  $scope.loadWorkflowShares();
});
