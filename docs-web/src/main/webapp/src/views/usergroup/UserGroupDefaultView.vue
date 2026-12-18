<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <div class="ug-default-card">
    <h1 class="ug-title">{{ t('usergroup.default.title') }}</h1>
    <p class="ug-desc">{{ t('usergroup.default.message') }}</p>
  </div>
</template>

<style scoped>
.ug-default-card {
  background: var(--fbv-surface);
  border: 1px solid var(--fbv-border);
  border-radius: 8px;
  padding: 24px 28px;
}

.ug-title {
  margin: 0 0 12px;
  font-size: 1.5rem;
  font-weight: 700;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--fbv-border);
}

.ug-desc {
  margin: 0;
  color: var(--fbv-text-muted);
  line-height: 1.6;
}
</style>
