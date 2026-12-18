<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import Select from 'primevue/select'
import Checkbox from 'primevue/checkbox'
import Message from 'primevue/message'
import {
  listRouteModels,
  quickStartRoute,
  type RouteModelItem,
  type WorkflowFormField,
} from '@/api/workflow'
import { uploadFile } from '@/api/file'
import { listTags, type TagItem } from '@/api/tag'
import { extractApiError } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import { useDirectoryStore } from '@/stores/directory'
import { useWorkspaceStore } from '@/stores/workspace'
import {
  filterInitiatorFields,
  hydrateFormData,
  serializeFormData,
  translateWorkflowError,
  validateWorkflowForm,
} from '@/utils/workflowForm'
import WorkflowPicker from './WorkflowPicker.vue'
import WorkflowFormRenderer from './WorkflowFormRenderer.vue'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'started', documentId?: string): void
}>()

const { t } = useI18n()
const router = useRouter()
const authStore = useAuthStore()
const directory = useDirectoryStore()
const workspaceStore = useWorkspaceStore()

const dialogVisible = computed({
  get: () => props.visible,
  set: (v) => emit('update:visible', v),
})

const loading = ref(false)
const submitting = ref(false)
const uploading = ref(false)
const errorMsg = ref('')
const pickingModel = ref(true)

const routeModels = ref<RouteModelItem[]>([])
const availableTags = ref<TagItem[]>([])
const uploadedFiles = ref<Array<{ id: string; name: string }>>([])
const selectedTagIds = ref<string[]>([])
const fileInputRef = ref<HTMLInputElement | null>(null)

const form = reactive({
  routeModelId: '',
  title: '',
  description: '',
  departmentGroupId: '',
})

const formData = ref<Record<string, unknown>>({})

const selectedModel = computed(
  () => routeModels.value.find((m) => m.id === form.routeModelId) || null,
)
const selectedModelFields = computed<WorkflowFormField[]>(() =>
  selectedModel.value?.form_fields
    ? filterInitiatorFields(JSON.parse(JSON.stringify(selectedModel.value.form_fields)))
    : [],
)
const selectedModelHeader = computed(() => selectedModel.value?.header || '')
const selectedModelFooter = computed(() => selectedModel.value?.footer || '')
const selectedModelRequireFiles = computed(() => Boolean(selectedModel.value?.require_files))
const selectedModelUsesDept = computed(() => Boolean(selectedModel.value?.uses_department_manager))

const userDepartments = computed(() => authStore.user?.departments || [])
const deptOptions = computed(() =>
  userDepartments.value.map((d) => ({
    value: d.id,
    label: directory.formatGroupDisplay(d.name, d.display_names),
  })),
)

const isDescriptionEmpty = computed(() => {
  const plain = (form.description || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').trim()
  return plain.length === 0
})

const canSubmit = computed(() => {
  if (pickingModel.value || !form.routeModelId || !form.title.trim()) return false
  if (selectedModelUsesDept.value && userDepartments.value.length >= 2 && !form.departmentGroupId) {
    return false
  }
  if (selectedModelRequireFiles.value && uploadedFiles.value.length === 0) return false
  if (selectedModelFields.value.length === 0 && isDescriptionEmpty.value) return false
  return !uploading.value && !submitting.value
})

watch(
  () => form.routeModelId,
  () => {
    form.departmentGroupId = ''
    formData.value = hydrateFormData(selectedModelFields.value, {})
    errorMsg.value = ''
  },
)

function resetState() {
  form.routeModelId = ''
  form.title = ''
  form.description = ''
  form.departmentGroupId = ''
  formData.value = {}
  uploadedFiles.value = []
  selectedTagIds.value = []
  pickingModel.value = true
  errorMsg.value = ''
}

async function initData() {
  resetState()
  loading.value = true
  try {
    const [, models, tags] = await Promise.all([
      directory.ensureLoaded(),
      listRouteModels({ sort_column: 1, asc: true }),
      listTags().catch(() => [] as TagItem[]),
    ])
    routeModels.value = models
    availableTags.value = tags.filter((tg) => tg.writable !== false && !tg.is_container)
  } catch (err) {
    errorMsg.value = extractApiError(err).message
  } finally {
    loading.value = false
  }
}

function triggerFileSelect() {
  fileInputRef.value?.click()
}

async function onFilesChosen(ev: Event) {
  const input = ev.target as HTMLInputElement
  const files = input.files ? Array.from(input.files) : []
  input.value = ''
  if (files.length === 0) return
  uploading.value = true
  errorMsg.value = ''
  try {
    for (const file of files) {
      const resp = await uploadFile(file)
      if (resp?.id) {
        uploadedFiles.value.push({ id: resp.id, name: file.name })
      }
    }
  } catch (err) {
    errorMsg.value = extractApiError(err).message || t('workflow_center.quick_start_upload_error')
  } finally {
    uploading.value = false
  }
}

function removeUploadedFile(idx: number) {
  uploadedFiles.value.splice(idx, 1)
  if (uploadedFiles.value.length === 0) {
    selectedTagIds.value = []
  }
}

function toggleTag(tagId: string, checked: boolean) {
  if (uploadedFiles.value.length === 0) return
  if (checked) {
    if (!selectedTagIds.value.includes(tagId)) selectedTagIds.value.push(tagId)
  } else {
    selectedTagIds.value = selectedTagIds.value.filter((id) => id !== tagId)
  }
}

async function handleSubmit() {
  if (!canSubmit.value) return
  const formErr = validateWorkflowForm(selectedModelFields.value, formData.value, t)
  if (formErr) {
    errorMsg.value = formErr
    return
  }
  submitting.value = true
  errorMsg.value = ''
  try {
    const payload: Parameters<typeof quickStartRoute>[0] = {
      routeModelId: form.routeModelId,
      title: form.title.trim(),
    }
    if (!isDescriptionEmpty.value) {
      payload.description = form.description.trim()
    }
    if (selectedModelFields.value.length > 0) {
      payload.formData = serializeFormData(selectedModelFields.value, formData.value)
    }
    if (selectedModelUsesDept.value && userDepartments.value.length >= 2 && form.departmentGroupId) {
      payload.departmentGroupId = form.departmentGroupId
    }
    if (uploadedFiles.value.length > 0) {
      payload.files = uploadedFiles.value.map((f) => f.id).join(',')
      if (selectedTagIds.value.length > 0) {
        payload.tags = selectedTagIds.value.join(',')
      }
    }
    const resp = await quickStartRoute(payload)
    await workspaceStore.refreshWorkflowBadge()
    dialogVisible.value = false
    emit('started', resp?.document_id)
    if (resp?.document_id) {
      await router.push({
        name: 'workflow-document-view-tab',
        params: { id: resp.document_id, tab: 'workflow' },
      })
    }
  } catch (err) {
    errorMsg.value = translateWorkflowError(
      err,
      'workflow_center.quick_start_error',
      t,
      selectedModelFields.value,
    )
  } finally {
    submitting.value = false
  }
}

watch(
  () => props.visible,
  (vis) => {
    if (vis) void initData()
  },
)
</script>

<template>
  <Dialog
    v-model:visible="dialogVisible"
    modal
    :closable="!submitting"
    :header="t('workflow_center.quick_start_title')"
    :style="{ width: '54rem', maxWidth: '96vw' }"
    data-testid="wf-quick-start-dialog"
  >
    <div v-if="loading" class="qs-loading">
      <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
    </div>

    <div v-else class="qs-body">
      <Message v-if="errorMsg" severity="error" closable @close="errorMsg = ''">
        {{ errorMsg }}
      </Message>

      <div class="qs-field">
        <label>{{ t('workflow_center.quick_start_model') }} <span class="qs-req">*</span></label>
        <WorkflowPicker
          v-model:selected-id="form.routeModelId"
          v-model:picking="pickingModel"
          :models="routeModels"
        />
      </div>

      <template v-if="!pickingModel && form.routeModelId">
        <div v-if="selectedModelHeader" class="wf-header-banner">{{ selectedModelHeader }}</div>

        <div class="qs-field">
          <label>{{ t('workflow_center.quick_start_doc_title') }} <span class="qs-req">*</span></label>
          <InputText
            v-model="form.title"
            maxlength="100"
            :placeholder="t('workflow_center.quick_start_doc_title_placeholder')"
            data-testid="wf-qs-title"
          />
        </div>

        <div v-if="selectedModelUsesDept && userDepartments.length >= 2" class="qs-field">
          <label>
            <i class="pi pi-building" /> {{ t('workflow_center.applicant_department') }}
            <span class="qs-req">*</span>
          </label>
          <Select
            v-model="form.departmentGroupId"
            :options="deptOptions"
            option-label="label"
            option-value="value"
            :placeholder="t('workflow_center.applicant_department_placeholder')"
            size="small"
          />
        </div>

        <WorkflowFormRenderer
          v-if="selectedModelFields.length > 0"
          v-model="formData"
          :fields="selectedModelFields"
          :readonly="false"
        />

        <div class="qs-field">
          <label>
            {{ t('workflow_center.quick_start_description') }}
            <span v-if="selectedModelFields.length === 0" class="qs-req">*</span>
          </label>
          <Textarea
            v-model="form.description"
            rows="3"
            maxlength="4000"
            :placeholder="t('workflow_center.quick_start_description_placeholder')"
            data-testid="wf-qs-description"
          />
        </div>

        <!-- Files Upload -->
        <div class="qs-field">
          <label>
            {{ t('workflow_center.quick_start_files') }}
            <span v-if="selectedModelRequireFiles" class="qs-req">*</span>
          </label>
          <div class="qs-upload-bar">
            <Button
              type="button"
              :label="t('workflow_center.quick_start_upload_btn')"
              icon="pi pi-upload"
              severity="secondary"
              outlined
              size="small"
              :loading="uploading"
              :disabled="submitting"
              data-testid="wf-qs-upload-btn"
              @click="triggerFileSelect"
            />
            <input
              ref="fileInputRef"
              type="file"
              multiple
              style="display: none;"
              @change="onFilesChosen"
            />
            <span v-if="!selectedModelRequireFiles" class="qs-muted">
              {{ t('workflow_center.quick_start_files_hint') }}
            </span>
            <span v-else-if="uploadedFiles.length === 0" class="qs-warn">
              <i class="pi pi-exclamation-circle" /> {{ t('workflow_error.route_files_required') }}
            </span>
          </div>
          <ul v-if="uploadedFiles.length > 0" class="qs-file-list">
            <li v-for="(f, idx) in uploadedFiles" :key="f.id" class="qs-file-item">
              <span><i class="pi pi-file" /> {{ f.name }}</span>
              <Button
                type="button"
                icon="pi pi-times"
                severity="danger"
                text
                rounded
                size="small"
                @click="removeUploadedFile(idx)"
              />
            </li>
          </ul>
        </div>

        <!-- Writable Tags (Locked until >= 1 file uploaded) -->
        <div v-if="availableTags.length > 0" class="qs-field">
          <label :class="{ 'qs-muted': uploadedFiles.length === 0 }">
            {{ t('workflow_center.quick_start_tags') }}
            <i
              class="pi pi-info-circle qs-muted"
              v-tooltip.top="t('workflow_center.quick_start_tags_hint')"
            />
          </label>
          <div v-if="uploadedFiles.length === 0" class="qs-muted">
            <i class="pi pi-lock" /> {{ t('workflow_center.quick_start_tags_require_file') }}
          </div>
          <div class="qs-tags-box" :class="{ disabled: uploadedFiles.length === 0 }">
            <label v-for="tg in availableTags" :key="tg.id" class="qs-tag-check">
              <Checkbox
                :model-value="selectedTagIds.includes(tg.id)"
                binary
                :disabled="uploadedFiles.length === 0"
                @update:model-value="(v) => toggleTag(tg.id, Boolean(v))"
              />
              <span class="qs-tag-pill" :style="{ backgroundColor: tg.color || '#64748b' }">
                {{ tg.name }}
              </span>
            </label>
          </div>
        </div>

        <div v-if="selectedModelFooter" class="wf-footer-banner">{{ selectedModelFooter }}</div>
      </template>
    </div>

    <template #footer>
      <Button
        type="button"
        :label="t('cancel')"
        severity="secondary"
        outlined
        :disabled="submitting"
        @click="dialogVisible = false"
      />
      <Button
        v-if="!pickingModel && form.routeModelId"
        type="button"
        :label="t('workflow_center.quick_start_submit')"
        icon="pi pi-send"
        :loading="submitting"
        :disabled="!canSubmit"
        data-testid="wf-qs-submit-btn"
        @click="handleSubmit"
      />
    </template>
  </Dialog>
</template>

<style scoped>
.qs-loading {
  text-align: center;
  padding: 28px;
  color: var(--fbv-text-muted);
}

.qs-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.qs-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.qs-field > label {
  font-size: 0.88rem;
  font-weight: 600;
}

.qs-req {
  color: #dc2626;
}

.qs-muted {
  font-size: 0.82rem;
  color: var(--fbv-text-muted);
}

.qs-warn {
  font-size: 0.82rem;
  color: #d97706;
}

.qs-upload-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.qs-file-list {
  list-style: none;
  margin: 4px 0 0;
  padding: 0;
  border: 1px solid var(--fbv-border);
  border-radius: 6px;
}

.qs-file-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 10px;
  border-bottom: 1px solid var(--fbv-border);
  font-size: 0.86rem;
}

.qs-file-item:last-child {
  border-bottom: 0;
}

.qs-tags-box {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 8px 10px;
  border: 1px solid var(--fbv-border);
  border-radius: 6px;
  background: var(--fbv-surface-alt);
}

.qs-tags-box.disabled {
  opacity: 0.55;
}

.qs-tag-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.qs-tag-pill {
  color: #fff;
  font-size: 0.78rem;
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 500;
}
</style>
