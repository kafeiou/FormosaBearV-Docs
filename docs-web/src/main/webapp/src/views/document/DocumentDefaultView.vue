<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Tag from 'primevue/tag'
import AuditLogTable from '@/components/AuditLogTable.vue'
import { listDocuments, type DocumentListItem } from '@/api/document'
import { formatDate } from '@/utils/format'

const { t } = useI18n()
const router = useRouter()

const workflowDocs = ref<DocumentListItem[]>([])

async function loadWorkflowDocs() {
  try {
    const res = await listDocuments({
      asc: false,
      sort_column: 3,
      limit: 10,
      search: 'workflow:me',
    })
    workflowDocs.value = res.documents
  } catch {
    workflowDocs.value = []
  }
}

onMounted(() => {
  loadWorkflowDocs()
})
</script>

<template>
  <div class="default-container" data-testid="document-default-view">
    <!-- Pending Workflow Documents -->
    <div v-if="workflowDocs.length > 0" class="panel-card workflow-alert-card">
      <div class="panel-header">
        <h3>
          <i class="pi pi-exclamation-triangle" style="color: #dc2626;" />
          {{ t('document.default.workflow_document_list') }}
        </h3>
        <Tag severity="danger" :value="String(workflowDocs.length)" />
      </div>
      <div class="wf-list">
        <div
          v-for="doc in workflowDocs"
          :key="doc.id"
          class="wf-row"
          @click="router.push({ name: 'document-view', params: { id: doc.id } })"
        >
          <span class="wf-title">{{ doc.title }} ({{ doc.file_count }})</span>
          <Tag v-if="doc.current_step_name" severity="info" :value="doc.current_step_name" />
          <span class="wf-date">{{ formatDate(doc.create_date) }}</span>
        </div>
      </div>
    </div>

    <!-- Latest Activity -->
    <div class="panel-card">
      <div class="panel-header">
        <h3>
          <i class="pi pi-history" />
          {{ t('document.default.latest_activity') }}
        </h3>
      </div>
      <AuditLogTable :page-size="20" />
    </div>
  </div>
</template>

<style scoped>
.default-container {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel-card {
  background: var(--fbv-surface-card);
  border: 1px solid var(--fbv-border-color);
  border-radius: 10px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.workflow-alert-card {
  border-color: color-mix(in srgb, #dc2626 45%, var(--fbv-border-color));
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.panel-header h3 {
  margin: 0;
  font-size: 1.05rem;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.wf-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.wf-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--fbv-surface-subtle);
  cursor: pointer;
}

.wf-row:hover {
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
}

.wf-title {
  font-weight: 600;
  flex: 1;
}

.wf-date {
  font-size: 0.8rem;
  color: var(--fbv-text-muted);
}
</style>
