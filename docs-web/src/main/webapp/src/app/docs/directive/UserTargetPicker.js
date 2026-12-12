'use strict';

/**
 * Shared directory cache and reusable searchable <user-target-picker> directive.
 * Supports searching thousands of users by display_name, username, email, and non-common groups,
 * rendering at most 25 matches at a time for smooth performance.
 */
angular.module('docs').factory('UserTargetDirectory', function (Restangular, $q, $rootScope) {
  var cache = null;
  var cacheTime = 0;
  var inflight = null;
  var TTL_MS = 60000;

  return {
    invalidate: function () {
      cache = null;
      cacheTime = 0;
      inflight = null;
      $rootScope.$broadcast('directory:updated');
    },
    load: function (force) {
      var now = Date.now();
      if (!force && cache && (now - cacheTime) < TTL_MS) {
        return $q.when(cache);
      }
      if (inflight) {
        return inflight;
      }
      inflight = Restangular.one('acl/target/search').get({ search: '' }).then(function (data) {
        var activeUsers = _.filter((data && data.users) || [], function (u) {
          return !u.disabled;
        });
        cache = {
          users: activeUsers,
          groups: (data && data.groups) || []
        };
        cacheTime = Date.now();
        inflight = null;
        return cache;
      }, function (err) {
        inflight = null;
        return $q.reject(err);
      });
      return inflight;
    }
  };
});

angular.module('docs').directive('userTargetPicker', function (UserTargetDirectory, $document, $timeout) {
  return {
    restrict: 'E',
    scope: {
      selectedValue: '=',
      allowGroups: '@',
      allowClear: '@',
      excludeUsername: '@',
      compact: '@',
      placeholder: '@'
    },
    template:
      '<div class="utp-wrapper" style="position: relative;">'
      + '  <div class="input-group" ng-class="{ \'input-group-sm\': isCompact() }">'
      + '    <div class="form-control utp-trigger" ng-class="{ \'input-sm\': isCompact() }" ng-click="toggle($event)">'
      + '      <span ng-if="selectedItem">'
      + '        <span class="fas" ng-class="selectedItem._type === \'GROUP\' ? \'fa-users text-info\' : \'fa-user text-primary\'" style="margin-right: 5px;"></span>'
      + '        <strong>{{ selectedItem._type === \'GROUP\' ? $root.formatGroupDisplay(selectedItem.name, selectedItem.display_names) : (selectedItem.display_name || selectedItem.name) }}</strong>'
      + '        <span class="text-muted small" ng-if="selectedItem._type === \'USER\' && selectedItem.job_title"> · {{ selectedItem.job_title }}</span>'
      + '        <span class="text-muted small" ng-if="selectedItem._type === \'USER\' && selectedItem.display_name && selectedItem.display_name !== selectedItem.name"> ({{ selectedItem.name }})</span>'
      + '      </span>'
      + '      <span ng-if="!selectedItem && selectedValue">'
      + '        <span>{{ fallbackLabel() }}</span>'
      + '      </span>'
      + '      <span ng-if="!selectedItem && !selectedValue" class="text-muted">{{ placeholder || (\'workflow_form.select_user_placeholder\' | translate) }}</span>'
      + '    </div>'
      + '    <span class="input-group-btn" ng-if="canClear() && selectedValue">'
      + '      <button type="button" class="btn btn-default" ng-class="{ \'btn-sm\': isCompact() }" ng-click="clear($event)">'
      + '        <span class="fas fa-times"></span>'
      + '      </button>'
      + '    </span>'
      + '    <span class="input-group-btn">'
      + '      <button type="button" class="btn btn-default" ng-class="{ \'btn-sm\': isCompact() }" ng-click="toggle($event)">'
      + '        <span class="caret"></span>'
      + '      </button>'
      + '    </span>'
      + '  </div>'

      + '  <div class="utp-dropdown" ng-if="open" ng-click="$event.stopPropagation()">'
      + '    <div class="utp-search-bar">'
      + '      <input type="text" class="form-control input-sm utp-search-input" ng-model="state.query" ng-change="filterItems()"'
      + '             ng-attr-placeholder="{{ \'user_picker.search_placeholder\' | translate }}" />'
      + '    </div>'
      + '    <div class="utp-list">'
      + '      <div ng-if="loading" class="text-center text-muted small" style="padding: 12px;">'
      + '        <span class="fas fa-circle-notch fa-spin"></span>'
      + '      </div>'
      + '      <div ng-if="!loading && visibleItems.length === 0" class="text-center text-muted small" style="padding: 12px;">'
      + '        {{ \'user_picker.no_match\' | translate }}'
      + '      </div>'
      + '      <div class="utp-item" ng-repeat="it in visibleItems track by (it._type + \':\' + it.name)"'
      + '           ng-class="{ selected: isSelected(it) }" ng-click="selectItem(it, $event)">'
      + '        <div class="utp-item-top">'
      + '          <div class="utp-item-title">'
      + '            <span class="fas" ng-class="it._type === \'GROUP\' ? \'fa-users text-info\' : \'fa-user text-primary\'" style="margin-right: 5px;"></span>'
      + '            <strong>{{ it._type === \'GROUP\' ? $root.formatGroupDisplay(it.name, it.display_names) : (it.display_name || it.name) }}</strong>'
      + '            <span class="text-muted small" ng-if="it._type === \'USER\' && it.job_title"> · {{ it.job_title }}</span>'
      + '            <span class="text-muted small" ng-if="it._type === \'USER\' && it.display_name && it.display_name !== it.name"> ({{ it.name }})</span>'
      + '            <span class="text-muted small" ng-if="it._type === \'GROUP\' && $root.formatGroupDisplay(it.name, it.display_names) !== it.name"> [{{ it.name }}]</span>'
      + '          </div>'
      + '          <div class="utp-item-groups" ng-if="it._type === \'USER\' && it.groups && it.groups.length > 0">'
      + '            <span class="label label-default utp-grp-badge" ng-repeat="g in it.groups | limitTo: 3">{{ g }}</span>'
      + '            <span class="label label-default utp-grp-badge" ng-if="it.groups.length > 3">+{{ it.groups.length - 3 }}</span>'
      + '          </div>'
      + '        </div>'
      + '        <div class="utp-item-sub text-muted small" ng-if="it._type === \'USER\' && it.email">{{ it.email }}</div>'
      + '        <div class="utp-item-sub text-muted small" ng-if="it._type === \'GROUP\' && it.description">{{ it.description }}</div>'
      + '      </div>'
      + '      <div ng-if="!loading && totalMatched > maxVisible" class="utp-more-hint text-muted small text-center">'
      + '        {{ \'user_picker.showing_limit\' | translate: { shown: maxVisible, total: totalMatched } }}'
      + '      </div>'
      + '    </div>'
      + '  </div>'
      + '</div>',
    link: function ($scope, element) {
      $scope.open = false;
      $scope.loading = false;
      $scope.state = { query: '' };
      $scope.allItems = [];
      $scope.visibleItems = [];
      $scope.totalMatched = 0;
      $scope.maxVisible = 25;
      $scope.selectedItem = null;

      $scope.isCompact = function () { return $scope.compact === 'true'; };
      $scope.isAllowGroups = function () { return $scope.allowGroups === 'true'; };
      $scope.canClear = function () { return $scope.allowClear !== 'false'; };

      function itemValue(it) {
        return $scope.isAllowGroups() ? (it._type + ':' + it.name) : it.name;
      }

      $scope.isSelected = function (it) {
        return itemValue(it) === $scope.selectedValue;
      };

      $scope.fallbackLabel = function () {
        if (!$scope.selectedValue) return '';
        var v = String($scope.selectedValue);
        if ($scope.isAllowGroups() && (v.indexOf('USER:') === 0 || v.indexOf('GROUP:') === 0)) {
          return v.substring(v.indexOf(':') + 1);
        }
        return v;
      };

      function syncSelectedItem() {
        if (!$scope.selectedValue) {
          $scope.selectedItem = null;
          return;
        }
        $scope.selectedItem = _.find($scope.allItems, function (it) {
          return itemValue(it) === $scope.selectedValue;
        }) || null;
      }

      function loadDirectory() {
        $scope.loading = true;
        UserTargetDirectory.load(false).then(function (dir) {
          $scope.loading = false;
          var list = [];
          var excl = ($scope.excludeUsername || '').trim().toLowerCase();
          _.each(dir.users || [], function (u) {
            if (excl && (u.name || '').toLowerCase() === excl) return;
            list.push({
              _type: 'USER',
              name: u.name,
              display_name: u.display_name || '',
              job_title: u.job_title || '',
              job_rank: u.job_rank || null,
              email: u.email || '',
              groups: u.groups || []
            });
          });
          if ($scope.isAllowGroups()) {
            _.each(dir.groups || [], function (g) {
              var allLocalized = '';
              if (g.display_names && angular.isObject(g.display_names)) {
                allLocalized = _.values(g.display_names).join(' ');
              }
              list.push({
                _type: 'GROUP',
                name: g.name,
                display_name: '',
                display_names: g.display_names || {},
                org_level: g.org_level || 0,
                all_localized: allLocalized,
                description: g.description || '',
                groups: []
              });
            });
          }
          $scope.allItems = list;
          syncSelectedItem();
          $scope.filterItems();
        }, function () {
          $scope.loading = false;
        });
      }

      $scope.filterItems = function () {
        var q = ($scope.state.query || '').trim().toLowerCase();
        var matched;
        if (!q) {
          matched = $scope.allItems;
        } else {
          matched = _.filter($scope.allItems, function (it) {
            var hay = (it.name + ' ' + (it.display_name || '') + ' ' + (it.job_title || '') + ' '
              + (it.all_localized || '') + ' ' + (it.email || '') + ' '
              + (it.description || '') + ' ' + (it.groups || []).join(' ')).toLowerCase();
            return hay.indexOf(q) !== -1;
          });
        }
        $scope.totalMatched = matched.length;
        $scope.visibleItems = matched.slice(0, $scope.maxVisible);
      };

      $scope.toggle = function ($event) {
        if ($event) $event.stopPropagation();
        $scope.open = !$scope.open;
        if ($scope.open) {
          $scope.state.query = '';
          if ($scope.allItems.length === 0) {
            loadDirectory();
          } else {
            $scope.filterItems();
          }
          $timeout(function () {
            var inp = element[0].querySelector('.utp-search-input');
            if (inp) inp.focus();
          }, 20);
        }
      };

      $scope.selectItem = function (it, $event) {
        if ($event) $event.stopPropagation();
        $scope.selectedValue = itemValue(it);
        $scope.selectedItem = it;
        $scope.open = false;
      };

      $scope.clear = function ($event) {
        if ($event) $event.stopPropagation();
        $scope.selectedValue = '';
        $scope.selectedItem = null;
        $scope.open = false;
      };

      var onDocClick = function (e) {
        if ($scope.open && !element[0].contains(e.target)) {
          $scope.$apply(function () {
            $scope.open = false;
          });
        }
      };
      $document.on('click', onDocClick);
      $scope.$on('$destroy', function () {
        $document.off('click', onDocClick);
      });

      $scope.$watch('selectedValue', function () {
        syncSelectedItem();
      });

      $scope.$watch('excludeUsername', function () {
        if ($scope.allItems.length > 0) {
          loadDirectory();
        }
      });

      $scope.$on('directory:updated', function () {
        loadDirectory();
      });

      // Preload directory so selected display_name shows immediately
      loadDirectory();
    }
  };
});
