<script setup lang="ts">
import { computed, ref } from 'vue'
import AutoComplete from 'primevue/autocomplete'
import { searchAclTargets, type AclTarget } from '@/api/acl'
import { listUsers, type UserListItem } from '@/api/user'
import { useDirectoryStore } from '@/stores/directory'

export interface SelectedTarget {
  type: 'USER' | 'GROUP'
  name: string
  label: string
  sublabel?: string
}

const props = withDefaults(
  defineProps<{
    modelValue?: SelectedTarget | null
    mode?: 'both' | 'user' | 'group'
    placeholder?: string
    disabled?: boolean
    excludeCommonGroup?: boolean
    excludeNames?: string[]
  }>(),
  {
    modelValue: null,
    mode: 'both',
    placeholder: '',
    disabled: false,
    excludeCommonGroup: true,
    excludeNames: () => [],
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: SelectedTarget | null): void
  (e: 'select', value: SelectedTarget): void
}>()

const directory = useDirectoryStore()
const suggestions = ref<SelectedTarget[]>([])
const innerValue = computed<SelectedTarget | string | null>({
  get: () => props.modelValue ?? null,
  set: (val) => {
    if (val && typeof val === 'object') {
      emit('update:modelValue', val)
    } else if (!val) {
      emit('update:modelValue', null)
    }
  },
})

function formatOption(item: AclTarget): SelectedTarget {
  if (item.type === 'USER') {
    const label = item.display_name?.trim()
      ? `${item.display_name.trim()} (${item.name})`
      : item.name
    const subParts: string[] = []
    if (item.job_title) subParts.push(item.job_title)
    if (item.email) subParts.push(item.email)
    return {
      type: 'USER',
      name: item.name,
      label,
      sublabel: subParts.join(' · '),
    }
  }
  const localized = directory.formatGroupDisplay(item.name)
  return {
    type: 'GROUP',
    name: item.name,
    label: localized !== item.name ? `${localized} (${item.name})` : item.name,
    sublabel: item.org_level !== undefined ? `L${item.org_level}` : undefined,
  }
}

function formatUserListOption(u: UserListItem): SelectedTarget {
  const label = u.name?.trim() ? `${u.name.trim()} (${u.username})` : u.username
  const subParts: string[] = []
  if (u.job_title) subParts.push(u.job_title)
  if (u.email) subParts.push(u.email)
  return {
    type: 'USER',
    name: u.username,
    label,
    sublabel: subParts.join(' · '),
  }
}

async function onComplete(event: { query: string }) {
  try {
    const excluded = new Set(props.excludeNames)
    const q = (event.query || '').trim().toLowerCase()

    if (props.mode === 'user') {
      // Use /api/user/list so all active users (including admin) are selectable as managers/assignees
      const users = await listUsers(1, true)
      suggestions.value = users
        .filter((u) => {
          if (u.disabled || excluded.has(u.username)) return false
          if (!q) return true
          return (
            u.username.toLowerCase().includes(q)
            || (u.name && u.name.toLowerCase().includes(q))
            || (u.email && u.email.toLowerCase().includes(q))
            || (u.job_title && u.job_title.toLowerCase().includes(q))
          )
        })
        .slice(0, 50)
        .map(formatUserListOption)
      return
    }

    await directory.ensureLoaded()
    const res = await searchAclTargets(event.query || '')
    const out: SelectedTarget[] = []
    if (props.mode === 'both') {
      for (const u of res.users) {
        if (!excluded.has(u.name)) {
          out.push(formatOption(u))
        }
      }
    }
    if (props.mode === 'both' || props.mode === 'group') {
      for (const g of res.groups) {
        if (props.excludeCommonGroup && g.name === 'common') continue
        if (!excluded.has(g.name)) {
          out.push(formatOption(g))
        }
      }
    }
    suggestions.value = out
  } catch {
    suggestions.value = []
  }
}

function onItemSelect(event: { value: SelectedTarget }) {
  emit('update:modelValue', event.value)
  emit('select', event.value)
}
</script>

<template>
  <AutoComplete
    v-model="innerValue"
    :suggestions="suggestions"
    option-label="label"
    :placeholder="placeholder"
    :disabled="disabled"
    dropdown
    force-selection
    class="fbv-target-picker"
    @complete="onComplete"
    @item-select="onItemSelect"
    @keydown.enter.prevent
  >
    <template #option="{ option }">
      <div class="fbv-picker-option">
        <i
          :class="option.type === 'USER' ? 'pi pi-user' : 'pi pi-users'"
          class="fbv-picker-icon"
        />
        <div class="fbv-picker-text">
          <div class="fbv-picker-label">{{ option.label }}</div>
          <div v-if="option.sublabel" class="fbv-picker-sub">{{ option.sublabel }}</div>
        </div>
      </div>
    </template>
  </AutoComplete>
</template>

<style scoped>
.fbv-target-picker {
  width: 100%;
}

.fbv-target-picker :deep(input) {
  width: 100%;
}

.fbv-picker-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0;
}

.fbv-picker-icon {
  color: var(--p-primary-color);
  font-size: 0.9rem;
}

.fbv-picker-label {
  font-weight: 500;
  font-size: 0.9rem;
}

.fbv-picker-sub {
  font-size: 0.78rem;
  color: var(--fbv-text-muted);
}
</style>
