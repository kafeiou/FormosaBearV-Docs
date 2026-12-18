<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import { listUsers, type UserListItem } from '@/api/user'
import { listGroups, type GroupItem } from '@/api/group'
import {
  buildOrgHierarchyIndex,
  getGroupOrgLevel,
  getUserOrgLabel,
  userMatchesOrgFilter,
} from '@/utils/orgTree'
import { useAuthStore } from '@/stores/auth'
import { useDirectoryStore } from '@/stores/directory'
import { onLocaleChange } from '@/i18n'

const PAGE_SIZE = 20

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const directory = useDirectoryStore()

const isGuest = computed(() => authStore.user?.username === 'guest')
const activeTab = ref<'tree' | 'users'>('tree')
const loading = ref(false)
const users = ref<UserListItem[]>([])
const allGroups = ref<GroupItem[]>([])
const treeSearch = ref('')
const userSearch = ref('')
const orgFilter = ref('ALL')
const currentPage = ref(1)
const expandedMap = reactive<Record<string, boolean>>({})
const localeTick = ref(0)

let unbindLocale: (() => void) | null = null

const activeUsername = computed(() =>
  route.name === 'user-profile' ? String(route.params.username || '') : '',
)
const activeGroupName = computed(() =>
  route.name === 'group-profile' ? String(route.params.name || '') : '',
)

const orgIndex = computed(() => {
  void localeTick.value
  return buildOrgHierarchyIndex(allGroups.value, (name, map) =>
    directory.formatGroupDisplay(name, map),
  )
})

const orgFilterSelectOptions = computed(() => [
  { value: 'ALL', label: t('settings.user.filter_org_all') },
  ...orgIndex.value.orgFilterOptions.map((o) => ({ value: o.id, label: o.label })),
  { value: '__UNASSIGNED__', label: t('settings.user.filter_org_unassigned') },
])

interface TreeRow {
  rowType: 'SECTION' | 'GROUP' | 'UNASSIGNED_GROUP' | 'USER'
  key: string
  label?: string
  labelKey?: string
  name?: string
  username?: string
  displayName?: string
  jobTitle?: string
  disabled?: boolean
  orgLevel?: number
  depth: number
  hasChildren?: boolean
  expanded?: boolean
  memberCount?: number
}

function userMatchesQuery(u: UserListItem, q: string): boolean {
  if (!q) return true
  const hay = [
    u.username || '',
    u.name || '',
    u.email || '',
    u.job_title || '',
  ]
    .join(' ')
    .toLowerCase()
  return hay.includes(q)
}

const treeRows = computed<TreeRow[]>(() => {
  void localeTick.value
  if (isGuest.value) return []
  const q = treeSearch.value.trim().toLowerCase()
  const groups = allGroups.value
  const userList = users.value

  const byId = new Map<string, GroupItem>()
  const byName = new Map<string, GroupItem>()
  const childrenByName = new Map<string, GroupItem[]>()
  for (const g of groups) {
    byId.set(g.id, g)
    byName.set(g.name, g)
    childrenByName.set(g.name, [])
  }

  const orgRoots: GroupItem[] = []
  const funcGroups: GroupItem[] = []
  for (const g of groups) {
    if (getGroupOrgLevel(g) > 0) {
      if (g.parent && byName.has(g.parent) && getGroupOrgLevel(byName.get(g.parent)) > 0) {
        childrenByName.get(g.parent)!.push(g)
      } else {
        orgRoots.push(g)
      }
    } else {
      funcGroups.push(g)
    }
  }

  const sortGroups = (arr: GroupItem[]) =>
    arr.slice().sort((a, b) => {
      const la = getGroupOrgLevel(a)
      const lb = getGroupOrgLevel(b)
      if (la !== lb) return lb - la
      return directory
        .formatGroupDisplay(a.name, a.display_names)
        .localeCompare(directory.formatGroupDisplay(b.name, b.display_names))
    })

  const sortedOrgRoots = sortGroups(orgRoots)
  const sortedFuncGroups = sortGroups(funcGroups)
  for (const [k, arr] of childrenByName.entries()) {
    childrenByName.set(k, sortGroups(arr))
  }

  // Group members map: group.name -> UserListItem[]
  const membersByGroupName = new Map<string, UserListItem[]>()
  const membersByGroupId = new Map<string, UserListItem[]>()
  const unassignedUsers: UserListItem[] = []

  for (const u of userList) {
    const gNames = u.groups || []
    for (const gn of gNames) {
      const arr = membersByGroupName.get(gn) || []
      arr.push(u)
      membersByGroupName.set(gn, arr)
    }
    const allGids = u.group_ids || u.org_group_ids || []
    for (const gid of allGids) {
      const arr = membersByGroupId.get(gid) || []
      arr.push(u)
      membersByGroupId.set(gid, arr)
    }
    const orgIds = u.org_group_ids || []
    if (orgIds.length === 0) {
      unassignedUsers.push(u)
    }
  }

  const getDirectMembers = (g: GroupItem): UserListItem[] => {
    const list = membersByGroupId.get(g.id) || membersByGroupName.get(g.name) || []
    return list
      .slice()
      .sort((a, b) => (a.username || '').localeCompare(b.username || ''))
  }

  const groupMatches = (g: GroupItem): boolean => {
    if (!q) return true
    const disp = directory.formatGroupDisplay(g.name, g.display_names).toLowerCase()
    return disp.includes(q) || (g.name || '').toLowerCase().includes(q)
  }

  const rows: TreeRow[] = []

  // Section 1: Org Hierarchy
  if (sortedOrgRoots.length > 0) {
    const orgSectionRows: TreeRow[] = []

    const subtreeHasMatch = (g: GroupItem, visited = new Set<string>()): boolean => {
      if (visited.has(g.name)) return false
      visited.add(g.name)
      if (groupMatches(g)) return true
      if (getDirectMembers(g).some((u) => userMatchesQuery(u, q))) return true
      return (childrenByName.get(g.name) || []).some((c) => subtreeHasMatch(c, visited))
    }

    const collectSubtreeMemberCount = (g: GroupItem, seenGroups = new Set<string>(), seenUsers = new Set<string>()): number => {
      if (seenGroups.has(g.name)) return seenUsers.size
      seenGroups.add(g.name)
      for (const u of getDirectMembers(g)) {
        seenUsers.add(u.username)
      }
      for (const c of childrenByName.get(g.name) || []) {
        collectSubtreeMemberCount(c, seenGroups, seenUsers)
      }
      return seenUsers.size
    }

    const walkOrg = (g: GroupItem, depth: number, visited = new Set<string>()) => {
      if (visited.has(g.name)) return
      visited.add(g.name)
      if (q && !subtreeHasMatch(g)) return

      const kids = childrenByName.get(g.name) || []
      const visibleKids = q ? kids.filter((c) => subtreeHasMatch(c)) : kids
      const members = getDirectMembers(g)
      const visibleMembers = q
        ? (groupMatches(g) ? members : members.filter((u) => userMatchesQuery(u, q)))
        : members
      const hasChildren = visibleKids.length > 0 || visibleMembers.length > 0
      const key = `org:${g.id}`
      const expanded = q ? true : Boolean(expandedMap[key])

      orgSectionRows.push({
        rowType: 'GROUP',
        key,
        name: g.name,
        label: directory.formatGroupDisplay(g.name, g.display_names),
        orgLevel: getGroupOrgLevel(g),
        depth,
        hasChildren,
        expanded,
        memberCount: collectSubtreeMemberCount(g),
      })

      if (hasChildren && expanded) {
        for (const c of visibleKids) {
          walkOrg(c, depth + 1, visited)
        }
        for (const u of visibleMembers) {
          orgSectionRows.push({
            rowType: 'USER',
            key: `${key}:u:${u.username}`,
            username: u.username,
            displayName: u.name,
            jobTitle: u.job_title,
            disabled: u.disabled,
            depth: depth + 1,
          })
        }
      }
    }

    for (const root of sortedOrgRoots) {
      walkOrg(root, 0)
    }

    if (orgSectionRows.length > 0) {
      rows.push({
        rowType: 'SECTION',
        key: 'sec:org',
        labelKey: 'usergroup.section_org_hierarchy',
        depth: 0,
      })
      rows.push(...orgSectionRows)
    }
  }

  // Section 2: Functional Groups
  if (sortedFuncGroups.length > 0) {
    const funcRows: TreeRow[] = []
    for (const g of sortedFuncGroups) {
      const members = getDirectMembers(g)
      const gMatch = groupMatches(g)
      const visibleMembers = q
        ? (gMatch ? members : members.filter((u) => userMatchesQuery(u, q)))
        : members
      if (q && !gMatch && visibleMembers.length === 0) continue

      const key = `func:${g.id}`
      const hasChildren = visibleMembers.length > 0
      const expanded = q ? true : Boolean(expandedMap[key])

      funcRows.push({
        rowType: 'GROUP',
        key,
        name: g.name,
        label: directory.formatGroupDisplay(g.name, g.display_names),
        orgLevel: 0,
        depth: 0,
        hasChildren,
        expanded,
        memberCount: members.length,
      })
      if (hasChildren && expanded) {
        for (const u of visibleMembers) {
          funcRows.push({
            rowType: 'USER',
            key: `${key}:u:${u.username}`,
            username: u.username,
            displayName: u.name,
            jobTitle: u.job_title,
            disabled: u.disabled,
            depth: 1,
          })
        }
      }
    }
    if (funcRows.length > 0) {
      rows.push({
        rowType: 'SECTION',
        key: 'sec:func',
        labelKey: 'usergroup.section_functional_groups',
        depth: 0,
      })
      rows.push(...funcRows)
    }
  }

  // Unassigned org users folder (when company groups exist)
  if (orgIndex.value.hasCompanyGroups && unassignedUsers.length > 0) {
    const matchedUnassigned = q
      ? unassignedUsers.filter((u) => userMatchesQuery(u, q))
      : unassignedUsers
    if (matchedUnassigned.length > 0) {
      const uKey = 'unassigned:root'
      const uExpanded = q ? true : Boolean(expandedMap[uKey])
      rows.push({
        rowType: 'UNASSIGNED_GROUP',
        key: uKey,
        labelKey: 'settings.user.filter_org_unassigned',
        depth: 0,
        hasChildren: true,
        expanded: uExpanded,
        memberCount: matchedUnassigned.length,
      })
      if (uExpanded) {
        for (const u of matchedUnassigned) {
          rows.push({
            rowType: 'USER',
            key: `${uKey}:u:${u.username}`,
            username: u.username,
            displayName: u.name,
            jobTitle: u.job_title,
            disabled: u.disabled,
            depth: 1,
          })
        }
      }
    }
  }

  return rows
})

// Tab 2: People List
const filteredUsers = computed(() => {
  const q = userSearch.value.trim().toLowerCase()
  return users.value.filter((u) => {
    if (!userMatchesOrgFilter(u, orgFilter.value, orgIndex.value)) return false
    if (q) {
      const orgLbl = getUserOrgLabel(u, orgIndex.value).toLowerCase()
      if (!userMatchesQuery(u, q) && !orgLbl.includes(q)) return false
    }
    return true
  })
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredUsers.value.length / PAGE_SIZE)))

const safePage = computed(() => Math.min(currentPage.value, totalPages.value))

const pagedUsers = computed(() => {
  const start = (safePage.value - 1) * PAGE_SIZE
  return filteredUsers.value.slice(start, start + PAGE_SIZE)
})

const pageStart = computed(() =>
  filteredUsers.value.length > 0 ? (safePage.value - 1) * PAGE_SIZE + 1 : 0,
)
const pageEnd = computed(() =>
  Math.min(safePage.value * PAGE_SIZE, filteredUsers.value.length),
)

function toggleTreeRow(row: TreeRow) {
  if (!row.hasChildren) return
  expandedMap[row.key] = !expandedMap[row.key]
}

function expandAllTree() {
  for (const g of allGroups.value) {
    const prefix = getGroupOrgLevel(g) > 0 ? 'org:' : 'func:'
    expandedMap[`${prefix}${g.id}`] = true
  }
  expandedMap['unassigned:root'] = true
}

function collapseAllTree() {
  for (const k of Object.keys(expandedMap)) {
    delete expandedMap[k]
  }
}

function onTreeRowClick(row: TreeRow) {
  if (row.rowType === 'GROUP' && row.name) {
    router.push({ name: 'group-profile', params: { name: row.name } })
  } else if (row.rowType === 'USER' && row.username) {
    router.push({ name: 'user-profile', params: { username: row.username } })
  } else if (row.rowType === 'UNASSIGNED_GROUP') {
    toggleTreeRow(row)
  }
}

function openUser(u: UserListItem) {
  router.push({ name: 'user-profile', params: { username: u.username } })
}

async function loadData() {
  loading.value = true
  try {
    const [uList, gList] = await Promise.all([
      listUsers(1, true).catch(() => [] as UserListItem[]),
      isGuest.value ? Promise.resolve([] as GroupItem[]) : listGroups(1, true).catch(() => [] as GroupItem[]),
    ])
    users.value = uList
    allGroups.value = gList
    if (isGuest.value) {
      activeTab.value = 'users'
    }
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  unbindLocale = onLocaleChange(() => {
    localeTick.value++
  })
  await directory.ensureLoaded()
  await loadData()
})

onUnmounted(() => {
  if (unbindLocale) unbindLocale()
})
</script>

<template>
  <div class="usergroup-layout" data-testid="usergroup-layout">
    <aside class="usergroup-sidebar">
      <div class="sidebar-card">
        <!-- Dual view switcher -->
        <div v-if="!isGuest" class="tab-switcher">
          <Button
            type="button"
            size="small"
            class="tab-btn"
            :severity="activeTab === 'tree' ? undefined : 'secondary'"
            :outlined="activeTab !== 'tree'"
            icon="pi pi-sitemap"
            :label="t('usergroup.tab_org_tree')"
            data-testid="ug-tab-tree"
            @click="activeTab = 'tree'"
          />
          <Button
            type="button"
            size="small"
            class="tab-btn"
            :severity="activeTab === 'users' ? undefined : 'secondary'"
            :outlined="activeTab !== 'users'"
            icon="pi pi-user"
            :label="`${t('usergroup.tab_people_list')} (${users.length})`"
            data-testid="ug-tab-users"
            @click="activeTab = 'users'"
          />
        </div>

        <!-- TAB 1: Collapsible Org Directory Tree -->
        <div v-show="activeTab === 'tree' && !isGuest" class="tab-pane">
          <div class="search-wrap">
            <InputText
              v-model="treeSearch"
              size="small"
              fluid
              :placeholder="t('usergroup.search_tree_placeholder')"
              data-testid="ug-tree-search"
            />
            <Button
              v-if="treeSearch"
              type="button"
              icon="pi pi-times"
              size="small"
              text
              severity="secondary"
              class="clear-btn"
              :title="t('document.search_clear')"
              @click="treeSearch = ''"
            />
          </div>

          <div class="tree-actions">
            <Button
              type="button"
              size="small"
              severity="secondary"
              outlined
              icon="pi pi-plus-circle"
              :label="t('usergroup.expand_all')"
              @click="expandAllTree"
            />
            <Button
              type="button"
              size="small"
              severity="secondary"
              outlined
              icon="pi pi-minus-circle"
              :label="t('usergroup.collapse_all')"
              @click="collapseAllTree"
            />
          </div>

          <div class="scroll-box">
            <div v-if="loading && treeRows.length === 0" class="empty-box">
              <i class="pi pi-spin pi-spinner" />
            </div>
            <div
              v-for="row in treeRows"
              :key="row.key"
              class="tree-row"
              :class="{
                'is-section': row.rowType === 'SECTION',
                'is-clickable': row.rowType !== 'SECTION',
                'is-active':
                  (row.rowType === 'GROUP' && activeGroupName === row.name)
                  || (row.rowType === 'USER' && activeUsername === row.username),
              }"
              @click="onTreeRowClick(row)"
            >
              <template v-if="row.rowType === 'SECTION'">
                <span class="section-title">{{ t(row.labelKey || '') }}</span>
              </template>

              <template v-else-if="row.rowType === 'GROUP' || row.rowType === 'UNASSIGNED_GROUP'">
                <div class="row-inner" :style="{ paddingLeft: `${row.depth * 16 + 4}px` }">
                  <span
                    v-if="row.hasChildren"
                    class="toggle-caret"
                    @click.stop="toggleTreeRow(row)"
                  >
                    <i :class="row.expanded ? 'pi pi-chevron-down' : 'pi pi-chevron-right'" />
                  </span>
                  <span v-else class="toggle-spacer" />

                  <i
                    v-if="row.rowType === 'GROUP' && row.orgLevel === 4"
                    class="pi pi-building row-icon text-primary"
                  />
                  <i
                    v-else-if="row.rowType === 'GROUP' && (row.orgLevel ?? 0) > 0"
                    class="pi pi-sitemap row-icon text-muted"
                  />
                  <i
                    v-else-if="row.rowType === 'GROUP'"
                    class="pi pi-users row-icon text-muted"
                  />
                  <i v-else class="pi pi-user-minus row-icon text-muted" />

                  <strong v-if="row.orgLevel === 4" class="row-label">{{ row.label }}</strong>
                  <span v-else-if="row.rowType === 'GROUP'" class="row-label">{{ row.label }}</span>
                  <span v-else class="row-label text-muted">{{ t(row.labelKey || '') }}</span>

                  <span class="count-pill">{{ row.memberCount }}</span>
                </div>
              </template>

              <template v-else-if="row.rowType === 'USER'">
                <div
                  class="row-inner"
                  :style="{ paddingLeft: `${row.depth * 16 + 20}px` }"
                  :title="directory.getUserTooltip(row.username, row.displayName)"
                >
                  <i class="pi pi-user row-icon text-muted" />
                  <span class="row-label" :class="{ 'is-disabled': row.disabled }">
                    {{ directory.formatUserDisplay(row.username, row.displayName) }}
                    <small v-if="row.jobTitle" class="job-subtitle">· {{ row.jobTitle }}</small>
                  </span>
                  <span v-if="row.username === authStore.user?.username" class="you-pill">
                    {{ t('usergroup.you') }}
                  </span>
                </div>
              </template>
            </div>
          </div>
        </div>

        <!-- TAB 2: Paginated People List -->
        <div v-show="activeTab === 'users' || isGuest" class="tab-pane">
          <div class="search-wrap">
            <InputText
              v-model="userSearch"
              size="small"
              fluid
              :placeholder="t('usergroup.search_users')"
              data-testid="ug-user-search"
              @update:model-value="currentPage = 1"
            />
            <Button
              v-if="userSearch"
              type="button"
              icon="pi pi-times"
              size="small"
              text
              severity="secondary"
              class="clear-btn"
              :title="t('document.search_clear')"
              @click="userSearch = ''; currentPage = 1"
            />
          </div>

          <Select
            v-if="orgIndex.hasCompanyGroups"
            v-model="orgFilter"
            :options="orgFilterSelectOptions"
            option-label="label"
            option-value="value"
            size="small"
            fluid
            @change="currentPage = 1"
          />

          <div class="people-list">
            <div
              v-for="u in pagedUsers"
              :key="u.username"
              class="person-row"
              :class="{ 'is-active': activeUsername === u.username }"
              :title="directory.getUserTooltip(u.username, u.name)"
              @click="openUser(u)"
            >
              <div class="person-main">
                <i class="pi pi-user text-muted" />
                <div class="person-info">
                  <div class="person-name">
                    <strong>{{ directory.formatUserDisplay(u.username, u.name) }}</strong>
                    <span v-if="u.job_title" class="job-subtitle">· {{ u.job_title }}</span>
                    <span v-if="u.username === authStore.user?.username" class="you-pill">
                      {{ t('usergroup.you') }}
                    </span>
                  </div>
                  <div v-if="orgIndex.hasCompanyGroups && getUserOrgLabel(u, orgIndex)" class="person-org">
                    <i class="pi pi-sitemap" /> {{ getUserOrgLabel(u, orgIndex) }}
                  </div>
                </div>
              </div>
            </div>

            <div v-if="!loading && pagedUsers.length === 0" class="empty-box">
              {{ t('settings.user.no_matching_users') }}
            </div>
          </div>

          <div v-if="filteredUsers.length > 0" class="pager-bar">
            <span>{{ pageStart }}–{{ pageEnd }} / {{ filteredUsers.length }}</span>
            <div v-if="totalPages > 1" class="pager-btns">
              <Button
                type="button"
                size="small"
                severity="secondary"
                outlined
                icon="pi pi-chevron-left"
                :disabled="safePage <= 1"
                @click="currentPage = Math.max(1, safePage - 1)"
              />
              <span class="page-indicator">{{ safePage }} / {{ totalPages }}</span>
              <Button
                type="button"
                size="small"
                severity="secondary"
                outlined
                icon="pi pi-chevron-right"
                :disabled="safePage >= totalPages"
                @click="currentPage = Math.min(totalPages, safePage + 1)"
              />
            </div>
          </div>
        </div>
      </div>
    </aside>

    <section class="usergroup-main">
      <RouterView />
    </section>
  </div>
</template>

<style scoped>
.usergroup-layout {
  display: grid;
  grid-template-columns: minmax(320px, 370px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.sidebar-card {
  background: var(--fbv-surface);
  border: 1px solid var(--fbv-border);
  border-radius: 8px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tab-switcher {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.tab-pane {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.clear-btn {
  position: absolute;
  right: 2px;
  width: 26px;
  height: 26px;
  padding: 0;
}

.tree-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.tree-actions :deep(.p-button) {
  padding: 4px 8px;
  font-size: 0.78rem;
}

.scroll-box {
  max-height: 68vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.tree-row {
  border-radius: 5px;
  font-size: 0.9rem;
}

.tree-row.is-section {
  padding: 8px 6px 4px;
  margin-top: 4px;
  border-top: 1px solid var(--fbv-border);
}

.tree-row.is-section:first-child {
  border-top: 0;
  margin-top: 0;
}

.section-title {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--fbv-text-muted);
  text-transform: uppercase;
}

.tree-row.is-clickable {
  cursor: pointer;
}

.tree-row.is-clickable:hover {
  background: var(--fbv-surface-alt);
}

.tree-row.is-active {
  background: rgba(14, 165, 233, 0.14);
  font-weight: 600;
}

.row-inner {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 6px;
  min-width: 0;
}

.toggle-caret {
  width: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.72rem;
  color: var(--fbv-text-muted);
  flex-shrink: 0;
}

.toggle-spacer {
  width: 16px;
  flex-shrink: 0;
}

.row-icon {
  font-size: 0.85rem;
  flex-shrink: 0;
}

.row-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-label.is-disabled {
  text-decoration: line-through;
  opacity: 0.65;
}

.job-subtitle {
  color: var(--fbv-text-muted);
  font-weight: 400;
  font-size: 0.8rem;
}

.count-pill {
  font-size: 0.72rem;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--fbv-surface-alt);
  border: 1px solid var(--fbv-border);
  color: var(--fbv-text-muted);
  flex-shrink: 0;
}

.you-pill {
  font-size: 0.7rem;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(37, 99, 235, 0.14);
  color: #2563eb;
  font-weight: 600;
  flex-shrink: 0;
}

.text-primary {
  color: #2563eb;
}

.text-muted {
  color: var(--fbv-text-muted);
}

.people-list {
  max-height: 62vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.person-row {
  padding: 7px 8px;
  border-radius: 6px;
  cursor: pointer;
}

.person-row:hover {
  background: var(--fbv-surface-alt);
}

.person-row.is-active {
  background: rgba(14, 165, 233, 0.14);
}

.person-main {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.person-info {
  min-width: 0;
  flex: 1;
}

.person-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 0.9rem;
}

.person-org {
  font-size: 0.78rem;
  color: var(--fbv-text-muted);
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 4px;
}

.pager-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.82rem;
  color: var(--fbv-text-muted);
  padding-top: 6px;
  border-top: 1px solid var(--fbv-border);
}

.pager-btns {
  display: flex;
  align-items: center;
  gap: 6px;
}

.page-indicator {
  font-weight: 600;
}

.empty-box {
  text-align: center;
  padding: 20px 10px;
  color: var(--fbv-text-muted);
  font-size: 0.88rem;
}

.usergroup-main {
  min-width: 0;
}

@media (max-width: 960px) {
  .usergroup-layout {
    grid-template-columns: 1fr;
  }
}
</style>
