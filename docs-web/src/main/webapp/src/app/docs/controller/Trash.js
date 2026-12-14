'use strict';

/**
 * Trash / Recycle Bin controller.
 */
angular.module('docs').controller('Trash', function($scope, $rootScope, Restangular, $dialog, $translate) {
  $scope.activeTab = 'documents';
  $scope.showAll = false;
  $scope.filters = {
    searchText: ''
  };
  $scope.pagination = {
    docPage: 1,
    docPageSize: 20,
    filePage: 1,
    filePageSize: 20
  };
  $scope.pageSizeOptions = [20, 50, 100];
  $scope.loading = true;
  $scope.documents = [];
  $scope.files = [];
  $scope.filteredDocuments = [];
  $scope.pagedDocuments = [];
  $scope.docTotalPages = 1;
  $scope.docPageStart = 0;
  $scope.docPageEnd = 0;
  $scope.filteredFiles = [];
  $scope.pagedFiles = [];
  $scope.fileTotalPages = 1;
  $scope.filePageStart = 0;
  $scope.filePageEnd = 0;
  $scope.isAdmin = false;
  $scope.fileDeleteMode = false;

  $scope.setActiveTab = function(tab) {
    $scope.activeTab = tab;
  };

  $scope.applyFilters = function(resetPage) {
    var q = ($scope.filters.searchText || '').trim().toLowerCase();

    var matchedDocs = [];
    for (var i = 0; i < $scope.documents.length; i++) {
      var d = $scope.documents[i];
      if (q) {
        var dText = (
          (d.title || '') + ' ' +
          (d.language || '') + ' ' +
          (d.creator || '') + ' ' +
          ($rootScope.formatUserDisplay ? $rootScope.formatUserDisplay(d.creator) : '')
        ).toLowerCase();
        if (dText.indexOf(q) === -1) continue;
      }
      matchedDocs.push(d);
    }
    $scope.filteredDocuments = matchedDocs;
    var docSize = parseInt($scope.pagination.docPageSize, 10) || 20;
    $scope.docTotalPages = Math.max(1, Math.ceil(matchedDocs.length / docSize));
    if (resetPage || $scope.pagination.docPage > $scope.docTotalPages) {
      $scope.pagination.docPage = 1;
    }
    var docStart = ($scope.pagination.docPage - 1) * docSize;
    $scope.pagedDocuments = matchedDocs.slice(docStart, docStart + docSize);
    $scope.docPageStart = matchedDocs.length > 0 ? (docStart + 1) : 0;
    $scope.docPageEnd = Math.min(docStart + docSize, matchedDocs.length);

    var matchedFiles = [];
    for (var j = 0; j < $scope.files.length; j++) {
      var f = $scope.files[j];
      if (q) {
        var fText = (
          (f.name || '') + ' ' +
          (f.id || '') + ' ' +
          (f.document_title || '') + ' ' +
          (f.creator || '') + ' ' +
          ($rootScope.formatUserDisplay ? $rootScope.formatUserDisplay(f.creator) : '')
        ).toLowerCase();
        if (fText.indexOf(q) === -1) continue;
      }
      matchedFiles.push(f);
    }
    $scope.filteredFiles = matchedFiles;
    var fileSize = parseInt($scope.pagination.filePageSize, 10) || 20;
    $scope.fileTotalPages = Math.max(1, Math.ceil(matchedFiles.length / fileSize));
    if (resetPage || $scope.pagination.filePage > $scope.fileTotalPages) {
      $scope.pagination.filePage = 1;
    }
    var fileStart = ($scope.pagination.filePage - 1) * fileSize;
    $scope.pagedFiles = matchedFiles.slice(fileStart, fileStart + fileSize);
    $scope.filePageStart = matchedFiles.length > 0 ? (fileStart + 1) : 0;
    $scope.filePageEnd = Math.min(fileStart + fileSize, matchedFiles.length);
  };

  $scope.clearSearch = function() {
    $scope.filters.searchText = '';
    $scope.applyFilters(true);
  };

  $scope.prevDocPage = function() {
    if ($scope.pagination.docPage > 1) {
      $scope.pagination.docPage--;
      $scope.applyFilters(false);
    }
  };

  $scope.nextDocPage = function() {
    if ($scope.pagination.docPage < $scope.docTotalPages) {
      $scope.pagination.docPage++;
      $scope.applyFilters(false);
    }
  };

  $scope.prevFilePage = function() {
    if ($scope.pagination.filePage > 1) {
      $scope.pagination.filePage--;
      $scope.applyFilters(false);
    }
  };

  $scope.nextFilePage = function() {
    if ($scope.pagination.filePage < $scope.fileTotalPages) {
      $scope.pagination.filePage++;
      $scope.applyFilters(false);
    }
  };

  /**
   * Load trash items from the server.
   */
  $scope.loadTrash = function() {
    $scope.loading = true;
    Restangular.one('trash').get({ all: $scope.showAll }).then(function(data) {
      $scope.documents = data.documents || [];
      $scope.files = data.files || [];
      $scope.isAdmin = !!data.is_admin;
      $scope.fileDeleteMode = !!data.file_delete;
      $scope.applyFilters(false);
      $scope.loading = false;
    }, function() {
      $scope.loading = false;
    });
  };

  $scope.loadTrash();

  /**
   * Toggle admin "show all users" view.
   */
  $scope.toggleShowAll = function() {
    $scope.showAll = !$scope.showAll;
    $scope.loadTrash();
  };

  /**
   * Handle restore error dialog.
   */
  var handleRestoreError = function(resp) {
    var errorType = resp && resp.data && resp.data.type ? resp.data.type : '';
    var titleKey = 'trash.error_restore_title';
    var msgKey = 'trash.error_restore_message';
    if (errorType === 'QuotaReached') {
      titleKey = 'trash.error_quota_title';
      msgKey = 'trash.error_quota_message';
    } else if (errorType === 'FileNameDuplicate') {
      titleKey = 'trash.error_duplicate_title';
      msgKey = 'trash.error_duplicate_message';
    } else if (errorType === 'ParentDocumentInTrash') {
      titleKey = 'trash.error_parent_in_trash_title';
      msgKey = 'trash.error_parent_in_trash_message';
    }
    var title = $translate.instant(titleKey);
    var msg = $translate.instant(msgKey);
    var btns = [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }];
    $dialog.messageBox(title, msg, btns);
  };

  /**
   * Restore a soft-deleted document.
   */
  $scope.restoreDocument = function(doc) {
    Restangular.one('trash/document', doc.id).post('restore', {}).then(function() {
      $scope.loadTrash();
    }, handleRestoreError);
  };

  /**
   * Permanently purge a soft-deleted document from the Trash.
   */
  $scope.purgeDocument = function(doc) {
    var title = $translate.instant('trash.purge_document_title');
    var msg = $translate.instant('trash.purge_document_message', { title: doc.title });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('trash.purge'), cssClass: 'btn-danger' }
    ];
    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        Restangular.one('trash/document', doc.id).remove().then(function() {
          $scope.loadTrash();
        });
      }
    });
  };

  /**
   * Restore an individually soft-deleted file.
   */
  $scope.restoreFile = function(file) {
    Restangular.one('trash/file', file.id).post('restore', {}).then(function() {
      $scope.loadTrash();
    }, handleRestoreError);
  };

  /**
   * Permanently purge an individually soft-deleted file from the Trash.
   */
  $scope.purgeFile = function(file) {
    var title = $translate.instant('trash.purge_file_title');
    var msg = $translate.instant('trash.purge_file_message', { name: file.name || file.id });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('trash.purge'), cssClass: 'btn-danger' }
    ];
    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        Restangular.one('trash/file', file.id).remove().then(function() {
          $scope.loadTrash();
        });
      }
    });
  };

  /**
   * Empty all items in the Trash.
   */
  $scope.emptyTrash = function() {
    var title = $translate.instant('trash.empty_trash_title');
    var msg = $translate.instant('trash.empty_trash_message');
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('trash.empty_trash'), cssClass: 'btn-danger' }
    ];
    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        Restangular.one('trash/empty').remove({ all: $scope.showAll }).then(function() {
          $scope.loadTrash();
        });
      }
    });
  };
});
