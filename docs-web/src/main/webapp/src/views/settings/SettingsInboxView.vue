<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Password from 'primevue/password'
import Checkbox from 'primevue/checkbox'
import Select from 'primevue/select'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import {
  getInboxConfig,
  saveInboxConfig,
  testInboxConfig,
  type InboxConfigData,
} from '@/api/settings'
import { listTags, type TagItem } from '@/api/tag'
import { extractApiError } from '@/api/client'
import { formatDateTime } from '@/utils/format'

const { t } = useI18n()

const loaded = ref(false)
const saving = ref(false)
const testing = ref(false)
const saveResult = ref('')
const errorMsg = ref('')
const testResult = ref<{ count: number } | null>(null)
const tags = ref<TagItem[]>([])

const form = reactive<InboxConfigData>({
  enabled: false,
  autoTagsEnabled: false,
  deleteImported: false,
  hostname: '',
  port: null,
  starttls: false,
  username: '',
  password: '',
  folder: '',
  tag: '',
  last_sync: null,
})

const tagOptions = computed(() => [
  { label: '—', value: '' },
  ...tags.value.map((tg) => ({ label: tg.name, value: tg.id })),
])

async function handleSave(): Promise<boolean> {
  saving.value = true
  saveResult.value = ''
  errorMsg.value = ''
  try {
    await saveInboxConfig(form)
    saveResult.value = t('settings.inbox.saved')
    setTimeout(() => {
      saveResult.value = ''
    }, 5000)
    return true
  } catch (err) {
    errorMsg.value = extractApiError(err).message
    return false
  } finally {
    saving.value = false
  }
}

async function handleTest() {
  if (testing.value) return
  testing.value = true
  testResult.value = null
  const ok = await handleSave()
  if (!ok) {
    testing.value = false
    return
  }
  try {
    testResult.value = await testInboxConfig()
  } catch {
    testResult.value = { count: -1 }
  } finally {
    testing.value = false
  }
}

onMounted(async () => {
  await Promise.all([
    getInboxConfig()
      .then((data) => {
        Object.assign(form, data)
        loaded.value = true
      })
      .catch(() => {
        loaded.value = true
      }),
    listTags()
      .then((list) => {
        tags.value = list
      })
      .catch(() => {}),
  ])
})
</script>

<template>
  <div class="settings-inbox" data-testid="settings-inbox-view">
    <div class="header-row">
      <h1 class="page-title">{{ t('settings.inbox.title') }}</h1>
      <Tag
        v-if="loaded"
        :value="form.enabled ? t('enabled') : t('disabled')"
        :severity="form.enabled ? 'success' : 'danger'"
      />
    </div>
    <p class="desc-text">{{ t('settings.inbox.message') }}</p>

    <p v-if="form.last_sync?.date" class="sync-info">
      {{ t('settings.inbox.last_sync', { date: formatDateTime(form.last_sync.date), count: form.last_sync.count ?? 0 }) }}
    </p>
    <Message v-if="form.last_sync?.error" severity="error" :closable="false">
      {{ form.last_sync.error }}
    </Message>

    <div class="inbox-card">
      <form class="inbox-form" @submit.prevent="handleSave">
        <div class="form-row">
          <label class="form-label">{{ t('settings.inbox.enabled') }}</label>
          <div class="form-col"><Checkbox v-model="form.enabled" binary /></div>
        </div>
        <div class="form-row">
          <label class="form-label">{{ t('settings.inbox.autoTagsEnabled') }}</label>
          <div class="form-col check-inline">
            <Checkbox v-model="form.autoTagsEnabled" binary />
            <span class="help-text">{{ t('settings.inbox.autoTagsEnabledDesc') }}</span>
          </div>
        </div>
        <div class="form-row">
          <label class="form-label">{{ t('settings.inbox.deleteImported') }}</label>
          <div class="form-col"><Checkbox v-model="form.deleteImported" binary /></div>
        </div>
        <div class="form-row">
          <label class="form-label">{{ t('settings.inbox.hostname') }}</label>
          <div class="form-col"><InputText v-model="form.hostname" fluid /></div>
        </div>
        <div class="form-row">
          <label class="form-label">{{ t('settings.inbox.port') }}</label>
          <div class="form-col short-col"><InputNumber v-model="form.port" :use-grouping="false" fluid /></div>
        </div>
        <div class="form-row">
          <label class="form-label">{{ t('settings.inbox.starttls') }}</label>
          <div class="form-col"><Checkbox v-model="form.starttls" binary /></div>
        </div>
        <div class="form-row">
          <label class="form-label">{{ t('settings.inbox.username') }}</label>
          <div class="form-col"><InputText v-model="form.username" autocomplete="off" fluid /></div>
        </div>
        <div class="form-row">
          <label class="form-label">{{ t('settings.inbox.password') }}</label>
          <div class="form-col">
            <Password v-model="form.password" :feedback="false" toggle-mask fluid :input-props="{ autocomplete: 'new-password' }" />
          </div>
        </div>
        <div class="form-row">
          <label class="form-label">{{ t('settings.inbox.folder') }}</label>
          <div class="form-col"><InputText v-model="form.folder" fluid /></div>
        </div>
        <div class="form-row">
          <label class="form-label">{{ t('settings.inbox.tag') }}</label>
          <div class="form-col">
            <Select v-model="form.tag" :options="tagOptions" option-label="label" option-value="value" filter fluid />
          </div>
        </div>
        <div class="form-actions">
          <Button type="submit" :label="t('save')" icon="pi pi-check" size="small" :loading="saving" />
          <Button
            type="button"
            :label="t('settings.inbox.test')"
            icon="pi pi-bolt"
            severity="warn"
            size="small"
            :loading="testing"
            @click="handleTest"
          />
        </div>
      </form>

      <Message v-if="saveResult" severity="success" :closable="false">{{ saveResult }}</Message>
      <Message v-if="errorMsg" severity="error" :closable="false">{{ errorMsg }}</Message>
      <Message
        v-if="testResult"
        :severity="testResult.count >= 0 ? 'success' : 'error'"
        :closable="false"
      >
        {{
          testResult.count >= 0
            ? t('settings.inbox.test_success', { count: testResult.count })
            : t('settings.inbox.test_fail')
        }}
      </Message>
    </div>
  </div>
</template>

<style scoped>
.settings-inbox {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.header-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.page-title {
  margin: 0;
  font-size: 1.45rem;
}

.desc-text,
.sync-info {
  margin: 0;
  color: var(--fbv-text-muted);
  font-size: 0.9rem;
}

.inbox-card {
  background: var(--fbv-surface-card);
  border: 1px solid var(--fbv-border-color);
  border-radius: 10px;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.inbox-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-row {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
}

.form-label {
  font-weight: 600;
  font-size: 0.88rem;
  text-align: right;
}

.form-col {
  max-width: 520px;
}

.short-col {
  max-width: 180px;
}

.check-inline {
  display: flex;
  align-items: center;
  gap: 8px;
}

.help-text {
  color: var(--fbv-text-muted);
  font-size: 0.82rem;
}

.form-actions {
  padding-left: 192px;
  display: flex;
  gap: 8px;
}
</style>
