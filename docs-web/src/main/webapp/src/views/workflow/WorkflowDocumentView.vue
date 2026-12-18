<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import DocumentView from '@/views/document/DocumentView.vue'

const { t } = useI18n()
const router = useRouter()

function backToWorkflowCenter() {
  void router.push({ name: 'workflow' })
}
</script>

<template>
  <div class="wf-doc-shell" data-testid="workflow-document-view">
    <div class="wf-doc-toolbar">
      <Button
        type="button"
        icon="pi pi-arrow-left"
        :label="t('workflow_center.title')"
        severity="secondary"
        outlined
        size="small"
        data-testid="wf-doc-back-btn"
        @click="backToWorkflowCenter"
      />
    </div>
    <DocumentView />
  </div>
</template>

<style scoped>
.wf-doc-shell {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.wf-doc-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
}
</style>
