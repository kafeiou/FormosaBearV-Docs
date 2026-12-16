'use strict';

/**
 * Document view controller.
 */
angular.module('docs').controller('DocumentView', function ($scope, $rootScope, $state, $stateParams, $location, $dialog, $uibModal, Restangular, $translate, Upload, WorkflowFormService) {
  // Load document data from server
  Restangular.one('document', $stateParams.id).get().then(function (data) {
    $scope.document = data;
    $rootScope.currentDocument = data;
    if (data && data.route_step && $state.current && $state.current.name && /\.content$/.test($state.current.name)) {
      var wfState = $state.current.name.replace(/\.content$/, '.workflow');
      $state.go(wfState, $stateParams, { location: 'replace' });
    }
  }, function (response) {
    $scope.error = response;
  });

  // Load comments from server
  Restangular.one('comment', $stateParams.id).get().then(function (data) {
    $scope.comments = data.comments;
  }, function (response) {
    $scope.commentsError = response;
  });

  /**
   * Add a comment.
   */
  $scope.comment = '';
  $scope.addComment = function () {
    if ($scope.comment.length === 0) {
      return;
    }

    Restangular.one('comment').put({
      id: $stateParams.id,
      content: $scope.comment
    }).then(function (data) {
      $scope.comment = '';
      $scope.comments.push(data);
    });
  };

  /**
   * Delete a comment.
   */
  $scope.deleteComment = function (comment) {
    var title = $translate.instant('document.view.delete_comment_title');
    var msg = $translate.instant('document.view.delete_comment_message');
    var btns = [
      {result: 'cancel', label: $translate.instant('cancel')},
      {result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}
    ];

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        Restangular.one('comment', comment.id).remove().then(function () {
          $scope.comments.splice($scope.comments.indexOf(comment), 1);
        });
      }
    });
  };

  /**
   * Delete a document.
   */
  $scope.deleteDocument = function (document) {
    var title = $translate.instant('document.view.delete_document_title');
    var msg = $translate.instant('document.view.delete_document_message');
    var btns = [
      {result: 'cancel', label: $translate.instant('cancel')},
      {result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}
    ];

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        Restangular.one('document', document.id).remove().then(function () {
          if ($scope.loadDocuments) {
            $scope.loadDocuments();
          }
          if ($state.includes('tagadmin.document')) {
            $scope.$emit('tagAdminDocumentTagsUpdated', { documentId: document.id });
            $state.go('tagadmin.default', { focus: $stateParams.focus });
          } else if ($state.includes('tag.document')) {
            $scope.$emit('tagBrowseDocumentDeleted', { documentId: document.id });
            $state.go('tag.view', { id: $stateParams.tagId, focus: $stateParams.focus });
          } else {
            $state.go('document.default');
          }
        });
      }
    });
  };

  /**
   * Open the share dialog.
   */
  $scope.share = function () {
    $uibModal.open({
      templateUrl: 'partial/docs/document.share.html',
      controller: 'DocumentModalShare'
    }).result.then(function (shareData) {
          if (shareData === null) {
            return;
          }
          var name = angular.isObject(shareData) ? shareData.name : shareData;
          var allowExport = angular.isObject(shareData) ? !!shareData.allow_export : false;

          // Share the document
          Restangular.one('share').put({
            name: name,
            id: $stateParams.id,
            allow_export: allowExport
          }).then(function (acl) {
                // Display the new share ACL and add it to the local ACLs
                $scope.showShare(acl);
                $scope.document.acls.push(acl);
                $scope.document.acls = angular.copy($scope.document.acls);
              })
        });
  };

  /**
   * Display a share.
   */
  $scope.showShare = function (share) {
    // Show the link
    var link = $location.absUrl().replace($location.path(), '').replace('#', '') + 'share.html#/share/' + $stateParams.id + '/' + share.id;
    var title = $translate.instant('document.view.shared_document_title');
    var modeText = $translate.instant(share.allow_export ? 'document.share.mode_allow_export' : 'document.share.mode_preview_only');
    var msg = $translate.instant('document.view.shared_document_message', { link: link }) +
        '<br><br><strong>' + $translate.instant('document.share.current_mode') + '：</strong>' + modeText;
    var btns = [
      {result: 'close', label: $translate.instant('close')}
    ];

    if ($rootScope.userInfo.username !== 'guest' && $scope.document && $scope.document.writable) {
      btns.unshift({
        result: 'toggle_export',
        label: $translate.instant(share.allow_export ? 'document.share.disable_export' : 'document.share.enable_export'),
        cssClass: share.allow_export ? 'btn-warning' : 'btn-success'
      });
      btns.unshift({result: 'unshare', label: $translate.instant('unshare'), cssClass: 'btn-danger'});
    } else if ($rootScope.userInfo.username !== 'guest') {
      btns.unshift({result: 'unshare', label: $translate.instant('unshare'), cssClass: 'btn-danger'});
    }

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'unshare') {
        // Unshare this document and update the local shares
        Restangular.one('share', share.id).remove().then(function () {
          $scope.document.acls = _.reject($scope.document.acls, function (s) {
            return share.id === s.id;
          });
        });
      } else if (result === 'toggle_export') {
        var nextAllow = !share.allow_export;
        Restangular.one('share', share.id).post('', { allow_export: nextAllow }).then(function (resp) {
          share.allow_export = resp && resp.allow_export !== undefined ? !!resp.allow_export : nextAllow;
          _.each($scope.document.acls, function (s) {
            if (s.id === share.id) {
              s.allow_export = share.allow_export;
            }
          });
          $scope.document.acls = angular.copy($scope.document.acls);
        });
      }
    });
  };

  /**
   * Export the current document to PDF.
   */
  $scope.exportPdf = function () {
    $uibModal.open({
      templateUrl: 'partial/docs/document.pdf.html',
      controller: 'DocumentModalPdf'
    });

    return false;
  };

  /**
   * Upload files directly within an allow_upload workflow step.
   */
  $scope.stepUploading = false;
  $scope.stepUploadError = '';
  $scope.uploadStepFiles = function (files) {
    if (!files || !files.length) {
      return;
    }
    $scope.stepUploadError = '';
    $scope.stepUploading = true;
    var remaining = files.length;
    _.each(files, function (file) {
      Upload.upload({
        method: 'PUT',
        url: '../api/file',
        data: { id: $stateParams.id },
        file: file
      }).then(function () {
        $rootScope.$broadcast('document:files:updated');
      }, function (err) {
        $scope.stepUploadError = (err && err.data && err.data.message) || $translate.instant('document.view.workflow_upload_error');
      })['finally'](function () {
        remaining--;
        if (remaining <= 0) {
          $scope.stepUploading = false;
        }
      });
    });
  };

  $scope.stepFormData = {};
  $scope.routeFormData = {};

  var syncRouteFormDataFromStep = function (step) {
    if (step && step.editable_route_fields && step.editable_route_fields.length > 0) {
      $scope.routeFormData = WorkflowFormService.hydrateFormData(step.editable_route_fields, step.route_form_data || {});
    } else {
      $scope.routeFormData = {};
    }
  };

  $scope.$watch('document.route_step', function (newStep) {
    syncRouteFormDataFromStep(newStep);
  });

  $scope.selectActiveRouteStep = function (step) {
    if (!step || !$scope.document) return;
    $scope.document.route_step = step;
    $scope.workflowComment = '';
    $scope.stepFormData = {};
    syncRouteFormDataFromStep(step);
    $scope.stepUploadError = '';
  };

  /**
   * Validate the workflow.
   */
  var submitValidateWorkflow = function (transition, commentText, returnToStepId) {
    $scope.stepUploadError = '';
    if ($scope.document && $scope.document.route_step && $scope.document.route_step.is_proxy
        && (!commentText || !commentText.trim())) {
      $scope.stepUploadError = $translate.instant('workflow_error.proxy_comment_required');
      return;
    }
    var stepFields = ($scope.document && $scope.document.route_step && $scope.document.route_step.form_fields) || [];
    var routeEditFields = ($scope.document && $scope.document.route_step && $scope.document.route_step.editable_route_fields) || [];
    if (transition !== 'REJECTED' && stepFields.length > 0) {
      var formErr = WorkflowFormService.validateClient(stepFields, $scope.stepFormData);
      if (formErr) {
        $scope.stepUploadError = formErr;
        return;
      }
    }
    if (transition !== 'REJECTED' && routeEditFields.length > 0) {
      var routeFormErr = WorkflowFormService.validateClient(routeEditFields, $scope.routeFormData);
      if (routeFormErr) {
        $scope.stepUploadError = routeFormErr;
        return;
      }
    }
    var payload = {
      documentId: $stateParams.id,
      transition: transition,
      comment: commentText
    };
    if ($scope.document && $scope.document.route_step && $scope.document.route_step.id) {
      payload.stepId = $scope.document.route_step.id;
    }
    if (returnToStepId) {
      payload.returnToStepId = returnToStepId;
    }
    if (stepFields.length > 0) {
      payload.formData = WorkflowFormService.serializeData(stepFields, $scope.stepFormData);
    }
    if (transition !== 'REJECTED' && routeEditFields.length > 0) {
      payload.routeFormData = WorkflowFormService.serializeData(routeEditFields, $scope.routeFormData);
    }
    Restangular.one('route').post('validate', payload).then(function (data) {
      $scope.workflowComment = '';
      $scope.stepFormData = {};
      $scope.routeFormData = {};
      $rootScope.$broadcast('workflow:updated');
      var title = $translate.instant('document.view.workflow_validated_title');
      var msg = $translate.instant('document.view.workflow_validated_message');
      var btns = [{result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary'}];
      $dialog.messageBox(title, msg, btns);

      if (data.readable) {
        $scope.document.route_step = data.route_step;
        $scope.document.route_steps = data.route_steps || (data.route_step ? [data.route_step] : []);
      } else {
        if ($scope.loadDocuments) {
          $scope.loadDocuments();
        }
        if ($state.includes('tagadmin.document')) {
          $state.go('tagadmin.default', { focus: $stateParams.focus });
        } else if ($state.includes('tag.document')) {
          $state.go('tag.view', { id: $stateParams.tagId, focus: $stateParams.focus });
        } else {
          $state.go('document.default');
        }
      }
    }, function (err) {
      $scope.stepUploadError = WorkflowFormService.translateError(err, 'workflow_center.quick_start_error', stepFields);
    });
  };

  $scope.validateWorkflow = function (transition) {
    if (transition !== 'REJECTED') {
      submitValidateWorkflow(transition, $scope.workflowComment, null);
      return;
    }
    var openRejectModal = function (returnCandidates) {
      var rejectModal = $uibModal.open({
        template:
          '<div class="modal-header">'
          + '  <h4 class="modal-title"><span class="fas fa-undo-alt text-danger"></span> {{ "workflow_reject.modal_title" | translate }}</h4>'
          + '</div>'
          + '<div class="modal-body">'
          + '  <p class="small text-muted" ng-if="candidates.length > 0">{{ "workflow_reject.modal_hint" | translate }}</p>'
          + '  <div class="form-group" ng-if="candidates.length > 0">'
          + '    <div class="radio">'
          + '      <label>'
          + '        <input type="radio" name="rejectTarget" ng-model="model.returnToStepId" value="" />'
          + '        <strong>{{ "workflow_reject.terminate_option" | translate }}</strong>'
          + '      </label>'
          + '    </div>'
          + '    <div class="radio" ng-repeat="c in candidates">'
          + '      <label>'
          + '        <input type="radio" name="rejectTarget" ng-model="model.returnToStepId" ng-value="c.id" />'
          + '        <span>{{ "workflow_reject.return_to_step" | translate: { num: c.stepNum, name: c.name } }}</span>'
          + '        <span class="text-muted small" ng-if="c.targetName"> ({{ c.targetName }})</span>'
          + '      </label>'
          + '    </div>'
          + '  </div>'
          + '  <p ng-if="candidates.length === 0"><strong>{{ "workflow_reject.terminate_option" | translate }}</strong></p>'
          + '  <div class="form-group" style="margin-bottom: 0;">'
          + '    <label>{{ "document.view.workflow_comment" | translate }} <span class="text-danger">*</span></label>'
          + '    <textarea class="form-control" rows="3" maxlength="500" ng-model="model.comment" required'
          + '              ng-attr-placeholder="{{ \'document.view.workflow_comment\' | translate }}"></textarea>'
          + '  </div>'
          + '</div>'
          + '<div class="modal-footer">'
          + '  <button type="button" class="btn btn-default" ng-click="dismiss()">{{ "cancel" | translate }}</button>'
          + '  <button type="button" class="btn btn-danger" ng-click="confirm()" ng-disabled="!model.comment || !model.comment.trim()">'
          + '    <span class="fas fa-times-circle"></span> {{ "workflow_transition.REJECTED" | translate }}'
          + '  </button>'
          + '</div>',
        controller: ['$scope', '$uibModalInstance', function ($rScope, $rModal) {
          $rScope.candidates = returnCandidates;
          $rScope.model = {
            returnToStepId: '',
            comment: $scope.workflowComment || ''
          };
          $rScope.dismiss = function () { $rModal.dismiss('cancel'); };
          $rScope.confirm = function () {
            if (!$rScope.model.comment || !$rScope.model.comment.trim()) return;
            $rModal.close($rScope.model);
          };
        }]
      });
      rejectModal.result.then(function (res) {
        submitValidateWorkflow('REJECTED', res.comment.trim(), res.returnToStepId || null);
      });
    };

    // Always open rejection confirmation modal; list earlier steps excluding USER steps targeting self
    var currentUsername = ($rootScope.userInfo && $rootScope.userInfo.username) || '';
    Restangular.one('route').get({ documentId: $stateParams.id }).then(function (resp) {
      var routes = (resp && resp.routes) || [];
      var activeRoute = _.find(routes, function (r) { return r.status === 'PENDING'; });
      var returnCandidates = [];
      if (activeRoute && activeRoute.steps) {
        var curId = $scope.document && $scope.document.route_step && $scope.document.route_step.id;
        var lastRejectIdx = -1;
        var curIdx = -1;
        for (var i = 0; i < activeRoute.steps.length; i++) {
          var s = activeRoute.steps[i];
          if (s.id === curId) {
            curIdx = i;
            break;
          }
          if (s.transition === 'REJECTED') {
            lastRejectIdx = i;
          }
        }
        for (var j = lastRejectIdx + 1; j < curIdx; j++) {
          var cand = activeRoute.steps[j];
          if (!cand.end_date) continue;
          // Disallow returning to a USER step targeting oneself (GROUP steps remain allowed)
          if (cand.target && cand.target.type === 'USER' && cand.target.name === currentUsername) {
            continue;
          }
          returnCandidates.push({
            id: cand.id,
            stepNum: j - lastRejectIdx,
            name: cand.name,
            targetName: (cand.target && cand.target.name) || ''
          });
        }
      }
      openRejectModal(returnCandidates);
    }, function () {
      openRejectModal([]);
    });
  };
});