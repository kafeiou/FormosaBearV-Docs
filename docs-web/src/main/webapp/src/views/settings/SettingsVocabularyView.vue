<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import DOMPurify from 'dompurify'
import { useToast } from 'primevue/usetoast'
import Select from 'primevue/select'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Button from 'primevue/button'
import {
  createVocabularyEntry,
  deleteVocabularyEntry,
  listVocabulary,
  updateVocabularyEntry,
  type VocabularyEntry,
} from '@/api/settings'
import { extractApiError } from '@/api/client'

const { t } = useI18n()
const toast = useToast()

const vocabulary = ref('type')
const entries = ref<VocabularyEntry[]>([])
const loading = ref(false)
const newEntry = reactive({
  value: '',
  order: 0 as number | null,
})

const vocabOptions = computed(() => [
  { label: t('settings.vocabulary.type'), value: 'type' },
  { label: t('settings.vocabulary.coverage'), value: 'coverage' },
  { label: t('settings.vocabulary.rights'), value: 'rights' },
])

const sortedEntries = computed(() =>
  entries.value.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
)

async function loadEntries() {
  if (!vocabulary.value) {
    entries.value = []
    return
  }
  loading.value = true
  try {
    entries.value = await listVocabulary(vocabulary.value)
  } catch {
    entries.value = []
  } finally {
    loading.value = false
  }
}

watch(vocabulary, () => {
  void loadEntries()
})

async function handleAdd() {
  if (!newEntry.value.trim()) return
  try {
    const created = await createVocabularyEntry({
      name: vocabulary.value,
      value: newEntry.value.trim(),
      order: newEntry.order ?? 0,
    })
    entries.value.push(created)
    newEntry.value = ''
    newEntry.order = 0
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('settings.monitoring.reindex_phase_ERROR'),
      detail: extractApiError(err).message,
      life: 3500,
    })
  }
}

async function handleUpdate(entry: VocabularyEntry) {
  try {
    await updateVocabularyEntry(entry)
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('settings.monitoring.reindex_phase_ERROR'),
      detail: extractApiError(err).message,
      life: 3500,
    })
  }
}

async function handleDelete(entry: VocabularyEntry) {
  try {
    await deleteVocabularyEntry(entry.id)
    entries.value = entries.value.filter((e) => e.id !== entry.id)
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('settings.monitoring.reindex_phase_ERROR'),
      detail: extractApiError(err).message,
      life: 3500,
    })
  }
}

onMounted(() => {
  void loadEntries()
})
</script>

<template>
  <div class="settings-vocab" data-testid="settings-vocabulary-view">
    <h1 class="page-title" v-html="DOMPurify.sanitize(t('settings.vocabulary.title'))" />

    <div class="vocab-card">
      <div class="selector-row">
        <label for="vocab-select" class="selector-label">
          {{ t('settings.vocabulary.choose_vocabulary') }}
        </label>
        <Select
          input-id="vocab-select"
          v-model="vocabulary"
          :options="vocabOptions"
          option-label="label"
          option-value="value"
          size="small"
          class="vocab-select"
        />
      </div>

      <div v-if="loading" class="loading-box">
        <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
      </div>

      <table v-else class="fbv-table">
        <thead>
          <tr>
            <th style="width: 70%">{{ t('settings.vocabulary.value') }}</th>
            <th style="width: 20%">{{ t('settings.vocabulary.order') }}</th>
            <th style="width: 10%" />
          </tr>
        </thead>
        <tbody>
          <tr class="add-row">
            <td>
              <InputText
                v-model="newEntry.value"
                size="small"
                maxlength="500"
                fluid
                :placeholder="t('settings.vocabulary.new_entry')"
                @keydown.enter.prevent="handleAdd"
              />
            </td>
            <td>
              <InputNumber v-model="newEntry.order" size="small" :use-grouping="false" fluid />
            </td>
            <td class="text-right">
              <Button icon="pi pi-plus" size="small" :disabled="!newEntry.value.trim()" @click="handleAdd" />
            </td>
          </tr>
          <tr v-for="entry in sortedEntries" :key="entry.id">
            <td>
              <InputText
                v-model="entry.value"
                size="small"
                maxlength="500"
                fluid
                @blur="handleUpdate(entry)"
              />
            </td>
            <td>
              <InputNumber
                v-model="entry.order"
                size="small"
                :use-grouping="false"
                fluid
                @blur="handleUpdate(entry)"
              />
            </td>
            <td class="text-right">
              <Button icon="pi pi-trash" severity="danger" text size="small" @click="handleDelete(entry)" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.settings-vocab {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.page-title {
  margin: 0;
  font-size: 1.45rem;
}

.vocab-card {
  background: var(--fbv-surface-card);
  border: 1px solid var(--fbv-border-color);
  border-radius: 10px;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.selector-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.selector-label {
  font-weight: 600;
  font-size: 0.9rem;
}

.vocab-select {
  min-width: 220px;
}

.loading-box {
  padding: 20px;
  text-align: center;
  color: var(--fbv-text-muted);
}

.fbv-table {
  width: 100%;
  border-collapse: collapse;
}

.fbv-table th,
.fbv-table td {
  padding: 8px;
  border-bottom: 1px solid var(--fbv-border-color);
  text-align: left;
}

.add-row {
  background: color-mix(in srgb, var(--p-primary-color) 6%, transparent);
}

.text-right {
  text-align: right !important;
}
</style>
