<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Select from 'primevue/select'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import { getOrgLabelsConfig, saveOrgLabelsConfig } from '@/api/settings'
import { extractApiError } from '@/api/client'
import { SUPPORTED_LOCALES } from '@/constants/locales'
import { getActiveLocale } from '@/i18n'
import { useAppStore } from '@/stores/app'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'update:visible', val: boolean): void
  (e: 'saved'): void
}>()

const { t } = useI18n()
const appStore = useAppStore()

const activeLang = ref(getActiveLocale() || 'zh_TW')
const activeTab = ref<'org' | 'rank'>('org')
const loading = ref(false)
const saving = ref(false)
const errorMsg = ref('')

const orgLevels = reactive<Record<string, Record<string, string>>>({
  '1': {},
  '2': {},
  '3': {},
  '4': {},
})
const jobRanks = reactive<Record<string, Record<string, string>>>({
  '1': {},
  '2': {},
  '3': {},
  '4': {},
  '5': {},
  '6': {},
  '7': {},
  '8': {},
  '9': {},
  '10': {},
})
const jobRankTitles = reactive<Record<string, Record<string, string>>>({
  '1': {},
  '2': {},
  '3': {},
  '4': {},
  '5': {},
  '6': {},
  '7': {},
  '8': {},
  '9': {},
  '10': {},
})

async function loadData() {
  loading.value = true
  errorMsg.value = ''
  try {
    const data = await getOrgLabelsConfig()
    for (const lvl of ['1', '2', '3', '4']) {
      orgLevels[lvl] = { ...(data.org_levels?.[lvl] || {}) }
    }
    for (const r of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']) {
      jobRanks[r] = { ...(data.job_ranks?.[r] || {}) }
      jobRankTitles[r] = { ...(data.job_rank_titles?.[r] || {}) }
    }
  } catch (err) {
    errorMsg.value = extractApiError(err).message
  } finally {
    loading.value = false
  }
}

watch(
  () => props.visible,
  (open) => {
    if (open) {
      const cur = getActiveLocale()
      activeLang.value = SUPPORTED_LOCALES.some((l) => l.code === cur) ? cur : 'en'
      activeTab.value = 'org'
      void loadData()
    }
  },
)

function resetCurrentLang() {
  const lang = activeLang.value
  for (const lvl of ['1', '2', '3', '4']) {
    delete orgLevels[lvl][lang]
  }
  for (const r of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']) {
    delete jobRanks[r][lang]
    delete jobRankTitles[r][lang]
  }
}

async function handleSave() {
  if (saving.value) return
  saving.value = true
  errorMsg.value = ''
  try {
    await saveOrgLabelsConfig({
      org_levels: { ...orgLevels },
      job_ranks: { ...jobRanks },
      job_rank_titles: { ...jobRankTitles },
    })
    await appStore.refresh()
    emit('saved')
    emit('update:visible', false)
  } catch (err) {
    errorMsg.value = extractApiError(err).message || t('settings.monitoring.reindex_phase_ERROR')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog
    :visible="visible"
    modal
    :header="t('settings.config.org_labels_modal_title')"
    :style="{ width: '760px', maxWidth: '95vw' }"
    data-testid="org-labels-dialog"
    @update:visible="emit('update:visible', $event)"
  >
    <div v-if="loading" class="loading-box">
      <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
    </div>

    <div v-else class="dialog-body">
      <div class="lang-bar">
        <label class="lang-label">{{ t('settings.config.org_labels_language') }}:</label>
        <Select
          v-model="activeLang"
          :options="SUPPORTED_LOCALES"
          option-label="label"
          option-value="code"
          size="small"
          class="lang-select"
        />
        <span class="hint-text">{{ t('settings.config.org_labels_empty_hint') }}</span>
      </div>

      <div class="tab-bar">
        <button
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'org' }"
          data-testid="org-labels-tab-org"
          @click="activeTab = 'org'"
        >
          {{ t('settings.config.org_labels_tab_org') }}
        </button>
        <button
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'rank' }"
          data-testid="org-labels-tab-rank"
          @click="activeTab = 'rank'"
        >
          {{ t('settings.config.org_labels_tab_rank') }}
        </button>
      </div>

      <div v-if="activeTab === 'org'" class="grid-org">
        <div v-for="lvl in ['1', '2', '3', '4']" :key="lvl" class="org-row">
          <strong class="lvl-tag">L{{ lvl }}</strong>
          <InputText
            v-model="orgLevels[lvl][activeLang]"
            size="small"
            maxlength="100"
            fluid
            :placeholder="t(`org_level.l${lvl}`)"
          />
        </div>
      </div>

      <div v-else class="grid-rank">
        <div class="rank-header">
          <span>#</span>
          <span>{{ t('settings.config.org_labels_col_rank_name') }}</span>
          <span>{{ t('settings.config.org_labels_col_default_title') }}</span>
        </div>
        <div v-for="r in ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']" :key="r" class="rank-row">
          <strong>#{{ r }}</strong>
          <InputText
            v-model="jobRanks[r][activeLang]"
            size="small"
            maxlength="100"
            fluid
            :placeholder="t(`job_rank.r${r}`)"
          />
          <InputText
            v-model="jobRankTitles[r][activeLang]"
            size="small"
            maxlength="100"
            fluid
            :placeholder="t(`job_rank_title.r${r}`)"
          />
        </div>
      </div>

      <Message v-if="errorMsg" severity="error" :closable="false">
        {{ errorMsg }}
      </Message>
    </div>

    <template #footer>
      <div class="footer-row">
        <Button
          :label="t('settings.config.org_labels_reset')"
          icon="pi pi-undo"
          severity="warn"
          outlined
          size="small"
          :disabled="saving"
          @click="resetCurrentLang"
        />
        <div class="footer-right">
          <Button :label="t('cancel')" severity="secondary" text size="small" @click="emit('update:visible', false)" />
          <Button
            :label="t('save')"
            icon="pi pi-save"
            size="small"
            :loading="saving"
            data-testid="org-labels-save-btn"
            @click="handleSave"
          />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<style scoped>
.loading-box {
  padding: 28px;
  text-align: center;
  color: var(--fbv-text-muted);
}

.dialog-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.lang-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.lang-label {
  font-weight: 600;
  font-size: 0.9rem;
}

.lang-select {
  min-width: 220px;
}

.hint-text {
  font-size: 0.8rem;
  color: var(--fbv-text-muted);
}

.tab-bar {
  display: flex;
  gap: 6px;
  border-bottom: 1px solid var(--fbv-border-color);
  padding-bottom: 8px;
}

.tab-btn {
  padding: 6px 14px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--fbv-text-muted);
  cursor: pointer;
  font-weight: 600;
  font-family: inherit;
}

.tab-btn.active {
  background: color-mix(in srgb, var(--p-primary-color) 14%, transparent);
  color: var(--p-primary-color);
}

.grid-org {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.org-row {
  display: grid;
  grid-template-columns: 60px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
}

.grid-rank {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rank-header,
.rank-row {
  display: grid;
  grid-template-columns: 44px 1fr 1fr;
  gap: 8px;
  align-items: center;
}

.rank-header {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--fbv-text-muted);
}

.footer-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.footer-right {
  display: flex;
  gap: 6px;
}
</style>
