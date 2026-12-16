'use strict';

/**
 * FormosaBearV application.
 */
angular.module('docs',
    // Dependencies
    ['ui.router', 'ui.bootstrap', 'dialog', 'ngProgress', 'monospaced.qrcode', 'yaru22.angular-timeago', 'ui.validate',
      'ui.sortable', 'restangular', 'ngSanitize', 'ngTouch', 'colorpicker.module', 'ngFileUpload', 'pascalprecht.translate',
      'tmh.dynamicLocale', 'ngOnboarding']
  )

/**
 * Configuring modules.
 */
.config(function($locationProvider, $urlRouterProvider, $stateProvider, $httpProvider, $qProvider,
                 RestangularProvider, $translateProvider, timeAgoSettings, tmhDynamicLocaleProvider) {
  $locationProvider.hashPrefix('');
  $urlRouterProvider.when('/document/:id/file/:fileId', '/document/view/:id/content/file/:fileId');

  // Configuring UI Router
  $stateProvider
    .state('main', {
      url: '',
      views: {
        'page': {
          templateUrl: 'partial/docs/main.html',
          controller: 'Main'
        }
      }
    })
    .state('passwordreset', {
      url: '/passwordreset/:key',
      views: {
        'page': {
          templateUrl: 'partial/docs/passwordreset.html',
          controller: 'PasswordReset'
        }
      }
    })
    .state('tag', {
      url: '/tag',
      abstract: true,
      views: {
        'page': {
          template: '<div ui-view="tag"></div>'
        }
      }
    })
    .state('tag.default', {
      url: '?focus',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('tagadmin.default', { focus: $stateParams.focus }, { location: 'replace' });
        });
      }]
    })
    .state('tag.view', {
      url: '/:id?focus',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('tagadmin.edit', { id: $stateParams.id, focus: $stateParams.focus }, { location: 'replace' });
        });
      }]
    })
    .state('tag.view.file', {
      url: '/document/:docId/file/:fileId',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('tagadmin.document.view.content.file', { id: $stateParams.docId, fileId: $stateParams.fileId, focus: $stateParams.focus }, { location: 'replace' });
        });
      }]
    })
    .state('tag.document', {
      url: '/:tagId/document/:id?focus',
      abstract: true,
      views: {
        'tag': {
          template: '<div ui-view="docview"></div>'
        }
      }
    })
    .state('tag.document.view', {
      url: '/view',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('tagadmin.document.view.content', { id: $stateParams.id, focus: $stateParams.focus }, { location: 'replace' });
        });
      }]
    })
    .state('tag.document.view.content', {
      url: '/content',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('tagadmin.document.view.content', { id: $stateParams.id, focus: $stateParams.focus }, { location: 'replace' });
        });
      }]
    })
    .state('tag.document.view.content.file', {
      url: '/file/:fileId',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('tagadmin.document.view.content.file', { id: $stateParams.id, fileId: $stateParams.fileId, focus: $stateParams.focus }, { location: 'replace' });
        });
      }]
    })
    .state('tag.document.view.workflow', {
      url: '/workflow',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('tagadmin.document.view.workflow', { id: $stateParams.id, focus: $stateParams.focus }, { location: 'replace' });
        });
      }]
    })
    .state('tag.document.view.permissions', {
      url: '/permissions',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('tagadmin.document.view.permissions', { id: $stateParams.id, focus: $stateParams.focus }, { location: 'replace' });
        });
      }]
    })
    .state('tag.document.view.activity', {
      url: '/activity',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('tagadmin.document.view.activity', { id: $stateParams.id, focus: $stateParams.focus }, { location: 'replace' });
        });
      }]
    })
    .state('tag.document.edit', {
      url: '/edit?files',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('tagadmin.document.edit', { id: $stateParams.id, files: $stateParams.files, focus: $stateParams.focus }, { location: 'replace' });
        });
      }]
    })
    .state('tagadmin', {
      url: '/tagadmin',
      abstract: true,
      views: {
        'page': {
          templateUrl: 'partial/docs/tag.admin.html',
          controller: 'Tag'
        }
      }
    })
    .state('tagadmin.default', {
      url: '?focus',
      views: {
        'tag': {
          templateUrl: 'partial/docs/tag.admin.default.html'
        }
      }
    })
    .state('tagadmin.documentAdd', {
      url: '/document-add?tagId&focus',
      views: {
        'tag': {
          templateUrl: 'partial/docs/document.edit.html',
          controller: 'DocumentEdit'
        }
      }
    })
    .state('tagadmin.document', {
      url: '/document/:id?focus',
      views: {
        'tag': {
          templateUrl: 'partial/docs/tag.admin.document.html',
          controller: 'TagAdminDocument'
        }
      }
    })
    .state('tagadmin.document.view', {
      url: '/view',
      redirectTo: 'tagadmin.document.view.content',
      views: {
        'docview': {
          templateUrl: 'partial/docs/document.view.html',
          controller: 'DocumentView'
        }
      }
    })
    .state('tagadmin.document.view.content', {
      url: '/content',
      views: {
        'tab': {
          templateUrl: 'partial/docs/document.view.content.html',
          controller: 'DocumentViewContent'
        }
      }
    })
    .state('tagadmin.document.view.content.file', {
      url: '/file/:fileId',
      views: {
        'file': {
          controller: 'FileView'
        }
      }
    })
    .state('tagadmin.document.view.workflow', {
      url: '/workflow',
      views: {
        'tab': {
          templateUrl: 'partial/docs/document.view.workflow.html',
          controller: 'DocumentViewWorkflow'
        }
      }
    })
    .state('tagadmin.document.view.permissions', {
      url: '/permissions',
      views: {
        'tab': {
          templateUrl: 'partial/docs/document.view.permissions.html',
          controller: 'DocumentViewPermissions'
        }
      }
    })
    .state('tagadmin.document.view.activity', {
      url: '/activity',
      views: {
        'tab': {
          templateUrl: 'partial/docs/document.view.activity.html',
          controller: 'DocumentViewActivity'
        }
      }
    })
    .state('tagadmin.document.edit', {
      url: '/edit?files',
      views: {
        'docview': {
          templateUrl: 'partial/docs/document.edit.html',
          controller: 'DocumentEdit'
        }
      }
    })
    .state('tagadmin.edit', {
      url: '/:id?focus',
      views: {
        'tag': {
          templateUrl: 'partial/docs/tag.edit.html',
          controller: 'TagEdit'
        }
      }
    })
    .state('workflow', {
      url: '/workflow',
      views: {
        'page': {
          templateUrl: 'partial/docs/workflow.html',
          controller: 'Workflow'
        }
      }
    })
    .state('workflow.manage', {
      url: '/manage',
      views: {
        'manage': {
          templateUrl: 'partial/docs/settings.workflow.html',
          controller: 'SettingsWorkflow'
        }
      }
    })
    .state('workflow.manage.edit', {
      url: '/edit/:id',
      views: {
        'workflow': {
          templateUrl: 'partial/docs/settings.workflow.edit.html',
          controller: 'SettingsWorkflowEdit'
        }
      }
    })
    .state('workflow.manage.add', {
      url: '/add',
      views: {
        'workflow': {
          templateUrl: 'partial/docs/settings.workflow.edit.html',
          controller: 'SettingsWorkflowEdit'
        }
      }
    })
    .state('settings', {
      url: '/settings',
      abstract: true,
      views: {
        'page': {
          templateUrl: 'partial/docs/settings.html',
          controller: 'Settings'
        }
      }
    })
    .state('settings.default', {
      url: '',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.default.html',
          controller: 'SettingsDefault'
        }
      }
    })
    .state('settings.account', {
      url: '/account',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.account.html',
          controller: 'SettingsAccount'
        }
      }
    })
    .state('settings.security', {
      url: '/security',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.security.html',
          controller: 'SettingsSecurity'
        }
      }
    })
    .state('settings.session', {
      url: '/session',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.session.html',
          controller: 'SettingsSession'
        }
      }
    })
    .state('settings.share', {
      url: '/share',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.share.html',
          controller: 'SettingsShare'
        }
      }
    })
    .state('settings.trash', {
      url: '/trash',
      views: {
        'settings': {
          templateUrl: 'partial/docs/trash.html',
          controller: 'Trash'
        }
      }
    })
    .state('settings.monitoring', {
      url: '/monitoring',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.monitoring.html',
          controller: 'SettingsMonitoring'
        }
      }
    })
    .state('settings.backup', {
      url: '/backup',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.backup.html',
          controller: 'SettingsBackup'
        }
      }
    })
    .state('settings.plugins', {
      url: '/plugins',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.plugins.html',
          controller: 'SettingsPlugins'
        }
      }
    })
    .state('settings.sbom', {
      url: '/sbom',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.sbom.html',
          controller: 'SettingsSbom'
        }
      }
    })
    .state('settings.config', {
      url: '/config',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.config.html',
          controller: 'SettingsConfig'
        }
      }
    })
    .state('settings.inbox', {
      url: '/inbox',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.inbox.html',
          controller: 'SettingsInbox'
        }
      }
    })
    .state('settings.metadata', {
      url: '/metadata',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.metadata.html',
          controller: 'SettingsMetadata'
        }
      }
    })
    .state('settings.user', {
      url: '/user',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.user.html',
          controller: 'SettingsUser'
        }
      }
    })
    .state('settings.user.edit', {
      url: '/edit/:username',
      views: {
        'user': {
          templateUrl: 'partial/docs/settings.user.edit.html',
          controller: 'SettingsUserEdit'
        }
      }
    })
    .state('settings.user.add', {
      url: '/add',
      views: {
        'user': {
          templateUrl: 'partial/docs/settings.user.edit.html',
          controller: 'SettingsUserEdit'
        }
      }
    })
    .state('settings.workflow', {
      url: '/workflow',
      onEnter: ['$state', '$timeout', function($state, $timeout) {
        $timeout(function() {
          $state.go('workflow.manage', {}, { location: 'replace' });
        });
      }]
    })
    .state('settings.workflow.edit', {
      url: '/edit/:id',
      onEnter: ['$state', '$stateParams', '$timeout', function($state, $stateParams, $timeout) {
        $timeout(function() {
          $state.go('workflow.manage.edit', { id: $stateParams.id }, { location: 'replace' });
        });
      }]
    })
    .state('settings.workflow.add', {
      url: '/add',
      onEnter: ['$state', '$timeout', function($state, $timeout) {
        $timeout(function() {
          $state.go('workflow.manage.add', {}, { location: 'replace' });
        });
      }]
    })
    .state('settings.group', {
      url: '/group',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.group.html',
          controller: 'SettingsGroup'
        }
      }
    })
    .state('settings.group.edit', {
      url: '/edit/:name',
      views: {
        'group': {
          templateUrl: 'partial/docs/settings.group.edit.html',
          controller: 'SettingsGroupEdit'
        }
      }
    })
    .state('settings.group.add', {
      url: '/add?parent&org_level',
      views: {
        'group': {
          templateUrl: 'partial/docs/settings.group.edit.html',
          controller: 'SettingsGroupEdit'
        }
      }
    })
    .state('settings.vocabulary', {
      url: '/vocabulary',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.vocabulary.html',
          controller: 'SettingsVocabulary'
        }
      }
    })
    .state('settings.ldap', {
      url: '/ldap',
      views: {
        'settings': {
          templateUrl: 'partial/docs/settings.ldap.html',
          controller: 'SettingsLdap'
        }
      }
    })
    .state('document', {
      url: '/document',
      abstract: true,
      views: {
        'page': {
          templateUrl: 'partial/docs/document.html',
          controller: 'Document'
        }
      }
    })
    .state('document.default', {
      url: '',
      views: {
        'document': {
          templateUrl: 'partial/docs/document.default.html',
          controller: 'DocumentDefault'
        }
      }
    })
    .state('document.default.search', {
      url: '/search/:search'
    })
    .state('document.default.file', {
      url: '/file/:fileId',
      views: {
        'file': {
          controller: 'FileView'
        }
      }
    })
    .state('document.add', {
      url: '/add?files',
      views: {
        'document': {
          templateUrl: 'partial/docs/document.edit.html',
          controller: 'DocumentEdit'
        }
      }
    })
    .state('document.edit', {
      url: '/edit/:id?files',
      views: {
        'document': {
          templateUrl: 'partial/docs/document.edit.html',
          controller: 'DocumentEdit'
        }
      }
    })
    .state('document.view', {
      url: '/view/:id',
      redirectTo: 'document.view.content',
      views: {
        'document': {
          templateUrl: 'partial/docs/document.view.html',
          controller: 'DocumentView'
        }
      }
    })
    .state('document.view.content', {
      url: '/content',
      views: {
        'tab': {
          templateUrl: 'partial/docs/document.view.content.html',
          controller: 'DocumentViewContent'
        }
      }
    })
    .state('document.view.workflow', {
      url: '/workflow',
      views: {
        'tab': {
          templateUrl: 'partial/docs/document.view.workflow.html',
          controller: 'DocumentViewWorkflow'
        }
      }
    })
    .state('document.view.content.file', {
      url: '/file/:fileId',
      views: {
        'file': {
          controller: 'FileView'
        }
      }
    })
    .state('document.view.permissions', {
      url: '/permissions',
      views: {
        'tab': {
          templateUrl: 'partial/docs/document.view.permissions.html',
          controller: 'DocumentViewPermissions'
        }
      }
    })
    .state('document.view.activity', {
      url: '/activity',
      views: {
        'tab': {
          templateUrl: 'partial/docs/document.view.activity.html',
          controller: 'DocumentViewActivity'
        }
      }
    })
    .state('login', {
      url: '/login?redirectState&redirectParams',
      views: {
        'page': {
          templateUrl: 'partial/docs/login.html',
          controller: 'Login'
        }
      }
    })
    .state('trash', {
      url: '/trash',
      onEnter: function($state) {
        $state.go('settings.trash');
      }
    })
    .state('plugin', {
      url: '/plugin/:id',
      views: {
        'page': {
          templateUrl: 'partial/docs/plugin.view.html',
          controller: 'PluginView'
        }
      }
    })
    .state('user', {
      url: '/user',
      abstract: true,
      views: {
        'page': {
          templateUrl: 'partial/docs/usergroup.html',
          controller: 'UserGroup'
        }
      }
    })
    .state('user.default', {
      url: '',
      views: {
        'sub': {
          templateUrl: 'partial/docs/usergroup.default.html'
        }
      }
    })
    .state('user.profile', {
      url: '/:username',
      views: {
        'sub': {
          templateUrl: 'partial/docs/user.profile.html',
          controller: 'UserProfile'
        }
      }
    })
    .state('group', {
      url: '/group',
      abstract: true,
      views: {
        'page': {
          templateUrl: 'partial/docs/usergroup.html',
          controller: 'UserGroup'
        }
      }
    })
    .state('group.default', {
      url: '',
      views: {
        'sub': {
          templateUrl: 'partial/docs/usergroup.default.html'
        }
      }
    })
    .state('group.profile', {
      url: '/:name',
      views: {
        'sub': {
          templateUrl: 'partial/docs/group.profile.html',
          controller: 'GroupProfile'
        }
      }
    });

  // Configuring Restangular
  RestangularProvider.setBaseUrl('../api');

  // Configuring Angular Translate
  $translateProvider
    .useSanitizeValueStrategy('escapeParameters')
    .useStaticFilesLoader({
      prefix: 'locale/',
      suffix: '.json?@build.date@'
    })
    .registerAvailableLanguageKeys(['en', 'es', 'pt', 'pt_BR', 'fr', 'de', 'el', 'ru', 'it', 'pl', 'zh_CN', 'zh_TW', 'sq_AL', 'ja', 'vi', 'sr'], {
      'en_*': 'en',
      'es_*': 'es',
      'pt_BR': 'pt_BR',
      'pt_*': 'pt',
      'fr_*': 'fr',
      'de_*': 'de',
      'el_*': 'el',
      'ru_*': 'ru',
      'it_*': 'it',
      'pl_*': 'pl',
      'ja_*': 'ja',
      'vi_*': 'vi',
      'sr_*': 'sr',
      '*': 'en'
    })
    .fallbackLanguage('en');

  if (!_.isUndefined(localStorage.overrideLang)) {
    // Set the current language if an override is saved in local storage
    $translateProvider.use(localStorage.overrideLang);
  } else {
    // Or else determine the language based on the user's browser
    $translateProvider.determinePreferredLanguage();
    if (!$translateProvider.use()) {
      $translateProvider.use('en');
    }
  }

  // Configuring Timago
  timeAgoSettings.fullDateAfterSeconds = 60 * 60 * 24 * 30; // 30 days

  // Configuring tmhDynamicLocale
  tmhDynamicLocaleProvider.localeLocationPattern('locale/angular-locale_{{locale}}.js');

  // Configuring $http to act like jQuery.ajax
  $httpProvider.defaults.headers.post['Content-Type'] = 'application/x-www-form-urlencoded;charset=utf-8';
  $httpProvider.defaults.headers.put['Content-Type'] = 'application/x-www-form-urlencoded;charset=utf-8';
  $httpProvider.defaults.headers.delete = {
    'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8'
  };
  $httpProvider.defaults.transformRequest = [function(data) {
    var param = function(obj) {
      var query = '';
      var name, value, fullSubName, subName, subValue, innerObj, i;
      
      for(name in obj) {
        value = obj[name];
        
        if(value instanceof Array) {
          for(i=0; i<value.length; ++i) {
            subValue = value[i];
            fullSubName = name;
            innerObj = {};
            innerObj[fullSubName] = subValue;
            query += param(innerObj) + '&';
          }
        } else if(value instanceof Object) {
          for(subName in value) {
            subValue = value[subName];
            fullSubName = name + '[' + subName + ']';
            innerObj = {};
            innerObj[fullSubName] = subValue;
            query += param(innerObj) + '&';
          }
        }
        else if(value !== undefined && value !== null) {
          query += encodeURIComponent(name) + '=' + encodeURIComponent(value) + '&';
        }
      }
      
      return query.length ? query.substr(0, query.length - 1) : query;
    };
    
    return angular.isObject(data) && String(data) !== '[object File]' ? param(data) : data;
  }];

  // Silence unhandled rejections
  $qProvider.errorOnUnhandledRejections(false);
})

/**
 * Application initialization.
 */
.run(function($rootScope, $state, $stateParams, Restangular) {
  $rootScope.$state = $state;
  $rootScope.$stateParams = $stateParams;

  // Fetch the current theme configuration
  $rootScope.appName = '';
  Restangular.one('theme').get().then(function(data) {
    $rootScope.appName = data.name;
  });

  // Initialize dark/light theme mode
  var applyDarkMode = function(isDark) {
    $rootScope.darkMode = !!isDark;
    if ($rootScope.darkMode) {
      angular.element(document.body).addClass('dark-mode');
    } else {
      angular.element(document.body).removeClass('dark-mode');
    }
    try {
      localStorage.formosaThemeMode = $rootScope.darkMode ? 'dark' : 'light';
    } catch (e) {}
  };
  applyDarkMode(localStorage.formosaThemeMode === 'dark');
  $rootScope.setDarkMode = function(isDark) {
    applyDarkMode(isDark);
  };
  $rootScope.toggleDarkMode = function($event) {
    if ($event) {
      $event.preventDefault();
    }
    applyDarkMode(!$rootScope.darkMode);
  };

  // Initialize font size scaling (12px to 22px, default 14px)
  var applyFontSize = function(sizePx) {
    var parsed = parseInt(sizePx, 10);
    if (isNaN(parsed)) {
      parsed = 14;
    }
    if (parsed < 12) parsed = 12;
    if (parsed > 22) parsed = 22;
    $rootScope.fontSize = parsed;
    $rootScope.fontScalePercent = Math.round((parsed / 14) * 100);
    document.documentElement.style.setProperty('--app-font-size', parsed + 'px');
    document.body.style.fontSize = parsed + 'px';
    try {
      localStorage.formosaFontSize = String(parsed);
    } catch (e) {}
  };
  applyFontSize(localStorage.formosaFontSize ? parseInt(localStorage.formosaFontSize, 10) : 14);
  $rootScope.setFontSize = function(sizePx, $event) {
    if ($event) {
      $event.preventDefault();
    }
    applyFontSize(sizePx);
  };
  $rootScope.changeFontSize = function(delta, $event) {
    if ($event) {
      $event.preventDefault();
    }
    applyFontSize(($rootScope.fontSize || 14) + delta);
  };
  $rootScope.resetFontSize = function($event) {
    if ($event) {
      $event.preventDefault();
    }
    applyFontSize(14);
  };

  // Initialize version history column visibility (default hidden: false)
  var applyShowVersionMimetype = function(show) {
    $rootScope.showVersionMimetype = !!show;
    try {
      localStorage.formosaShowVersionMimetype = $rootScope.showVersionMimetype ? 'true' : 'false';
    } catch (e) {}
  };
  var applyShowVersionCreateDate = function(show) {
    $rootScope.showVersionCreateDate = !!show;
    try {
      localStorage.formosaShowVersionCreateDate = $rootScope.showVersionCreateDate ? 'true' : 'false';
    } catch (e) {}
  };
  applyShowVersionMimetype(localStorage.formosaShowVersionMimetype === 'true');
  applyShowVersionCreateDate(localStorage.formosaShowVersionCreateDate === 'true');
  $rootScope.setShowVersionMimetype = function(show) {
    applyShowVersionMimetype(show);
  };
  $rootScope.setShowVersionCreateDate = function(show) {
    applyShowVersionCreateDate(show);
  };

  // Initialize document creation date display mode (default: 'datetime' -> yyyy-MM-dd HH:mm)
  var applyDocDateDisplayMode = function(mode) {
    if (mode !== 'datetime' && mode !== 'date' && mode !== 'relative') {
      mode = 'datetime';
    }
    $rootScope.docDateDisplayMode = mode;
    try {
      localStorage.formosaDocDateDisplayMode = mode;
    } catch (e) {}
  };
  applyDocDateDisplayMode(localStorage.formosaDocDateDisplayMode || 'datetime');
  $rootScope.setDocDateDisplayMode = function(mode) {
    applyDocDateDisplayMode(mode);
  };

  // Initialize tag-admin tree document icon colors (light & dark schemes)
  var DEFAULT_TAG_TREE_DOC_COLOR_LIGHT = '#8b5a2b';
  var DEFAULT_TAG_TREE_DOC_COLOR_DARK = '#d4a373';
  var isValidHexColor = function(val) {
    return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
  };
  var applyTagTreeDocColors = function(lightColor, darkColor) {
    var safeLight = isValidHexColor(lightColor) ? lightColor.trim() : DEFAULT_TAG_TREE_DOC_COLOR_LIGHT;
    var safeDark = isValidHexColor(darkColor) ? darkColor.trim() : DEFAULT_TAG_TREE_DOC_COLOR_DARK;
    $rootScope.tagTreeDocColorLight = safeLight;
    $rootScope.tagTreeDocColorDark = safeDark;
    document.documentElement.style.setProperty('--tag-tree-doc-color-light', safeLight);
    document.documentElement.style.setProperty('--tag-tree-doc-color-dark', safeDark);
    try {
      localStorage.formosaTagTreeDocColorLight = safeLight;
      localStorage.formosaTagTreeDocColorDark = safeDark;
    } catch (e) {}
  };
  applyTagTreeDocColors(
    localStorage.formosaTagTreeDocColorLight || DEFAULT_TAG_TREE_DOC_COLOR_LIGHT,
    localStorage.formosaTagTreeDocColorDark || DEFAULT_TAG_TREE_DOC_COLOR_DARK
  );
  $rootScope.setTagTreeDocColorLight = function(color) {
    applyTagTreeDocColors(color, $rootScope.tagTreeDocColorDark);
  };
  $rootScope.setTagTreeDocColorDark = function(color) {
    applyTagTreeDocColors($rootScope.tagTreeDocColorLight, color);
  };
  $rootScope.resetTagTreeDocColors = function() {
    applyTagTreeDocColors(DEFAULT_TAG_TREE_DOC_COLOR_LIGHT, DEFAULT_TAG_TREE_DOC_COLOR_DARK);
  };

  // Languages
  $rootScope.acceptedLanguages = [
    { key: 'eng', label: 'English' },
    { key: 'fra', label: 'Français' },
    { key: 'ita', label: 'Italiano' },
    { key: 'deu', label: 'Deutsch' },
    { key: 'spa', label: 'Español' },
    { key: 'por', label: 'Português' },
    { key: 'pol', label: 'Polski' },
    { key: 'rus', label: 'русский' },
    { key: 'ukr', label: 'українська' },
    { key: 'ara', label: 'العربية' },
    { key: 'hin', label: 'हिन्दी' },
    { key: 'chi_sim', label: '简体中文' },
    { key: 'chi_tra', label: '繁体中文' },
    { key: 'jpn', label: '日本語' },
    { key: 'tha', label: 'ภาษาไทย' },
    { key: 'kor', label: '한국어' },
    { key: 'nld', label: 'Nederlands' },
    { key: 'tur', label: 'Türkçe' },
    { key: 'heb', label: 'עברית' },
    { key: 'hun', label: 'Magyar' },
    { key: 'fin', label: 'Suomi' },
    { key: 'swe', label: 'Svenska' },
    { key: 'lav', label: 'Latviešu' },
    { key: 'dan', label: 'Dansk' },
    { key: 'nor', label: 'Norsk' },
    { key: 'vie', label: 'Tiếng Việt' },
    { key: 'ces', label: 'Czech' },
    { key: 'sqi', label: 'Shqip' },
    { key: 'srp', label: 'Српски' },
    { key: 'srp_latn', label: 'Srpski (Latin)' }
  ];
})
/**
 * Initialize ngProgress.
 */
.run (function ($rootScope, ngProgressFactory, $http) {
  $rootScope.ngProgress = ngProgressFactory.createInstance();

  // Watch for the number of XHR running
  $rootScope.$watch(function() {
    return $http.pendingRequests.length > 0;
  }, function(loading) {
    if (!loading) {
      $rootScope.ngProgress.complete();
    } else {
      $rootScope.ngProgress.start();
    }
  });
})
/**
 * Initialize ngOnboarding.
 */
.run (function ($rootScope) {
  $rootScope.onboardingEnabled = false;
})

/**
 * Global download permission helper.
 */
.run(function ($rootScope, Restangular, $translate, $state, $timeout) {
  /**
   * Global search index rebuild maintenance monitor.
   * - During startup auto-upgrade rebuild: blocks everyone (login + existing sessions) until complete.
   * - During admin-triggered manual rebuild: blocks non-admin / guest sessions while keeping admins unblocked.
   */
  var reindexPollTimer = null;
  $rootScope.isReindexingBlocked = function() {
    var r = $rootScope.app && $rootScope.app.reindexing;
    if (!r || !r.running) {
      return false;
    }
    if (r.startup_maintenance) {
      return true;
    }
    var isAdmin = $rootScope.userInfo && !$rootScope.userInfo.anonymous &&
      $rootScope.userInfo.base_functions &&
      $rootScope.userInfo.base_functions.indexOf('ADMIN') !== -1;
    if (isAdmin) {
      return false;
    }
    if ($state.current && $state.current.name === 'login') {
      return false;
    }
    return true;
  };

  function pollAppReindexStatus() {
    if (reindexPollTimer) {
      return;
    }
    reindexPollTimer = $timeout(function() {
      reindexPollTimer = null;
      Restangular.one('app').get().then(function(data) {
        $rootScope.app = data;
        if (data && data.reindexing && data.reindexing.running) {
          pollAppReindexStatus();
        }
      }, function() {
        pollAppReindexStatus();
      });
    }, 3000);
  }

  $rootScope.$watch('app.reindexing.running', function(isRunning) {
    if (isRunning) {
      pollAppReindexStatus();
    } else if (reindexPollTimer) {
      $timeout.cancel(reindexPollTimer);
      reindexPollTimer = null;
    }
  });

  // Fetch initial /api/app status so Remember-me sessions immediately detect active maintenance
  Restangular.one('app').get().then(function(data) {
    $rootScope.app = data;
  });

  $rootScope.canDownload = function(file, document) {
    if (!$rootScope.app || $rootScope.app.file_download !== false) {
      return true;
    }
    if ($rootScope.userInfo && $rootScope.userInfo.base_functions && $rootScope.userInfo.base_functions.indexOf('ADMIN') !== -1) {
      return true;
    }
    var doc = document || $rootScope.currentDocument;
    if (doc) {
      if (doc.can_download !== undefined) {
        return doc.can_download;
      }
      if ($rootScope.userInfo && doc.creator && $rootScope.userInfo.username === doc.creator) {
        return true;
      }
      if (doc.allow_download) {
        return true;
      }
    }
    if (file) {
      if ($rootScope.userInfo && file.creator && $rootScope.userInfo.username === file.creator) {
        return true;
      }
    }
    return false;
  };

  if (!$rootScope.app) {
    Restangular.one('app').get().then(function(appData) {
      $rootScope.app = appData;
    });
  }

  /**
   * Global user display name & group description maps and formatting helpers.
   */
  $rootScope.userDisplayMap = {};
  $rootScope.groupDescriptionMap = {};
  $rootScope.refreshUserDisplayMap = function() {
    if ($rootScope.userInfo && !$rootScope.userInfo.anonymous) {
      if ($rootScope.userInfo.username && $rootScope.userInfo.name) {
        $rootScope.userDisplayMap[$rootScope.userInfo.username] = $rootScope.userInfo.name;
      }
      Restangular.one('user/list').get({ sort_column: 1, asc: true }).then(function(data) {
        var map = {};
        if (data && data.users) {
          angular.forEach(data.users, function(u) {
            if (u.username && u.name) {
              map[u.username] = u.name;
            }
          });
        }
        $rootScope.userDisplayMap = map;
      });
    }
  };

  $rootScope.groupDisplayNamesMap = {};
  $rootScope.SUPPORTED_I18N_LANGS = [
    { code: 'zh_TW', label: '繁體中文 (zh_TW)' },
    { code: 'zh_CN', label: '简体中文 (zh_CN)' },
    { code: 'en', label: 'English (en)' },
    { code: 'ja', label: '日本語 (ja)' },
    { code: 'vi', label: 'Tiếng Việt (vi)' },
    { code: 'de', label: 'Deutsch (de)' },
    { code: 'fr', label: 'Français (fr)' },
    { code: 'es', label: 'Español (es)' },
    { code: 'it', label: 'Italiano (it)' },
    { code: 'pt', label: 'Português (pt)' },
    { code: 'pt_BR', label: 'Português BR (pt_BR)' },
    { code: 'pl', label: 'Polski (pl)' },
    { code: 'ru', label: 'Русский (ru)' },
    { code: 'el', label: 'Ελληνικά (el)' },
    { code: 'sq_AL', label: 'Shqip (sq_AL)' },
    { code: 'sr', label: 'Srpski (sr)' }
  ];

  $rootScope.refreshGroupDescriptionMap = function() {
    if ($rootScope.userInfo && !$rootScope.userInfo.anonymous && $rootScope.userInfo.username !== 'guest') {
      Restangular.one('group').get().then(function(data) {
        var descMap = {};
        var dnMap = {};
        if (data && data.groups) {
          angular.forEach(data.groups, function(g) {
            if (g.name && g.description) {
              descMap[g.name] = g.description;
            }
            if (g.name && g.display_names && angular.isObject(g.display_names)) {
              dnMap[g.name] = g.display_names;
            }
          });
        }
        $rootScope.groupDescriptionMap = descMap;
        $rootScope.groupDisplayNamesMap = dnMap;
      }, function() {
        $rootScope.groupDescriptionMap = {};
        $rootScope.groupDisplayNamesMap = {};
      });
    }
  };

  $rootScope.enabledPlugins = [];
  $rootScope.getPluginNavLabel = function(p) {
    if (!p) return '';
    var lang = $translate.use();
    if (p.nav_label_i18n && lang && p.nav_label_i18n[lang]) {
      return p.nav_label_i18n[lang];
    }
    return p.nav_label || p.name;
  };
  $rootScope.refreshEnabledPlugins = function() {
    if ($rootScope.userInfo && !$rootScope.userInfo.anonymous) {
      Restangular.one('plugin/enabled').get().then(function(data) {
        $rootScope.enabledPlugins = (data && data.plugins) || [];
      }, function() {
        $rootScope.enabledPlugins = [];
      });
    } else {
      $rootScope.enabledPlugins = [];
    }
  };
  $rootScope.$on('pluginsUpdated', function() {
    $rootScope.refreshEnabledPlugins();
  });

  $rootScope.$watch('userInfo', function(newVal) {
    if (newVal && !newVal.anonymous) {
      $rootScope.refreshUserDisplayMap();
      $rootScope.refreshGroupDescriptionMap();
      $rootScope.refreshEnabledPlugins();
    } else {
      $rootScope.userDisplayMap = {};
      $rootScope.groupDescriptionMap = {};
      $rootScope.enabledPlugins = [];
    }
  });

  $rootScope.formatUserDisplay = function(username, explicitName) {
    if (!username) {
      return '';
    }
    var displayName = explicitName || ($rootScope.userDisplayMap && $rootScope.userDisplayMap[username]);
    return displayName ? displayName : username;
  };

  $rootScope.getUserTooltip = function(username, explicitName) {
    if (!username) {
      return '';
    }
    var displayName = explicitName || ($rootScope.userDisplayMap && $rootScope.userDisplayMap[username]);
    return displayName ? (username + ' (' + displayName + ')') : username;
  };

  $rootScope.formatUserFull = function(username, explicitName) {
    if (!username) {
      return '';
    }
    var displayName = explicitName || ($rootScope.userDisplayMap && $rootScope.userDisplayMap[username]);
    return displayName ? (displayName + ' (' + username + ')') : username;
  };

  var resolveLocalizedMapValue = function(langMap) {
    if (!langMap || !angular.isObject(langMap)) {
      return '';
    }
    var lang = ($translate.use() || '').replace('-', '_');
    if (lang && langMap[lang]) {
      return langMap[lang];
    }
    if (lang && lang.indexOf('_') > 0) {
      var shortLang = lang.substring(0, lang.indexOf('_'));
      if (langMap[shortLang]) {
        return langMap[shortLang];
      }
    }
    return '';
  };

  $rootScope.formatGroupDisplay = function(groupName, explicitDisplayNames) {
    if (!groupName) {
      return '';
    }
    var dn = explicitDisplayNames || ($rootScope.groupDisplayNamesMap && $rootScope.groupDisplayNamesMap[groupName]);
    var localized = resolveLocalizedMapValue(dn);
    return localized || groupName;
  };

  $rootScope.formatGroupFull = function(groupName, explicitDesc, explicitDisplayNames) {
    if (!groupName) {
      return '';
    }
    var display = $rootScope.formatGroupDisplay(groupName, explicitDisplayNames);
    var desc = explicitDesc || ($rootScope.groupDescriptionMap && $rootScope.groupDescriptionMap[groupName]);
    var label = (display && display !== groupName) ? (display + ' [' + groupName + ']') : groupName;
    return desc ? (label + ' (' + desc + ')') : label;
  };

  $rootScope.getGroupTooltip = function(groupName, explicitDesc, explicitDisplayNames) {
    if (!groupName) {
      return '';
    }
    var display = $rootScope.formatGroupDisplay(groupName, explicitDisplayNames);
    var desc = explicitDesc || ($rootScope.groupDescriptionMap && $rootScope.groupDescriptionMap[groupName]) || '';
    var parts = [];
    if (display && display !== groupName) {
      parts.push(groupName);
    }
    if (desc) {
      parts.push(desc);
    }
    return parts.join(' — ');
  };

  $rootScope.getOrgLevelLabel = function(level) {
    var lvl = parseInt(level, 10);
    if (isNaN(lvl) || lvl <= 0) {
      return $translate.instant('org_level.l0');
    }
    if ($rootScope.app && $rootScope.app.org_levels && $rootScope.app.org_levels[String(lvl)]) {
      var custom = resolveLocalizedMapValue($rootScope.app.org_levels[String(lvl)]);
      if (custom) {
        return custom;
      }
    }
    return $translate.instant('org_level.l' + lvl);
  };

  $rootScope.getJobRankLabel = function(rank) {
    var r = parseInt(rank, 10);
    if (isNaN(r) || r < 1 || r > 10) {
      return '';
    }
    if ($rootScope.app && $rootScope.app.job_ranks && $rootScope.app.job_ranks[String(r)]) {
      var custom = resolveLocalizedMapValue($rootScope.app.job_ranks[String(r)]);
      if (custom) {
        return custom;
      }
    }
    return $translate.instant('job_rank.r' + r);
  };

  $rootScope.getJobRankDefaultTitle = function(rank) {
    var r = parseInt(rank, 10);
    if (isNaN(r) || r < 1 || r > 10) {
      return '';
    }
    if ($rootScope.app && $rootScope.app.job_rank_titles && $rootScope.app.job_rank_titles[String(r)]) {
      var custom = resolveLocalizedMapValue($rootScope.app.job_rank_titles[String(r)]);
      if (custom) {
        return custom;
      }
    }
    return $translate.instant('job_rank_title.r' + r);
  };

  /**
   * Global tag tooltip helper.
   */
  $rootScope.getTagTooltip = function(tag) {
    if (!tag) {
      return '';
    }
    var lines = [];
    if (tag.creator) {
      var creatorLabel = $rootScope.formatUserFull(tag.creator);
      lines.push($translate.instant('tag.created_by', { creator: creatorLabel }));
    }
    if (tag.description && tag.description.trim()) {
      lines.push($translate.instant('tag.description_tooltip', { description: tag.description.trim() }));
    }
    return lines.join('\n');
  };

  /**
   * Global document creator tooltip helper.
   */
  $rootScope.getDocumentTooltip = function(doc) {
    if (!doc || !doc.creator) {
      return '';
    }
    var creatorLabel = $rootScope.formatUserFull(doc.creator);
    return $translate.instant('tag.created_by', { creator: creatorLabel });
  };

  /**
   * Resolves a Font Awesome Free (CC BY 4.0 / SIL OFL 1.1 / MIT) icon key for a file.
   */
  var resolveFileTypeKey = function(file) {
    if (!file) {
      return 'other';
    }
    var mime = (file.mimetype || '').toLowerCase();
    var name = (file.name || '').toLowerCase();
    var dot = name.lastIndexOf('.');
    var ext = dot >= 0 ? name.substring(dot + 1) : '';

    if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
    if (mime.indexOf('wordprocessingml') >= 0 || mime === 'application/msword' || mime === 'application/vnd.oasis.opendocument.text'
        || ext === 'doc' || ext === 'docx' || ext === 'odt' || ext === 'rtf') return 'word';
    if (mime.indexOf('spreadsheetml') >= 0 || mime === 'application/vnd.ms-excel' || mime === 'application/vnd.oasis.opendocument.spreadsheet'
        || ext === 'xls' || ext === 'xlsx' || ext === 'ods' || ext === 'csv') return 'excel';
    if (mime.indexOf('presentationml') >= 0 || mime === 'application/vnd.ms-powerpoint' || mime === 'application/vnd.oasis.opendocument.presentation'
        || ext === 'ppt' || ext === 'pptx' || ext === 'odp') return 'ppt';
    if (mime.indexOf('zip') >= 0 || mime.indexOf('compressed') >= 0 || mime.indexOf('archive') >= 0 || mime.indexOf('tar') >= 0 || mime.indexOf('gzip') >= 0
        || ext === 'zip' || ext === 'rar' || ext === '7z' || ext === 'tar' || ext === 'gz' || ext === 'bz2') return 'archive';
    if (mime.indexOf('image/') === 0
        || ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'gif' || ext === 'webp' || ext === 'heic' || ext === 'svg' || ext === 'bmp' || ext === 'tif' || ext === 'tiff') return 'image';
    if (mime.indexOf('video/') === 0 || ext === 'mp4' || ext === 'mov' || ext === 'avi' || ext === 'mkv' || ext === 'webm') return 'video';
    if (mime.indexOf('audio/') === 0 || ext === 'mp3' || ext === 'wav' || ext === 'ogg' || ext === 'flac' || ext === 'm4a') return 'audio';
    if (ext === 'html' || ext === 'htm' || ext === 'json' || ext === 'xml' || ext === 'js' || ext === 'css' || ext === 'java' || ext === 'py' || ext === 'sh' || ext === 'sql' || ext === 'yml' || ext === 'yaml') return 'code';
    if (mime.indexOf('text/') === 0 || ext === 'txt' || ext === 'md' || ext === 'log') return 'text';
    return 'other';
  };

  var FILE_TYPE_ICON_CLASS = {
    pdf: 'fas fa-file-pdf',
    word: 'fas fa-file-word',
    excel: 'fas fa-file-excel',
    ppt: 'fas fa-file-powerpoint',
    archive: 'fas fa-file-archive',
    image: 'fas fa-file-image',
    video: 'fas fa-file-video',
    audio: 'fas fa-file-audio',
    code: 'fas fa-file-code',
    text: 'fas fa-file-alt',
    other: 'far fa-file'
  };

  var FILE_TYPE_ICON_COLOR = {
    pdf: '#dc2626',
    word: '#2563eb',
    excel: '#16a34a',
    ppt: '#ea580c',
    archive: '#7c3aed',
    image: '#0891b2',
    video: '#4f46e5',
    audio: '#db2777',
    code: '#d97706',
    text: '#475569',
    other: '#64748b'
  };

  $rootScope.getFileTypeIconClass = function(file) {
    return FILE_TYPE_ICON_CLASS[resolveFileTypeKey(file)] || 'far fa-file';
  };

  $rootScope.getFileTypeIconColor = function(file) {
    return FILE_TYPE_ICON_COLOR[resolveFileTypeKey(file)] || '#64748b';
  };

  $rootScope.isSingleFileTreeDoc = function(doc) {
    return !!(doc && doc.file_count === 1 && (doc.primary_file_name || doc.primary_file_mimetype));
  };

  $rootScope.getTreeDocIconClass = function(doc) {
    if ($rootScope.isSingleFileTreeDoc(doc)) {
      return $rootScope.getFileTypeIconClass({ name: doc.primary_file_name, mimetype: doc.primary_file_mimetype });
    }
    return 'fas fa-book tag-tree-doc-icon';
  };

  $rootScope.getTreeDocIconColor = function(doc) {
    if ($rootScope.isSingleFileTreeDoc(doc)) {
      return $rootScope.getFileTypeIconColor({ name: doc.primary_file_name, mimetype: doc.primary_file_mimetype });
    }
    return null;
  };

  $rootScope.formatStepComment = function(comment) {
    if (!comment) {
      return '';
    }
    if (comment === 'AUTO_SKIPPED_SAME_REVIEWER') {
      return $translate.instant('workflow_center.auto_skipped_note');
    }
    if (comment === 'AUTO_SKIPPED_NO_TARGET') {
      return $translate.instant('workflow_center.auto_skipped_no_target');
    }
    if (comment === 'AUTO_SKIPPED_CONDITION') {
      return $translate.instant('workflow_center.auto_skipped_condition');
    }
    if (comment === 'AUTO_SKIPPED_PARALLEL_ANY') {
      return $translate.instant('workflow_center.auto_skipped_parallel_any');
    }
    if (comment.indexOf('[Proxy: ') === 0) {
      var closeIdx = comment.indexOf(']');
      if (closeIdx > 8) {
        var origTarget = comment.substring(8, closeIdx).trim();
        var rest = comment.substring(closeIdx + 1).trim();
        var proxyLabel = $translate.instant('workflow_center.proxy_label');
        var prefix;
        if (!origTarget || origTarget === 'UNASSIGNED' || origTarget === '-') {
          prefix = '[' + proxyLabel + ']';
        } else {
          var resolvedGroup = $rootScope.formatGroupDisplay ? $rootScope.formatGroupDisplay(origTarget) : origTarget;
          var localizedTarget = (resolvedGroup && resolvedGroup !== origTarget)
              ? resolvedGroup
              : ($rootScope.formatUserDisplay ? $rootScope.formatUserDisplay(origTarget) : origTarget);
          prefix = '[' + proxyLabel + ': ' + localizedTarget + ']';
        }
        return rest ? (prefix + '\n' + rest) : prefix;
      }
    }
    return comment;
  };

  $rootScope.hasNativeThumbnail = function(file) {
    if (!file) {
      return false;
    }
    var mime = (file.mimetype || '').toLowerCase();
    return mime === 'application/pdf'
        || mime.indexOf('image/') === 0
        || mime.indexOf('video/') === 0
        || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        || mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        || mime === 'application/vnd.oasis.opendocument.text';
  };
})
;

if (location.search.indexOf("protractor") > -1) {
  window.name = 'NG_DEFER_BOOTSTRAP!';
}
