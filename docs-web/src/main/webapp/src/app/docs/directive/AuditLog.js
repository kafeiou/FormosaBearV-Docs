'use strict';

/**
 * Audit log directive with optional server-side pagination and action type filter.
 */
angular.module('docs').directive('auditLog', function() {
  return {
    restrict: 'E',
    templateUrl: 'partial/docs/directive.auditlog.html',
    replace: true,
    scope: {
      logs: '=',
      total: '=?',
      page: '=?',
      pageSize: '=?',
      typeFilter: '=?',
      classFilter: '=?',
      loading: '=?',
      onQuery: '&?'
    },
    link: function(scope) {
      scope.ui = {
        type: scope.typeFilter || '',
        entityClass: scope.classFilter || ''
      };
      scope.hasServerPaging = angular.isFunction(scope.onQuery) && angular.isDefined(scope.total);

      var recalc = function() {
        var size = scope.pageSize || 20;
        var total = angular.isNumber(scope.total) ? scope.total : (scope.logs ? scope.logs.length : 0);
        var currentPage = scope.page || 1;
        scope.totalCount = total;
        scope.totalPages = Math.max(1, Math.ceil(total / size));
        if (total === 0 || !scope.logs || scope.logs.length === 0) {
          scope.pageStart = 0;
          scope.pageEnd = 0;
        } else {
          var start = (currentPage - 1) * size;
          scope.pageStart = start + 1;
          scope.pageEnd = Math.min(start + scope.logs.length, total);
        }
      };

      scope.$watchCollection('logs', recalc);
      scope.$watchGroup(['total', 'page', 'pageSize'], function() {
        scope.hasServerPaging = angular.isFunction(scope.onQuery) && angular.isDefined(scope.total);
        recalc();
      });
      scope.$watch('typeFilter', function(val) {
        scope.ui.type = val || '';
      });
      scope.$watch('classFilter', function(val) {
        scope.ui.entityClass = val || '';
      });

      scope.onFilterChange = function() {
        if (scope.onQuery) {
          scope.onQuery({ page: 1, type: scope.ui.type || '', entityClass: scope.ui.entityClass || '' });
        }
      };

      scope.prevPage = function() {
        var currentPage = scope.page || 1;
        if (currentPage > 1 && scope.onQuery) {
          scope.onQuery({ page: currentPage - 1, type: scope.ui.type || '', entityClass: scope.ui.entityClass || '' });
        }
      };

      scope.nextPage = function() {
        var currentPage = scope.page || 1;
        if (currentPage < scope.totalPages && scope.onQuery) {
          scope.onQuery({ page: currentPage + 1, type: scope.ui.type || '', entityClass: scope.ui.entityClass || '' });
        }
      };
    }
  };
});