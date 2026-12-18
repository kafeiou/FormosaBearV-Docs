<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AuditLogTable from '@/components/AuditLogTable.vue'

const { t } = useI18n()
</script>

<template>
  <div class="default-container" data-testid="document-default-view">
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
</style>
