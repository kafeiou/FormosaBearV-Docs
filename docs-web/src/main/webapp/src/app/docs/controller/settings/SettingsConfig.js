'use strict';

/**
 * Settings config page controller.
 */
angular.module('docs').controller('SettingsConfig', function($scope, $rootScope, Restangular, $dialog, $translate, $timeout, $uibModal, $state, $document) {
  var EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var EN_MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var EN_DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var EN_DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  $scope.formatEnglishDate = function (date, pattern) {
    var d = date || new Date();
    var fmt = (pattern && angular.isString(pattern) && pattern.trim().length > 0) ? pattern.trim() : 'dd MMM yyyy';
    var pad2 = function (n) { return n < 10 ? '0' + n : '' + n; };
    return fmt.replace(/yyyy|YYYY|yy|YY|MMMM|MMM|MM|M|dddd|ddd|EEEE|EEE|dd|DD|d|D/g, function (token) {
      switch (token) {
        case 'yyyy':
        case 'YYYY':
          return '' + d.getFullYear();
        case 'yy':
        case 'YY':
          return pad2(d.getFullYear() % 100);
        case 'MMMM':
          return EN_MONTHS_FULL[d.getMonth()];
        case 'MMM':
          return EN_MONTHS_SHORT[d.getMonth()];
        case 'MM':
          return pad2(d.getMonth() + 1);
        case 'M':
          return '' + (d.getMonth() + 1);
        case 'dddd':
        case 'EEEE':
          return EN_DAYS_FULL[d.getDay()];
        case 'ddd':
        case 'EEE':
          return EN_DAYS_SHORT[d.getDay()];
        case 'dd':
        case 'DD':
          return pad2(d.getDate());
        case 'd':
        case 'D':
          return '' + d.getDate();
        default:
          return token;
      }
    });
  };

  $scope.watermark = {
    enabled: false,
    date_format: 'dd MMM yyyy'
  };

  $scope.getWatermarkPreviewText = function () {
    var username = ($rootScope.userInfo && $rootScope.userInfo.username && !$rootScope.userInfo.anonymous)
      ? $rootScope.formatUserFull($rootScope.userInfo.username, $rootScope.userInfo.name)
      : 'admin';
    return username + ' \u00B7 ' + $scope.formatEnglishDate(new Date(), $scope.watermark.date_format);
  };

  // Get the app configuration
  Restangular.one('app').get().then(function (data) {
    $rootScope.app = data;
    $scope.general = {
      default_language: data.default_language,
      base_url: data.base_url || 'http://localhost:8080'
    };
    $scope.watermark = {
      enabled: !!data.preview_watermark_enabled,
      date_format: data.preview_watermark_date_format || 'dd MMM yyyy'
    };
  });

  // Enable/disable search engine indexing (robots.txt & X-Robots-Tag)
  $scope.changeRobotsIndexing = function (enabled) {
    Restangular.one('app').post('config_robots', {
      enabled: enabled
    }).then(function () {
      $scope.app.robots_indexing_enabled = enabled;
    });
  };

  // Allow/block loopback workflow webhook targets (localhost / 127.0.0.1 / ::1)
  $scope.changeWebhookAllowLoopback = function (allow) {
    Restangular.one('app').post('config_webhook', {
      allow_loopback: !!allow
    }).then(function (resp) {
      $scope.app.webhook_allow_loopback = !!(resp && resp.webhook_allow_loopback);
    });
  };

  // Enable/disable OCR
  $scope.changeOcrEnabled = function (enabled) {
    Restangular.one('app').post('ocr', {
      enabled: enabled
    }).then(function () {
      $scope.app.ocr_enabled = enabled;
    });
  };

  $scope.openOrgLabelsModal = function () {
    $uibModal.open({
      size: 'lg',
      template:
        '<div class="modal-header">'
        + '  <button type="button" class="close" ng-click="cancel()">&times;</button>'
        + '  <h4 class="modal-title"><span class="fas fa-sitemap"></span> {{ \'settings.config.org_labels_modal_title\' | translate }}</h4>'
        + '</div>'
        + '<div class="modal-body">'
        + '  <div class="form-inline" style="margin-bottom: 12px;">'
        + '    <label style="margin-right: 8px;">{{ \'settings.config.org_labels_language\' | translate }}:</label>'
        + '    <select class="form-control input-sm" ng-model="activeLang">'
        + '      <option ng-repeat="l in supportedLangs" value="{{ l.code }}">{{ l.label }}</option>'
        + '    </select>'
        + '    <span class="small text-muted" style="margin-left: 10px;">{{ \'settings.config.org_labels_empty_hint\' | translate }}</span>'
        + '  </div>'
        + '  <ul class="nav nav-tabs" style="margin-bottom: 12px;">'
        + '    <li ng-class="{ active: activeTab === \'org\' }"><a href ng-click="activeTab = \'org\'">{{ \'settings.config.org_labels_tab_org\' | translate }}</a></li>'
        + '    <li ng-class="{ active: activeTab === \'rank\' }"><a href ng-click="activeTab = \'rank\'">{{ \'settings.config.org_labels_tab_rank\' | translate }}</a></li>'
        + '  </ul>'
        + '  <div ng-if="activeTab === \'org\'">'
        + '    <div class="form-horizontal">'
        + '      <div class="form-group" ng-repeat="lvl in [1, 2, 3, 4]">'
        + '        <label class="col-sm-3 control-label">L{{ lvl }}</label>'
        + '        <div class="col-sm-9">'
        + '          <input type="text" class="form-control input-sm" maxlength="100"'
        + '                 ng-model="orgLevels[lvl][activeLang]"'
        + '                 ng-attr-placeholder="{{ (\'org_level.l\' + lvl) | translate }}" />'
        + '        </div>'
        + '      </div>'
        + '    </div>'
        + '  </div>'
        + '  <div ng-if="activeTab === \'rank\'">'
        + '    <div class="row small text-muted" style="margin-bottom: 6px; font-weight: 600;">'
        + '      <div class="col-xs-2">#</div>'
        + '      <div class="col-xs-5">{{ \'settings.config.org_labels_col_rank_name\' | translate }}</div>'
        + '      <div class="col-xs-5">{{ \'settings.config.org_labels_col_default_title\' | translate }}</div>'
        + '    </div>'
        + '    <div class="row" ng-repeat="r in [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]" style="margin-bottom: 6px;">'
        + '      <div class="col-xs-2" style="padding-top: 5px;"><strong>#{{ r }}</strong></div>'
        + '      <div class="col-xs-5">'
        + '        <input type="text" class="form-control input-sm" maxlength="100"'
        + '               ng-model="jobRanks[r][activeLang]"'
        + '               ng-attr-placeholder="{{ (\'job_rank.r\' + r) | translate }}" />'
        + '      </div>'
        + '      <div class="col-xs-5">'
        + '        <input type="text" class="form-control input-sm" maxlength="100"'
        + '               ng-model="jobRankTitles[r][activeLang]"'
        + '               ng-attr-placeholder="{{ (\'job_rank_title.r\' + r) | translate }}" />'
        + '      </div>'
        + '    </div>'
        + '  </div>'
        + '  <div class="alert alert-danger small" ng-if="errorMsg" style="margin-top: 10px; margin-bottom: 0;">{{ errorMsg }}</div>'
        + '</div>'
        + '<div class="modal-footer">'
        + '  <button type="button" class="btn btn-warning pull-left" ng-click="resetDefaults()" ng-disabled="saving">'
        + '    <span class="fas fa-undo"></span> {{ \'settings.config.org_labels_reset\' | translate }}'
        + '  </button>'
        + '  <button type="button" class="btn btn-default" ng-click="cancel()">{{ \'cancel\' | translate }}</button>'
        + '  <button type="button" class="btn btn-primary" ng-click="save()" ng-disabled="saving">'
        + '    <span class="fas fa-save"></span> {{ \'save\' | translate }}'
        + '  </button>'
        + '</div>',
      controller: function ($scope, $uibModalInstance) {
        $scope.supportedLangs = $rootScope.SUPPORTED_I18N_LANGS || [];
        var curLang = ($translate.use() || 'en').replace('-', '_');
        var matchedLang = _.find($scope.supportedLangs, function (l) { return l.code === curLang; });
        $scope.activeLang = matchedLang ? matchedLang.code : 'en';
        $scope.activeTab = 'org';
        $scope.saving = false;
        $scope.errorMsg = '';
        $scope.orgLevels = { 1: {}, 2: {}, 3: {}, 4: {} };
        $scope.jobRanks = { 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {}, 7: {}, 8: {}, 9: {}, 10: {} };
        $scope.jobRankTitles = { 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {}, 7: {}, 8: {}, 9: {}, 10: {} };

        Restangular.one('app/config_org_labels').get().then(function (data) {
          angular.forEach([1, 2, 3, 4], function (lvl) {
            $scope.orgLevels[lvl] = angular.copy((data.org_levels && data.org_levels[String(lvl)]) || {});
          });
          angular.forEach([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], function (r) {
            $scope.jobRanks[r] = angular.copy((data.job_ranks && data.job_ranks[String(r)]) || {});
            $scope.jobRankTitles[r] = angular.copy((data.job_rank_titles && data.job_rank_titles[String(r)]) || {});
          });
        });

        $scope.resetDefaults = function () {
          angular.forEach([1, 2, 3, 4], function (lvl) {
            delete $scope.orgLevels[lvl][$scope.activeLang];
          });
          angular.forEach([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], function (r) {
            delete $scope.jobRanks[r][$scope.activeLang];
            delete $scope.jobRankTitles[r][$scope.activeLang];
          });
        };

        $scope.save = function () {
          $scope.saving = true;
          $scope.errorMsg = '';
          Restangular.one('app/config_org_labels').post('', {
            org_levels: JSON.stringify($scope.orgLevels),
            job_ranks: JSON.stringify($scope.jobRanks),
            job_rank_titles: JSON.stringify($scope.jobRankTitles)
          }).then(function (res) {
            $scope.saving = false;
            if ($rootScope.app) {
              $rootScope.app.org_levels = res.org_levels || {};
              $rootScope.app.job_ranks = res.job_ranks || {};
              $rootScope.app.job_rank_titles = res.job_rank_titles || {};
            }
            $uibModalInstance.close(res);
          }, function (err) {
            $scope.saving = false;
            $scope.errorMsg = (err && err.data && err.data.message) || $translate.instant('error.general');
          });
        };

        $scope.cancel = function () {
          $uibModalInstance.dismiss('cancel');
        };
      }
    });
  };

  // Load detailed OCR provider config (admin-only)
  $scope.ocrAvailableModels = [];
  $scope.ocrTestResult = null;
  $scope.ocrTesting = false;
  $scope.tesseractTestResult = null;
  $scope.tesseractTesting = false;
  $scope.ocrSaving = false;
  $scope.ocrSaveSuccess = false;
  $scope.ocrSaveError = null;

  Restangular.one('app/ocr').get().then(function (data) {
    $scope.ocrConfig = {
      engine: data.engine || 'tesseract',
      fallback_tesseract: data.fallback_tesseract !== false,
      ai_base_url: data.ai_base_url || 'http://localhost:11434',
      ai_api_key: '',
      ai_api_key_set: !!data.ai_api_key_set,
      clear_api_key: false,
      ai_model: data.ai_model || '',
      ai_timeout_seconds: data.ai_timeout_seconds || 120,
      ai_prompt: data.ai_prompt || '',
      pdf_force_ai: !!data.pdf_force_ai,
      tesseract_path: data.tesseract_path || ''
    };
  });

  $scope.onOcrEngineChange = function () {
    $scope.ocrTestResult = null;
    $scope.tesseractTestResult = null;
    $scope.ocrAvailableModels = [];
    if ($scope.ocrConfig.engine === 'ollama' && !$scope.ocrConfig.ai_base_url) {
      $scope.ocrConfig.ai_base_url = 'http://localhost:11434';
    }
  };

  $scope.testTesseract = function () {
    if (!$scope.ocrConfig) return;
    $scope.tesseractTesting = true;
    $scope.tesseractTestResult = null;
    Restangular.one('app/ocr').post('test-tesseract', {
      tesseract_path: $scope.ocrConfig.tesseract_path || ''
    }).then(function (res) {
      $scope.tesseractTesting = false;
      $scope.tesseractTestResult = res;
    }, function (err) {
      $scope.tesseractTesting = false;
      $scope.tesseractTestResult = {
        ok: false,
        resolved_path: '',
        version: '',
        languages: [],
        error: (err && err.data && err.data.message) || 'Connection error'
      };
    });
  };

  $scope.testOcrConnection = function () {
    if (!$scope.ocrConfig) return;
    $scope.ocrTesting = true;
    $scope.ocrTestResult = null;
    Restangular.one('app/ocr').post('test', {
      engine: $scope.ocrConfig.engine,
      ai_base_url: $scope.ocrConfig.ai_base_url,
      ai_api_key: $scope.ocrConfig.ai_api_key,
      clear_api_key: $scope.ocrConfig.clear_api_key,
      ai_model: $scope.ocrConfig.ai_model,
      ai_timeout_seconds: $scope.ocrConfig.ai_timeout_seconds
    }).then(function (res) {
      $scope.ocrTesting = false;
      $scope.ocrTestResult = res;
      $scope.ocrAvailableModels = res.models || [];
    }, function (err) {
      $scope.ocrTesting = false;
      $scope.ocrTestResult = {
        ok: false,
        models: [],
        error: (err && err.data && err.data.message) || 'Connection error'
      };
    });
  };

  $scope.saveOcrConfig = function () {
    if (!$scope.ocrConfig) return;
    $scope.ocrSaving = true;
    $scope.ocrSaveSuccess = false;
    $scope.ocrSaveError = null;
    Restangular.one('app/ocr').post('config', {
      engine: $scope.ocrConfig.engine,
      fallback_tesseract: $scope.ocrConfig.fallback_tesseract,
      ai_base_url: $scope.ocrConfig.ai_base_url,
      ai_api_key: $scope.ocrConfig.ai_api_key,
      clear_api_key: $scope.ocrConfig.clear_api_key,
      ai_model: $scope.ocrConfig.ai_model,
      ai_timeout_seconds: $scope.ocrConfig.ai_timeout_seconds,
      ai_prompt: $scope.ocrConfig.ai_prompt,
      pdf_force_ai: $scope.ocrConfig.pdf_force_ai,
      tesseract_path: $scope.ocrConfig.tesseract_path
    }).then(function () {
      $scope.ocrSaving = false;
      $scope.ocrSaveSuccess = true;
      if ($scope.ocrConfig.clear_api_key) {
        $scope.ocrConfig.ai_api_key_set = false;
        $scope.ocrConfig.clear_api_key = false;
      } else if ($scope.ocrConfig.ai_api_key) {
        $scope.ocrConfig.ai_api_key_set = true;
        $scope.ocrConfig.ai_api_key = '';
      }
      if ($rootScope.app) {
        $rootScope.app.ocr_engine = $scope.ocrConfig.engine;
      }
      $timeout(function () { $scope.ocrSaveSuccess = false; }, 3000);
    }, function (err) {
      $scope.ocrSaving = false;
      $scope.ocrSaveError = (err && err.data && err.data.message) || 'Save failed';
    });
  };

  // Enable/disable permanent file deletion on disk (file.delete)
  $scope.changeFileDelete = function (enabled) {
    Restangular.one('app').post('file_delete', {
      enabled: enabled
    }).then(function () {
      $scope.app.file_delete = enabled;
    });
  };

  // Enable/disable duplicate filenames (file.duplicate)
  
  // Enable/disable file download (file.download)
  $scope.changeFileDownload = function (enabled) {
    Restangular.one('app').post('file_download', {
      enabled: enabled
    }).then(function () {
      $scope.app.file_download = enabled;
      $rootScope.app.file_download = enabled;
    });
  };

  // Enable/disable silent file version swap for privileged users (default disabled)
  $scope.changeFileSwap = function (enabled) {
    Restangular.one('app').post('file_swap', {
      enabled: enabled
    }).then(function () {
      $scope.app.file_swap = enabled;
      if ($rootScope.app) {
        $rootScope.app.file_swap = enabled;
      }
    });
  };

  // Enable/disable viewing non-member groups for regular users (default disabled)
  $scope.changeGroupViewAll = function (enabled) {
    Restangular.one('app').post('group_view_all', {
      enabled: enabled
    }).then(function () {
      $scope.app.group_view_all = enabled;
      if ($rootScope.app) {
        $rootScope.app.group_view_all = enabled;
      }
    });
  };

  // Enable/disable document preview watermark
  $scope.watermarkSaved = false;
  $scope.changePreviewWatermark = function (enabled) {
    $scope.watermark.enabled = enabled;
    var fmt = ($scope.watermark.date_format && $scope.watermark.date_format.trim().length > 0)
      ? $scope.watermark.date_format.trim()
      : 'dd MMM yyyy';
    Restangular.one('app').post('config_watermark', {
      enabled: enabled,
      date_format: fmt
    }).then(function () {
      $scope.watermark.date_format = fmt;
      $scope.app.preview_watermark_enabled = enabled;
      $scope.app.preview_watermark_date_format = fmt;
      $rootScope.app.preview_watermark_enabled = enabled;
      $rootScope.app.preview_watermark_date_format = fmt;
    });
  };

  // Save document preview watermark date format
  $scope.saveWatermarkConfig = function () {
    var fmt = ($scope.watermark.date_format && $scope.watermark.date_format.trim().length > 0)
      ? $scope.watermark.date_format.trim()
      : 'dd MMM yyyy';
    Restangular.one('app').post('config_watermark', {
      enabled: !!$scope.watermark.enabled,
      date_format: fmt
    }).then(function () {
      $scope.watermark.date_format = fmt;
      $scope.app.preview_watermark_enabled = !!$scope.watermark.enabled;
      $scope.app.preview_watermark_date_format = fmt;
      $rootScope.app.preview_watermark_enabled = !!$scope.watermark.enabled;
      $rootScope.app.preview_watermark_date_format = fmt;
      $scope.watermarkSaved = true;
      $timeout(function () {
        $scope.watermarkSaved = false;
      }, 3000);
    });
  };

  $scope.changeFileDuplicate = function (enabled) {
    Restangular.one('app').post('file_duplicate', {
      enabled: enabled
    }).then(function () {
      $scope.app.file_duplicate = enabled;
    });
  };

  // One-time lock for file encryption mode (file.encrypt)
  $scope.lockFileEncrypt = function (enabled) {
    var title = $translate.instant('settings.config.file_encrypt_confirm_title');
    var modeText = enabled ?
      $translate.instant('settings.config.file_encrypt_mode_encrypted') :
      $translate.instant('settings.config.file_encrypt_mode_unencrypted');
    var msg = $translate.instant('settings.config.file_encrypt_confirm_message', { mode: modeText });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }
    ];

    $dialog.messageBox(title, msg, btns, function (result) {
      if (result === 'ok') {
        var processingModal = $uibModal.open({
          template: '<div class="modal-body text-center" style="padding: 25px;">'
            + '<span class="fas fa-circle-notch fa-spin fa-2x text-primary"></span>'
            + '<p style="margin-top: 12px; margin-bottom: 0;">'
            + $translate.instant('settings.config.file_encrypt_processing')
            + '</p></div>',
          backdrop: 'static',
          keyboard: false,
          size: 'sm'
        });
        Restangular.one('app').post('file_encrypt', {
          enabled: enabled
        }).then(function () {
          $scope.app.file_encrypt = enabled;
          $scope.app.file_encrypt_locked = true;
          processingModal.close();
          $state.reload();
        }, function () {
          processingModal.close();
        });
      }
    });
  };

  // Fetch the current theme configuration
  Restangular.one('theme').get().then(function (data) {
    $scope.theme = data;
    $rootScope.appName = $scope.theme.name;
  });

  // Delegated Workflow Manager Groups
  $scope.wfManagerGroupsAll = [];
  $scope.wfManagerGroupIds = [];
  $scope.wfManagerSaving = false;
  $scope.wfManagerSaved = false;
  $scope.wfManagerSearch = { query: '', open: false };
  $scope.wfManagerMaxVisible = 25;
  $scope.wfManagerVisibleGroups = [];
  $scope.wfManagerSelectedGroups = [];
  $scope.wfManagerTotalMatched = 0;

  $scope.filterWfManagerGroups = function () {
    var map = {};
    _.each($scope.wfManagerGroupsAll, function (g) {
      map[g.id] = g;
    });
    var selected = [];
    _.each($scope.wfManagerGroupIds, function (gid) {
      if (map[gid]) {
        selected.push(map[gid]);
      }
    });
    $scope.wfManagerSelectedGroups = selected;

    var q = ($scope.wfManagerSearch.query || '').trim().toLowerCase();
    var matched = _.filter($scope.wfManagerGroupsAll, function (g) {
      if ($scope.wfManagerGroupIds.indexOf(g.id) !== -1) {
        return false;
      }
      if (!q) {
        return true;
      }
      var nameMatch = g.name && g.name.toLowerCase().indexOf(q) !== -1;
      var parentMatch = g.parent && g.parent.toLowerCase().indexOf(q) !== -1;
      return nameMatch || parentMatch;
    });
    $scope.wfManagerTotalMatched = matched.length;
    $scope.wfManagerVisibleGroups = matched.slice(0, $scope.wfManagerMaxVisible);
  };

  $scope.openWfManagerDropdown = function () {
    $scope.wfManagerSearch.open = true;
    $scope.filterWfManagerGroups();
  };

  $scope.clearWfManagerSearch = function () {
    $scope.wfManagerSearch.query = '';
    $scope.filterWfManagerGroups();
  };

  $scope.onWfManagerKeydown = function ($event) {
    if ($event && $event.keyCode === 27) {
      $scope.wfManagerSearch.open = false;
    }
  };

  $scope.addWfManagerGroup = function (g) {
    if (!g || $scope.wfManagerGroupIds.indexOf(g.id) !== -1) {
      return;
    }
    $scope.wfManagerSaved = false;
    $scope.wfManagerGroupIds.push(g.id);
    $scope.filterWfManagerGroups();
  };

  $scope.removeWfManagerGroup = function (gid) {
    var idx = $scope.wfManagerGroupIds.indexOf(gid);
    if (idx !== -1) {
      $scope.wfManagerSaved = false;
      $scope.wfManagerGroupIds.splice(idx, 1);
      $scope.filterWfManagerGroups();
    }
  };

  var onDocClickWfManager = function () {
    if ($scope.wfManagerSearch.open) {
      $scope.$applyAsync(function () {
        $scope.wfManagerSearch.open = false;
      });
    }
  };
  $document.on('click', onDocClickWfManager);
  $scope.$on('$destroy', function () {
    $document.off('click', onDocClickWfManager);
  });

  Restangular.one('group').get().then(function (data) {
    $scope.wfManagerGroupsAll = _.filter((data && data.groups) || [], function (g) {
      return g.name !== 'administrators';
    });
    $scope.filterWfManagerGroups();
  });
  Restangular.one('app/config_workflow_managers').get().then(function (data) {
    $scope.wfManagerGroupIds = (data && data.group_ids) || [];
    $scope.filterWfManagerGroups();
  });

  $scope.saveWfManagerGroups = function () {
    $scope.wfManagerSaving = true;
    $scope.wfManagerSaved = false;
    Restangular.one('app').post('config_workflow_managers', {
      group_ids: $scope.wfManagerGroupIds.join(',')
    }).then(function (resp) {
      $scope.wfManagerSaving = false;
      $scope.wfManagerSaved = true;
      $scope.wfManagerSearch.open = false;
      if (resp && resp.group_ids) {
        $scope.wfManagerGroupIds = resp.group_ids;
      }
      $scope.filterWfManagerGroups();
    }, function () {
      $scope.wfManagerSaving = false;
    });
  };

  // Update the theme
  $scope.update = function () {
    $scope.theme.name = $scope.theme.name.length === 0 ? 'FormosaBearV-docs' : $scope.theme.name;
    Restangular.one('theme').post('', $scope.theme).then(function () {
      var stylesheet = $('#theme-stylesheet')[0];
      stylesheet.href = stylesheet.href.replace(/\?.*|$/, '?' + new Date().getTime());
      $rootScope.appName = $scope.theme.name;
    });
  };

  // Send an image
  $scope.sendingImage = false;
  $scope.sendImage = function (type, image) {
    // Build the payload
    var formData = new FormData();
    formData.append('image', image);

    // Send the file
    var done = function() {
      $scope.$apply(function() {
        $scope.sendingImage = false;
        $scope[type] = null;
      });
    };
    $scope.sendingImage = true;
    $.ajax({
      type: 'PUT',
      url: '../api/theme/image/' + type,
      data: formData,
      cache: false,
      contentType: false,
      processData: false,
      success: function() {
        done();
      },
      error: function() {
        done();
      }
    });
  };

  // Load SMTP config
  Restangular.one('app/config_smtp').get().then(function (data) {
    $scope.smtp = data;
    if (!$scope.smtp.from_name) {
      $scope.smtp.from_name = 'FormosaBearV';
    }
    if (!$scope.smtp.security) {
      $scope.smtp.security = 'AUTO';
    }
    if (!$scope.smtp.test_to && $rootScope.userInfo && $rootScope.userInfo.email) {
      $scope.smtp.test_to = $rootScope.userInfo.email;
    }
  });

  // Edit SMTP config
  $scope.editSmtpConfig = function () {
    Restangular.one('app').post('config_smtp', $scope.smtp).then(function () {
      var title = $translate.instant('settings.config.smtp_updated_title');
      var msg = $translate.instant('settings.config.smtp_updated');
      var btns = [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }];
      $dialog.messageBox(title, msg, btns);
    });
  };

  // Test SMTP connection
  $scope.testingSmtp = false;
  $scope.testSmtp = function () {
    if (!$scope.smtp || !$scope.smtp.test_to) {
      var title = $translate.instant('settings.config.smtp_test_failed_title');
      var msg = $translate.instant('validation.email');
      var btns = [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }];
      $dialog.messageBox(title, msg, btns);
      return;
    }
    $scope.testingSmtp = true;
    Restangular.one('app').post('test_smtp', {
      to: $scope.smtp.test_to,
      hostname: $scope.smtp.hostname,
      port: $scope.smtp.port,
      security: $scope.smtp.security,
      username: $scope.smtp.username,
      password: $scope.smtp.password,
      from: $scope.smtp.from,
      from_name: $scope.smtp.from_name
    }).then(function () {
      $scope.testingSmtp = false;
      var title = $translate.instant('settings.config.smtp_test_success_title');
      var msg = $translate.instant('settings.config.smtp_test_success_msg', { to: $scope.smtp.test_to });
      var btns = [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-success' }];
      $dialog.messageBox(title, msg, btns);
    }, function (err) {
      $scope.testingSmtp = false;
      var title = $translate.instant('settings.config.smtp_test_failed_title');
      var errDetail = err && err.data && err.data.message ? err.data.message : (err && err.statusText ? err.statusText : 'Unknown error');
      var msg = $translate.instant('settings.config.smtp_test_failed_msg') + '<br/><br/><div class="alert alert-danger" style="margin-bottom: 0; word-break: break-all; font-family: monospace; font-size: 12px; text-align: left;">' + errDetail + '</div>';
      var btns = [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }];
      $dialog.messageBox(title, msg, btns);
    });
  };

  // Edit general config
  $scope.editGeneralConfig = function () {
    Restangular.one('app').post('config', $scope.general);
  };

  // Get the webhooks
  $scope.loadWebhooks = function () {
    Restangular.one('webhook').get().then(function (data) {
      $scope.webhooks = data.webhooks;
    });
  };

  $scope.loadWebhooks();

  // Add a webhook
  $scope.webhook = {
    event: 'DOCUMENT_CREATED'
  };
  $scope.addWebhook = function () {
    Restangular.one('webhook').put($scope.webhook).then(function () {
      $scope.loadWebhooks();
    })
  };

  // Delete a webhook
  $scope.deleteWebhook = function (webhook) {
    Restangular.one('webhook', webhook.id).remove().then(function () {
      $scope.loadWebhooks();
    });
  };
});
