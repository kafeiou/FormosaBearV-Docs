<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import {
  createMetadataField,
  deleteMetadataField,
  listMetadataFields,
  updateMetadataField,
  type MetadataFieldItem,
} from '@/api/settings'
import { extractApiError } from '@/api/client'

const { t } = useI18n()
const toast = useToast()

const fields = ref<MetadataFieldItem[]>([])
const loading = ref(false)
const saving = ref(false)
const newField = reactive({
  name: '',
  type: 'STRING',
})

const typeOptions = [
  { label: 'String (eg. "myvalue")', value: 'STRING' },
  { label: 'Integer (eg. "874")', value: 'INTEGER' },
  { label: 'Float (eg. 54.8)', value: 'FLOAT' },
  { label: 'Date', value: 'DATE' },
  { label: 'Boolean (true/false)', value: 'BOOLEAN' },
]

async function loadFields() {
  loading.value = true
  try {
    fields.value = await listMetadataFields()
  } catch {
    fields.value = []
  } finally {
    loading.value = false
  }
}

async function handleAdd() {
  if (!newField.name.trim() || !newField.type || saving.value) return
  saving.value = true
  try {
    const created = await createMetadataField({
      name: newField.name.trim(),
      type: newField.type,
    })
    fields.value.push(created)
    newField.name = ''
    newField.type = 'STRING'
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('settings.monitoring.reindex_phase_ERROR'),
      detail: extractApiError(err).message,
      life: 3500,
    })
  } finally {
    saving.value = false
  }
}

async function handleUpdate(meta: MetadataFieldItem) {
  if (!meta.name.trim()) return
  try {
    await updateMetadataField(meta.id, meta.name.trim())
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('settings.monitoring.reindex_phase_ERROR'),
      detail: extractApiError(err).message,
      life: 3500,
    })
  }
}

async function handleDelete(meta: MetadataFieldItem) {
  try {
    await deleteMetadataField(meta.id)
    fields.value = fields.value.filter((f) => f.id !== meta.id)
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
  void loadFields()
})
</script>

<template>
  <div class="settings-meta" data-testid="settings-metadata-view">
    <h1 class="page-title">{{ t('settings.metadata.title') }}</h1>
    <p class="desc-text">{{ t('settings.metadata.message') }}</p>

    <div class="meta-card">
      <form class="add-form" @submit.prevent="handleAdd">
        <div class="form-row">
          <label for="meta-name" class="form-label">{{ t('settings.metadata.name') }}</label>
          <InputText id="meta-name" v-model="newField.name" maxlength="50" fluid />
        </div>
        <div class="form-row">
          <label for="meta-type" class="form-label">{{ t('settings.metadata.type') }}</label>
          <Select
            input-id="meta-type"
            v-model="newField.type"
            :options="typeOptions"
            option-label="label"
            option-value="value"
            fluid
          />
        </div>
        <div class="form-actions">
          <Button
            type="submit"
            :label="t('save')"
            icon="pi pi-plus"
            size="small"
            :loading="saving"
            :disabled="!newField.name.trim()"
          />
        </div>
      </form>
    </div>

    <div class="meta-card">
      <div v-if="loading" class="loading-box">
        <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
      </div>
      <table v-else class="fbv-table">
        <thead>
          <tr>
            <th style="width: 65%">{{ t('settings.metadata.name') }}</th>
            <th style="width: 25%">{{ t('settings.metadata.type') }}</th>
            <th style="width: 10%" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in fields" :key="m.id">
            <td>
              <InputText v-model="m.name" size="small" maxlength="50" fluid @blur="handleUpdate(m)" />
            </td>
            <td><Tag :value="m.type" severity="secondary" /></td>
            <td class="text-right">
              <Button icon="pi pi-trash" severity="danger" text size="small" @click="handleDelete(m)" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.settings-meta {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.page-title {
  margin: 0;
  font-size: 1.45rem;
}

.desc-text {
  margin: 0;
  color: var(--fbv-text-muted);
  font-size: 0.9rem;
}

.meta-card {
  background: var(--fbv-surface-card);
  border: 1px solid var(--fbv-border-color);
  border-radius: 10px;
  padding: 16px 20px;
}

.add-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 560px;
}

.form-row {
  display: grid;
  grid-template-columns: 140px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
}

.form-label {
  font-weight: 600;
  font-size: 0.88rem;
  text-align: right;
}

.form-actions {
  padding-left: 152px;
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

.text-right {
  text-align: right !important;
}
</style>
