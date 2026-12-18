<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import InputNumber from 'primevue/inputnumber'
import Select from 'primevue/select'
import Checkbox from 'primevue/checkbox'
import type {
  GridColumnDef,
  GridColumnType,
  RouteModelStep,
  WorkflowFieldType,
  WorkflowFormField,
} from '@/api/workflow'
import {
  generateFieldKey,
  GRID_COLUMN_TYPES,
  GRID_DEFAULT_MAX_ROWS,
  GRID_MAX_COLUMNS,
  WORKFLOW_FIELD_TYPES,
} from '@/utils/workflowForm'

const props = withDefaults(
  defineProps<{
    modelValue: WorkflowFormField[]
    titleKey?: string
    allowSummary?: boolean
    allowStagePermissions?: boolean
    steps?: RouteModelStep[]
  }>(),
  {
    titleKey: '',
    allowSummary: false,
    allowStagePermissions: false,
    steps: () => [],
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: WorkflowFormField[]): void
}>()

const { t } = useI18n()

const fields = computed<WorkflowFormField[]>({
  get: () => props.modelValue || [],
  set: (v) => emit('update:modelValue', v),
})

const fieldTypeOptions = computed(() =>
  WORKFLOW_FIELD_TYPES.map((ft) => ({
    value: ft,
    label: t(`workflow_form.type_${ft.toLowerCase()}`),
  })),
)

const gridColTypeOptions = computed(() =>
  GRID_COLUMN_TYPES.map((ct) => ({
    value: ct,
    label: t(`workflow_form.type_${ct.toLowerCase()}`),
  })),
)

const editModeOptions = computed(() => [
  { value: 'INITIATOR_ONLY', label: t('workflow_form.stage_initiator_only') },
  { value: 'ALL', label: t('workflow_form.stage_all') },
  { value: 'CUSTOM', label: t('workflow_form.stage_custom') },
])

const visModeOptions = computed(() => [
  { value: 'ALL', label: t('workflow_form.vis_all') },
  { value: 'EDITABLE_ONLY', label: t('workflow_form.vis_editable_only') },
  { value: 'CUSTOM', label: t('workflow_form.stage_custom') },
])

const labelVisModeOptions = computed(() => [
  { value: 'ALL', label: t('workflow_form.vis_all') },
  { value: 'CUSTOM', label: t('workflow_form.stage_custom') },
])

const labelToneOptions = computed(() => [
  { value: 'default' as const, label: t('workflow_form.label_tone_default') },
  { value: 'info' as const, label: t('workflow_form.label_tone_info') },
  { value: 'warn' as const, label: t('workflow_form.label_tone_warn') },
])

function touch() {
  emit('update:modelValue', [...fields.value])
}

function addField() {
  const keys = fields.value.map((f) => f.key)
  const next: WorkflowFormField = {
    key: generateFieldKey(keys, 'f'),
    label: '',
    type: 'TEXT',
    required: false,
    placeholder: '',
    options: [],
    show_in_summary: false,
  }
  emit('update:modelValue', [...fields.value, next])
}

function removeField(idx: number) {
  const next = fields.value.slice()
  next.splice(idx, 1)
  emit('update:modelValue', next)
}

function moveField(idx: number, delta: number) {
  const target = idx + delta
  if (target < 0 || target >= fields.value.length) return
  const next = fields.value.slice()
  const [item] = next.splice(idx, 1)
  next.splice(target, 0, item)
  emit('update:modelValue', next)
}

function onFieldTypeChange(f: WorkflowFormField, newType: WorkflowFieldType) {
  f.type = newType
  if ((newType === 'SELECT' || newType === 'CHECKBOX_GROUP') && !Array.isArray(f.options)) {
    f.options = []
  }
  if (newType === 'GRID') {
    if (!Array.isArray(f.columns) || f.columns.length === 0) {
      f.columns = [{ key: 'c_1', label: '', type: 'TEXT', required: false, options: [] }]
    }
    if (!f.max_rows) f.max_rows = GRID_DEFAULT_MAX_ROWS
    f.show_in_summary = false
  }
  if (newType === 'LABEL') {
    f.required = false
    f.show_in_summary = false
    delete f.editable_by
    if (f.content === undefined) f.content = ''
    if (!f.tone) f.tone = 'default'
    if (f.show_in_pdf === undefined) f.show_in_pdf = true
  }
  touch()
}

function getOptionsText(opts?: string[]): string {
  return Array.isArray(opts) ? opts.join('\n') : ''
}

function setFieldOptionsText(f: WorkflowFormField, text: string) {
  f.options = text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  touch()
}

function setColOptionsText(col: GridColumnDef, text: string) {
  col.options = text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  touch()
}

// GRID sub-columns helpers
function addGridColumn(f: WorkflowFormField) {
  if (!Array.isArray(f.columns)) f.columns = []
  if (f.columns.length >= GRID_MAX_COLUMNS) return
  const keys = f.columns.map((c) => c.key)
  f.columns.push({
    key: generateFieldKey(keys, 'c'),
    label: '',
    type: 'TEXT',
    required: false,
    options: [],
  })
  touch()
}

function removeGridColumn(f: WorkflowFormField, colIdx: number) {
  if (!Array.isArray(f.columns) || f.columns.length <= 1) return
  f.columns.splice(colIdx, 1)
  touch()
}

function moveGridColumn(f: WorkflowFormField, colIdx: number, delta: number) {
  if (!Array.isArray(f.columns)) return
  const target = colIdx + delta
  if (target < 0 || target >= f.columns.length) return
  const [col] = f.columns.splice(colIdx, 1)
  f.columns.splice(target, 0, col)
  touch()
}

function onColTypeChange(col: GridColumnDef, newType: GridColumnType) {
  col.type = newType
  if (newType === 'SELECT' && !Array.isArray(col.options)) {
    col.options = []
  }
  touch()
}

// Stage permission helpers (editable_by / visible_to)
// Track explicit UI mode per field object so selecting CUSTOM stays in CUSTOM even if only INITIATOR or 0 boxes are checked
const editModeMap = new WeakMap<WorkflowFormField, 'INITIATOR_ONLY' | 'ALL' | 'CUSTOM'>()
const visModeMap = new WeakMap<WorkflowFormField, 'ALL' | 'EDITABLE_ONLY' | 'CUSTOM'>()
const modeTick = ref(0)

function inferEditMode(f: WorkflowFormField): 'INITIATOR_ONLY' | 'ALL' | 'CUSTOM' {
  const arr = f.editable_by
  if (!Array.isArray(arr) || arr.length === 0) return 'INITIATOR_ONLY'
  if (arr.length === 1 && arr[0] === 'INITIATOR') return 'INITIATOR_ONLY'
  if (arr.includes('ALL')) return 'ALL'
  return 'CUSTOM'
}

function getEditMode(f: WorkflowFormField): 'INITIATOR_ONLY' | 'ALL' | 'CUSTOM' {
  void modeTick.value
  const existing = editModeMap.get(f)
  if (existing) return existing
  const inferred = inferEditMode(f)
  editModeMap.set(f, inferred)
  return inferred
}

function setEditMode(f: WorkflowFormField, mode: 'INITIATOR_ONLY' | 'ALL' | 'CUSTOM') {
  editModeMap.set(f, mode)
  if (mode === 'INITIATOR_ONLY') {
    delete f.editable_by
  } else if (mode === 'ALL') {
    f.editable_by = ['ALL']
  } else {
    if (!Array.isArray(f.editable_by) || f.editable_by.length === 0 || f.editable_by.includes('ALL')) {
      f.editable_by = ['INITIATOR']
    }
  }
  modeTick.value++
  touch()
}

function isStageEditable(f: WorkflowFormField, stage: string): boolean {
  return Array.isArray(f.editable_by) && f.editable_by.includes(stage)
}

function toggleStageEditable(f: WorkflowFormField, stage: string, checked: boolean) {
  editModeMap.set(f, 'CUSTOM')
  const set = new Set(Array.isArray(f.editable_by) ? f.editable_by : [])
  set.delete('ALL')
  if (checked) set.add(stage)
  else set.delete(stage)
  f.editable_by = Array.from(set)
  modeTick.value++
  touch()
}

function inferVisMode(f: WorkflowFormField): 'ALL' | 'EDITABLE_ONLY' | 'CUSTOM' {
  const arr = f.visible_to
  if (!Array.isArray(arr) || arr.length === 0 || arr.includes('ALL')) return 'ALL'
  if (arr.includes('EDITABLE_ONLY')) return 'EDITABLE_ONLY'
  return 'CUSTOM'
}

function getVisMode(f: WorkflowFormField): 'ALL' | 'EDITABLE_ONLY' | 'CUSTOM' {
  void modeTick.value
  const existing = visModeMap.get(f)
  if (existing) return existing
  const inferred = inferVisMode(f)
  visModeMap.set(f, inferred)
  return inferred
}

function setVisMode(f: WorkflowFormField, mode: 'ALL' | 'EDITABLE_ONLY' | 'CUSTOM') {
  visModeMap.set(f, mode)
  if (mode === 'ALL') {
    delete f.visible_to
  } else if (mode === 'EDITABLE_ONLY') {
    f.visible_to = ['EDITABLE_ONLY']
  } else {
    if (
      !Array.isArray(f.visible_to)
      || f.visible_to.length === 0
      || f.visible_to.includes('ALL')
      || f.visible_to.includes('EDITABLE_ONLY')
    ) {
      f.visible_to = ['INITIATOR']
    }
  }
  modeTick.value++
  touch()
}

function isStageVisible(f: WorkflowFormField, stage: string): boolean {
  return Array.isArray(f.visible_to) && f.visible_to.includes(stage)
}

function toggleStageVisible(f: WorkflowFormField, stage: string, checked: boolean) {
  visModeMap.set(f, 'CUSTOM')
  const set = new Set(Array.isArray(f.visible_to) ? f.visible_to : [])
  set.delete('ALL')
  set.delete('EDITABLE_ONLY')
  if (checked) set.add(stage)
  else set.delete(stage)
  f.visible_to = Array.from(set)
  modeTick.value++
  touch()
}
</script>

<template>
  <div class="wf-builder" data-testid="wf-form-builder">
    <div v-if="titleKey" class="wf-builder-header">
      <strong>{{ t(titleKey) }}</strong>
    </div>

    <div
      v-for="(f, idx) in fields"
      :key="idx"
      class="wf-builder-card"
      data-testid="wf-builder-field-card"
    >
      <div class="wf-row-main">
        <InputText
          v-model="f.label"
          :placeholder="t('workflow_form.label_placeholder')"
          size="small"
          style="flex: 2; min-width: 170px;"
          @update:model-value="touch"
        />
        <Select
          :model-value="f.type"
          :options="fieldTypeOptions"
          option-label="label"
          option-value="value"
          size="small"
          style="flex: 1.4; min-width: 165px;"
          @update:model-value="(val) => onFieldTypeChange(f, val)"
        />
        <InputText
          v-model="f.key"
          :placeholder="t('workflow_form.key_placeholder')"
          :title="t('workflow_form.key_hint')"
          size="small"
          style="flex: 1; min-width: 120px;"
          @update:model-value="touch"
        />
        <label v-if="f.type !== 'LABEL'" class="wf-inline-check">
          <Checkbox v-model="f.required" binary @update:model-value="touch" />
          <span>{{ t('workflow_form.required') }}</span>
        </label>
        <div class="wf-card-ops">
          <Button
            type="button"
            icon="pi pi-arrow-up"
            severity="secondary"
            text
            rounded
            size="small"
            :disabled="idx === 0"
            @click="moveField(idx, -1)"
          />
          <Button
            type="button"
            icon="pi pi-arrow-down"
            severity="secondary"
            text
            rounded
            size="small"
            :disabled="idx === fields.length - 1"
            @click="moveField(idx, 1)"
          />
          <Button
            type="button"
            icon="pi pi-trash"
            severity="danger"
            text
            rounded
            size="small"
            @click="removeField(idx)"
          />
        </div>
      </div>

      <!-- Type-specific options -->
      <div class="wf-row-sub">
        <div v-if="f.type === 'LABEL'" class="wf-label-editor">
          <Textarea
            v-model="f.content"
            :placeholder="t('workflow_form.label_content_placeholder')"
            rows="3"
            auto-resize
            maxlength="2000"
            style="width: 100%;"
            @update:model-value="touch"
          />
          <div class="wf-label-opts-row">
            <div class="wf-label-tone-wrap">
              <span class="wf-stage-label">{{ t('workflow_form.label_tone') }}</span>
              <Select
                :model-value="f.tone || 'default'"
                :options="labelToneOptions"
                option-label="label"
                option-value="value"
                size="small"
                style="width: 150px;"
                @update:model-value="(v) => { f.tone = v; touch() }"
              />
            </div>
            <label class="wf-inline-check">
              <Checkbox
                :model-value="f.show_in_pdf !== false"
                binary
                @update:model-value="(v) => { f.show_in_pdf = Boolean(v); touch() }"
              />
              <span>{{ t('workflow_form.label_show_in_pdf') }}</span>
            </label>
          </div>
          <small class="wf-label-help">{{ t('workflow_form.label_content_help') }}</small>
        </div>

        <InputText
          v-if="f.type === 'TEXT' || f.type === 'TEXTAREA'"
          v-model="f.placeholder"
          :placeholder="t('workflow_form.hint_placeholder')"
          size="small"
          style="flex: 1; min-width: 220px;"
          @update:model-value="touch"
        />

        <template v-if="f.type === 'NUMBER'">
          <InputText
            v-model="f.unit"
            :placeholder="t('workflow_form.unit_placeholder')"
            size="small"
            style="width: 170px;"
            @update:model-value="touch"
          />
          <InputNumber
            v-model="f.min"
            :placeholder="t('workflow_form.min_placeholder')"
            :max-fraction-digits="4"
            size="small"
            :input-style="{ width: '110px' }"
            @update:model-value="touch"
          />
          <InputNumber
            v-model="f.max"
            :placeholder="t('workflow_form.max_placeholder')"
            :max-fraction-digits="4"
            size="small"
            :input-style="{ width: '110px' }"
            @update:model-value="touch"
          />
        </template>

        <Textarea
          v-if="f.type === 'SELECT' || f.type === 'CHECKBOX_GROUP'"
          :model-value="getOptionsText(f.options)"
          :placeholder="t('workflow_form.options_placeholder')"
          rows="2"
          style="width: 100%; font-size: 0.85rem;"
          @update:model-value="(v) => setFieldOptionsText(f, String(v ?? ''))"
        />

        <label v-if="allowSummary && f.type !== 'GRID' && f.type !== 'LABEL'" class="wf-inline-check">
          <Checkbox v-model="f.show_in_summary" binary @update:model-value="touch" />
          <span class="wf-muted-sm">{{ t('workflow_form.show_in_summary') }}</span>
        </label>
      </div>

      <!-- GRID Nested Sub-Columns Builder (Teal Frame) -->
      <div v-if="f.type === 'GRID'" class="wf-grid-builder-box" data-testid="wf-grid-builder-box">
        <div class="wf-grid-builder-head">
          <strong><i class="pi pi-table" /> {{ t('workflow_form.grid_columns') }}</strong>
          <div class="wf-grid-maxrows">
            <label class="wf-muted-sm">{{ t('workflow_form.grid_max_rows') }}</label>
            <InputNumber
              v-model="f.max_rows"
              :min="1"
              :max="500"
              size="small"
              :input-style="{ width: '80px' }"
              @update:model-value="touch"
            />
          </div>
        </div>

        <div
          v-for="(col, cIdx) in f.columns || []"
          :key="cIdx"
          class="wf-grid-builder-col"
        >
          <div class="wf-row-main">
            <InputText
              v-model="col.label"
              :placeholder="t('workflow_form.grid_col_label_placeholder')"
              size="small"
              style="flex: 2; min-width: 140px;"
              @update:model-value="touch"
            />
            <Select
              :model-value="col.type"
              :options="gridColTypeOptions"
              option-label="label"
              option-value="value"
              size="small"
              style="flex: 1.2; min-width: 130px;"
              @update:model-value="(v) => onColTypeChange(col, v)"
            />
            <InputText
              v-model="col.key"
              :placeholder="t('workflow_form.grid_col_key_placeholder')"
              size="small"
              style="flex: 1; min-width: 100px;"
              @update:model-value="touch"
            />
            <label class="wf-inline-check">
              <Checkbox v-model="col.required" binary @update:model-value="touch" />
              <span>{{ t('workflow_form.required') }}</span>
            </label>
            <div class="wf-card-ops">
              <Button
                type="button"
                icon="pi pi-arrow-up"
                severity="secondary"
                text
                rounded
                size="small"
                :disabled="cIdx === 0"
                @click="moveGridColumn(f, cIdx, -1)"
              />
              <Button
                type="button"
                icon="pi pi-arrow-down"
                severity="secondary"
                text
                rounded
                size="small"
                :disabled="cIdx === (f.columns?.length || 1) - 1"
                @click="moveGridColumn(f, cIdx, 1)"
              />
              <Button
                type="button"
                icon="pi pi-trash"
                severity="danger"
                text
                rounded
                size="small"
                :disabled="(f.columns?.length || 0) <= 1"
                @click="removeGridColumn(f, cIdx)"
              />
            </div>
          </div>

          <div v-if="col.type === 'NUMBER' || col.type === 'SELECT'" class="wf-row-sub">
            <template v-if="col.type === 'NUMBER'">
              <InputText
                v-model="col.unit"
                :placeholder="t('workflow_form.unit_placeholder')"
                size="small"
                style="width: 170px;"
                @update:model-value="touch"
              />
              <InputNumber
                v-model="col.min"
                :placeholder="t('workflow_form.min_placeholder')"
                :max-fraction-digits="4"
                size="small"
                :input-style="{ width: '95px' }"
                @update:model-value="touch"
              />
              <InputNumber
                v-model="col.max"
                :placeholder="t('workflow_form.max_placeholder')"
                :max-fraction-digits="4"
                size="small"
                :input-style="{ width: '95px' }"
                @update:model-value="touch"
              />
            </template>
            <Textarea
              v-if="col.type === 'SELECT'"
              :model-value="getOptionsText(col.options)"
              :placeholder="t('workflow_form.options_placeholder')"
              rows="2"
              style="width: 100%; font-size: 0.82rem;"
              @update:model-value="(v) => setColOptionsText(col, String(v ?? ''))"
            />
          </div>
        </div>

        <Button
          type="button"
          :label="t('workflow_form.grid_add_column')"
          icon="pi pi-plus"
          severity="secondary"
          outlined
          size="small"
          :disabled="(f.columns?.length || 0) >= GRID_MAX_COLUMNS"
          @click="addGridColumn(f)"
        />
      </div>

      <!-- Stage Permissions (Main Form Only) -->
      <div v-if="allowStagePermissions" class="wf-stage-perms">
        <div v-if="f.type !== 'LABEL'" class="wf-stage-col">
          <label class="wf-stage-label">{{ t('workflow_form.editable_by') }}</label>
          <Select
            :model-value="getEditMode(f)"
            :options="editModeOptions"
            option-label="label"
            option-value="value"
            size="small"
            style="width: 100%;"
            @update:model-value="(v) => setEditMode(f, v)"
          />
          <div v-if="getEditMode(f) === 'CUSTOM'" class="wf-stage-checks">
            <label class="wf-inline-check">
              <Checkbox
                :model-value="isStageEditable(f, 'INITIATOR')"
                binary
                @update:model-value="(v) => toggleStageEditable(f, 'INITIATOR', Boolean(v))"
              />
              <span>{{ t('workflow_form.stage_initiator') }}</span>
            </label>
            <label v-for="(st, sIdx) in steps" :key="sIdx" class="wf-inline-check">
              <Checkbox
                :model-value="isStageEditable(f, `STEP:${sIdx + 1}`)"
                binary
                @update:model-value="(v) => toggleStageEditable(f, `STEP:${sIdx + 1}`, Boolean(v))"
              />
              <span>#{{ sIdx + 1 }} {{ st.name || '-' }}</span>
            </label>
          </div>
        </div>

        <div class="wf-stage-col">
          <label class="wf-stage-label">{{ t('workflow_form.visible_to') }}</label>
          <Select
            :model-value="getVisMode(f)"
            :options="f.type === 'LABEL' ? labelVisModeOptions : visModeOptions"
            option-label="label"
            option-value="value"
            size="small"
            style="width: 100%;"
            @update:model-value="(v) => setVisMode(f, v)"
          />
          <div v-if="getVisMode(f) === 'CUSTOM'" class="wf-stage-checks">
            <label class="wf-inline-check">
              <Checkbox
                :model-value="isStageVisible(f, 'INITIATOR')"
                binary
                @update:model-value="(v) => toggleStageVisible(f, 'INITIATOR', Boolean(v))"
              />
              <span>{{ t('workflow_form.stage_initiator') }}</span>
            </label>
            <label v-for="(st, sIdx) in steps" :key="sIdx" class="wf-inline-check">
              <Checkbox
                :model-value="isStageVisible(f, `STEP:${sIdx + 1}`)"
                binary
                @update:model-value="(v) => toggleStageVisible(f, `STEP:${sIdx + 1}`, Boolean(v))"
              />
              <span>#{{ sIdx + 1 }} {{ st.name || '-' }}</span>
            </label>
          </div>
        </div>
      </div>
    </div>

    <Button
      type="button"
      :label="t('workflow_form.add_field')"
      icon="pi pi-plus"
      severity="secondary"
      outlined
      size="small"
      data-testid="wf-builder-add-field-btn"
      @click="addField"
    />
  </div>
</template>

<style scoped>
.wf-builder-header {
  margin-bottom: 8px;
  font-size: 0.92rem;
}

.wf-row-main {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.wf-row-sub {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
}

.wf-inline-check {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.84rem;
  cursor: pointer;
  white-space: nowrap;
}

.wf-card-ops {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}

.wf-muted-sm {
  font-size: 0.82rem;
  color: var(--fbv-text-muted);
}

.wf-grid-builder-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
  font-size: 0.86rem;
}

.wf-grid-maxrows {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.wf-stage-perms {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed var(--fbv-border);
}

.wf-stage-col {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.wf-stage-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--fbv-text-muted);
}

.wf-stage-checks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 3px;
}

.wf-label-editor {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.wf-label-opts-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
}

.wf-label-tone-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.wf-label-help {
  color: var(--fbv-text-muted);
  font-size: 0.78rem;
}
</style>
