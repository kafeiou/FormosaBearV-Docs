<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import Checkbox from 'primevue/checkbox'
import Popover from 'primevue/popover'
import { buildRouteExportPdfUrl } from '@/api/workflow'

const props = withDefaults(
  defineProps<{
    documentId: string
    routeId?: string | null
    hasDocxTemplate?: boolean
    defaultAppendHistory?: boolean
    canExportDocx?: boolean
    compact?: boolean
  }>(),
  {
    routeId: null,
    hasDocxTemplate: false,
    defaultAppendHistory: true,
    canExportDocx: false,
    compact: false,
  },
)

const { t } = useI18n()
const popoverRef = ref<InstanceType<typeof Popover> | null>(null)
const appendHistory = ref(props.defaultAppendHistory !== false)

watch(
  () => props.defaultAppendHistory,
  (v) => {
    appendHistory.value = v !== false
  },
)

function openStandardPdf(ev?: Event) {
  ev?.stopPropagation()
  popoverRef.value?.hide()
  window.open(
    buildRouteExportPdfUrl(props.documentId, props.routeId, { mode: 'standard', format: 'pdf' }),
    '_blank',
    'noopener',
  )
}

function openTemplatePdf(ev?: Event) {
  ev?.stopPropagation()
  popoverRef.value?.hide()
  window.open(
    buildRouteExportPdfUrl(props.documentId, props.routeId, {
      mode: 'template',
      format: 'pdf',
      appendHistory: appendHistory.value,
    }),
    '_blank',
    'noopener',
  )
}

function openTemplateDocx(ev?: Event) {
  ev?.stopPropagation()
  popoverRef.value?.hide()
  window.open(
    buildRouteExportPdfUrl(props.documentId, props.routeId, {
      mode: 'template',
      format: 'docx',
    }),
    '_blank',
    'noopener',
  )
}

function toggleMenu(ev: Event) {
  ev.stopPropagation()
  popoverRef.value?.toggle(ev)
}
</script>

<template>
  <Button
    v-if="!hasDocxTemplate"
    type="button"
    :label="compact ? 'PDF' : t('workflow_center.btn_export_pdf')"
    icon="pi pi-file-pdf"
    severity="secondary"
    outlined
    size="small"
    @click="openStandardPdf"
  />
  <span v-else class="wf-export-menu-wrap" @click.stop>
    <Button
      type="button"
      :label="t('workflow.export_menu_btn')"
      icon="pi pi-download"
      iconPos="left"
      severity="secondary"
      outlined
      size="small"
      data-testid="wf-export-dropdown-btn"
      @click="toggleMenu"
    />
    <Popover ref="popoverRef">
      <div class="wf-export-pop">
        <button type="button" class="wf-export-item" @click="openStandardPdf">
          <i class="pi pi-file-pdf" />
          <span>{{ t('workflow.export_standard_pdf') }}</span>
        </button>

        <div class="wf-export-sep" />

        <button type="button" class="wf-export-item" @click="openTemplatePdf">
          <i class="pi pi-file-pdf" style="color: #dc2626;" />
          <span>{{ t('workflow.export_template_pdf') }}</span>
        </button>
        <label class="wf-export-opt" @click.stop>
          <Checkbox v-model="appendHistory" :binary="true" />
          <span>{{ t('workflow.export_append_history_opt') }}</span>
        </label>

        <template v-if="canExportDocx">
          <div class="wf-export-sep" />
          <button
            type="button"
            class="wf-export-item"
            data-testid="wf-export-docx-btn"
            @click="openTemplateDocx"
          >
            <i class="pi pi-file-word" style="color: #2563eb;" />
            <span>{{ t('workflow.export_template_docx') }}</span>
          </button>
        </template>
      </div>
    </Popover>
  </span>
</template>

<style scoped>
.wf-export-menu-wrap {
  display: inline-flex;
}
.wf-export-pop {
  display: flex;
  flex-direction: column;
  min-width: 220px;
  gap: 0.25rem;
}
.wf-export-item {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  width: 100%;
  padding: 0.45rem 0.6rem;
  border: none;
  background: transparent;
  color: var(--p-text-color, #1e293b);
  font-size: 0.88rem;
  text-align: left;
  border-radius: 6px;
  cursor: pointer;
}
.wf-export-item:hover {
  background: var(--p-content-hover-background, #f1f5f9);
}
.wf-export-opt {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.25rem 0.6rem 0.35rem 1.75rem;
  font-size: 0.8rem;
  color: var(--p-text-muted-color, #64748b);
  cursor: pointer;
}
.wf-export-sep {
  height: 1px;
  background: var(--p-content-border-color, #e2e8f0);
  margin: 0.2rem 0;
}
</style>
