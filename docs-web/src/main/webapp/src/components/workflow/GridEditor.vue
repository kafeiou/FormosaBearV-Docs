<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import Checkbox from 'primevue/checkbox'
import type { GridColumnDef, WorkflowFormField } from '@/api/workflow'
import {
  downloadGridCsv,
  formatDateToIso,
  GRID_DEFAULT_MAX_ROWS,
} from '@/utils/workflowForm'
import GridExpandDialog from './GridExpandDialog.vue'

const props = withDefaults(
  defineProps<{
    field: WorkflowFormField
    modelValue: Array<Record<string, unknown>>
    readonly?: boolean
    compact?: boolean
    allowExpand?: boolean
  }>(),
  {
    readonly: false,
    compact: false,
    allowExpand: true,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: Array<Record<string, unknown>>): void
}>()

const { t } = useI18n()
const expandOpen = ref(false)

const columns = computed<GridColumnDef[]>(() => props.field.columns || [])
const maxRows = computed(() => props.field.max_rows || GRID_DEFAULT_MAX_ROWS)
const localRows = ref<Array<Record<string, unknown>>>(
  Array.isArray(props.modelValue) ? props.modelValue.slice() : [],
)

watch(
  () => props.modelValue,
  (val) => {
    if (val !== localRows.value) {
      localRows.value = Array.isArray(val) ? val.slice() : []
    }
  },
)

const rows = computed<Array<Record<string, unknown>>>(() => localRows.value)

function createBlankRow(): Record<string, unknown> {
  const row: Record<string, unknown> = {}
  for (const col of columns.value) {
    if (col.type === 'CHECKBOX') row[col.key] = false
    else if (col.type === 'NUMBER') row[col.key] = null
    else row[col.key] = ''
  }
  return row
}

function addRow() {
  if (props.readonly || localRows.value.length >= maxRows.value) return
  const next = [...localRows.value, createBlankRow()]
  localRows.value = next
  emit('update:modelValue', next)
}

function removeRow(idx: number) {
  if (props.readonly) return
  const next = localRows.value.slice()
  next.splice(idx, 1)
  localRows.value = next
  emit('update:modelValue', next)
}

function updateCell(rowIdx: number, colKey: string, val: unknown) {
  const next = localRows.value.slice()
  next[rowIdx] = { ...next[rowIdx], [colKey]: val }
  localRows.value = next
  emit('update:modelValue', next)
}

function formatReadonlyCell(row: Record<string, unknown>, col: GridColumnDef): string {
  const v = row?.[col.key]
  if (col.type === 'CHECKBOX') return v ? t('yes') : t('no')
  if (col.type === 'DATE') return formatDateToIso(v) || '-'
  if (col.type === 'NUMBER') {
    if (v === null || v === undefined || v === '') return '-'
    return col.unit ? `${v} ${col.unit}` : String(v)
  }
  const s = v === null || v === undefined ? '' : String(v)
  return s || '-'
}

function exportCsv() {
  downloadGridCsv(props.field, rows.value, t)
}
</script>

<template>
  <div class="wf-grid-wrapper" :class="{ compact }">
    <div class="wf-grid-toolbar">
      <span class="wf-grid-count">
        {{ t('workflow_form.grid_row_count', { count: rows.length }) }}
        <span v-if="!readonly" class="wf-grid-max"> / {{ maxRows }}</span>
      </span>
      <div class="wf-grid-actions">
        <Button
          v-if="allowExpand && (compact || columns.length >= 4)"
          type="button"
          :label="t('workflow_form.grid_expand')"
          icon="pi pi-window-maximize"
          severity="secondary"
          outlined
          size="small"
          data-testid="wf-grid-expand-btn"
          @click="expandOpen = true"
        />
        <Button
          v-if="readonly && rows.length > 0"
          type="button"
          :label="t('workflow_form.grid_export_csv')"
          icon="pi pi-download"
          severity="secondary"
          outlined
          size="small"
          data-testid="wf-grid-csv-btn"
          @click="exportCsv"
        />
        <Button
          v-if="!readonly"
          type="button"
          :label="t('workflow_form.grid_add_row')"
          icon="pi pi-plus"
          severity="secondary"
          outlined
          size="small"
          :disabled="rows.length >= maxRows"
          data-testid="wf-grid-add-row-btn"
          @click="addRow"
        />
      </div>
    </div>

    <div v-if="rows.length === 0" class="wf-grid-empty">
      {{ readonly ? '-' : t('workflow_form.grid_empty') }}
    </div>

    <div v-else class="wf-grid-scroll">
      <table class="wf-grid-table">
        <thead>
          <tr>
            <th class="wf-grid-idx">#</th>
            <th
              v-for="col in columns"
              :key="col.key"
              :style="col.width ? { minWidth: `${col.width}px` } : { minWidth: col.type === 'CHECKBOX' ? '64px' : '120px' }"
            >
              <span>{{ col.label }}</span>
              <span v-if="col.unit" class="wf-col-unit"> ({{ col.unit }})</span>
              <span v-if="!readonly && col.required" class="wf-req">*</span>
            </th>
            <th v-if="!readonly" class="wf-grid-op"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, rIdx) in rows" :key="rIdx">
            <td class="wf-grid-idx">{{ rIdx + 1 }}</td>
            <td v-for="col in columns" :key="col.key">
              <template v-if="readonly">
                <span class="wf-cell-text">{{ formatReadonlyCell(row, col) }}</span>
              </template>
              <template v-else>
                <InputText
                  v-if="col.type === 'TEXT'"
                  :model-value="String(row[col.key] ?? '')"
                  :placeholder="col.placeholder || ''"
                  size="small"
                  style="width: 100%;"
                  @update:model-value="(v) => updateCell(rIdx, col.key, v)"
                />
                <Textarea
                  v-else-if="col.type === 'TEXTAREA'"
                  :model-value="String(row[col.key] ?? '')"
                  :placeholder="col.placeholder || ''"
                  rows="2"
                  auto-resize
                  style="width: 100%; font-size: 0.85rem;"
                  @update:model-value="(v) => updateCell(rIdx, col.key, v)"
                />
                <InputNumber
                  v-else-if="col.type === 'NUMBER'"
                  :model-value="row[col.key] === null || row[col.key] === '' || row[col.key] === undefined ? null : Number(row[col.key])"
                  :min="col.min ?? undefined"
                  :max="col.max ?? undefined"
                  :max-fraction-digits="4"
                  size="small"
                  :input-style="{ width: '100%' }"
                  style="width: 100%;"
                  @input="(e) => updateCell(rIdx, col.key, e.value)"
                  @update:model-value="(v) => updateCell(rIdx, col.key, v)"
                />
                <input
                  v-else-if="col.type === 'DATE'"
                  type="date"
                  class="wf-native-input"
                  :value="formatDateToIso(row[col.key])"
                  @input="(e) => updateCell(rIdx, col.key, (e.target as HTMLInputElement).value)"
                />
                <Select
                  v-else-if="col.type === 'SELECT'"
                  :model-value="row[col.key] ? String(row[col.key]) : null"
                  :options="col.options || []"
                  :placeholder="t('workflow_form.select_placeholder')"
                  show-clear
                  size="small"
                  style="width: 100%;"
                  @update:model-value="(v) => updateCell(rIdx, col.key, v ?? '')"
                />
                <div v-else-if="col.type === 'CHECKBOX'" class="wf-cell-center">
                  <Checkbox
                    :model-value="Boolean(row[col.key])"
                    binary
                    @update:model-value="(v) => updateCell(rIdx, col.key, Boolean(v))"
                  />
                </div>
              </template>
            </td>
            <td v-if="!readonly" class="wf-grid-op">
              <Button
                type="button"
                icon="pi pi-trash"
                severity="danger"
                text
                rounded
                size="small"
                :aria-label="t('delete')"
                @click="removeRow(rIdx)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <GridExpandDialog
      v-if="allowExpand"
      v-model:visible="expandOpen"
      :field="field"
      :rows="rows"
      :readonly="readonly"
      @update:rows="(val) => emit('update:modelValue', val)"
    />
  </div>
</template>

<style scoped>
.wf-grid-wrapper {
  border: 1.5px solid var(--fbv-grid-border);
  border-radius: 6px;
  padding: 8px 10px;
  background: var(--fbv-grid-bg);
}

.wf-grid-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}

.wf-grid-count {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--fbv-text-muted);
}

.wf-grid-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.wf-grid-empty {
  font-size: 0.84rem;
  color: var(--fbv-text-muted);
  padding: 10px 6px;
  text-align: center;
}

.wf-grid-scroll {
  overflow-x: auto;
  max-height: 360px;
  overflow-y: auto;
  border: 1px solid var(--fbv-border);
  border-radius: 4px;
  background: var(--fbv-surface);
}

.wf-grid-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}

.wf-grid-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--fbv-surface-alt);
  color: var(--fbv-text);
  border-bottom: 1px solid var(--fbv-border);
  border-right: 1px solid var(--fbv-border);
  padding: 6px 8px;
  text-align: left;
  font-weight: 600;
  white-space: nowrap;
}

.wf-grid-table tbody td {
  border-bottom: 1px solid var(--fbv-border);
  border-right: 1px solid var(--fbv-border);
  padding: 5px 6px;
  vertical-align: top;
}

.wf-grid-idx {
  width: 36px;
  text-align: center !important;
  color: var(--fbv-text-muted);
}

.wf-grid-op {
  width: 42px;
  text-align: center;
}

.wf-col-unit {
  font-weight: 400;
  color: var(--fbv-text-muted);
  font-size: 0.78rem;
}

.wf-req {
  color: #dc2626;
  margin-left: 2px;
}

.wf-cell-text {
  white-space: pre-wrap;
  word-break: break-word;
}

.wf-cell-center {
  display: flex;
  justify-content: center;
  padding-top: 4px;
}

.wf-native-input {
  width: 100%;
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid var(--fbv-border);
  background: var(--fbv-surface);
  color: var(--fbv-text);
  font-family: inherit;
  font-size: 0.84rem;
}
</style>
