'use strict';

/**
 * Tag controller.
 */
angular.module('docs').controller('Tag', function($scope, $rootScope, $state, $stateParams, $location, $timeout, Restangular, User, $uibModal, $dialog, $translate) {
  $scope.tag = { name: '', color: '#3a87ad', description: '', parent: '', hidden: false };
  $scope.expandedTags = {};
  $scope.tagTreeFilter = { search: '' };
  $scope.tagSearchHasResults = true;
  var tagSearchVisibleMap = null;
  var tagSearchExpandMap = {};
  $scope.showTreeDocuments = true;
  $scope.tagDocs = {};
  $scope.untaggedExpanded = false;
  $scope.untaggedDocs = { loading: false, loaded: false, total: null, documents: [] };
  var TREE_DOCS_PAGE_SIZE = 20;

  /**
   * Open tag report export modal.
   */
  $scope.openTagExportModal = function() {
    $uibModal.open({
      templateUrl: 'partial/docs/tag.export.html',
      controller: 'ModalTagExport',
      resolve: {
        initialTagId: function() {
          return $scope.getCurrentTagId() || $scope.getFocusRootId() || null;
        }
      }
    });
  };

  // Retrieve tags
  $scope.tags = [];
  $scope.loadTags = function() {
    var params = $rootScope.canManageTags ? { include_hidden: true } : {};
    Restangular.one('tag/list').get(params).then(function(data) {
      $scope.tags = data.tags;
      $scope.rebuildTagSearchFilter();
      $scope.showAddTag = !!$rootScope.canManageTags;
      var currentTagId = $scope.getCurrentTagId();
      if (currentTagId) {
        $scope.expandAncestors(currentTagId);
      }
      var focusRootId = $scope.getFocusRootId();
      if (focusRootId) {
        $scope.expandedTags[focusRootId] = true;
        if ($scope.showTreeDocuments) {
          var bucket = $scope.tagDocs[focusRootId];
          if (!bucket || !bucket.loaded) {
            $scope.loadTagDocuments(focusRootId, false);
          }
        }
      }
    });
  };

  // Resolve user permissions for tagadmin routes before loading tags
  User.userInfo().then(function(userData) {
    var canManage = false;
    if (userData && !userData.anonymous) {
      if (userData.base_functions && userData.base_functions.indexOf('ADMIN') !== -1) {
        canManage = true;
      }
      if (userData.groups && _.isArray(userData.groups)) {
        _.each(userData.groups, function(g) {
          if (g === 'administrators' || g === 'tag_editor') {
            canManage = true;
          }
        });
      }
    }
    $rootScope.canManageTags = canManage;
    $scope.showAddTag = canManage;
    if ($state.includes('tagadmin') && userData && userData.username === 'guest') {
      if ($state.current.name === 'tagadmin.documentAdd') {
        $state.go('tagadmin.default', { focus: $scope.getFocusRootId() });
      } else if ($state.current.name === 'tagadmin.document') {
        $state.go('tagadmin.document.view.content', { id: $stateParams.id, focus: $scope.getFocusRootId() }, { location: 'replace' });
      }
    }
    $scope.loadTags();
    if ($state.includes('tagadmin') && $scope.showTreeDocuments && userData && !userData.anonymous && userData.username !== 'guest') {
      $scope.loadUntaggedDocuments(false);
    }
  });

  $scope.addTagFormOpen = false;
  $scope.toggleAddTagForm = function() {
    $scope.addTagFormOpen = !$scope.addTagFormOpen;
  };

  $scope.getTagAdminAddDocHref = function() {
    var params = [];
    var currentTagId = $scope.getCurrentTagId();
    if (currentTagId) {
      params.push('tagId=' + encodeURIComponent(currentTagId));
    }
    var focusRootId = $scope.getFocusRootId();
    if (focusRootId) {
      params.push('focus=' + encodeURIComponent(focusRootId));
    }
    return '#/tagadmin/document-add' + (params.length ? '?' + params.join('&') : '');
  };

  $scope.importEml = function(file) {
    if (!file) {
      return;
    }
    $uibModal.open({
      templateUrl: 'partial/docs/import.html',
      controller: 'ModalImport',
      resolve: {
        file: function() {
          return file;
        }
      }
    }).result.then(function(data) {
      if (!data) {
        return;
      }
      $scope.$emit('tagAdminDocumentTagsUpdated', { documentId: data.id, tagIds: [], isNew: true });
      $state.go('tagadmin.document.view.content', { id: data.id, focus: $scope.getFocusRootId() });
    });
  };

  /**
   * Expand all ancestor tags of the specified tag ID so it is visible in the tree.
   */
  $scope.expandAncestors = function(tagId) {
    if (!tagId || !$scope.tags || !$scope.tags.length) {
      return;
    }
    var current = _.findWhere($scope.tags, { id: tagId });
    while (current && current.parent) {
      $scope.expandedTags[current.parent] = true;
      current = _.findWhere($scope.tags, { id: current.parent });
    }
  };

  $scope.$watch(function() {
    return ($scope.getCurrentTagId() || '') + '|' + ($scope.getFocusRootId() || '');
  }, function() {
    var currentId = $scope.getCurrentTagId();
    if (currentId) {
      $scope.expandAncestors(currentId);
    }
    var focusRootId = $scope.getFocusRootId();
    if (focusRootId) {
      $scope.expandedTags[focusRootId] = true;
      if ($scope.showTreeDocuments) {
        var bucket = $scope.tagDocs[focusRootId];
        if (!bucket || !bucket.loaded) {
          $scope.loadTagDocuments(focusRootId, false);
        }
      }
    }
  });

  /**
   * Returns the currently selected tag ID from UI-Router state params.
   */
  $scope.getCurrentTagId = function() {
    if ($state.includes('tagadmin.document') || $state.current.name === 'tagadmin.documentAdd') {
      return null;
    }
    if ($state.current.name === 'tagadmin.edit') {
      return ($state.params && $state.params.id) || ($rootScope.$stateParams && $rootScope.$stateParams.id) || $stateParams.id || null;
    }
    if ($state.includes('tag.document')) {
      return ($state.params && $state.params.tagId) || ($rootScope.$stateParams && $rootScope.$stateParams.tagId) || $stateParams.tagId || null;
    }
    return ($state.params && $state.params.id) || ($rootScope.$stateParams && $rootScope.$stateParams.id) || $stateParams.id || null;
  };

  $scope.browseLastDoc = null;

  $scope.setBrowseLastDoc = function(tagId, docId) {
    if (tagId && docId) {
      $scope.browseLastDoc = { tagId: tagId, docId: docId };
    }
  };

  $scope.clearBrowseLastDoc = function() {
    $scope.browseLastDoc = null;
  };

  $scope.getTagBrowseDocHref = function(tagId, docId) {
    if (!tagId || !docId) {
      return '#/tag';
    }
    var focusRootId = $scope.getFocusRootId();
    var href = '#/tag/' + tagId + '/document/' + docId + '/view/content';
    if (focusRootId) {
      href += '?focus=' + encodeURIComponent(focusRootId);
    }
    return href;
  };

  var syncBrowseLastDocFromState = function() {
    if ($state.includes('tag.document') && $state.params && $state.params.tagId && $state.params.id) {
      $scope.browseLastDoc = { tagId: $state.params.tagId, docId: $state.params.id };
    } else if ($state.includes('tag.view') && $scope.browseLastDoc) {
      var currentTagId = ($state.params && $state.params.id) || null;
      if (currentTagId && $scope.browseLastDoc.tagId !== currentTagId) {
        $scope.browseLastDoc = null;
      }
    }
  };
  syncBrowseLastDocFromState();
  $scope.$on('$stateChangeSuccess', syncBrowseLastDocFromState);
  $scope.$on('tagBrowseDocumentDeleted', function() {
    $scope.browseLastDoc = null;
    $scope.loadTags();
    if ($state.includes('tagadmin') && $scope.showTreeDocuments && userData && !userData.anonymous && userData.username !== 'guest') {
      $scope.loadUntaggedDocuments(false);
    }
  });

  /**
   * Returns the active focus-mode root tag ID, or null when viewing all tags.
   */
  $scope.getFocusRootId = function() {
    var search = $location.search() || {};
    var focus = search.focus || ($state.params && $state.params.focus) || ($rootScope.$stateParams && $rootScope.$stateParams.focus) || null;
    if (!focus || focus === true) {
      return focus === true ? $scope.getCurrentTagId() : null;
    }
    if (focus === '1' || focus === 'true') {
      return $scope.getCurrentTagId();
    }
    return focus;
  };

  $scope.isFocusMode = function() {
    return !!$scope.getFocusRootId();
  };

  $scope.getBrowseRootTags = function() {
    var focusRootId = $scope.getFocusRootId();
    if (focusRootId) {
      var focusTag = _.findWhere($scope.tags, { id: focusRootId });
      if (focusTag) {
        return [focusTag];
      }
    }
    return $scope.getChildrenTags();
  };

  $scope.getTagBrowseHref = function(tag) {
    if (!tag) {
      return '#/tag';
    }
    var focusRootId = $scope.getFocusRootId();
    if (focusRootId) {
      return '#/tag/' + tag.id + '?focus=' + encodeURIComponent(focusRootId);
    }
    return '#/tag/' + tag.id;
  };

  $scope.getAdminRootTags = function() {
    return $scope.getBrowseRootTags();
  };

  $scope.getTagAdminHref = function(tag) {
    if (!tag) {
      return '#/tagadmin';
    }
    var focusRootId = $scope.getFocusRootId();
    if (focusRootId) {
      return '#/tagadmin/' + tag.id + '?focus=' + encodeURIComponent(focusRootId);
    }
    return '#/tagadmin/' + tag.id;
  };

  $scope.getTagAdminDocTabHref = function(docId, isView) {
    if (!docId) {
      return '#/tagadmin';
    }
    var base = isView ? ('#/tagadmin/document/' + docId + '/view/content') : ('#/tagadmin/document/' + docId);
    var focusRootId = $scope.getFocusRootId();
    if (focusRootId) {
      return base + '?focus=' + encodeURIComponent(focusRootId);
    }
    return base;
  };

  $scope.toggleFocusMode = function() {
    if ($scope.isFocusMode()) {
      $location.search('focus', null);
      return;
    }
    var currentId = $scope.getCurrentTagId();
    if (!currentId) {
      return;
    }
    $scope.expandedTags[currentId] = true;
    if ($scope.showTreeDocuments) {
      var bucket = $scope.tagDocs[currentId];
      if (!bucket || !bucket.loaded) {
        $scope.loadTagDocuments(currentId, false);
      }
    }
    $location.search('focus', currentId);
  };

  /**
   * Add a tag.
   */
  $scope.addTag = function() {
    var tagData = angular.copy($scope.tag);
    if (!tagData.parent) {
      delete tagData.parent;
    }
    if (!tagData.description) {
      delete tagData.description;
    }
    Restangular.one('tag').put(tagData).then(function() {
      $scope.loadTags();
      $scope.tag = { name: '', color: '#3a87ad', description: '', parent: '', hidden: false };
      $scope.parentSelector.open = false;
      $scope.parentSelector.search = '';
    });
  };

  /**
   * Sort comparator for tags within the same hierarchy level.
   * Priority: order ASC -> create_date ASC (earliest first) -> name ASC
   */
  $scope.tagComparator = function(a, b) {
    var orderA = (a.order !== undefined && a.order !== null) ? a.order : 999999999;
    var orderB = (b.order !== undefined && b.order !== null) ? b.order : 999999999;
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    var dateA = a.create_date || 0;
    var dateB = b.create_date || 0;
    if (dateA !== dateB) {
      return dateA - dateB;
    }
    return (a.name || '').localeCompare(b.name || '');
  };

  /**
   * Find children tags, sorted by tagComparator.
   */
  $scope.getChildrenTags = function(parent) {
    var filtered = _.filter($scope.tags, function(tag) {
      return tag.parent === parent || (!tag.parent && !parent);
    });
    return filtered.sort($scope.tagComparator);
  };

  /**
   * Check if tag is first sibling in its level.
   */
  $scope.isFirstSibling = function(tag) {
    var siblings = $scope.getChildrenTags(tag.parent);
    return siblings.length > 0 && siblings[0].id === tag.id;
  };

  /**
   * Check if tag is last sibling in its level.
   */
  $scope.isLastSibling = function(tag) {
    var siblings = $scope.getChildrenTags(tag.parent);
    return siblings.length > 0 && siblings[siblings.length - 1].id === tag.id;
  };

  /**
   * Move tag up in its level.
   */
  $scope.moveTagUp = function(tag, $event) {
    if ($event) {
      $event.stopPropagation();
      $event.preventDefault();
    }
    var siblings = $scope.getChildrenTags(tag.parent);
    var idx = _.findIndex(siblings, { id: tag.id });
    if (idx <= 0) {
      return;
    }
    var temp = siblings[idx - 1];
    siblings[idx - 1] = siblings[idx];
    siblings[idx] = temp;

    $scope.applyAndSaveTagOrder(siblings);
  };

  /**
   * Move tag down in its level.
   */
  $scope.moveTagDown = function(tag, $event) {
    if ($event) {
      $event.stopPropagation();
      $event.preventDefault();
    }
    var siblings = $scope.getChildrenTags(tag.parent);
    var idx = _.findIndex(siblings, { id: tag.id });
    if (idx < 0 || idx >= siblings.length - 1) {
      return;
    }
    var temp = siblings[idx + 1];
    siblings[idx + 1] = siblings[idx];
    siblings[idx] = temp;

    $scope.applyAndSaveTagOrder(siblings);
  };

  /**
   * Apply sequential order numbers locally and persist to server.
   */
  $scope.applyAndSaveTagOrder = function(siblings) {
    var orderedIds = [];
    _.each(siblings, function(sib, i) {
      sib.order = i;
      orderedIds.push(sib.id);
    });

    Restangular.all('tag/reorder').post({
      tag_ids_csv: orderedIds.join(',')
    }).then(function() {
      // Reorder saved successfully
    }, function() {
      // Fallback: reload tags on error
      $scope.loadTags();
    });
  };

  /**
   * Check if a tag has child tags.
   */
  $scope.hasChildren = function(tagId) {
    return _.some($scope.tags, function(tag) {
      return tag.parent === tagId;
    });
  };

  /**
   * Check if a tag node is currently expanded.
   */
  $scope.isTagExpanded = function(tagId) {
    return !!$scope.expandedTags[tagId];
  };

  /**
   * Build tag-admin document link: default to Document View & Files for all users;
   * if a non-guest user is already on the Quick Tagging tab, stay on Quick Tagging for batch tagging.
   */
  $scope.getTagAdminDocHref = function(docId) {
    var isGuest = $rootScope.userInfo && $rootScope.userInfo.username === 'guest';
    var stayInQuickTag = !isGuest && $state.current.name === 'tagadmin.document';
    return $scope.getTagAdminDocTabHref(docId, !stayInQuickTag);
  };

  /**
   * Toggle display of documents inside the tag admin tree.
   */
  $scope.toggleShowTreeDocuments = function() {
    $scope.showTreeDocuments = !$scope.showTreeDocuments;
    if ($scope.showTreeDocuments && $state.includes('tagadmin')) {
      $scope.refreshExpandedTagDocuments();
    }
  };

  /**
   * Returns true if the tag node can be expanded (has child tags or direct documents in tag admin).
   */
  $scope.hasExpandableContent = function(tag) {
    if (!tag) return false;
    return $scope.hasChildren(tag.id) || ($scope.showTreeDocuments && tag.direct_document_count > 0);
  };

  /**
   * Lazy-load direct documents for a specific tag node.
   */
  $scope.loadTagDocuments = function(tagId, append) {
    if (!tagId) return;
    var bucket = $scope.tagDocs[tagId];
    if (!bucket) {
      bucket = { loading: false, loaded: false, total: 0, documents: [] };
      $scope.tagDocs[tagId] = bucket;
    }
    if (bucket.loading) return;
    var offset = append ? bucket.documents.length : 0;
    bucket.loading = true;
    Restangular.one('tag', tagId).one('documents').get({
      offset: offset,
      limit: TREE_DOCS_PAGE_SIZE
    }).then(function(data) {
      var incoming = (data && data.documents) || [];
      bucket.total = (data && data.total !== undefined) ? data.total : incoming.length;
      bucket.documents = append ? bucket.documents.concat(incoming) : incoming;
      bucket.loaded = true;
      bucket.loading = false;
    }, function() {
      bucket.loading = false;
    });
  };

  /**
   * Lazy-load untagged documents for the virtual "Untagged documents" folder.
   */
  $scope.loadUntaggedDocuments = function(append) {
    if ($scope.untaggedDocs.loading) return;
    var offset = append ? $scope.untaggedDocs.documents.length : 0;
    $scope.untaggedDocs.loading = true;
    Restangular.one('tag/untagged/documents').get({
      offset: offset,
      limit: TREE_DOCS_PAGE_SIZE
    }).then(function(data) {
      var incoming = (data && data.documents) || [];
      $scope.untaggedDocs.total = (data && data.total !== undefined) ? data.total : incoming.length;
      $scope.untaggedDocs.documents = append ? $scope.untaggedDocs.documents.concat(incoming) : incoming;
      $scope.untaggedDocs.loaded = true;
      $scope.untaggedDocs.loading = false;
    }, function() {
      $scope.untaggedDocs.loading = false;
    });
  };

  $scope.toggleUntaggedExpand = function($event) {
    if ($event) {
      $event.stopPropagation();
      $event.preventDefault();
    }
    $scope.untaggedExpanded = !$scope.untaggedExpanded;
    if ($scope.untaggedExpanded && !$scope.untaggedDocs.loaded) {
      $scope.loadUntaggedDocuments(false);
    }
  };

  $scope.refreshExpandedTagDocuments = function() {
    _.each($scope.tags || [], function(t) {
      if ($scope.expandedTags[t.id]) {
        $scope.loadTagDocuments(t.id, false);
      } else if ($scope.tagDocs[t.id]) {
        $scope.tagDocs[t.id].loaded = false;
      }
    });
    if ($scope.untaggedExpanded || ($state.includes('tagadmin') && $scope.showTreeDocuments && $rootScope.userInfo && $rootScope.userInfo.username !== 'guest')) {
      $scope.loadUntaggedDocuments(false);
    } else if ($scope.untaggedDocs) {
      $scope.untaggedDocs.loaded = false;
    }
  };

  /**
   * Move a document up within a tag's direct document list in the tag admin tree.
   */
  $scope.moveTreeDocUp = function(tagId, index, $event) {
    if ($event) {
      $event.stopPropagation();
      $event.preventDefault();
    }
    var bucket = $scope.tagDocs[tagId];
    if (!bucket || bucket.savingOrder || index <= 0 || index >= bucket.documents.length) {
      return;
    }
    var temp = bucket.documents[index - 1];
    bucket.documents[index - 1] = bucket.documents[index];
    bucket.documents[index] = temp;
    $scope.saveTreeDocOrder(tagId);
  };

  /**
   * Move a document down within a tag's direct document list in the tag admin tree.
   */
  $scope.moveTreeDocDown = function(tagId, index, $event) {
    if ($event) {
      $event.stopPropagation();
      $event.preventDefault();
    }
    var bucket = $scope.tagDocs[tagId];
    if (!bucket || bucket.savingOrder || index < 0 || index >= bucket.documents.length - 1) {
      return;
    }
    var temp = bucket.documents[index + 1];
    bucket.documents[index + 1] = bucket.documents[index];
    bucket.documents[index] = temp;
    $scope.saveTreeDocOrder(tagId);
  };

  /**
   * Persist reordered direct documents for a tag via POST /api/tag/{id}/document/reorder.
   */
  $scope.saveTreeDocOrder = function(tagId) {
    var bucket = $scope.tagDocs[tagId];
    if (!bucket || !bucket.documents || !bucket.documents.length) {
      return;
    }
    bucket.savingOrder = true;
    var docIds = _.pluck(bucket.documents, 'id');
    Restangular.one('tag', tagId)
      .all('document/reorder')
      .post({
        document_ids_csv: docIds.join(','),
        offset: 0
      })
      .then(function() {
        bucket.savingOrder = false;
      }, function() {
        bucket.savingOrder = false;
        $scope.loadTagDocuments(tagId, false);
      });
  };

  var scrollActiveTreeDocIntoView = function() {
    $timeout(function() {
      var el = document.querySelector('.tag-tree .tag-tree-row.tag-tree-active');
      if (el && el.scrollIntoView) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 350);
  };

  $scope.$on('tagAdminDocumentTagsUpdated', function(evt, payload) {
    $scope.loadTags();
    if (payload && payload.isNew) {
      $scope.showTreeDocuments = true;
      var tagIds = payload.tagIds || [];
      if (tagIds.length === 0) {
        $scope.untaggedExpanded = true;
        $scope.loadUntaggedDocuments(false);
      } else {
        _.each(tagIds, function(tid) {
          $scope.expandAncestors(tid);
          $scope.expandedTags[tid] = true;
          $scope.loadTagDocuments(tid, false);
        });
      }
      scrollActiveTreeDocIntoView();
    } else if ($scope.showTreeDocuments) {
      $scope.refreshExpandedTagDocuments();
    }
  });

  $scope.$on('tagAdminDocumentFilesUpdated', function() {
    if ($scope.showTreeDocuments) {
      $scope.refreshExpandedTagDocuments();
    }
  });

  /**
   * Toggle expand/collapse for a single tag node.
   */
  $scope.toggleTagExpand = function(tagId, $event) {
    if ($event) {
      $event.stopPropagation();
      $event.preventDefault();
    }
    $scope.expandedTags[tagId] = !$scope.expandedTags[tagId];
    if ($scope.expandedTags[tagId] && $state.includes('tagadmin') && $scope.showTreeDocuments) {
      var bucket = $scope.tagDocs[tagId];
      if (!bucket || !bucket.loaded) {
        $scope.loadTagDocuments(tagId, false);
      }
    }
  };

  /**
   * When clicking a tag name in the tree, auto-expand its children if it has any.
   */
  $scope.onTagClick = function(tag) {
    if (tag && ($scope.hasChildren(tag.id) || ($state.includes('tagadmin') && $scope.showTreeDocuments && tag.direct_document_count > 0))) {
      $scope.expandedTags[tag.id] = true;
      if ($state.includes('tagadmin') && $scope.showTreeDocuments) {
        var bucket = $scope.tagDocs[tag.id];
        if (!bucket || !bucket.loaded) {
          $scope.loadTagDocuments(tag.id, false);
        }
      }
    }
  };

  /**
   * Check if any tag in the tree has children.
   */
  $scope.hasAnyNestedTags = function() {
    return _.some($scope.tags, function(tag) {
      return !!tag.parent || ($state.includes('tagadmin') && $scope.showTreeDocuments && tag.direct_document_count > 0);
    });
  };

  /**
   * Expand all parent tags in the tree.
   */
  $scope.expandAllTags = function() {
    _.each($scope.tags, function(tag) {
      if ($scope.hasChildren(tag.id) || ($state.includes('tagadmin') && $scope.showTreeDocuments && tag.direct_document_count > 0)) {
        $scope.expandedTags[tag.id] = true;
      }
    });
    if ($state.includes('tagadmin') && $scope.showTreeDocuments) {
      $scope.refreshExpandedTagDocuments();
    }
  };

  /**
   * Collapse all tags in the tree.
   */
  $scope.collapseAllTags = function() {
    $scope.expandedTags = {};
    $scope.untaggedExpanded = false;
  };

  $scope.areAllTagsExpanded = function() {
    var expandable = _.filter($scope.tags || [], function(tag) {
      return $scope.hasChildren(tag.id) || ($state.includes('tagadmin') && $scope.showTreeDocuments && tag.direct_document_count > 0);
    });
    if (expandable.length === 0) {
      return false;
    }
    return _.every(expandable, function(tag) {
      return !!$scope.expandedTags[tag.id];
    });
  };

  $scope.toggleExpandAllTags = function() {
    if ($scope.areAllTagsExpanded()) {
      $scope.collapseAllTags();
    } else {
      $scope.expandAllTags();
    }
  };

  /**
   * Recompute sidebar tag tree search visibility and auto-expand maps.
   */
  $scope.rebuildTagSearchFilter = function() {
    var q = ($scope.tagTreeFilter.search || '').trim().toLowerCase();
    if (!q) {
      tagSearchVisibleMap = null;
      tagSearchExpandMap = {};
      $scope.tagSearchHasResults = true;
      return;
    }
    var tags = $scope.tags || [];
    var byId = {};
    var childrenByParent = {};
    for (var i = 0; i < tags.length; i++) {
      var t = tags[i];
      byId[t.id] = t;
      var pid = t.parent || '__ROOT__';
      if (!childrenByParent[pid]) {
        childrenByParent[pid] = [];
      }
      childrenByParent[pid].push(t);
    }

    var visible = {};
    var expand = {};
    var matchedCount = 0;

    var markDescendants = function(tid) {
      var kids = childrenByParent[tid] || [];
      for (var k = 0; k < kids.length; k++) {
        visible[kids[k].id] = true;
        markDescendants(kids[k].id);
      }
    };

    for (var j = 0; j < tags.length; j++) {
      var node = tags[j];
      var name = (node.name || '').toLowerCase();
      var desc = (node.description || '').toLowerCase();
      if (name.indexOf(q) !== -1 || desc.indexOf(q) !== -1) {
        matchedCount++;
        visible[node.id] = true;
        markDescendants(node.id);
        var p = node.parent;
        var guard = 0;
        while (p && byId[p] && guard < 20) {
          visible[p] = true;
          expand[p] = true;
          p = byId[p].parent;
          guard++;
        }
      }
    }

    tagSearchVisibleMap = visible;
    tagSearchExpandMap = expand;
    $scope.tagSearchHasResults = matchedCount > 0;
  };

  $scope.clearTagTreeSearch = function() {
    $scope.tagTreeFilter.search = '';
    $scope.rebuildTagSearchFilter();
  };

  $scope.isTagVisibleInTree = function(tag) {
    if (!tag) return false;
    if (!tagSearchVisibleMap) return true;
    return !!tagSearchVisibleMap[tag.id];
  };

  $scope.isTagExpandedInTree = function(tagId) {
    if (tagSearchExpandMap[tagId]) {
      return true;
    }
    return $scope.isTagExpanded(tagId);
  };

  // Parent tag tree selector state
  $scope.parentTreeExpanded = {};
  $scope.parentSelector = {
    open: false,
    search: ''
  };

  /**
   * Get full hierarchical path breadcrumb of a tag (e.g. "DCC > QMS > QP").
   */
  $scope.getTagBreadcrumb = function(tagId) {
    if (!tagId || !$scope.tags || !$scope.tags.length) {
      return '';
    }
    var current = _.findWhere($scope.tags, { id: tagId });
    if (!current) {
      return '';
    }
    var path = [current.name];
    var visited = {};
    visited[current.id] = true;
    while (current && current.parent) {
      if (visited[current.parent]) break;
      visited[current.parent] = true;
      current = _.findWhere($scope.tags, { id: current.parent });
      if (current) {
        path.unshift(current.name);
      }
    }
    return path.join(' > ');
  };

  /**
   * Get tag color by ID.
   */
  $scope.getTagColor = function(tagId) {
    if (!tagId || !$scope.tags) return '#3a87ad';
    var t = _.findWhere($scope.tags, { id: tagId });
    return t ? t.color : '#3a87ad';
  };

  /**
   * Select parent tag from tree for Add Tag form.
   */
  $scope.selectParentTag = function(node) {
    $scope.tag.parent = node ? node.id : '';
    $scope.parentSelector.open = false;
  };

  /**
   * Check if parent selector tree node is expanded.
   */
  $scope.isParentTreeExpanded = function(tagId) {
    return !!$scope.parentTreeExpanded[tagId];
  };

  /**
   * Toggle parent selector tree node expansion.
   */
  $scope.toggleParentTreeExpand = function(tagId, $event) {
    if ($event) {
      $event.stopPropagation();
      $event.preventDefault();
    }
    $scope.parentTreeExpanded[tagId] = !$scope.parentTreeExpanded[tagId];
  };

  /**
   * Check if a tag is equal to or a descendant of another tag.
   */
  $scope.isDescendantOf = function(tagId, ancestorId) {
    if (!tagId || !ancestorId) return false;
    if (tagId === ancestorId) return true;
    var current = _.findWhere($scope.tags, { id: tagId });
    var visited = {};
    while (current && current.parent) {
      if (current.parent === ancestorId) return true;
      if (visited[current.parent]) break;
      visited[current.parent] = true;
      current = _.findWhere($scope.tags, { id: current.parent });
    }
    return false;
  };

  /**
   * Recursive check if node or any of its descendants match the query.
   */
  $scope.nodeOrDescendantsMatch = function(tagId, query, excludeId) {
    if (excludeId && tagId === excludeId) return false;
    var node = _.findWhere($scope.tags, { id: tagId });
    if (node && node.name && node.name.toLowerCase().indexOf(query) !== -1) {
      return true;
    }
    var children = $scope.getChildrenTags(tagId);
    return _.some(children, function(child) {
      return $scope.nodeOrDescendantsMatch(child.id, query, excludeId);
    });
  };

  /**
   * Filter tree nodes based on search query.
   */
  $scope.filterParentTreeNode = function(node) {
    if (!$scope.parentSelector.search) return true;
    var q = $scope.parentSelector.search.toLowerCase();
    return $scope.nodeOrDescendantsMatch(node.id, q, null);
  };

  // =========================================================================
  // Drag & Drop for Tag Hierarchy/Order and Document Reorder/Tag Transfer
  // =========================================================================
  $scope.dndState = {
    draggingType: null,      // 'tag' | 'doc' | null
    draggedTag: null,
    draggedDoc: null,
    draggedDocSourceTagId: null,
    overType: null,          // 'root' | 'tag' | 'doc' | null
    overId: null,
    overPosition: null       // 'before' | 'inside' | 'after' | null
  };

  var hoverExpandTimer = null;
  var hoverExpandTagId = null;

  var cancelHoverExpand = function() {
    if (hoverExpandTimer) {
      $timeout.cancel(hoverExpandTimer);
      hoverExpandTimer = null;
    }
    hoverExpandTagId = null;
  };

  var scheduleHoverExpand = function(tagId) {
    if (!tagId || $scope.isTagExpanded(tagId)) {
      cancelHoverExpand();
      return;
    }
    if (hoverExpandTagId === tagId) {
      return;
    }
    cancelHoverExpand();
    hoverExpandTagId = tagId;
    hoverExpandTimer = $timeout(function() {
      var target = _.findWhere($scope.tags, { id: tagId });
      if (target && $scope.hasExpandableContent(target)) {
        $scope.expandedTags[tagId] = true;
        if ($state.includes('tagadmin') && $scope.showTreeDocuments && target.direct_document_count > 0) {
          var bucket = $scope.tagDocs[tagId];
          if (!bucket || (!bucket.loaded && !bucket.loading)) {
            $scope.loadTagDocuments(tagId, false);
          }
        }
      }
      hoverExpandTimer = null;
      hoverExpandTagId = null;
    }, 600);
  };

  $scope.clearDndState = function() {
    cancelHoverExpand();
    $scope.dndState.draggingType = null;
    $scope.dndState.draggedTag = null;
    $scope.dndState.draggedDoc = null;
    $scope.dndState.draggedDocSourceTagId = null;
    $scope.dndState.overType = null;
    $scope.dndState.overId = null;
    $scope.dndState.overPosition = null;
  };

  $scope.clearDndOver = function() {
    cancelHoverExpand();
    $scope.dndState.overType = null;
    $scope.dndState.overId = null;
    $scope.dndState.overPosition = null;
  };

  $scope.startTagDrag = function(tag) {
    if (!$scope.canManageTags || !tag || tag.is_container || tag.writable === false) {
      return false;
    }
    $scope.clearDndState();
    $scope.dndState.draggingType = 'tag';
    $scope.dndState.draggedTag = tag;
    return true;
  };

  $scope.startDocDrag = function(doc, sourceTagId) {
    if (!$scope.canManageTags || !doc || !doc.writable) {
      return false;
    }
    $scope.clearDndState();
    $scope.dndState.draggingType = 'doc';
    $scope.dndState.draggedDoc = doc;
    $scope.dndState.draggedDocSourceTagId = sourceTagId || null;
    return true;
  };

  $scope.canDropOnTag = function(targetTag, position) {
    if (!targetTag || targetTag.is_container) {
      return false;
    }
    if ($scope.dndState.draggingType === 'tag') {
      var dragged = $scope.dndState.draggedTag;
      if (!dragged || dragged.id === targetTag.id) {
        return false;
      }
      if ($scope.isDescendantOf(targetTag.id, dragged.id)) {
        return false;
      }
      return true;
    }
    if ($scope.dndState.draggingType === 'doc') {
      if (position !== 'inside') {
        return false;
      }
      return targetTag.id !== $scope.dndState.draggedDocSourceTagId;
    }
    return false;
  };

  $scope.canDropOnDoc = function(targetDoc, targetTagId) {
    if ($scope.dndState.draggingType !== 'doc' || !targetDoc || !targetTagId) {
      return false;
    }
    var dragged = $scope.dndState.draggedDoc;
    if (!dragged || dragged.id === targetDoc.id) {
      return false;
    }
    var parentTag = _.findWhere($scope.tags, { id: targetTagId });
    if (parentTag && parentTag.writable === false) {
      return false;
    }
    return $scope.dndState.draggedDocSourceTagId === targetTagId;
  };

  $scope.handleDndOverRoot = function() {
    if ($scope.dndState.draggingType !== 'tag') {
      return false;
    }
    cancelHoverExpand();
    $scope.dndState.overType = 'root';
    $scope.dndState.overId = '__ROOT__';
    $scope.dndState.overPosition = 'inside';
    return true;
  };

  $scope.handleDndOverTag = function(targetTag, ratio) {
    if (!targetTag || targetTag.is_container) {
      return false;
    }
    if ($scope.dndState.draggingType === 'tag') {
      var pos = ratio < 0.25 ? 'before' : (ratio > 0.75 ? 'after' : 'inside');
      if (!$scope.canDropOnTag(targetTag, pos)) {
        return false;
      }
      $scope.dndState.overType = 'tag';
      $scope.dndState.overId = targetTag.id;
      $scope.dndState.overPosition = pos;
      if (pos === 'inside') {
        scheduleHoverExpand(targetTag.id);
      } else {
        cancelHoverExpand();
      }
      return true;
    }
    if ($scope.dndState.draggingType === 'doc') {
      scheduleHoverExpand(targetTag.id);
      if (!$scope.canDropOnTag(targetTag, 'inside')) {
        return false;
      }
      $scope.dndState.overType = 'tag';
      $scope.dndState.overId = targetTag.id;
      $scope.dndState.overPosition = 'inside';
      return true;
    }
    return false;
  };

  $scope.handleDndOverDoc = function(targetDoc, targetTagId, ratio) {
    if (!$scope.canDropOnDoc(targetDoc, targetTagId)) {
      return false;
    }
    cancelHoverExpand();
    $scope.dndState.overType = 'doc';
    $scope.dndState.overId = targetTagId + ':' + targetDoc.id;
    $scope.dndState.overPosition = ratio < 0.5 ? 'before' : 'after';
    return true;
  };

  var persistTagMove = function(draggedTag, newParentId, orderedSiblings) {
    var payload = {
      name: draggedTag.name,
      color: draggedTag.color || '#3a87ad',
      description: draggedTag.description || '',
      parent: newParentId || '',
      hidden: !!draggedTag.hidden,
      inherit_acl: draggedTag.inherit_acl !== false
    };
    Restangular.one('tag', draggedTag.id).post('', payload).then(function() {
      draggedTag.parent = newParentId || undefined;
      if (newParentId) {
        $scope.expandedTags[newParentId] = true;
      }
      if (orderedSiblings && orderedSiblings.length > 0) {
        var orderedIds = _.pluck(orderedSiblings, 'id');
        Restangular.all('tag/reorder').post({ tag_ids_csv: orderedIds.join(',') }).finally(function() {
          $scope.loadTags();
        });
      } else {
        $scope.loadTags();
      }
    }, function(e) {
      var errMsg = (e && e.data && e.data.message) ? e.data.message : $translate.instant('error');
      $dialog.messageBox($translate.instant('error'), errMsg, [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }]);
      $scope.loadTags();
    });
  };

  $scope.handleDropOnRoot = function() {
    var dragged = $scope.dndState.draggedTag;
    $scope.clearDndState();
    if (!dragged || !dragged.parent) {
      return;
    }
    var oldParentLabel = $scope.getTagBreadcrumb(dragged.parent) || $translate.instant('tag.root_tag_option');
    var newParentLabel = $translate.instant('tag.root_tag_option');
    var title = $translate.instant('tag.dnd.confirm_move_tag_title');
    var msg = $translate.instant('tag.dnd.confirm_move_tag_message', {
      tag: dragged.name,
      from: oldParentLabel,
      to: newParentLabel
    });
    var btns = [
      { result: 'cancel', label: $translate.instant('cancel') },
      { result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }
    ];
    $dialog.messageBox(title, msg, btns, function(result) {
      if (result === 'ok') {
        var rootSiblings = $scope.getChildrenTags(null).slice();
        rootSiblings.push(dragged);
        persistTagMove(dragged, null, rootSiblings);
      }
    });
  };

  $scope.handleDropOnTag = function(targetTag, position) {
    var draggingType = $scope.dndState.draggingType;
    var draggedTag = $scope.dndState.draggedTag;
    var draggedDoc = $scope.dndState.draggedDoc;
    var sourceTagId = $scope.dndState.draggedDocSourceTagId;
    $scope.clearDndState();

    if (!targetTag || targetTag.is_container) {
      return;
    }

    if (draggingType === 'tag' && draggedTag) {
      if (draggedTag.id === targetTag.id || $scope.isDescendantOf(targetTag.id, draggedTag.id)) {
        return;
      }
      var newParentId = (position === 'inside') ? targetTag.id : (targetTag.parent || null);
      var oldParentId = draggedTag.parent || null;

      var siblings = _.filter($scope.getChildrenTags(newParentId), function(t) { return t.id !== draggedTag.id; });
      if (position === 'inside') {
        siblings.push(draggedTag);
      } else {
        var targetIdx = _.findIndex(siblings, { id: targetTag.id });
        var insertIdx = (targetIdx < 0) ? siblings.length : (position === 'before' ? targetIdx : targetIdx + 1);
        siblings.splice(insertIdx, 0, draggedTag);
      }

      if (oldParentId === newParentId) {
        $scope.applyAndSaveTagOrder(siblings);
      } else {
        var fromLabel = oldParentId ? $scope.getTagBreadcrumb(oldParentId) : $translate.instant('tag.root_tag_option');
        var toLabel = newParentId ? $scope.getTagBreadcrumb(newParentId) : $translate.instant('tag.root_tag_option');
        var title = $translate.instant('tag.dnd.confirm_move_tag_title');
        var msg = $translate.instant('tag.dnd.confirm_move_tag_message', {
          tag: draggedTag.name,
          from: fromLabel,
          to: toLabel
        });
        var btns = [
          { result: 'cancel', label: $translate.instant('cancel') },
          { result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }
        ];
        $dialog.messageBox(title, msg, btns, function(result) {
          if (result === 'ok') {
            persistTagMove(draggedTag, newParentId, siblings);
          }
        });
      }
      return;
    }

    if (draggingType === 'doc' && draggedDoc) {
      if (targetTag.id === sourceTagId) {
        return;
      }
      var targetTagName = $scope.getTagBreadcrumb(targetTag.id) || targetTag.name;
      var docTitle = draggedDoc.title || draggedDoc.id;
      var modalTitle = $translate.instant('tag.dnd.confirm_doc_title');
      var modalMsg;
      var modalBtns;
      if (sourceTagId) {
        var sourceTagName = $scope.getTagBreadcrumb(sourceTagId) || sourceTagId;
        modalMsg = $translate.instant('tag.dnd.confirm_doc_move_or_add', {
          doc: docTitle,
          from: sourceTagName,
          to: targetTagName
        });
        modalBtns = [
          { result: 'cancel', label: $translate.instant('cancel') },
          { result: 'copy', label: $translate.instant('tag.dnd.btn_add_tag'), cssClass: 'btn-info' },
          { result: 'move', label: $translate.instant('tag.dnd.btn_move_tag'), cssClass: 'btn-primary' }
        ];
      } else {
        modalMsg = $translate.instant('tag.dnd.confirm_doc_add_only', {
          doc: docTitle,
          to: targetTagName
        });
        modalBtns = [
          { result: 'cancel', label: $translate.instant('cancel') },
          { result: 'copy', label: $translate.instant('tag.dnd.btn_add_tag'), cssClass: 'btn-primary' }
        ];
      }

      $dialog.messageBox(modalTitle, modalMsg, modalBtns, function(result) {
        if (result !== 'move' && result !== 'copy') {
          return;
        }
        Restangular.one('document', draggedDoc.id).get().then(function(docData) {
          var tagIds = _.pluck(docData.tags || [], 'id');
          if (result === 'move' && sourceTagId) {
            tagIds = _.without(tagIds, sourceTagId);
          }
          if (tagIds.indexOf(targetTag.id) === -1) {
            tagIds.push(targetTag.id);
          }
          var updatePayload = {
            title: docData.title,
            language: docData.language,
            tags: tagIds,
            relations: _.pluck(docData.relations || [], 'id')
          };
          var optionalFields = ['description', 'subject', 'identifier', 'publisher', 'format', 'source', 'type', 'coverage', 'rights'];
          _.each(optionalFields, function(f) {
            if (docData[f] !== undefined && docData[f] !== null) {
              updatePayload[f] = docData[f];
            }
          });
          if (docData.create_date) {
            updatePayload.create_date = docData.create_date;
          }
          if (typeof docData.allow_download === 'boolean') {
            updatePayload.allow_download = docData.allow_download;
          }
          var metaIds = [];
          var metaVals = [];
          _.each(docData.metadata || [], function(m) {
            if (m.id && m.value !== undefined && m.value !== null) {
              metaIds.push(m.id);
              metaVals.push(m.value);
            }
          });
          if (metaIds.length > 0) {
            updatePayload.metadata_id = metaIds;
            updatePayload.metadata_value = metaVals;
          }

          Restangular.one('document', draggedDoc.id).post('', updatePayload).then(function() {
            $scope.expandedTags[targetTag.id] = true;
            $scope.loadTags();
            $scope.loadTagDocuments(targetTag.id, false);
            if (sourceTagId) {
              $scope.loadTagDocuments(sourceTagId, false);
            } else {
              $scope.loadUntaggedDocuments(false);
            }
          }, function(e) {
            var errMsg = (e && e.data && e.data.message) ? e.data.message : $translate.instant('error');
            $dialog.messageBox($translate.instant('error'), errMsg, [{ result: 'ok', label: $translate.instant('ok'), cssClass: 'btn-primary' }]);
          });
        });
      });
    }
  };

  $scope.handleDropOnDoc = function(targetDoc, targetTagId, position) {
    var draggedDoc = $scope.dndState.draggedDoc;
    var sourceTagId = $scope.dndState.draggedDocSourceTagId;
    $scope.clearDndState();
    if (!draggedDoc || !targetDoc || !targetTagId || sourceTagId !== targetTagId || draggedDoc.id === targetDoc.id) {
      return;
    }
    var bucket = $scope.tagDocs[targetTagId];
    if (!bucket || !bucket.documents || bucket.savingOrder) {
      return;
    }
    var fromIdx = _.findIndex(bucket.documents, { id: draggedDoc.id });
    if (fromIdx < 0) {
      return;
    }
    var moved = bucket.documents.splice(fromIdx, 1)[0];
    var targetIdx = _.findIndex(bucket.documents, { id: targetDoc.id });
    var insertIdx = (targetIdx < 0) ? bucket.documents.length : (position === 'before' ? targetIdx : targetIdx + 1);
    bucket.documents.splice(insertIdx, 0, moved);
    $scope.saveTreeDocOrder(targetTagId);
  };
})
.directive('tagTreeDrag', function() {
  return {
    restrict: 'A',
    link: function(scope, element, attrs) {
      var mode = attrs.tagTreeDrag;
      var el = element[0];

      var updateDraggable = function() {
        if (mode === 'tag') {
          var t = scope.$eval(attrs.dragTag);
          el.draggable = !!(scope.canManageTags && t && !t.is_container && t.writable !== false);
        } else if (mode === 'doc') {
          var d = scope.$eval(attrs.dragDoc);
          el.draggable = !!(scope.canManageTags && d && d.writable);
        } else {
          el.draggable = false;
        }
      };

      scope.$watch(function() {
        if (mode === 'tag') {
          var t = scope.$eval(attrs.dragTag);
          return !!(scope.canManageTags && t && !t.is_container && t.writable !== false);
        }
        if (mode === 'doc') {
          var d = scope.$eval(attrs.dragDoc);
          return !!(scope.canManageTags && d && d.writable);
        }
        return false;
      }, updateDraggable);

      var hideRowTooltips = function() {
        var nodes = el.querySelectorAll('[uib-tooltip]');
        if (nodes && nodes.length) {
          angular.element(nodes).triggerHandler('mouseleave');
        }
      };

      el.addEventListener('mousedown', hideRowTooltips);

      el.addEventListener('dragstart', function(e) {
        hideRowTooltips();
        if (!el.draggable) {
          e.preventDefault();
          return;
        }
        e.stopPropagation();
        var ok = false;
        scope.$apply(function() {
          if (mode === 'tag') {
            ok = scope.startTagDrag(scope.$eval(attrs.dragTag));
          } else if (mode === 'doc') {
            ok = scope.startDocDrag(scope.$eval(attrs.dragDoc), scope.$eval(attrs.dragSourceTag));
          }
        });
        if (!ok) {
          e.preventDefault();
          return;
        }
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          try {
            e.dataTransfer.setData('text/plain', mode);
          } catch (ex) {}
        }
      });

      el.addEventListener('dragover', function(e) {
        var allowed = false;
        var rect = el.getBoundingClientRect();
        var ratio = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
        scope.$apply(function() {
          if (mode === 'root') {
            allowed = scope.handleDndOverRoot();
          } else if (mode === 'tag') {
            allowed = scope.handleDndOverTag(scope.$eval(attrs.dragTag), ratio);
          } else if (mode === 'doc') {
            allowed = scope.handleDndOverDoc(scope.$eval(attrs.dragDoc), scope.$eval(attrs.dragSourceTag), ratio);
          }
        });
        if (allowed) {
          e.preventDefault();
          e.stopPropagation();
          if (e.dataTransfer) {
            e.dataTransfer.dropEffect = 'move';
          }
        }
      });

      el.addEventListener('dragleave', function(e) {
        if (el.contains(e.relatedTarget)) {
          return;
        }
        scope.$applyAsync(function() {
          if (mode === 'root' && scope.dndState.overType === 'root') {
            scope.clearDndOver();
          } else if (mode === 'tag') {
            var t = scope.$eval(attrs.dragTag);
            if (t && scope.dndState.overType === 'tag' && scope.dndState.overId === t.id) {
              scope.clearDndOver();
            }
          } else if (mode === 'doc') {
            var d = scope.$eval(attrs.dragDoc);
            var st = scope.$eval(attrs.dragSourceTag);
            if (d && scope.dndState.overType === 'doc' && scope.dndState.overId === (st + ':' + d.id)) {
              scope.clearDndOver();
            }
          }
        });
      });

      el.addEventListener('drop', function(e) {
        e.preventDefault();
        e.stopPropagation();
        var pos = scope.dndState.overPosition || 'inside';
        scope.$apply(function() {
          if (mode === 'root') {
            scope.handleDropOnRoot();
          } else if (mode === 'tag') {
            scope.handleDropOnTag(scope.$eval(attrs.dragTag), pos);
          } else if (mode === 'doc') {
            scope.handleDropOnDoc(scope.$eval(attrs.dragDoc), scope.$eval(attrs.dragSourceTag), pos);
          }
        });
      });

      el.addEventListener('dragend', function() {
        scope.$applyAsync(function() {
          scope.clearDndState();
        });
      });
    }
  };
});
