'use strict';

/**
 * Searchable, two-column categorized workflow model picker (<workflow-picker>) with
 * Favorites & Recently Used persisted in localStorage.
 * Supports two-step UX via optional two-way `picking` binding:
 *   - picking=true  (Step 1): Full two-column category directory + instant cross-category search
 *   - picking=false (Step 2): Compact summary bar with category badge, name, version, and Change button
 */
angular.module('docs').factory('WorkflowPickerStorage', function () {
  var FAV_KEY = 'fbv_workflow_favorites';
  var RECENT_KEY = 'fbv_workflow_recent';
  var MAX_RECENT = 5;

  function readList(key) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return angular.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function writeList(key, arr) {
    try {
      window.localStorage.setItem(key, JSON.stringify(arr || []));
    } catch (e) {
      // Ignore storage quota or private-mode errors
    }
  }

  return {
    getFavorites: function () {
      return readList(FAV_KEY);
    },
    toggleFavorite: function (id) {
      if (!id) return [];
      var list = readList(FAV_KEY);
      var idx = list.indexOf(id);
      if (idx === -1) {
        list.unshift(id);
      } else {
        list.splice(idx, 1);
      }
      writeList(FAV_KEY, list);
      return list;
    },
    getRecent: function () {
      return readList(RECENT_KEY);
    },
    recordRecent: function (id) {
      if (!id) return [];
      var list = readList(RECENT_KEY);
      var idx = list.indexOf(id);
      if (idx !== -1) {
        list.splice(idx, 1);
      }
      list.unshift(id);
      if (list.length > MAX_RECENT) {
        list = list.slice(0, MAX_RECENT);
      }
      writeList(RECENT_KEY, list);
      return list;
    },
    extractCategories: function (models) {
      var set = {};
      _.each(models || [], function (m) {
        var cat = m && m.category ? String(m.category).trim() : '';
        if (cat) {
          set[cat] = (set[cat] || 0) + 1;
        }
      });
      return Object.keys(set).sort(function (a, b) {
        return a.localeCompare(b);
      }).map(function (name) {
        return { name: name, count: set[name] };
      });
    }
  };
});

angular.module('docs').directive('workflowPicker', function (WorkflowPickerStorage, $translate) {
  return {
    restrict: 'E',
    scope: {
      models: '=',
      selectedId: '=',
      picking: '=?'
    },
    template:
      '<div class="workflow-picker">'
      + '  <!-- Step 2: Compact summary bar when a workflow is selected -->'
      + '  <div ng-if="selectedModel && !picking" class="panel panel-default wf-picker-summary">'
      + '    <div class="panel-body clearfix" style="padding: 9px 12px;">'
      + '      <div class="pull-right" style="white-space: nowrap;">'
      + '        <button type="button" class="btn btn-xs btn-link" style="padding: 2px 6px;" ng-click="toggleFav(selectedModel.id, $event)"'
      + '                uib-tooltip="{{ (isFav(selectedModel.id) ? \'workflow_picker.unfavorite\' : \'workflow_picker.favorite\') | translate }}">'
      + '          <span ng-class="isFav(selectedModel.id) ? \'fas fa-star text-warning\' : \'far fa-star text-muted\'"></span>'
      + '        </button>'
      + '        <button type="button" class="btn btn-xs btn-default" ng-click="openPicker()">'
      + '          <span class="fas fa-arrow-left"></span> {{ \'workflow_picker.change\' | translate }}'
      + '        </button>'
      + '      </div>'
      + '      <div style="padding-top: 2px;">'
      + '        <span class="label label-default" ng-if="selectedModel.category" style="margin-right: 6px;">{{ selectedModel.category }}</span>'
      + '        <strong>{{ selectedModel.name }}</strong>'
      + '        <span class="label label-info" style="margin-left: 6px;">v{{ selectedModel.version || 1 }}</span>'
      + '      </div>'
      + '    </div>'
      + '  </div>'

      + '  <!-- Step 1: Dedicated two-column category directory + instant cross-category search -->'
      + '  <div ng-if="!selectedModel || picking">'
      + '    <div class="input-group" style="margin-bottom: 10px;">'
      + '      <span class="input-group-addon"><span class="fas fa-search"></span></span>'
      + '      <input type="text" class="form-control" ng-model="state.query" ng-change="rebuildList()"'
      + '             ng-attr-placeholder="{{ \'workflow_picker.search_placeholder\' | translate }}" />'
      + '      <span class="input-group-btn" ng-if="state.query">'
      + '        <button type="button" class="btn btn-default" ng-click="clearQuery()"><span class="fas fa-times"></span></button>'
      + '      </span>'
      + '      <span class="input-group-btn" ng-if="selectedModel">'
      + '        <button type="button" class="btn btn-default" ng-click="cancelPicker()">{{ \'cancel\' | translate }}</button>'
      + '      </span>'
      + '    </div>'

      + '    <div class="wf-picker-directory">'
      + '      <!-- Left column: Category navigation -->'
      + '      <div class="wf-picker-sidebar">'
      + '        <div ng-if="favCount > 0" ng-click="selectTab(\'__favorites__\')"'
      + '             class="wf-picker-cat-item" ng-class="{ active: isTabActive(\'__favorites__\') }">'
      + '          <span><span class="fas fa-star text-warning" style="width: 16px;"></span> {{ \'workflow_picker.favorites\' | translate }}</span>'
      + '          <span class="badge wf-picker-cat-badge">{{ favCount }}</span>'
      + '        </div>'
      + '        <div ng-if="recentCount > 0" ng-click="selectTab(\'__recent__\')"'
      + '             class="wf-picker-cat-item" ng-class="{ active: isTabActive(\'__recent__\') }">'
      + '          <span><span class="fas fa-history text-info" style="width: 16px;"></span> {{ \'workflow_picker.recent\' | translate }}</span>'
      + '          <span class="badge wf-picker-cat-badge">{{ recentCount }}</span>'
      + '        </div>'
      + '        <hr ng-if="(favCount > 0 || recentCount > 0) && (categories.length > 0 || uncategorizedCount > 0)" class="wf-picker-divider" />'
      + '        <div ng-repeat="cat in categories" ng-click="selectTab(cat.name)"'
      + '             class="wf-picker-cat-item" ng-class="{ active: isTabActive(cat.name) }">'
      + '          <span class="wf-picker-cat-name">'
      + '            <span class="fas fa-folder wf-picker-folder-icon"></span> {{ cat.name }}'
      + '          </span>'
      + '          <span class="badge wf-picker-cat-badge">{{ cat.count }}</span>'
      + '        </div>'
      + '        <div ng-if="uncategorizedCount > 0" ng-click="selectTab(\'__uncategorized__\')"'
      + '             class="wf-picker-cat-item" ng-class="{ active: isTabActive(\'__uncategorized__\') }">'
      + '          <span class="wf-picker-cat-name">'
      + '            <span class="far fa-folder wf-picker-folder-icon"></span> {{ \'workflow_picker.uncategorized\' | translate }}'
      + '          </span>'
      + '          <span class="badge wf-picker-cat-badge">{{ uncategorizedCount }}</span>'
      + '        </div>'
      + '      </div>'

      + '      <!-- Right column: Workflows in active category or search matches -->'
      + '      <div class="wf-picker-list-pane">'
      + '        <div class="wf-picker-list-header">'
      + '          {{ activeHeaderLabel }} ({{ matchedCount }})'
      + '        </div>'
      + '        <div style="flex: 1; overflow-y: auto;">'
      + '          <div ng-if="groups.length === 0" class="text-muted text-center small" style="padding: 36px 16px;">'
      + '            {{ \'workflow_picker.no_match\' | translate }}'
      + '          </div>'
      + '          <div ng-repeat="grp in groups">'
      + '            <div ng-if="grp.label" class="wf-picker-group-header">'
      + '              <span class="fas fa-folder-open" style="margin-right: 4px;"></span>{{ grp.label }}'
      + '            </div>'
      + '            <div ng-repeat="m in grp.items" ng-click="pick(m)"'
      + '                 class="wf-picker-item" ng-class="{ selected: m.id === selectedId }">'
      + '              <div style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">'
      + '                <span class="fas fa-check text-primary" ng-if="m.id === selectedId" style="margin-right: 5px;"></span>'
      + '                <strong>{{ m.name }}</strong>'
      + '                <span class="label label-default" ng-if="!grp.label && m.category && (state.tab === \'__favorites__\' || state.tab === \'__recent__\')" style="margin-left: 6px;">{{ m.category }}</span>'
      + '              </div>'
      + '              <div style="white-space: nowrap; margin-left: 8px;">'
      + '                <span class="label label-info" style="margin-right: 6px;">v{{ m.version || 1 }}</span>'
      + '                <button type="button" class="btn btn-xs btn-link" style="padding: 0 3px;" ng-click="toggleFav(m.id, $event)"'
      + '                        uib-tooltip="{{ (isFav(m.id) ? \'workflow_picker.unfavorite\' : \'workflow_picker.favorite\') | translate }}">'
      + '                  <span ng-class="isFav(m.id) ? \'fas fa-star text-warning\' : \'far fa-star text-muted\'"></span>'
      + '                </button>'
      + '              </div>'
      + '            </div>'
      + '          </div>'
      + '        </div>'
      + '      </div>'
      + '    </div>'
      + '  </div>'
      + '</div>',
    link: function ($scope) {
      $scope.state = { query: '', tab: '' };
      $scope.selectedModel = null;
      $scope.categories = [];
      $scope.uncategorizedCount = 0;
      $scope.favIds = WorkflowPickerStorage.getFavorites();
      $scope.recentIds = WorkflowPickerStorage.getRecent();
      $scope.favCount = 0;
      $scope.recentCount = 0;
      $scope.groups = [];
      $scope.matchedCount = 0;
      $scope.activeHeaderLabel = '';

      function syncSelected() {
        $scope.selectedModel = _.findWhere($scope.models || [], { id: $scope.selectedId }) || null;
        if (!$scope.selectedModel) {
          $scope.picking = true;
        }
      }

      function pickDefaultTab() {
        if ($scope.favCount > 0) return '__favorites__';
        if ($scope.recentCount > 0) return '__recent__';
        if ($scope.categories.length > 0) return $scope.categories[0].name;
        return '__uncategorized__';
      }

      $scope.isTabActive = function (tab) {
        return !($scope.state.query && $scope.state.query.trim()) && $scope.state.tab === tab;
      };

      $scope.isFav = function (id) {
        return $scope.favIds.indexOf(id) !== -1;
      };

      $scope.toggleFav = function (id, $event) {
        if ($event) {
          $event.stopPropagation();
        }
        $scope.favIds = WorkflowPickerStorage.toggleFavorite(id);
        rebuildCounts();
        $scope.rebuildList();
      };

      $scope.openPicker = function () {
        $scope.picking = true;
        $scope.rebuildList();
      };

      $scope.cancelPicker = function () {
        $scope.state.query = '';
        $scope.picking = false;
      };

      $scope.clearQuery = function () {
        $scope.state.query = '';
        $scope.rebuildList();
      };

      $scope.selectTab = function (tab) {
        $scope.state.query = '';
        $scope.state.tab = tab;
        $scope.rebuildList();
      };

      $scope.pick = function (model) {
        if (!model) return;
        $scope.selectedId = model.id;
        $scope.selectedModel = model;
        $scope.state.query = '';
        $scope.picking = false;
        $scope.recentIds = WorkflowPickerStorage.recordRecent(model.id);
        rebuildCounts();
      };

      function rebuildCounts() {
        var list = $scope.models || [];
        var idSet = {};
        var uncat = 0;
        _.each(list, function (m) {
          idSet[m.id] = true;
          if (!m.category || !String(m.category).trim()) {
            uncat++;
          }
        });
        $scope.categories = WorkflowPickerStorage.extractCategories(list);
        $scope.uncategorizedCount = uncat;
        $scope.favCount = _.filter($scope.favIds, function (id) { return !!idSet[id]; }).length;
        $scope.recentCount = _.filter($scope.recentIds, function (id) { return !!idSet[id]; }).length;

        var validTabs = _.pluck($scope.categories, 'name');
        if ($scope.favCount > 0) validTabs.push('__favorites__');
        if ($scope.recentCount > 0) validTabs.push('__recent__');
        if ($scope.uncategorizedCount > 0) validTabs.push('__uncategorized__');

        if (!$scope.state.tab || validTabs.indexOf($scope.state.tab) === -1) {
          $scope.state.tab = pickDefaultTab();
        }
      }

      $scope.rebuildList = function () {
        var list = $scope.models || [];
        var q = ($scope.state.query || '').trim().toLowerCase();

        // Cross-category instant search when typing
        if (q) {
          var matched = _.filter(list, function (m) {
            var hay = ((m.name || '') + ' ' + (m.category || '')).toLowerCase();
            return hay.indexOf(q) !== -1;
          });
          $scope.matchedCount = matched.length;
          $scope.activeHeaderLabel = $translate.instant('workflow_picker.all');
          if (matched.length === 0) {
            $scope.groups = [];
            return;
          }
          var map = {};
          var uncatItems = [];
          _.each(matched, function (m) {
            var c = m.category ? String(m.category).trim() : '';
            if (c) {
              if (!map[c]) map[c] = [];
              map[c].push(m);
            } else {
              uncatItems.push(m);
            }
          });
          var groups = Object.keys(map).sort(function (a, b) {
            return a.localeCompare(b);
          }).map(function (cat) {
            return { label: cat, items: map[cat] };
          });
          if (uncatItems.length > 0) {
            groups.push({ label: $translate.instant('workflow_picker.uncategorized'), items: uncatItems });
          }
          $scope.groups = groups;
          return;
        }

        // Otherwise show only the active left-column category (never dumps all workflows)
        var tab = $scope.state.tab;
        var filtered = [];
        if (tab === '__recent__') {
          $scope.activeHeaderLabel = $translate.instant('workflow_picker.recent');
          var byId = {};
          _.each(list, function (m) { byId[m.id] = m; });
          _.each($scope.recentIds, function (id) {
            if (byId[id]) filtered.push(byId[id]);
          });
        } else if (tab === '__favorites__') {
          $scope.activeHeaderLabel = $translate.instant('workflow_picker.favorites');
          filtered = _.filter(list, function (m) {
            return $scope.favIds.indexOf(m.id) !== -1;
          });
        } else if (tab === '__uncategorized__') {
          $scope.activeHeaderLabel = $translate.instant('workflow_picker.uncategorized');
          filtered = _.filter(list, function (m) {
            return !m.category || !String(m.category).trim();
          });
        } else {
          $scope.activeHeaderLabel = tab || $translate.instant('workflow_picker.all');
          filtered = _.filter(list, function (m) {
            return (m.category || '').trim() === tab;
          });
        }

        $scope.matchedCount = filtered.length;
        $scope.groups = filtered.length > 0 ? [{ label: '', items: filtered }] : [];
      };

      $scope.$watchCollection('models', function () {
        syncSelected();
        rebuildCounts();
        $scope.rebuildList();
      });

      $scope.$watch('selectedId', function () {
        syncSelected();
      });
    }
  };
});
