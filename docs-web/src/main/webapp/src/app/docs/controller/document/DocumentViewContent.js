'use strict';

/**
 * Document view content controller.
 */
angular.module('docs').controller('DocumentViewContent', function ($scope, $rootScope, $stateParams, Restangular, $dialog, $state, Upload, $translate, $uibModal, $interval) {
  $scope.displayMode = _.isUndefined(localStorage.fileDisplayMode) ? 'grid' : localStorage.fileDisplayMode;
  $scope.openedFile = undefined;
  $scope.isPrivileged = false;

  var updatePrivilegedStatus = function (userInfo) {
    var priv = false;
    if (userInfo) {
      if (userInfo.base_functions && userInfo.base_functions.indexOf('ADMIN') !== -1) {
        priv = true;
      }
      if (!priv && userInfo.groups && _.isArray(userInfo.groups)) {
        _.each(userInfo.groups, function (g) {
          var gLower = (g || '').toLowerCase();
          if (gLower === 'administrators' || gLower === 'tag_editor') {
            priv = true;
          }
        });
      }
    }
    $scope.isPrivileged = priv;
  };
  updatePrivilegedStatus($rootScope.userInfo);
  $scope.$watch(function () { return $rootScope.userInfo; }, function (newVal) {
    updatePrivilegedStatus(newVal);
  }, true);

  var processingPollTimer = null;

  var stopProcessingPoll = function () {
    if (processingPollTimer) {
      $interval.cancel(processingPollTimer);
      processingPollTimer = null;
    }
  };

  var startProcessingPoll = function () {
    if (processingPollTimer) {
      return;
    }
    processingPollTimer = $interval(function () {
      if (!$scope.files || !_.some($scope.files, { processing: true })) {
        stopProcessingPoll();
        return;
      }
      Restangular.one('file/list').get({ id: $stateParams.id }).then(function (data) {
        var remoteMap = _.indexBy(data.files, 'id');
        var stillProcessing = false;
        _.each($scope.files, function (localFile) {
          if (localFile.id && remoteMap[localFile.id]) {
            var remoteFile = remoteMap[localFile.id];
            if (localFile.processing && !remoteFile.processing) {
              localFile.processing = false;
              localFile.thumbTimestamp = new Date().getTime();
            } else if (remoteFile.processing) {
              localFile.processing = true;
              stillProcessing = true;
            }
          }
        });
        if (!stillProcessing) {
          stopProcessingPoll();
        }
      });
    }, 1500);
  };

  $scope.$on('$destroy', function () {
    stopProcessingPoll();
  });

  $scope.$on('document:files:updated', function () {
    $scope.loadFiles();
  });

  /**
   * Watch for display mode change.
   */
  $scope.$watch('displayMode', function (next) {
    localStorage.fileDisplayMode = next;
  });

  /**
   * Configuration for file sorting.
   */
  $scope.fileSortableOptions = {
    forceHelperSize: true,
    forcePlaceholderSize: true,
    tolerance: 'pointer',
    start: function() {
      $(this).addClass('currently-dragging');
    },
    stop: function () {
      var _this = this;
      setTimeout(function(){
        $(_this).removeClass('currently-dragging');
      }, 300);

      // Send new positions to server
      $scope.$apply(function () {
        Restangular.one('file').post('reorder', {
          id: $stateParams.id,
          order: _.pluck($scope.files, 'id')
        });
      });
    }
  };

  /**
   * Load files from server.
   */
  $scope.loadFiles = function () {
    Restangular.one('file/list').get({ id: $stateParams.id }).then(function (data) {
      var now = new Date().getTime();
      _.each(data.files, function (f) {
        f.thumbTimestamp = now;
      });
      $scope.files = data.files;
      if (_.some($scope.files, { processing: true })) {
        startProcessingPoll();
      }
    });
  };
  $scope.loadFiles();

  /**
   * Returns a promise for typeahead title.
   */
  $scope.getTitleTypeahead = function($viewValue) {
    var deferred = $q.defer();
    Restangular.one('document/list')
    .get({
      limit: 5,
      sort_column: 1,
      asc: true,
      search: $viewValue
    }).then(function(data) {
      deferred.resolve(_.uniq(_.pluck(data.documents, 'title'), true));
    });
    return deferred.promise;
  };
  
  /**
   * Navigate to the selected file.
   */
  $scope.openFile = function (file, $event) {
    if ($($event.target).parents('.currently-dragging').length === 0) {
      $scope.openedFile = file;
      if ($state.includes('tagadmin.document')) {
        $state.go('tagadmin.document.view.content.file', { id: $stateParams.id, fileId: file.id, focus: $stateParams.focus });
      } else if ($state.includes('tag.document')) {
        $state.go('tag.document.view.content.file', { tagId: $stateParams.tagId, id: $stateParams.id, fileId: file.id, focus: $stateParams.focus });
      } else {
        $state.go('document.view.content.file', { id: $stateParams.id, fileId: file.id });
      }
    }
  };

  /**
   * Sync file list and parent document list / tag tree after file mutations.
   */
  var syncAfterFileChange = function (targetDocumentId, navigateToTarget) {
    if ($state.includes('tagadmin.document')) {
      $scope.$emit('tagAdminDocumentFilesUpdated', { documentId: targetDocumentId || $stateParams.id });
      if (navigateToTarget && targetDocumentId && targetDocumentId !== $stateParams.id) {
        $state.go('tagadmin.document.view.content', { id: targetDocumentId, focus: $stateParams.focus });
        return;
      }
      $scope.loadFiles();
    } else if ($state.includes('tag.document')) {
      if (navigateToTarget && targetDocumentId && targetDocumentId !== $stateParams.id) {
        $state.go('tag.document.view.content', { tagId: $stateParams.tagId, id: targetDocumentId, focus: $stateParams.focus });
        return;
      }
      $scope.loadFiles();
    } else {
      if ($scope.viewDocument && targetDocumentId) {
        $scope.viewDocument(targetDocumentId);
      }
      if ($scope.loadDocuments) {
        $scope.loadDocuments();
      }
      $scope.loadFiles();
    }
  };

  /**
   * Delete a file.
   */
  $scope.deleteFile = function (file) {
    var title = $translate.instant('document.view.content.delete_file_title');
    var msg = $translate.instant('document.view.content.delete_file_message');
    var btns = [
      {result: 'cancel', label: $translate.instant('cancel')},
      {result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}
    ];

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        Restangular.one('file', file.id).remove().then(function () {
          // File deleted, decrease used quota
          $rootScope.userInfo.storage_current -= file.size;

          // Update local data
          syncAfterFileChange(file.document_id, false);
        });
      }
    });
  };

  /**
   * Upload a new version.
   */
  $scope.uploadNewVersion = function (files, file) {
    if (!$scope.document.writable || !files || files.length === 0) {
      return;
    }

    var uploadedfile = files[0];
    var previousFileId = file.id;
    file._prevSnapshot = {
      id: file.id,
      name: file.name,
      create_date: file.create_date,
      mimetype: file.mimetype,
      version: file.version,
      version_label: file.version_label
    };
    file.id = undefined;
    file.progress = 0;
    file.name = uploadedfile.name;
    file.create_date = new Date().getTime();
    file.mimetype = uploadedfile.type;
    file.version++;
    file.version_label = null;
    $scope.uploadFile(uploadedfile, file, previousFileId);
  };

  /**
   * File has been drag & dropped.
   */
  $scope.fileDropped = function (files) {
    if (!$scope.document.writable) {
      return;
    }

    if (files && files.length) {
      $scope.files = $scope.files || [];
      // Sort by filename
      files = _.sortBy(files, 'name');

      // Adding files to the UI
      var newfiles = [];
      _.each(files, function (file) {
        var newfile = {
          progress: 0,
          name: file.name,
          create_date: new Date().getTime(),
          mimetype: file.type,
          status: $translate.instant('document.view.content.upload_pending')
        };
        $scope.files.push(newfile);
        newfiles.push(newfile);
      });

      // Uploading files sequentially (continue even if one file fails)
      var key = 0;
      var then = function() {
        if (files[key]) {
          $scope.uploadFile(files[key], newfiles[key++]).then(then, then);
        }
      };
      then();
    }
  };

  /**
   * Upload a file.
   */
  $scope.uploadFile = function(file, newfile, previousFileId) {
    // Upload the file
    newfile.status = $translate.instant('document.view.content.upload_progress');
    return Upload.upload({
      method: 'PUT',
      url: '../api/file',
      file: file,
      fields: {
        id: $stateParams.id,
        previousFileId: previousFileId
      }
    })
    .progress(function(e) {
      newfile.progress = parseInt(100.0 * e.loaded / e.total);
    })
    .success(function(data) {
      // Update local model with real data
      delete newfile._prevSnapshot;
      newfile.id = data.id;
      newfile.size = data.size;
      newfile.processing = true;
      newfile.thumbTimestamp = new Date().getTime();
      startProcessingPoll();

      // New file uploaded, increase used quota
      $rootScope.userInfo.storage_current += data.size;
      syncAfterFileChange(file.document_id || $stateParams.id, false);

    })
    .error(function (data) {
      newfile.status = $translate.instant('document.view.content.upload_error');
      if (data && data.type === 'QuotaReached') {
        newfile.status += ' - ' + $translate.instant('document.view.content.upload_error_quota');
      } else if (data && data.type === 'FileNameDuplicate') {
        newfile.status += ' - ' + $translate.instant('document.default.upload_error_duplicate');
        $uibModal.open({
          templateUrl: 'partial/docs/file.duplicate.modal.html',
          size: 'md',
          controller: ['$scope', '$uibModalInstance', function($mScope, $uibModalInstance) {
            $mScope.fileName = (data && data.file_name) || (file && file.name) || newfile.name;
            $mScope.duplicates = (data && data.duplicates) || [];
            $mScope.close = function() {
              $uibModalInstance.close();
            };
          }]
        });
      }
      if (newfile._prevSnapshot) {
        var snap = newfile._prevSnapshot;
        delete newfile._prevSnapshot;
        newfile.id = snap.id;
        newfile.name = snap.name;
        newfile.create_date = snap.create_date;
        newfile.mimetype = snap.mimetype;
        newfile.version = snap.version;
        newfile.version_label = snap.version_label;
        if (!data || data.type !== 'FileNameDuplicate') {
          $dialog.messageBox($translate.instant('document.view.content.upload_error'), newfile.status, [
            { result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }
          ]);
        }
      } else {
        // Remove failed placeholder card so the UI does not stay stuck
        var idx = $scope.files ? $scope.files.indexOf(newfile) : -1;
        if (idx !== -1) {
          $scope.files.splice(idx, 1);
        }
        if (!data || data.type !== 'FileNameDuplicate') {
          $dialog.messageBox($translate.instant('document.view.content.upload_error'), newfile.status, [
            { result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }
          ]);
        }
      }
    });
  };

  /**
   * Rename a file.
   */
  $scope.renameFile = function (file,title) {
    file.document_title = title;
    file.new_document_title = title;
    file.new_document_id = file.document_id;
    $uibModal.open({
      templateUrl: 'partial/docs/file.rename.html',
      controller: 'FileRename',
      resolve: {
        file: function () {
          return angular.copy(file);
        }
      }
    }).result.then(function (fileUpdated) {
      if (fileUpdated === null) {
        return;
      }
      if( fileUpdated.new_document_id===fileUpdated.document_id ){
        if( fileUpdated.new_document_title!=fileUpdated.document_title ){
          fileUpdated.new_document_title = $translate.instant('file.edit.document_name_error');
          return;
        }
      }
      // Rename the file
      Restangular.one('file/' + file.id).post('', {
        name: fileUpdated.name,
        document_id: fileUpdated.new_document_id,
        version_label: fileUpdated.version_label || ''
      }).then(function () {
        if( fileUpdated.new_document_id!=fileUpdated.document_id ){
          syncAfterFileChange(fileUpdated.new_document_id, true);
        }else {
          file.name = fileUpdated.name;
          file.version_label = fileUpdated.version_label || null;
          if ($state.includes('tagadmin.document')) {
            $scope.$emit('tagAdminDocumentFilesUpdated', { documentId: file.document_id || $stateParams.id });
          }
        }
      },function(error){
        file.name = $translate.instant('document.edit.rename_error');
      })
    });
  };

  /**
   * Process a file.
   */
  $scope.processFile = function (file) {
    Restangular.one('file/' + file.id).post('process').then(function () {
      file.processing = true;
      startProcessingPoll();
    });
  };

  /**
   * Open versions history.
   */
  $scope.openVersions = function (file) {
    $uibModal.open({
      templateUrl: 'partial/docs/file.versions.html',
      controller: 'ModalFileVersions',
      size: 'lg',
      resolve: {
        file: function () {
          return file;
        },
        writable: function () {
          return $scope.document && $scope.document.writable;
        }
      }
    }).result.finally(function () {
      $scope.loadFiles();
      if ($state.includes('tagadmin.document')) {
        $scope.$emit('tagAdminDocumentFilesUpdated', { documentId: $stateParams.id });
      }
    });
  };
});