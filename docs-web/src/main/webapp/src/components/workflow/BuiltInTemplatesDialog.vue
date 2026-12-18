<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import {
  listBuiltInTemplates,
  previewBuiltInTemplate,
  type BuiltInTemplateItem,
  type ImportPreviewResult,
} from '@/api/workflow'
import { extractApiError } from '@/api/client'
import { SUPPORTED_LOCALES } from '@/constants/locales'
import { getActiveLocale } from '@/i18n'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (
    e: 'loaded',
    payload: { preview: ImportPreviewResult; folder: string; locale: string },
  ): void
}>()

const { t } = useI18n()

const dialogVisible = computed({
  get: () => props.visible,
  set: (v) => emit('update:visible', v),
})

const selectedLocale = ref(getActiveLocale() || 'zh_TW')
const templates = ref<BuiltInTemplateItem[]>([])
const loading = ref(false)
const loadingFolder = ref('')
const errorMsg = ref('')

const localeOptions = computed(() =>
  SUPPORTED_LOCALES.map((l) => ({ value: l.code, label: `${l.label} (${l.code})` })),
)

async function fetchTemplates() {
  loading.value = true
  errorMsg.value = ''
  try {
    templates.value = await listBuiltInTemplates(selectedLocale.value)
  } catch (err) {
    templates.value = []
    errorMsg.value = extractApiError(err).message
  } finally {
    loading.value = false
  }
}

async function selectTemplate(tpl: BuiltInTemplateItem) {
  if (loadingFolder.value) return
  loadingFolder.value = tpl.folder
  errorMsg.value = ''
  try {
    const preview = await previewBuiltInTemplate(tpl.folder, selectedLocale.value)
    emit('loaded', { preview, folder: tpl.folder, locale: selectedLocale.value })
    dialogVisible.value = false
  } catch (err) {
    errorMsg.value = extractApiError(err).message
  } finally {
    loadingFolder.value = ''
  }
}

watch(
  () => props.visible,
  (vis) => {
    if (vis) {
      selectedLocale.value = getActiveLocale() || 'zh_TW'
      void fetchTemplates()
    }
  },
)
</script>

<template>
  <Dialog
    v-model:visible="dialogVisible"
    modal
    :header="t('settings.workflow.builtin_templates_title')"
    :style="{ width: '48rem', maxWidth: '95vw' }"
    data-testid="wf-builtin-templates-dialog"
  >
    <div class="tpl-body">
      <p class="tpl-desc">{{ t('settings.workflow.builtin_templates_desc') }}</p>

      <div class="tpl-locale-row">
        <label>{{ t('settings.workflow.builtin_templates_locale') }}</label>
        <Select
          v-model="selectedLocale"
          :options="localeOptions"
          option-label="label"
          option-value="value"
          size="small"
          style="min-width: 240px;"
          data-testid="wf-builtin-locale-select"
          @change="fetchTemplates"
        />
      </div>

      <Message v-if="errorMsg" severity="error" :closable="false">
        {{ errorMsg }}
      </Message>

      <div v-if="loading" class="tpl-loading">
        <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
      </div>

      <div v-else class="tpl-list">
        <div
          v-for="tpl in templates"
          :key="tpl.folder"
          class="tpl-card"
          data-testid="wf-builtin-tpl-card"
        >
          <div class="tpl-card-main">
            <div class="tpl-card-title">
              <Tag v-if="tpl.category" :value="tpl.category" severity="secondary" />
              <strong>{{ tpl.name }}</strong>
            </div>
            <div class="tpl-card-meta">
              {{ t('settings.workflow.builtin_templates_meta', { fields: tpl.field_count ?? 0, steps: tpl.step_count ?? 0 }) }}
            </div>
            <div v-if="tpl.description" class="tpl-card-desc">{{ tpl.description }}</div>
          </div>
          <Button
            type="button"
            :label="t('settings.workflow.builtin_templates_load')"
            icon="pi pi-download"
            size="small"
            :loading="loadingFolder === tpl.folder"
            :disabled="Boolean(loadingFolder)"
            data-testid="wf-builtin-load-btn"
            @click="selectTemplate(tpl)"
          />
        </div>
      </div>
    </div>

    <template #footer>
      <Button :label="t('close')" severity="secondary" outlined @click="dialogVisible = false" />
    </template>
  </Dialog>
</template>

<style scoped>
.tpl-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tpl-desc {
  margin: 0;
  font-size: 0.9rem;
  color: var(--fbv-text-muted);
}

.tpl-locale-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.tpl-loading {
  text-align: center;
  padding: 24px;
  color: var(--fbv-text-muted);
}

.tpl-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 420px;
  overflow-y: auto;
}

.tpl-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--fbv-border);
  border-radius: 8px;
  background: var(--fbv-surface-alt);
}

.tpl-card-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tpl-card-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.tpl-card-meta {
  font-size: 0.8rem;
  color: var(--fbv-text-muted);
}

.tpl-card-desc {
  font-size: 0.82rem;
  color: var(--fbv-text-muted);
}
</style>
