<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'

const router = useRouter()
const { t } = useI18n()
</script>

<template>
  <div style="min-height: 70vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;">
    <i class="pi pi-exclamation-circle" style="font-size: 3rem; color: var(--fbv-text-muted);" />
    <h1 style="margin: 0;">404</h1>
    <Button :label="t('ok')" icon="pi pi-home" @click="router.push({ name: 'tag' })" />
  </div>
</template>
