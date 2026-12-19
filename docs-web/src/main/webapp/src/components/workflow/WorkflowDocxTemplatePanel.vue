<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import {
  buildRouteModelTemplatePreviewUrl,
  buildRouteModelTemplateStarterUrl,
  deleteRouteModelDocxTemplate,
  inspectRouteModelDocxTemplate,
  uploadRouteModelDocxTemplate,
  type DocxTemplateInspection,
  type RouteModelStep,
  type WorkflowFormField,
} from '@/api/workflow'
import { useToast } from 'primevue/usetoast'

const MAX_BYTES = 100 * 1024 * 1024 // 100 MB

const props = defineProps<{
  modelId: string | null
  templateId: string
  templateName: string
  appendHistory: boolean
  formFields: WorkflowFormField[]
  steps: RouteModelStep[]
}>()

const emit = defineEmits<{
  (e: 'update:templateId', v: string): void
  (e: 'update:templateName', v: string): void
  (e: 'update:appendHistory', v: boolean): void
}>()

const { t } = useI18n()
const toast = useToast()

const fileInputRef = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const deleting = ref(false)
const inspecting = ref(false)
const inspection = ref<DocxTemplateInspection | null>(null)
const showCheatSheet = ref(false)

const hasTemplate = computed(() => Boolean(props.templateId))

const localAppendHistory = computed({
  get: () => props.appendHistory,
  set: (v: boolean) => emit('update:appendHistory', v),
})

interface PlaceholderItem {
  label: string
  code: string
}

const sysPlaceholders = computed<PlaceholderItem[]>(() => [
  { label: t('workflow.docx_ph_doc_title'), code: '{{sys.doc_title}}' },
  { label: t('workflow.docx_ph_route_name'), code: '{{sys.route_name}}' },
  { label: t('workflow.docx_ph_case_id'), code: '{{sys.case_id}}' },
  { label: t('workflow.docx_ph_initiator_name'), code: '{{sys.initiator_name}}' },
  { label: t('workflow.docx_ph_initiator_dept'), code: '{{sys.initiator_dept}}' },
  { label: t('workflow.docx_ph_initiator_title'), code: '{{sys.initiator_title}}' },
  { label: t('workflow.docx_ph_start_date'), code: '{{sys.start_date}}' },
  { label: t('workflow.docx_ph_start_datetime'), code: '{{sys.start_datetime}}' },
  { label: t('workflow.docx_ph_end_date'), code: '{{sys.end_date}}' },
  { label: t('workflow.docx_ph_status'), code: '{{sys.status}}' },
  { label: t('workflow.docx_ph_header'), code: '{{sys.header}}' },
  { label: t('workflow.docx_ph_footer'), code: '{{sys.footer}}' },
])

const formPlaceholders = computed<PlaceholderItem[]>(() => {
  const list: PlaceholderItem[] = []
  for (const f of props.formFields || []) {
    if (!f.key || f.type === 'LABEL') continue
    if (f.type === 'GRID') {
      const colTags = (f.columns || [])
        .filter((c) => c.key)
        .map((c) => `{{${c.key}}}`)
        .join(' | ')
      list.push({
        label: `${f.label || f.key} (${t('workflow.docx_ph_grid_loop')})`,
        code: `{{#form.${f.key}}}${colTags || '{{col}}'}{{/form.${f.key}}}`,
      })
      for (const c of f.columns || []) {
        if (!c.key) continue
        list.push({
          label: `${f.label || f.key} → ${c.label || c.key} (${t('workflow.docx_ph_grid_fixed')})`,
          code: `{{form.${f.key}.1.${c.key}}}`,
        })
      }
    } else {
      list.push({
        label: f.label || f.key,
        code: `{{form.${f.key}}}`,
      })
      if ((f.type === 'SELECT' || f.type === 'CHECKBOX_GROUP') && f.options?.length) {
        for (const opt of f.options.slice(0, 6)) {
          if (!opt) continue
          list.push({
            label: `${f.label || f.key} ☑/☐ ${opt}`,
            code: `{{form.${f.key}.check:${opt}}}`,
          })
        }
      }
    }
  }
  return list
})

const stepPlaceholders = computed<PlaceholderItem[]>(() => {
  const list: PlaceholderItem[] = []
  ;(props.steps || []).forEach((s, idx) => {
    const n = idx + 1
    const sLabel = s.name || `#${n}`
    list.push({ label: `${sLabel} - ${t('workflow.docx_ph_step_signer')}`, code: `{{step.${n}.signer}}` })
    list.push({ label: `${sLabel} - ${t('workflow.docx_ph_step_date')}`, code: `{{step.${n}.date}}` })
    list.push({ label: `${sLabel} - ${t('workflow.docx_ph_step_action')}`, code: `{{step.${n}.action}}` })
    list.push({ label: `${sLabel} - ${t('workflow.docx_ph_step_comment')}`, code: `{{step.${n}.comment}}` })
  })
  list.push({
    label: t('workflow.docx_ph_steps_loop'),
    code: '{{#steps}}{{step_name}} | {{signer}} | {{action}} | {{datetime}} | {{comment}}{{/steps}}',
  })
  return list
})

watch(
  () => [props.modelId, props.templateId] as const,
  async ([mid, tid]) => {
    if (mid && tid) {
      await runInspect()
    } else {
      inspection.value = null
    }
  },
  { immediate: true },
)

async function runInspect() {
  if (!props.modelId || !props.templateId) return
  inspecting.value = true
  try {
    const res = await inspectRouteModelDocxTemplate(props.modelId)
    inspection.value = res.inspection
  } catch {
    inspection.value = null
  } finally {
    inspecting.value = false
  }
}

function triggerFileSelect() {
  fileInputRef.value?.click()
}

async function onFileSelected(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !props.modelId) return
  if (!file.name.toLowerCase().endsWith('.docx')) {
    toast.add({ severity: 'warn', summary: t('workflow.docx_only_error'), life: 3500 })
    return
  }
  if (file.size > MAX_BYTES) {
    toast.add({ severity: 'warn', summary: t('workflow.docx_size_limit_error'), life: 3500 })
    return
  }
  uploading.value = true
  try {
    const res = await uploadRouteModelDocxTemplate(props.modelId, file, props.appendHistory)
    emit('update:templateId', res.docx_template_id)
    emit('update:templateName', res.docx_template_name)
    emit('update:appendHistory', res.docx_append_history)
    inspection.value = res.inspection
    toast.add({ severity: 'success', summary: t('workflow.docx_upload_success'), life: 3000 })
  } catch (err: unknown) {
    toast.add({
      severity: 'error',
      summary: err instanceof Error ? err.message : t('workflow.docx_upload_error'),
      life: 4000,
    })
  } finally {
    uploading.value = false
  }
}

async function onRemoveTemplate() {
  if (!props.modelId) return
  deleting.value = true
  try {
    await deleteRouteModelDocxTemplate(props.modelId)
    emit('update:templateId', '')
    emit('update:templateName', '')
    inspection.value = null
    toast.add({ severity: 'success', summary: t('workflow.docx_delete_success'), life: 3000 })
  } catch (err: unknown) {
    toast.add({
      severity: 'error',
      summary: err instanceof Error ? err.message : t('workflow.docx_delete_error'),
      life: 4000,
    })
  } finally {
    deleting.value = false
  }
}

function wrapToken(tok: string): string {
  return `{{${tok}}}`
}

function openPreview(format: 'pdf' | 'docx') {
  if (!props.modelId || !props.templateId) return
  const url = buildRouteModelTemplatePreviewUrl(props.modelId, format, props.appendHistory)
  window.open(url, '_blank', 'noopener,noreferrer')
}

function downloadStarter() {
  if (!props.modelId) return
  const url = buildRouteModelTemplateStarterUrl(props.modelId)
  window.open(url, '_blank', 'noopener,noreferrer')
}

async function copyCode(code: string) {
  try {
    await navigator.clipboard.writeText(code)
    toast.add({ severity: 'success', summary: t('workflow.docx_placeholder_copied'), life: 2000 })
  } catch {
    toast.add({ severity: 'info', summary: code, life: 3000 })
  }
}
</script>

<template>
  <div class="docx-tpl-panel">
    <div class="docx-tpl-head">
      <div class="docx-tpl-title">
        <i class="pi pi-file-word" />
        <span>{{ t('workflow.docx_template_title') }}</span>
        <Tag v-if="hasTemplate" severity="success" :value="templateName || 'template.docx'" />
      </div>
      <Button
        type="button"
        size="small"
        severity="secondary"
        outlined
        :icon="showCheatSheet ? 'pi pi-chevron-up' : 'pi pi-code'"
        :label="t('workflow.docx_placeholders_toggle')"
        @click="showCheatSheet = !showCheatSheet"
      />
    </div>

    <p class="docx-tpl-hint">{{ t('workflow.docx_template_hint') }}</p>

    <Message v-if="!modelId" severity="info" :closable="false">
      {{ t('workflow.docx_save_model_first') }}
    </Message>

    <template v-else>
      <input
        ref="fileInputRef"
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        style="display: none"
        @change="onFileSelected"
      />

      <div class="docx-tpl-actions">
        <Button
          type="button"
          size="small"
          severity="secondary"
          outlined
          icon="pi pi-upload"
          :loading="uploading"
          :label="hasTemplate ? t('workflow.docx_replace_btn') : t('workflow.docx_upload_btn')"
          @click="triggerFileSelect"
        />
        <Button
          type="button"
          size="small"
          severity="secondary"
          outlined
          icon="pi pi-download"
          :label="t('workflow.docx_download_starter_btn')"
          @click="downloadStarter"
        />
        <template v-if="hasTemplate">
          <Button
            type="button"
            size="small"
            severity="info"
            outlined
            icon="pi pi-file-pdf"
            :label="t('workflow.docx_preview_pdf')"
            @click="openPreview('pdf')"
          />
          <Button
            type="button"
            size="small"
            severity="secondary"
            outlined
            icon="pi pi-file-word"
            :label="t('workflow.docx_preview_docx')"
            @click="openPreview('docx')"
          />
          <Button
            type="button"
            size="small"
            severity="secondary"
            text
            icon="pi pi-refresh"
            :loading="inspecting"
            :label="t('workflow.docx_rescan')"
            @click="runInspect"
          />
          <Button
            type="button"
            size="small"
            severity="danger"
            text
            icon="pi pi-trash"
            :loading="deleting"
            :label="t('workflow.docx_remove_btn')"
            @click="onRemoveTemplate"
          />
        </template>
      </div>

      <div class="docx-tpl-option">
        <Checkbox v-model="localAppendHistory" :binary="true" inputId="docx-append-history" />
        <label for="docx-append-history">{{ t('workflow.docx_append_history_default') }}</label>
      </div>
      <div class="docx-tpl-subhint">
        <i class="pi pi-info-circle" />
        <span>{{ t('workflow.docx_page_number_notice') }}</span>
      </div>

      <!-- Inspection summary -->
      <div v-if="hasTemplate && inspection" class="docx-inspect-box">
        <div class="docx-inspect-row">
          <Tag severity="success" :value="t('workflow.docx_inspect_matched', { count: inspection.matched.length })" />
          <div class="docx-chip-list">
            <code v-for="m in inspection.matched" :key="m" class="docx-chip ok">{{ wrapToken(m) }}</code>
            <span v-if="!inspection.matched.length" class="docx-empty-note">—</span>
          </div>
        </div>
        <div v-if="inspection.unknown.length" class="docx-inspect-row">
          <Tag severity="warn" :value="t('workflow.docx_inspect_unknown', { count: inspection.unknown.length })" />
          <div class="docx-chip-list">
            <code v-for="u in inspection.unknown" :key="u" class="docx-chip warn">{{ wrapToken(u) }}</code>
          </div>
        </div>
      </div>
    </template>

    <!-- Live Placeholder Cheat Sheet -->
    <div v-if="showCheatSheet" class="docx-cheatsheet">
      <div class="cs-group">
        <div class="cs-group-title">{{ t('workflow.docx_ph_group_sys') }}</div>
        <div class="cs-grid">
          <div v-for="item in sysPlaceholders" :key="item.code" class="cs-item">
            <span class="cs-label">{{ item.label }}</span>
            <code class="cs-code">{{ item.code }}</code>
            <Button type="button" icon="pi pi-copy" text rounded size="small" @click="copyCode(item.code)" />
          </div>
        </div>
      </div>

      <div v-if="formPlaceholders.length" class="cs-group">
        <div class="cs-group-title">{{ t('workflow.docx_ph_group_form') }}</div>
        <div class="cs-grid">
          <div v-for="item in formPlaceholders" :key="item.code" class="cs-item">
            <span class="cs-label">{{ item.label }}</span>
            <code class="cs-code">{{ item.code }}</code>
            <Button type="button" icon="pi pi-copy" text rounded size="small" @click="copyCode(item.code)" />
          </div>
        </div>
      </div>

      <div v-if="stepPlaceholders.length" class="cs-group">
        <div class="cs-group-title">{{ t('workflow.docx_ph_group_steps') }}</div>
        <div class="cs-grid">
          <div v-for="item in stepPlaceholders" :key="item.code" class="cs-item">
            <span class="cs-label">{{ item.label }}</span>
            <code class="cs-code">{{ item.code }}</code>
            <Button type="button" icon="pi pi-copy" text rounded size="small" @click="copyCode(item.code)" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.docx-tpl-panel {
  border: 1px solid var(--p-content-border-color, #cbd5e1);
  border-radius: 8px;
  padding: 0.9rem 1rem;
  background: var(--p-content-background, #ffffff);
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.docx-tpl-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.docx-tpl-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 600;
  font-size: 0.95rem;
}
.docx-tpl-hint {
  margin: 0;
  font-size: 0.82rem;
  color: var(--p-text-muted-color, #64748b);
}
.docx-tpl-actions {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}
.docx-tpl-option {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.88rem;
}
.docx-tpl-subhint {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.78rem;
  color: var(--p-text-muted-color, #64748b);
}
.docx-inspect-box {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.6rem 0.75rem;
  border-radius: 6px;
  background: var(--p-surface-ground, #f8fafc);
  border: 1px solid var(--p-content-border-color, #e2e8f0);
}
.docx-inspect-row {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.docx-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}
.docx-chip {
  font-size: 0.76rem;
  padding: 0.12rem 0.4rem;
  border-radius: 4px;
}
.docx-chip.ok {
  background: rgba(22, 163, 74, 0.12);
  color: #15803d;
}
.docx-chip.warn {
  background: rgba(217, 119, 6, 0.15);
  color: #b45309;
}
.docx-empty-note {
  color: var(--p-text-muted-color, #94a3b8);
  font-size: 0.8rem;
}
.docx-cheatsheet {
  margin-top: 0.25rem;
  padding: 0.75rem;
  border-radius: 6px;
  border: 1px dashed var(--p-content-border-color, #cbd5e1);
  background: var(--p-surface-ground, #f8fafc);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.cs-group-title {
  font-size: 0.82rem;
  font-weight: 600;
  margin-bottom: 0.35rem;
  color: var(--p-text-color, #1e293b);
}
.cs-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 0.35rem 0.65rem;
}
.cs-item {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.8rem;
  background: var(--p-content-background, #ffffff);
  border: 1px solid var(--p-content-border-color, #e2e8f0);
  border-radius: 5px;
  padding: 0.2rem 0.45rem;
}
.cs-label {
  color: var(--p-text-muted-color, #475569);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 120px;
}
.cs-code {
  flex: 1;
  min-width: 0;
  font-size: 0.75rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
