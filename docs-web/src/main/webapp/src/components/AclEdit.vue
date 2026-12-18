<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import Select from 'primevue/select'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { addAcl, deleteAcl } from '@/api/acl'
import { extractApiError } from '@/api/client'
import type { DocumentAclItem } from '@/api/document'
import { useAuthStore } from '@/stores/auth'
import { useDirectoryStore } from '@/stores/directory'

const props = withDefaults(
  defineProps<{
    sourceId: string
    acls: DocumentAclItem[]
    writable?: boolean
    creator?: string
    readOnlyMode?: boolean
  }>(),
  {
    writable: false,
    creator: '',
    readOnlyMode: false,
  },
)

const emit = defineEmits<{
  (e: 'updated', acls: DocumentAclItem[]): void
}>()

const { t } = useI18n()
const toast = useToast()
const authStore = useAuthStore()
const directoryStore = useDirectoryStore()

const selectedTargetKey = ref('')
const selectedPerm = ref<'READ' | 'READWRITE'>('READ')
const busy = ref(false)

interface GroupedAcl {
  id: string
  type: 'USER' | 'GROUP' | 'SHARE'
  name: string
  items: DocumentAclItem[]
}

const groupedAcls = computed<GroupedAcl[]>(() => {
  const map = new Map<string, GroupedAcl>()
  for (const a of props.acls || []) {
    if (a.type === 'SHARE') continue
    const k = `${a.type}:${a.id}`
    if (!map.has(k)) {
      map.set(k, { id: a.id, type: a.type, name: a.name, items: [] })
    }
    map.get(k)!.items.push(a)
  }
  return Array.from(map.values()).map((g) => ({
    ...g,
    items: [...g.items].sort((x, y) => x.perm.localeCompare(y.perm)),
  }))
})

const targetOptions = computed(() => {
  const opts: Array<{ value: string; label: string; sublabel?: string; type: 'USER' | 'GROUP' }> = []
  for (const g of directoryStore.groups) {
    const disp = directoryStore.formatGroupDisplay(g.name, g.display_names)
    opts.push({
      value: `GROUP:${g.name}`,
      label: disp !== g.name ? `${disp} (${g.name})` : g.name,
      sublabel: t('acl.GROUP'),
      type: 'GROUP',
    })
  }
  for (const u of directoryStore.users) {
    const disp = directoryStore.formatUserDisplay(u.name, u.display_name)
    opts.push({
      value: `USER:${u.name}`,
      label: disp !== u.name ? `${disp} (${u.name})` : u.name,
      sublabel: u.job_title || t('acl.USER'),
      type: 'USER',
    })
  }
  return opts
})

const permOptions = computed(() => [
  { value: 'READ' as const, label: t('acl.READ') },
  { value: 'READWRITE' as const, label: t('acl.READWRITE') },
])

function formatEntryLabel(entry: GroupedAcl): string {
  if (entry.type === 'GROUP') return directoryStore.formatGroupDisplay(entry.name)
  return directoryStore.formatUserDisplay(entry.name)
}

function getEntryTooltip(entry: GroupedAcl): string {
  if (entry.type === 'GROUP') return entry.name
  return directoryStore.getUserTooltip(entry.name)
}

/**
 * Matches legacy AclEdit.js canDeleteAcl:
 * - Creator's base USER ACL cannot be deleted
 * - Non-admin users cannot remove their own USER ACL or any GROUP ACL they belong to
 */
function canDelete(a: DocumentAclItem): boolean {
  if (!props.writable) return false
  if (a.type === 'USER' && a.name === props.creator) return false
  const u = authStore.user
  if (!authStore.isAdmin && u) {
    if (a.type === 'USER' && u.username === a.name) return false
    if (a.type === 'GROUP' && Array.isArray(u.groups) && u.groups.includes(a.name)) return false
  }
  return true
}

async function handleAdd() {
  if (!selectedTargetKey.value || busy.value) return
  const idx = selectedTargetKey.value.indexOf(':')
  const type = selectedTargetKey.value.slice(0, idx) as 'USER' | 'GROUP'
  const target = selectedTargetKey.value.slice(idx + 1)
  const permsToAdd: Array<'READ' | 'WRITE'> =
    props.readOnlyMode || selectedPerm.value === 'READ' ? ['READ'] : ['READ', 'WRITE']

  busy.value = true
  try {
    const nextAcls = [...(props.acls || [])]
    let addedCount = 0
    for (const perm of permsToAdd) {
      const created = await addAcl({ source: props.sourceId, perm, target, type })
      if (created && created.id && created.perm && created.type) {
        const exists = nextAcls.some(
          (x) => x.id === created.id && x.perm === created.perm && x.type === created.type,
        )
        if (!exists) {
          nextAcls.push({
            id: created.id,
            perm: created.perm,
            name: created.name || target,
            type: created.type,
          })
          addedCount++
        }
      }
    }
    selectedTargetKey.value = ''
    selectedPerm.value = 'READ'
    const displayTarget =
      type === 'GROUP'
        ? directoryStore.formatGroupDisplay(target)
        : directoryStore.formatUserDisplay(target)
    if (addedCount > 0) {
      emit('updated', nextAcls)
      toast.add({
        severity: 'success',
        summary: t('directive.acledit.add_permission'),
        detail: displayTarget,
        life: 2500,
      })
    } else {
      toast.add({
        severity: 'warn',
        summary: t('directive.acledit.already_exists'),
        detail: displayTarget,
        life: 3500,
      })
    }
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('directive.acledit.acl_permission'),
      detail: extractApiError(err).message,
      life: 4000,
    })
  } finally {
    busy.value = false
  }
}

async function handleDelete(a: DocumentAclItem) {
  if (busy.value) return
  busy.value = true
  try {
    await deleteAcl(props.sourceId, a.perm, a.id)
    const next = props.acls.filter((x) => !(x.id === a.id && x.perm === a.perm && x.type === a.type))
    emit('updated', next)
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('directive.acledit.acl_permission'),
      detail: extractApiError(err).message,
      life: 4000,
    })
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  void directoryStore.ensureLoaded()
})
</script>

<template>
  <div class="acl-edit" data-testid="acl-edit">
    <table class="acl-table">
      <thead>
        <tr>
          <th style="width: 45%;">{{ t('directive.acledit.acl_target') }}</th>
          <th style="width: 55%;">{{ t('directive.acledit.acl_permission') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="entry in groupedAcls" :key="`${entry.type}:${entry.id}`" data-testid="acl-row">
          <td>
            <span v-tooltip.top="getEntryTooltip(entry)" class="acl-target-cell">
              <i :class="entry.type === 'GROUP' ? 'pi pi-users' : 'pi pi-user'" class="acl-target-icon" />
              <strong>{{ formatEntryLabel(entry) }}</strong>
            </span>
          </td>
          <td>
            <div class="acl-badges">
              <template v-for="a in entry.items" :key="`${a.id}:${a.perm}`">
                <Tag
                  v-if="!readOnlyMode || a.perm === 'READ'"
                  :severity="a.perm === 'WRITE' ? 'warn' : 'info'"
                  data-testid="acl-perm-tag"
                >
                  <span>{{ t(`acl.${a.perm}`) }}</span>
                  <button
                    v-if="canDelete(a)"
                    type="button"
                    class="acl-remove-btn"
                    :disabled="busy"
                    :title="t('delete')"
                    data-testid="acl-remove-btn"
                    @click="handleDelete(a)"
                  >
                    &times;
                  </button>
                </Tag>
              </template>
            </div>
          </td>
        </tr>
      </tbody>
    </table>

    <div v-if="writable" class="acl-add-section">
      <h4 class="acl-add-heading">{{ t('directive.acledit.add_permission') }}</h4>
      <div class="acl-add-row">
        <Select
          v-model="selectedTargetKey"
          :options="targetOptions"
          option-label="label"
          option-value="value"
          filter
          :placeholder="t('directive.acledit.search_user_group')"
          style="flex: 1; min-width: 240px;"
          data-testid="acl-target-select"
        >
          <template #option="{ option }">
            <div class="target-opt">
              <i :class="option.type === 'GROUP' ? 'pi pi-users' : 'pi pi-user'" class="acl-target-icon" />
              <span>{{ option.label }}</span>
              <span v-if="option.sublabel" class="target-sub">{{ option.sublabel }}</span>
            </div>
          </template>
        </Select>
        <Select
          v-if="!readOnlyMode"
          v-model="selectedPerm"
          :options="permOptions"
          option-label="label"
          option-value="value"
          style="width: 170px;"
          data-testid="acl-perm-select"
        />
        <Button
          :label="t('add')"
          icon="pi pi-plus"
          :disabled="!selectedTargetKey || busy"
          :loading="busy"
          data-testid="acl-add-btn"
          @click="handleAdd"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.acl-table {
  width: 100%;
  border-collapse: collapse;
  margin-bottom: 16px;
  font-size: 0.9rem;
}

.acl-table th,
.acl-table td {
  text-align: left;
  padding: 9px 8px;
  border-bottom: 1px solid var(--fbv-border);
}

.acl-target-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.acl-target-icon {
  color: var(--p-primary-color);
  font-size: 0.9rem;
}

.acl-badges {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.acl-remove-btn {
  background: transparent;
  border: 0;
  color: inherit;
  cursor: pointer;
  margin-left: 4px;
  font-weight: 700;
  padding: 0 2px;
}

.acl-add-section {
  padding-top: 8px;
}

.acl-add-heading {
  margin: 0 0 10px;
  font-size: 0.95rem;
  font-weight: 600;
}

.acl-add-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}

.target-opt {
  display: flex;
  align-items: center;
  gap: 8px;
}

.target-sub {
  margin-left: auto;
  font-size: 0.78rem;
  color: var(--fbv-text-muted);
}
</style>
