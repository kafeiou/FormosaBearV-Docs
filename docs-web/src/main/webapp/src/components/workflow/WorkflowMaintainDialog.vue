<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import Select from 'primevue/select'
import Checkbox from 'primevue/checkbox'
import Message from 'primevue/message'
import {
  deleteSilentDocumentFile,
  getRouteMaintainSnapshot,
  saveRouteMaintainSnapshot,
  uploadSilentDocumentFile,
  type RouteMaintainSnapshot,
} from '@/api/workflow'
import { extractApiError } from '@/api/client'
import { useDirectoryStore } from '@/stores/directory'
import { hydrateFormData, pad2, serializeFormData } from '@/utils/workflowForm'
import UserTargetPicker, { type SelectedTarget } from '@/components/UserTargetPicker.vue'
import WorkflowFormRenderer from './WorkflowFormRenderer.vue'

interface EditableMaintainModel {
  route_id: string
  document_id: string
  title: string
  description: string
  cancel_reason: string
  _createDateStr: string
  form_fields: NonNullable<RouteMaintainSnapshot['form_fields']>
  form_data: Record<string, unknown>
  steps: Array<{
    id: string
    name: string
    transition: string
    validator_username: string
    _endDateStr: string
    comment: string
    form_fields: NonNullable<RouteMaintainSnapshot['form_fields']>
    form_data: Record<string, unknown>
    reassign_logs: Array<{
      _atStr: string
      by: string
      from_type: string
      from_name: string
      to_type: string
      to_name: string
      reason: string
    }>
  }>
  files: Array<{ id: string; name: string; size: number }>
  audit_logs: Array<{
    id: string
    class_entity: string
    type: string
    _createDateStr: string
    username: string
    message: string
    delete: boolean
  }>
}

const props = defineProps<{
  visible: boolean
  routeId: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'saved', newTitle: string): void
}>()

const { t } = useI18n()
const directory = useDirectoryStore()

const dialogVisible = computed({
  get: () => props.visible,
  set: (v) => emit('update:visible', v),
})

const tab = ref<'form' | 'steps' | 'files' | 'logs'>('form')
const loading = ref(false)
const saving = ref(false)
const uploading = ref(false)
const errorMsg = ref('')
const model = ref<EditableMaintainModel | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

const transitions = ['APPROVED', 'VALIDATED', 'REJECTED', 'CANCELLED', 'SKIPPED']

function toDateTimeLocalStr(ts: number | null | undefined): string {
  if (!ts) return ''
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function fromDateTimeLocalStr(s: string): number | null {
  if (!s || !s.trim()) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d.getTime()
}

function getValidatorTarget(uname: string): SelectedTarget | null {
  if (!uname) return null
  const disp = directory.formatUserDisplay(uname)
  return {
    type: 'USER',
    name: uname,
    label: disp !== uname ? `${disp} (${uname})` : uname,
  }
}

function getReassignTarget(type: string, name: string): SelectedTarget | null {
  if (!name || name === 'UNASSIGNED') return null
  if (type === 'GROUP') {
    const disp = directory.formatGroupDisplay(name)
    return {
      type: 'GROUP',
      name,
      label: disp !== name ? `${disp} (${name})` : name,
    }
  }
  return getValidatorTarget(name)
}

function onValidatorChanged(
  s: EditableMaintainModel['steps'][number],
  sel: SelectedTarget | null,
) {
  const prevUsername = s.validator_username
  const nextUsername = sel?.name || ''
  s.validator_username = nextUsername
  if (nextUsername && s.reassign_logs.length > 0) {
    const last = s.reassign_logs[s.reassign_logs.length - 1]
    if (last && last.to_type !== 'GROUP' && (!prevUsername || last.to_name === prevUsername)) {
      last.to_type = 'USER'
      last.to_name = nextUsername
    }
  }
}

async function loadSnapshot() {
  if (!props.routeId) return
  loading.value = true
  errorMsg.value = ''
  tab.value = 'form'
  model.value = null
  try {
    await directory.ensureLoaded()
    const snap = await getRouteMaintainSnapshot(props.routeId)
    model.value = {
      route_id: snap.route_id,
      document_id: snap.document_id,
      title: snap.title || '',
      description: snap.description || '',
      cancel_reason: snap.cancel_reason || '',
      _createDateStr: toDateTimeLocalStr(snap.create_date),
      form_fields: snap.form_fields || [],
      form_data: hydrateFormData(snap.form_fields, snap.form_data),
      steps: (snap.steps || []).map((s) => ({
        id: s.id,
        name: s.name,
        transition: s.transition || 'APPROVED',
        validator_username: s.validator_username || '',
        _endDateStr: toDateTimeLocalStr(s.end_date),
        comment: s.comment || '',
        form_fields: s.form_fields || [],
        form_data: hydrateFormData(s.form_fields, s.form_data),
        reassign_logs: (s.reassign_logs || []).map((rl) => ({
          _atStr: toDateTimeLocalStr(rl.at),
          by: rl.by || '',
          from_type: rl.from_type || 'USER',
          from_name: rl.from_name || '',
          to_type: rl.to_type || 'USER',
          to_name: rl.to_name || '',
          reason: rl.reason || '',
        })),
      })),
      files: (snap.files || []).map((f) => ({ ...f })),
      audit_logs: (snap.audit_logs || []).map((l) => ({
        id: l.id,
        class_entity: l.class_entity,
        type: l.type,
        _createDateStr: toDateTimeLocalStr(l.create_date),
        username: l.username || '',
        message: l.message || '',
        delete: false,
      })),
    }
  } catch (err) {
    errorMsg.value = extractApiError(err).message
  } finally {
    loading.value = false
  }
}

async function uploadSilentFile() {
  const input = fileInputRef.value
  const file = input?.files?.[0]
  if (!file || !model.value) return
  uploading.value = true
  errorMsg.value = ''
  try {
    const resp = await uploadSilentDocumentFile(model.value.document_id, file)
    model.value.files.push({
      id: resp.id,
      name: file.name,
      size: resp.size || file.size,
    })
    if (input) input.value = ''
  } catch (err) {
    errorMsg.value = extractApiError(err).message
  } finally {
    uploading.value = false
  }
}

async function removeSilentFile(fileId: string, idx: number) {
  if (!model.value) return
  try {
    await deleteSilentDocumentFile(fileId)
    model.value.files.splice(idx, 1)
  } catch (err) {
    errorMsg.value = extractApiError(err).message
  }
}

async function handleSave() {
  if (!model.value || saving.value) return
  saving.value = true
  errorMsg.value = ''
  try {
    const m = model.value
    const body = {
      title: m.title,
      description: m.description,
      cancel_reason: m.cancel_reason,
      create_date: fromDateTimeLocalStr(m._createDateStr),
      form_data:
        m.form_fields.length > 0 ? serializeFormData(m.form_fields, m.form_data) : null,
      steps: m.steps.map((s) => ({
        id: s.id,
        transition: s.transition,
        validator_username: s.validator_username || '',
        end_date: fromDateTimeLocalStr(s._endDateStr),
        comment: s.comment || '',
        form_data:
          s.form_fields.length > 0 ? serializeFormData(s.form_fields, s.form_data) : null,
        reassign_logs: s.reassign_logs.map((rl) => ({
          at: fromDateTimeLocalStr(rl._atStr) ?? Date.now(),
          by: rl.by || '',
          from_type: rl.from_type || 'USER',
          from_name: rl.from_name || '',
          to_type: rl.to_type || 'USER',
          to_name: rl.to_name || '',
          reason: rl.reason || '',
        })),
      })),
      audit_logs: m.audit_logs.map((l) => ({
        id: l.id,
        create_date: fromDateTimeLocalStr(l._createDateStr),
        username: l.username || '',
        message: l.message || '',
        delete: Boolean(l.delete),
      })),
    }
    await saveRouteMaintainSnapshot(props.routeId, body)
    dialogVisible.value = false
    emit('saved', m.title)
  } catch (err) {
    errorMsg.value = extractApiError(err).message
  } finally {
    saving.value = false
  }
}

watch(
  () => [props.visible, props.routeId],
  ([vis]) => {
    if (vis) void loadSnapshot()
  },
)
</script>

<template>
  <Dialog
    v-model:visible="dialogVisible"
    modal
    :closable="!saving"
    :header="t('edit')"
    :style="{ width: '56rem', maxWidth: '96vw' }"
  >
    <Message v-if="errorMsg" severity="error" closable @close="errorMsg = ''">
      {{ errorMsg }}
    </Message>

    <div v-if="loading" class="mt-loading">
      <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
    </div>

    <div v-else-if="model" class="mt-body">
      <div class="mt-tabs">
        <button type="button" class="mt-tab" :class="{ active: tab === 'form' }" @click="tab = 'form'">
          {{ t('document.view.content.content') }}
        </button>
        <button type="button" class="mt-tab" :class="{ active: tab === 'steps' }" @click="tab = 'steps'">
          {{ t('document.view.workflow.workflow') }} ({{ model.steps.length }})
        </button>
        <button type="button" class="mt-tab" :class="{ active: tab === 'files' }" @click="tab = 'files'">
          {{ t('workflow_center.quick_start_files') }} ({{ model.files.length }})
        </button>
        <button type="button" class="mt-tab" :class="{ active: tab === 'logs' }" @click="tab = 'logs'">
          {{ t('document.view.activity.activity') }} ({{ model.audit_logs.length }})
        </button>
      </div>

      <!-- Form Tab -->
      <div v-if="tab === 'form'" class="mt-stack">
        <div class="mt-field">
          <label>{{ t('document.title') }}</label>
          <InputText v-model="model.title" maxlength="100" size="small" />
        </div>
        <div class="mt-grid2">
          <div class="mt-field">
            <label>{{ t('document.creation_date') }}</label>
            <input v-model="model._createDateStr" type="datetime-local" class="mt-native-input" />
          </div>
          <div class="mt-field">
            <label>{{ t('document.view.workflow.cancel_reason_label') }}</label>
            <InputText v-model="model.cancel_reason" maxlength="500" size="small" />
          </div>
        </div>
        <div class="mt-field">
          <label>{{ t('workflow_center.quick_start_description') }}</label>
          <Textarea v-model="model.description" rows="3" maxlength="4000" />
        </div>
        <WorkflowFormRenderer
          v-if="model.form_fields.length > 0"
          v-model="model.form_data"
          :fields="model.form_fields"
          :readonly="false"
        />
      </div>

      <!-- Steps Tab -->
      <div v-else-if="tab === 'steps'" class="mt-stack">
        <div v-for="(s, idx) in model.steps" :key="s.id" class="mt-step-card">
          <div class="mt-step-head"><strong>#{{ idx + 1 }} {{ s.name }}</strong></div>
          <div class="mt-grid3">
            <div class="mt-field">
              <label>Transition</label>
              <Select v-model="s.transition" :options="transitions" size="small" />
            </div>
            <div class="mt-field">
              <label>Validator</label>
              <UserTargetPicker
                mode="user"
                :model-value="getValidatorTarget(s.validator_username)"
                @update:model-value="(sel) => onValidatorChanged(s, sel)"
              />
            </div>
            <div class="mt-field">
              <label>Date</label>
              <input v-model="s._endDateStr" type="datetime-local" class="mt-native-input" />
            </div>
          </div>
          <div class="mt-field" style="margin-top: 8px;">
            <label>Comment</label>
            <Textarea v-model="s.comment" rows="2" maxlength="500" />
          </div>
          <div v-if="s.form_fields.length > 0" style="margin-top: 8px;">
            <WorkflowFormRenderer
              v-model="s.form_data"
              :fields="s.form_fields"
              :readonly="false"
              :compact="true"
            />
          </div>
          <div v-if="s.reassign_logs.length > 0" class="mt-reassign-section" data-testid="mt-reassign-section">
            <div class="mt-reassign-head">
              <strong>[{{ t('workflow_reassign.log_badge') }}] ({{ s.reassign_logs.length }})</strong>
              <Button
                type="button"
                icon="pi pi-trash"
                :label="t('delete')"
                severity="danger"
                text
                size="small"
                @click="s.reassign_logs = []"
              />
            </div>
            <div
              v-for="(rl, rIdx) in s.reassign_logs"
              :key="rIdx"
              class="mt-reassign-card"
            >
              <div class="mt-grid3">
                <div class="mt-field">
                  <label>From</label>
                  <UserTargetPicker
                    mode="both"
                    :model-value="getReassignTarget(rl.from_type, rl.from_name)"
                    @update:model-value="(sel) => { rl.from_type = sel?.type || 'USER'; rl.from_name = sel?.name || '' }"
                  />
                </div>
                <div class="mt-field">
                  <label>To</label>
                  <UserTargetPicker
                    mode="both"
                    :model-value="getReassignTarget(rl.to_type, rl.to_name)"
                    @update:model-value="(sel) => { rl.to_type = sel?.type || 'USER'; rl.to_name = sel?.name || '' }"
                  />
                </div>
                <div class="mt-field">
                  <label>Date</label>
                  <div style="display: flex; gap: 4px; align-items: center;">
                    <input v-model="rl._atStr" type="datetime-local" class="mt-native-input" style="flex: 1;" />
                    <Button
                      type="button"
                      icon="pi pi-times"
                      severity="danger"
                      text
                      size="small"
                      @click="s.reassign_logs.splice(rIdx, 1)"
                    />
                  </div>
                </div>
              </div>
              <div class="mt-field" style="margin-top: 6px;">
                <InputText v-model="rl.reason" maxlength="500" size="small" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Files Tab -->
      <div v-else-if="tab === 'files'" class="mt-stack">
        <div class="mt-upload-row">
          <input ref="fileInputRef" type="file" />
          <Button
            type="button"
            :label="t('workflow_center.quick_start_upload_btn')"
            icon="pi pi-upload"
            size="small"
            :loading="uploading"
            @click="uploadSilentFile"
          />
        </div>
        <table class="mt-table">
          <tbody>
            <tr v-if="model.files.length === 0">
              <td class="mt-muted" style="text-align: center;">-</td>
            </tr>
            <tr v-for="(f, idx) in model.files" :key="f.id">
              <td>{{ f.name }} <small class="mt-muted">({{ f.size }} B)</small></td>
              <td style="width: 60px; text-align: center;">
                <Button
                  type="button"
                  icon="pi pi-trash"
                  severity="danger"
                  text
                  size="small"
                  @click="removeSilentFile(f.id, idx)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Audit Logs Tab -->
      <div v-else-if="tab === 'logs'" class="mt-table-wrap">
        <table class="mt-table">
          <thead>
            <tr>
              <th>Entity</th>
              <th>Type</th>
              <th>Date</th>
              <th>User</th>
              <th>Message</th>
              <th>Del</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in model.audit_logs" :key="l.id" :class="{ 'mt-del-row': l.delete }">
              <td>{{ l.class_entity }}</td>
              <td>{{ l.type }}</td>
              <td>
                <input v-model="l._createDateStr" type="datetime-local" class="mt-native-input" :disabled="l.delete" />
              </td>
              <td><InputText v-model="l.username" size="small" :disabled="l.delete" style="width: 110px;" /></td>
              <td><InputText v-model="l.message" size="small" :disabled="l.delete" style="width: 100%;" /></td>
              <td style="text-align: center;"><Checkbox v-model="l.delete" binary /></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <template #footer>
      <Button type="button" :label="t('cancel')" severity="secondary" outlined @click="dialogVisible = false" />
      <Button type="button" :label="t('save')" icon="pi pi-save" :loading="saving" :disabled="loading || !model" @click="handleSave" />
    </template>
  </Dialog>
</template>

<style scoped>
.mt-loading {
  text-align: center;
  padding: 28px;
  color: var(--fbv-text-muted);
}

.mt-tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--fbv-border);
  margin-bottom: 12px;
}

.mt-tab {
  border: 0;
  background: transparent;
  padding: 7px 12px;
  cursor: pointer;
  font-weight: 500;
  color: var(--fbv-text-muted);
  border-bottom: 2px solid transparent;
  font-family: inherit;
}

.mt-tab.active {
  color: var(--p-primary-color);
  border-bottom-color: var(--p-primary-color);
}

.mt-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mt-grid2 {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
}

.mt-grid3 {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 8px;
}

.mt-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mt-field label {
  font-size: 0.82rem;
  font-weight: 600;
}

.mt-step-card {
  border: 1px solid var(--fbv-border);
  border-radius: 6px;
  padding: 10px;
  background: var(--fbv-surface-alt);
}

.mt-step-head {
  margin-bottom: 8px;
}

.mt-native-input {
  width: 100%;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--fbv-border);
  background: var(--fbv-surface);
  color: var(--fbv-text);
  font-family: inherit;
  font-size: 0.84rem;
}

.mt-upload-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.mt-table-wrap {
  overflow-x: auto;
}

.mt-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.82rem;
}

.mt-table th,
.mt-table td {
  padding: 6px;
  border: 1px solid var(--fbv-border);
  text-align: left;
}

.mt-del-row {
  opacity: 0.55;
  background: rgba(220, 38, 38, 0.08);
}

.mt-muted {
  color: var(--fbv-text-muted);
}

.mt-reassign-section {
  margin-top: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px dashed #f59e0b;
  background: rgba(245, 158, 11, 0.06);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mt-reassign-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.82rem;
}

.mt-reassign-card {
  padding: 8px;
  border-radius: 5px;
  border: 1px solid var(--fbv-border);
  background: var(--fbv-surface);
}
</style>
