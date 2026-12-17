<script setup lang="ts">
import AuditLogTable from '@/components/AuditLogTable.vue'

defineProps<{
  documentId: string
}>()
</script>

<template>
  <div data-testid="doc-activity-tab">
    <AuditLogTable :document-id="documentId" :page-size="20" />
  </div>
</template>
