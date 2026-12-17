<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import Card from 'primevue/card'
import Tag from 'primevue/tag'

defineProps<{
  moduleKey: string
  phase: string
}>()

const { t, te } = useI18n()
</script>

<template>
  <Card style="max-width: 720px; margin: 24px auto;">
    <template #title>
      <div style="display: flex; align-items: center; gap: 10px;">
        <span>{{ te(moduleKey) ? t(moduleKey) : moduleKey }}</span>
        <Tag :value="phase" severity="info" />
      </div>
    </template>
    <template #content>
      <div class="fbv-form-frame" style="margin-top: 8px;">
        <p style="margin: 0 0 8px; font-weight: 600;">Vue 3 + PrimeVue 4 Shell Ready</p>
        <p style="margin: 0; color: var(--fbv-text-muted); font-size: 0.92rem;">
          This module is scheduled for migration in <strong>{{ phase }}</strong> of
          <code>feat/vue3-frontend</code>.
        </p>
      </div>
    </template>
  </Card>
</template>
