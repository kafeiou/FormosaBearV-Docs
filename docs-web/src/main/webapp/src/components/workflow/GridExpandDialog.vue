<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import type { WorkflowFormField } from '@/api/workflow'
import GridEditor from './GridEditor.vue'

const props = defineProps<{
  visible: boolean
  field: WorkflowFormField
  rows: Array<Record<string, unknown>>
  readonly?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'update:rows', value: Array<Record<string, unknown>>): void
}>()

const { t } = useI18n()

const dialogVisible = computed({
  get: () => props.visible,
  set: (v) => emit('update:visible', v),
})
</script>

<template>
  <Dialog
    v-model:visible="dialogVisible"
    modal
    maximizable
    :header="field.label"
    :style="{ width: '92vw', maxWidth: '1280px' }"
    data-testid="wf-grid-expand-dialog"
  >
    <GridEditor
      :field="field"
      :model-value="rows"
      :readonly="readonly"
      :compact="false"
      :allow-expand="false"
      @update:model-value="(val) => emit('update:rows', val)"
    />
    <template #footer>
      <Button :label="t('close')" icon="pi pi-check" @click="dialogVisible = false" />
    </template>
  </Dialog>
</template>
