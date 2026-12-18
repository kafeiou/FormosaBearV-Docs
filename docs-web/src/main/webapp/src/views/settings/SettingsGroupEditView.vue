<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import DOMPurify from 'dompurify'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import AutoComplete from 'primevue/autocomplete'
import Divider from 'primevue/divider'
import {
  addGroupMember,
  createGroup,
  deleteGroup,
  getGroup,
  listGroups,
  removeGroupMember,
  updateGroup,
  type GroupDetail,
  type GroupItem,
} from '@/api/group'
import { listUsers, type UserListItem } from '@/api/user'
import { SUPPORTED_LOCALES } from '@/constants/locales'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useDirectoryStore } from '@/stores/directory'
import { getGroupOrgLevel, getOrgLevelLabel } from '@/utils/orgTree'
import UserTargetPicker, { type SelectedTarget } from '@/components/UserTargetPicker.vue'

interface DisplayNameRow {
  lang: string
  value: string
}

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const appStore = useAppStore()
const authStore = useAuthStore()
const directory = useDirectoryStore()

const refreshParentGroups = inject<() => Promise<void> | void>('settingsGroupsRefresh', () => {})
const injectedGroups = inject<Ref<GroupItem[]> | null>('settingsGroupsList', null)

const isEdit = computed(() => typeof route.params.name === 'string' && route.params.name.length > 0)
const editTargetName = computed(() => (typeof route.params.name === 'string' ? route.params.name : ''))

const loading = ref(false)
const saving = ref(false)
const localGroups = ref<GroupItem[]>([])
const allUsers = ref<UserListItem[]>([])
const members = ref<string[]>([])

const form = reactive({
  name: '',
  description: '',
  parent: '',
  org_level: 0,
  manager_username: '',
})

const managerTarget = computed<SelectedTarget | null>({
  get: () =>
    form.manager_username
      ? {
          type: 'USER' as const,
          name: form.manager_username,
          label: directory.formatUserDisplay(form.manager_username),
        }
      : null,
  set: (val: SelectedTarget | null) => {
    form.manager_username = val?.name || ''
  },
})

const showDisplayNames = ref(false)
const displayNameRows = ref<DisplayNameRow[]>([])
const newDisplayName = reactive({
  lang: '',
  value: '',
})

// Member controls
const memberSearch = ref<UserListItem | string>('')
const memberSuggestions = ref<UserListItem[]>([])
const selectedUserToAdd = ref('')

const groupsSource = computed(() =>
  injectedGroups?.value?.length ? injectedGroups.value : localGroups.value,
)

const isProtectedGroup = computed(
  () => isEdit.value && (form.name === 'administrators' || form.name === 'tag_editor'),
)

const nameValid = computed(() => {
  const n = form.name.trim()
  if (!n || n.length > 50) return false
  return /^[a-zA-Z0-9_]+$/.test(n)
})

const descriptionValid = computed(() => form.description.length <= 200)

const formValid = computed(() => nameValid.value && descriptionValid.value)

const parentOptions = computed(() => {
  const opts = groupsSource.value
    .filter((g) => !isEdit.value || g.name !== editTargetName.value)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((g) => ({
      label: g.description ? `${g.name} (${g.description})` : g.name,
      value: g.name,
    }))
  return [{ label: t('settings.group.edit.no_parent_group'), value: '' }, ...opts]
})

const orgLevelOptions = computed(() =>
  [0, 1, 2, 3, 4].map((lvl) => ({
    label: getOrgLevelLabel(lvl, appStore.info, t),
    value: lvl,
  })),
)

const availableLangs = computed(() => {
  const used = new Set(displayNameRows.value.map((r) => r.lang))
  return SUPPORTED_LOCALES.filter((l) => !used.has(l.code))
})

const addableUsers = computed(() => {
  const memberSet = new Set(members.value)
  return allUsers.value
    .filter((u) => !memberSet.has(u.username))
    .slice()
    .sort((a, b) => a.username.localeCompare(b.username))
    .map((u) => ({
      label: formatUserFull(u),
      value: u.username,
      disabledUser: Boolean(u.disabled),
    }))
})

const sortedMembers = computed(() =>
  members.value.slice().sort((a, b) => a.localeCompare(b)),
)

function getLangLabel(code: string): string {
  return SUPPORTED_LOCALES.find((l) => l.code === code)?.label || code
}

function formatUserFull(u: UserListItem): string {
  const disp = u.name?.trim()
  return disp && disp !== u.username ? `${disp} (${u.username})` : u.username
}

function syncDisplayNameRows(data?: GroupDetail | null) {
  const rows: DisplayNameRow[] = []
  if (data?.display_names && typeof data.display_names === 'object') {
    for (const [lang, val] of Object.entries(data.display_names)) {
      if (val && String(val).trim()) {
        rows.push({ lang, value: String(val) })
      }
    }
  }
  displayNameRows.value = rows
}

function addDisplayNameRow() {
  if (!newDisplayName.lang || !newDisplayName.value.trim()) return
  displayNameRows.value.push({
    lang: newDisplayName.lang,
    value: newDisplayName.value.trim(),
  })
  newDisplayName.lang = ''
  newDisplayName.value = ''
}

function removeDisplayNameRow(index: number) {
  displayNameRows.value.splice(index, 1)
}

function onOrgLevelChange() {
  if (form.org_level <= 0) {
    form.manager_username = ''
  }
}

async function loadFormState() {
  if (isEdit.value) {
    loading.value = true
    try {
      const data = await getGroup(editTargetName.value)
      form.name = data.name || ''
      form.description = data.description || ''
      form.parent = data.parent || ''
      form.org_level = getGroupOrgLevel(data)
      form.manager_username = data.manager_username || ''
      members.value = Array.isArray(data.members) ? [...data.members] : []
      syncDisplayNameRows(data)
      showDisplayNames.value = displayNameRows.value.length > 0
    } catch {
      toast.add({
        severity: 'error',
        summary: t('settings.group.edit.edit_group_failed_title'),
        detail: t('settings.group.edit.edit_group_failed_message'),
        life: 4000,
      })
    } finally {
      loading.value = false
    }
  } else {
    const rawLevel = Number.parseInt(String(route.query.org_level ?? '0'), 10)
    const initLevel = Number.isNaN(rawLevel) || rawLevel < 0 || rawLevel > 4 ? 0 : rawLevel
    form.name = ''
    form.description = ''
    form.parent = typeof route.query.parent === 'string' ? route.query.parent : ''
    form.org_level = initLevel
    form.manager_username = ''
    members.value = []
    displayNameRows.value = []
    newDisplayName.lang = ''
    newDisplayName.value = ''
    showDisplayNames.value = false
  }
}

function resolveGroupError(err: unknown): { title: string; detail: string } {
  const data = (err as { response?: { data?: { type?: string; message?: string } } })?.response?.data
  const type = data?.type || ''
  if (type === 'GroupAlreadyExists') {
    return {
      title: t('settings.group.edit.edit_group_failed_title'),
      detail: t('settings.group.edit.edit_group_failed_message'),
    }
  }
  if (type === 'GroupUsedInRouteModel') {
    return {
      title: t('settings.group.edit.group_used_title'),
      detail: t('settings.group.edit.group_used_message', { name: data?.message || '' }),
    }
  }
  if (type === 'GroupCycleNotAllowed') {
    return {
      title: t('settings.monitoring.reindex_phase_ERROR'),
      detail: t('settings.group.edit.group_cycle_error'),
    }
  }
  if (type === 'ManagerNotFound') {
    return {
      title: t('settings.monitoring.reindex_phase_ERROR'),
      detail: t('settings.group.edit.manager_not_found_error'),
    }
  }
  if (type === 'InvalidOrgHierarchy') {
    return {
      title: t('settings.monitoring.reindex_phase_ERROR'),
      detail: t('settings.group.edit.invalid_org_hierarchy_error'),
    }
  }
  return {
    title: t('settings.monitoring.reindex_phase_ERROR'),
    detail: data?.message || t('settings.group.edit.edit_group_failed_message'),
  }
}

async function handleSave() {
  if (!formValid.value || saving.value) return
  saving.value = true
  try {
    const orgLevel = Math.max(0, Math.min(4, Math.trunc(Number(form.org_level) || 0)))
    const dnMap: Record<string, string> = {}
    for (const row of displayNameRows.value) {
      if (row.lang && row.value.trim()) {
        dnMap[row.lang] = row.value.trim()
      }
    }
    if (newDisplayName.lang && newDisplayName.value.trim()) {
      dnMap[newDisplayName.lang] = newDisplayName.value.trim()
      newDisplayName.lang = ''
      newDisplayName.value = ''
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      parent: form.parent || '',
      org_level: orgLevel,
      is_department: orgLevel > 0,
      manager_username: orgLevel > 0 ? (form.manager_username || '') : '',
      display_names: dnMap,
    }

    if (isEdit.value) {
      await updateGroup(editTargetName.value, payload)
    } else {
      await createGroup(payload)
    }

    directory.invalidate()
    await directory.ensureLoaded(true)
    await refreshParentGroups()

    toast.add({
      severity: 'success',
      summary: t('ok'),
      detail: isEdit.value
        ? t('settings.group.edit.edit_group_title', { name: payload.name })
        : t('settings.group.edit.add_group_title'),
      life: 2500,
    })

    if (isEdit.value) {
      if (editTargetName.value !== payload.name) {
        await router.replace({ name: 'settings-group-edit', params: { name: payload.name } })
      } else {
        await loadFormState()
      }
    } else {
      await router.replace({ name: 'settings-group-edit', params: { name: payload.name } })
    }
  } catch (err) {
    const { title, detail } = resolveGroupError(err)
    toast.add({
      severity: 'error',
      summary: title,
      detail,
      life: 5000,
    })
  } finally {
    saving.value = false
  }
}

function handleRemove() {
  if (!isEdit.value || isProtectedGroup.value) return
  confirm.require({
    header: t('settings.group.edit.delete_group_title'),
    message: t('settings.group.edit.delete_group_message'),
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: t('ok'),
    rejectLabel: t('cancel'),
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await deleteGroup(editTargetName.value)
        directory.invalidate()
        await directory.ensureLoaded(true)
        await refreshParentGroups()
        await router.replace({ name: 'settings-group' })
      } catch (err) {
        const { title, detail } = resolveGroupError(err)
        toast.add({
          severity: 'error',
          summary: title,
          detail,
          life: 5000,
        })
      }
    },
  })
}

function searchMembers(ev: { query: string }) {
  const q = (ev.query || '').trim().toLowerCase()
  const memberSet = new Set(members.value)
  memberSuggestions.value = allUsers.value.filter((u) => {
    if (memberSet.has(u.username)) return false
    if (!q) return true
    return (
      u.username.toLowerCase().includes(q)
      || (u.name && u.name.toLowerCase().includes(q))
    )
  }).slice(0, 30)
}

async function handleAddMember(username: string) {
  if (!username || !isEdit.value) return
  if (members.value.includes(username)) return
  try {
    await addGroupMember(editTargetName.value, username)
    if (!members.value.includes(username)) {
      members.value.push(username)
    }
    memberSearch.value = ''
    selectedUserToAdd.value = ''
  } catch {
    toast.add({
      severity: 'error',
      summary: t('settings.group.edit.edit_group_failed_title'),
      detail: t('settings.group.edit.edit_group_failed_message'),
      life: 3500,
    })
  }
}

function onAutocompleteSelect(ev: { value: UserListItem }) {
  if (ev.value?.username) {
    handleAddMember(ev.value.username)
  }
}

function onDropdownSelect(username: string) {
  if (username) {
    handleAddMember(username)
  }
}

async function handleRemoveMember(username: string) {
  if (!isEdit.value || username === authStore.user.username) return
  try {
    await removeGroupMember(editTargetName.value, username)
    members.value = members.value.filter((m) => m !== username)
  } catch {
    toast.add({
      severity: 'error',
      summary: t('settings.group.edit.edit_group_failed_title'),
      detail: t('settings.group.edit.edit_group_failed_message'),
      life: 3500,
    })
  }
}

watch(
  () => [route.params.name, route.query.parent, route.query.org_level],
  () => {
    loadFormState()
  },
)

onMounted(async () => {
  const jobs: Promise<unknown>[] = [
    directory.ensureLoaded(),
    listUsers(1, true)
      .then((res) => {
        allUsers.value = res
      })
      .catch(() => {
        allUsers.value = []
      }),
  ]
  if (!injectedGroups?.value?.length) {
    jobs.push(
      listGroups()
        .then((res) => {
          localGroups.value = res
        })
        .catch(() => {
          localGroups.value = []
        }),
    )
  }
  await Promise.all(jobs)
  await loadFormState()
})
</script>

<template>
  <div class="group-edit-card" data-testid="settings-group-edit">
    <div v-if="loading" class="loading-box">
      <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
    </div>

    <template v-else>
      <h2
        class="edit-title"
        v-html="DOMPurify.sanitize(
          isEdit
            ? t('settings.group.edit.edit_group_title', { name: form.name || editTargetName })
            : t('settings.group.edit.add_group_title'),
        )"
      />

      <form class="group-form" @submit.prevent="handleSave">
        <!-- Group Code / Name -->
        <div class="field-row">
          <label for="groupNameInput" class="field-label">
            {{ t('settings.group.edit.name') }} <span class="req">*</span>
          </label>
          <div class="field-control">
            <InputText
              id="groupNameInput"
              v-model="form.name"
              :readonly="isProtectedGroup"
              maxlength="50"
              :placeholder="t('settings.group.edit.name')"
              data-testid="group-name-input"
              class="w-full"
            />
            <small v-if="form.name && !nameValid" class="field-error">
              {{ t('validation.alphanumeric') }}
            </small>
          </div>
        </div>

        <!-- Description -->
        <div class="field-row">
          <label for="groupDescInput" class="field-label">
            {{ t('settings.group.edit.description') }}
          </label>
          <div class="field-control">
            <InputText
              id="groupDescInput"
              v-model="form.description"
              maxlength="200"
              :placeholder="t('settings.group.edit.description_placeholder')"
              data-testid="group-desc-input"
              class="w-full"
            />
          </div>
        </div>

        <!-- Parent Group -->
        <div class="field-row">
          <label for="groupParentSelect" class="field-label">
            {{ t('settings.group.edit.parent_group') }}
          </label>
          <div class="field-control">
            <Select
              input-id="groupParentSelect"
              v-model="form.parent"
              :options="parentOptions"
              option-label="label"
              option-value="value"
              filter
              class="w-full"
              data-testid="group-parent-select"
            />
            <small class="field-help">{{ t('settings.group.edit.parent_group_help') }}</small>
          </div>
        </div>

        <!-- Org Level -->
        <div class="field-row">
          <label for="groupOrgLevelSelect" class="field-label">
            {{ t('settings.group.edit.org_level_label') }}
          </label>
          <div class="field-control">
            <Select
              input-id="groupOrgLevelSelect"
              v-model="form.org_level"
              :options="orgLevelOptions"
              option-label="label"
              option-value="value"
              class="w-full"
              data-testid="group-org-level-select"
              @change="onOrgLevelChange"
            />
            <small class="field-help">{{ t('settings.group.edit.org_level_help') }}</small>
          </div>
        </div>

        <!-- Department Manager (only when org_level > 0) -->
        <div v-if="form.org_level > 0" class="field-row">
          <label class="field-label">
            {{ t('settings.group.edit.department_manager') }}
          </label>
          <div class="field-control">
            <UserTargetPicker
              v-model="managerTarget"
              mode="user"
              :placeholder="t('settings.group.edit.department_manager_placeholder')"
            />
            <small class="field-help">{{ t('settings.group.edit.department_manager_help') }}</small>
          </div>
        </div>

        <!-- Multi-language Display Names -->
        <div class="field-row">
          <label class="field-label">
            {{ t('settings.group.edit.display_names_label') }}
          </label>
          <div class="field-control">
            <Button
              type="button"
              :icon="showDisplayNames ? 'pi pi-chevron-up' : 'pi pi-globe'"
              :label="`${t('settings.group.edit.display_names_toggle')}${displayNameRows.length ? ` (${displayNameRows.length})` : ''}`"
              severity="secondary"
              outlined
              size="small"
              data-testid="group-display-names-toggle"
              @click="showDisplayNames = !showDisplayNames"
            />

            <div v-if="showDisplayNames" class="i18n-box">
              <p class="field-help">{{ t('settings.group.edit.display_names_help') }}</p>

              <div
                v-for="(row, idx) in displayNameRows"
                :key="row.lang"
                class="i18n-row"
              >
                <span class="i18n-lang">{{ getLangLabel(row.lang) }}</span>
                <InputText
                  v-model="row.value"
                  size="small"
                  maxlength="100"
                  :placeholder="t('settings.group.edit.display_name_placeholder')"
                  class="i18n-input"
                />
                <Button
                  type="button"
                  icon="pi pi-times"
                  severity="danger"
                  text
                  size="small"
                  @click="removeDisplayNameRow(idx)"
                />
              </div>

              <div v-if="availableLangs.length > 0" class="i18n-add-row">
                <Select
                  v-model="newDisplayName.lang"
                  :options="availableLangs"
                  option-label="label"
                  option-value="code"
                  size="small"
                  :placeholder="t('settings.group.edit.select_language')"
                  class="i18n-lang-select"
                />
                <InputText
                  v-model="newDisplayName.value"
                  size="small"
                  maxlength="100"
                  :placeholder="t('settings.group.edit.display_name_placeholder')"
                  class="i18n-input"
                />
                <Button
                  type="button"
                  icon="pi pi-plus"
                  severity="secondary"
                  outlined
                  size="small"
                  :disabled="!newDisplayName.lang || !newDisplayName.value.trim()"
                  @click="addDisplayNameRow"
                />
              </div>
            </div>
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="form-actions">
          <Button
            type="submit"
            :label="isEdit ? t('save') : t('add')"
            icon="pi pi-check"
            :loading="saving"
            :disabled="!formValid"
            data-testid="group-save-btn"
          />
          <Button
            v-if="isEdit && !isProtectedGroup"
            type="button"
            :label="t('delete')"
            icon="pi pi-trash"
            severity="danger"
            outlined
            data-testid="group-delete-btn"
            @click="handleRemove"
          />
        </div>
      </form>

      <!-- Members Section (Edit mode only) -->
      <template v-if="isEdit">
        <Divider />
        <div class="members-section" data-testid="group-members-section">
          <h3>{{ t('settings.group.edit.members') }}</h3>

          <div class="field-row">
            <label class="field-label">{{ t('settings.group.edit.new_member') }}</label>
            <div class="field-control">
              <div class="member-add-grid">
                <AutoComplete
                  v-model="memberSearch"
                  :suggestions="memberSuggestions"
                  :option-label="(u: UserListItem) => formatUserFull(u)"
                  :placeholder="t('settings.group.edit.search_user')"
                  class="w-full"
                  input-class="w-full"
                  data-testid="group-member-search"
                  @complete="searchMembers"
                  @item-select="onAutocompleteSelect"
                />
                <Select
                  v-model="selectedUserToAdd"
                  :options="addableUsers"
                  option-label="label"
                  option-value="value"
                  filter
                  :placeholder="t('settings.group.edit.select_user_dropdown')"
                  class="w-full"
                  data-testid="group-member-dropdown"
                  @change="onDropdownSelect(selectedUserToAdd)"
                />
              </div>
              <small class="field-help">{{ t('settings.group.edit.add_member_hint') }}</small>
            </div>
          </div>

          <div class="field-row">
            <label class="field-label">{{ t('settings.group.edit.members') }}</label>
            <div class="field-control">
              <div v-if="sortedMembers.length > 0" class="member-chips">
                <button
                  v-for="m in sortedMembers"
                  :key="m"
                  type="button"
                  class="member-chip"
                  :class="{ self: m === authStore.user.username }"
                  v-tooltip.top="directory.getUserTooltip(m)"
                  :data-testid="`group-member-${m}`"
                  @click="m !== authStore.user.username && handleRemoveMember(m)"
                >
                  <span>{{ directory.formatUserDisplay(m) }}</span>
                  <i v-if="m !== authStore.user.username" class="pi pi-times chip-remove" />
                </button>
              </div>
              <p v-else class="empty-members">{{ t('settings.group.edit.no_members') }}</p>
            </div>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped>
.group-edit-card {
  background: var(--fbv-surface-card);
  border: 1px solid var(--fbv-border-color);
  border-radius: 10px;
  padding: 18px 20px;
}

.loading-box {
  padding: 28px;
  text-align: center;
  color: var(--fbv-text-muted);
}

.edit-title {
  margin: 0 0 16px;
  font-size: 1.2rem;
}

.group-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field-row {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}

.field-label {
  font-weight: 600;
  font-size: 0.9rem;
  padding-top: 6px;
  text-align: right;
}

.req {
  color: var(--p-red-500, #ef4444);
}

.field-control {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.w-full {
  width: 100%;
}

.group-form :deep(input[readonly]) {
  background: var(--fbv-surface-subtle);
  color: var(--fbv-text-muted);
  cursor: not-allowed;
}

.field-help {
  color: var(--fbv-text-muted);
  font-size: 0.8rem;
}

.field-error {
  color: var(--p-red-500, #ef4444);
  font-size: 0.8rem;
}

.i18n-box {
  margin-top: 6px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--fbv-border-color);
  background: var(--fbv-surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.i18n-row,
.i18n-add-row {
  display: grid;
  grid-template-columns: 170px minmax(0, 1fr) auto;
  gap: 6px;
  align-items: center;
}

.i18n-lang {
  font-size: 0.85rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.i18n-lang-select,
.i18n-input {
  width: 100%;
}

.form-actions {
  display: flex;
  gap: 8px;
  padding-left: 162px;
  margin-top: 4px;
}

.members-section h3 {
  margin: 0 0 12px;
  font-size: 1.05rem;
}

.member-add-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.member-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.member-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--fbv-border-color);
  background: var(--fbv-surface-subtle);
  color: var(--fbv-text);
  font-size: 0.86rem;
  cursor: pointer;
  font-family: inherit;
}

.member-chip.self {
  cursor: default;
  opacity: 0.85;
}

.member-chip:not(.self):hover {
  border-color: var(--p-red-400, #f87171);
}

.chip-remove {
  color: var(--p-red-500, #ef4444);
  font-size: 0.78rem;
}

.empty-members {
  margin: 6px 0 0;
  color: var(--fbv-text-muted);
  font-style: italic;
  font-size: 0.88rem;
}

@media (max-width: 768px) {
  .field-row {
    grid-template-columns: 1fr;
    gap: 4px;
  }

  .field-label {
    text-align: left;
    padding-top: 0;
  }

  .form-actions {
    padding-left: 0;
  }

  .member-add-grid,
  .i18n-row,
  .i18n-add-row {
    grid-template-columns: 1fr;
  }
}
</style>
