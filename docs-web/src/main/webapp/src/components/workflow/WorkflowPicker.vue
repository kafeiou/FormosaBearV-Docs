<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import type { RouteModelItem } from '@/api/workflow'

const FAV_KEY = 'fbv_workflow_favorites'
const RECENT_KEY = 'fbv_workflow_recent'
const MAX_RECENT = 5

const props = withDefaults(
  defineProps<{
    models: RouteModelItem[]
    selectedId: string
    picking?: boolean
  }>(),
  {
    picking: true,
  },
)

const emit = defineEmits<{
  (e: 'update:selectedId', value: string): void
  (e: 'update:picking', value: boolean): void
  (e: 'select', model: RouteModelItem): void
}>()

const { t } = useI18n()

function readIds(key: string): string[] {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function writeIds(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    // Ignore storage quota errors
  }
}

const favorites = ref<string[]>(readIds(FAV_KEY))
const recent = ref<string[]>(readIds(RECENT_KEY))
const searchQuery = ref('')
const activeBucket = ref<string>('__all__')

const isPicking = computed({
  get: () => props.picking,
  set: (v) => emit('update:picking', v),
})

const selectedModel = computed(() =>
  (props.models || []).find((m) => m.id === props.selectedId) || null,
)

const categories = computed(() => {
  const counts = new Map<string, number>()
  let uncategorizedCount = 0
  for (const m of props.models || []) {
    const cat = (m.category || '').trim()
    if (cat) counts.set(cat, (counts.get(cat) || 0) + 1)
    else uncategorizedCount++
  }
  const list = Array.from(counts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }))
  return { list, uncategorizedCount }
})

const favoriteCount = computed(() => {
  const favSet = new Set(favorites.value)
  return (props.models || []).filter((m) => favSet.has(m.id)).length
})

const recentModels = computed(() => {
  const byId = new Map((props.models || []).map((m) => [m.id, m]))
  return recent.value.map((id) => byId.get(id)).filter((m): m is RouteModelItem => Boolean(m))
})

const filteredModels = computed(() => {
  const all = props.models || []
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    return all.filter(
      (m) =>
        m.name.toLowerCase().includes(q)
        || (m.category && m.category.toLowerCase().includes(q)),
    )
  }
  if (activeBucket.value === '__favorites__') {
    const favSet = new Set(favorites.value)
    return all.filter((m) => favSet.has(m.id))
  }
  if (activeBucket.value === '__recent__') {
    return recentModels.value
  }
  if (activeBucket.value === '__uncategorized__') {
    return all.filter((m) => !(m.category || '').trim())
  }
  if (activeBucket.value !== '__all__') {
    return all.filter((m) => (m.category || '').trim() === activeBucket.value)
  }
  return all
})

function isFavorite(id: string): boolean {
  return favorites.value.includes(id)
}

function toggleFavorite(id: string, ev: Event) {
  ev.stopPropagation()
  const idx = favorites.value.indexOf(id)
  if (idx === -1) favorites.value = [...favorites.value, id]
  else favorites.value = favorites.value.filter((x) => x !== id)
  writeIds(FAV_KEY, favorites.value)
}

function recordRecent(id: string) {
  const next = [id, ...recent.value.filter((x) => x !== id)].slice(0, MAX_RECENT)
  recent.value = next
  writeIds(RECENT_KEY, next)
}

function pickModel(m: RouteModelItem) {
  recordRecent(m.id)
  emit('update:selectedId', m.id)
  emit('update:picking', false)
  emit('select', m)
}

function reopenPicker() {
  emit('update:picking', true)
}

watch(
  () => props.selectedId,
  (val) => {
    if (!val) emit('update:picking', true)
  },
)
</script>

<template>
  <div class="wf-picker" data-testid="workflow-picker">
    <!-- Step 2: Collapsed Selected Card -->
    <div v-if="!isPicking && selectedModel" class="wf-picker-selected">
      <div class="wf-picker-selected-info">
        <i class="pi pi-sitemap" style="color: var(--p-primary-color);" />
        <Tag v-if="selectedModel.category" :value="selectedModel.category" severity="secondary" />
        <strong>{{ selectedModel.name }}</strong>
        <Tag v-if="selectedModel.version" :value="`v${selectedModel.version}`" severity="info" />
      </div>
      <Button
        type="button"
        :label="t('workflow_picker.change')"
        icon="pi pi-sync"
        severity="secondary"
        outlined
        size="small"
        data-testid="wf-picker-change-btn"
        @click="reopenPicker"
      />
    </div>

    <!-- Step 1: Full Directory Picker -->
    <div v-else class="wf-picker-directory">
      <div class="wf-picker-search">
        <InputText
          v-model="searchQuery"
          :placeholder="t('workflow_picker.search_placeholder')"
          size="small"
          style="width: 100%;"
          data-testid="wf-picker-search"
        />
      </div>

      <div v-if="!searchQuery.trim()" class="wf-picker-tabs">
        <button
          type="button"
          class="wf-bucket-btn"
          :class="{ active: activeBucket === '__all__' }"
          @click="activeBucket = '__all__'"
        >
          {{ t('workflow_picker.all') }} ({{ models.length }})
        </button>
        <button
          v-if="favoriteCount > 0"
          type="button"
          class="wf-bucket-btn"
          :class="{ active: activeBucket === '__favorites__' }"
          @click="activeBucket = '__favorites__'"
        >
          <i class="pi pi-star-fill" style="color: #f59e0b;" />
          {{ t('workflow_picker.favorites') }} ({{ favoriteCount }})
        </button>
        <button
          v-if="recentModels.length > 0"
          type="button"
          class="wf-bucket-btn"
          :class="{ active: activeBucket === '__recent__' }"
          @click="activeBucket = '__recent__'"
        >
          <i class="pi pi-history" />
          {{ t('workflow_picker.recent') }} ({{ recentModels.length }})
        </button>
        <button
          v-for="cat in categories.list"
          :key="cat.name"
          type="button"
          class="wf-bucket-btn"
          :class="{ active: activeBucket === cat.name }"
          @click="activeBucket = cat.name"
        >
          {{ cat.name }} ({{ cat.count }})
        </button>
        <button
          v-if="categories.uncategorizedCount > 0 && categories.list.length > 0"
          type="button"
          class="wf-bucket-btn"
          :class="{ active: activeBucket === '__uncategorized__' }"
          @click="activeBucket = '__uncategorized__'"
        >
          {{ t('workflow_picker.uncategorized') }} ({{ categories.uncategorizedCount }})
        </button>
      </div>

      <div v-if="filteredModels.length === 0" class="wf-picker-empty">
        {{ t('workflow_picker.no_match') }}
      </div>

      <div v-else class="wf-picker-grid">
        <div
          v-for="m in filteredModels"
          :key="m.id"
          class="wf-picker-card"
          :class="{ selected: m.id === selectedId }"
          data-testid="wf-picker-card"
          @click="pickModel(m)"
        >
          <div class="wf-picker-card-top">
            <span class="wf-picker-card-name">{{ m.name }}</span>
            <button
              type="button"
              class="wf-star-btn"
              :title="isFavorite(m.id) ? t('workflow_picker.unfavorite') : t('workflow_picker.favorite')"
              @click="toggleFavorite(m.id, $event)"
            >
              <i :class="isFavorite(m.id) ? 'pi pi-star-fill starred' : 'pi pi-star'" />
            </button>
          </div>
          <div class="wf-picker-card-meta">
            <Tag v-if="m.category" :value="m.category" severity="secondary" class="wf-mini-tag" />
            <Tag v-if="m.version" :value="`v${m.version}`" severity="info" class="wf-mini-tag" />
            <i v-if="m.require_files" class="pi pi-paperclip wf-meta-ico" :title="t('settings.workflow.edit.require_files')" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.wf-picker-selected {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border: 1.5px solid var(--p-primary-color);
  border-radius: 8px;
  background: var(--fbv-surface-alt);
}

.wf-picker-selected-info {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.wf-picker-directory {
  border: 1px solid var(--fbv-border);
  border-radius: 8px;
  padding: 10px;
  background: var(--fbv-surface-alt);
}

.wf-picker-search {
  margin-bottom: 8px;
}

.wf-picker-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.wf-bucket-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--fbv-border);
  background: var(--fbv-surface);
  color: var(--fbv-text);
  font-size: 0.8rem;
  cursor: pointer;
  font-family: inherit;
}

.wf-bucket-btn.active {
  background: var(--p-primary-color);
  color: #ffffff;
  border-color: var(--p-primary-color);
}

.wf-picker-empty {
  text-align: center;
  padding: 20px;
  color: var(--fbv-text-muted);
  font-size: 0.88rem;
}

.wf-picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 8px;
  max-height: 300px;
  overflow-y: auto;
}

.wf-picker-card {
  background: var(--fbv-surface);
  border: 1px solid var(--fbv-border);
  border-radius: 6px;
  padding: 8px 10px;
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.wf-picker-card:hover {
  border-color: var(--p-primary-color);
  box-shadow: 0 2px 6px rgba(37, 99, 235, 0.12);
}

.wf-picker-card.selected {
  border-color: var(--p-primary-color);
  background: color-mix(in srgb, var(--p-primary-color) 8%, var(--fbv-surface));
}

.wf-picker-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
}

.wf-picker-card-name {
  font-weight: 600;
  font-size: 0.88rem;
  word-break: break-word;
}

.wf-star-btn {
  border: 0;
  background: transparent;
  padding: 2px;
  cursor: pointer;
  color: var(--fbv-text-muted);
}

.wf-star-btn .starred {
  color: #f59e0b;
}

.wf-picker-card-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  margin-top: 6px;
}

.wf-mini-tag {
  font-size: 0.72rem;
  padding: 1px 6px;
}

.wf-meta-ico {
  font-size: 0.78rem;
  color: var(--fbv-text-muted);
}
</style>
