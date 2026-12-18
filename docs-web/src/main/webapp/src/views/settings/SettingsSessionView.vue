<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import DOMPurify from 'dompurify'
import { useToast } from 'primevue/usetoast'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { clearOtherSessions, listSessions, type UserSessionItem } from '@/api/settings'
import { extractApiError } from '@/api/client'
import { formatDateTime } from '@/utils/format'

const { t } = useI18n()
const toast = useToast()

const loading = ref(false)
const clearing = ref(false)
const sessions = ref<UserSessionItem[]>([])

const sortedSessions = computed(() =>
  sessions.value.slice().sort((a, b) => Number(Boolean(b.current)) - Number(Boolean(a.current))),
)

async function loadSessions() {
  loading.value = true
  try {
    sessions.value = await listSessions()
  } catch {
    sessions.value = []
  } finally {
    loading.value = false
  }
}

async function handleClear() {
  if (clearing.value) return
  clearing.value = true
  try {
    await clearOtherSessions()
    await loadSessions()
    toast.add({
      severity: 'success',
      summary: t('ok'),
      detail: t('settings.session.clear'),
      life: 2500,
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('settings.monitoring.reindex_phase_ERROR'),
      detail: extractApiError(err).message,
      life: 4000,
    })
  } finally {
    clearing.value = false
  }
}

onMounted(() => {
  void loadSessions()
})
</script>

<template>
  <div class="settings-session" data-testid="settings-session-view">
    <h1 class="page-title" v-html="DOMPurify.sanitize(t('settings.session.title'))" />

    <div class="session-card">
      <div v-if="loading" class="loading-box">
        <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
      </div>

      <div v-else class="table-wrap">
        <table class="fbv-table">
          <thead>
            <tr>
              <th>{{ t('settings.session.created_date') }}</th>
              <th>{{ t('settings.session.last_connection_date') }}</th>
              <th>{{ t('settings.session.user_agent') }}</th>
              <th>{{ t('settings.session.current') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(s, idx) in sortedSessions"
              :key="s.id || idx"
              :class="{ 'row-current': s.current }"
            >
              <td>{{ formatDateTime(s.create_date) }}</td>
              <td>{{ s.last_connection_date ? formatDateTime(s.last_connection_date) : '-' }}</td>
              <td :title="s.user_agent || ''">{{ s.ip || '-' }}</td>
              <td>
                <Tag
                  v-if="s.current"
                  :value="t('settings.session.current_session')"
                  severity="success"
                  icon="pi pi-check"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="actions-bar">
        <Button
          :label="t('settings.session.clear')"
          icon="pi pi-sign-out"
          severity="warn"
          :loading="clearing"
          v-tooltip.top="t('settings.session.clear_message')"
          data-testid="clear-sessions-btn"
          @click="handleClear"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.settings-session {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.page-title {
  margin: 0;
  font-size: 1.45rem;
}

.session-card {
  background: var(--fbv-surface-card);
  border: 1px solid var(--fbv-border-color);
  border-radius: 10px;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.loading-box {
  padding: 20px;
  text-align: center;
  color: var(--fbv-text-muted);
}

.table-wrap {
  overflow-x: auto;
}

.fbv-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

.fbv-table th,
.fbv-table td {
  padding: 9px 10px;
  border-bottom: 1px solid var(--fbv-border-color);
  text-align: left;
}

.fbv-table th {
  font-weight: 600;
  color: var(--fbv-text-muted);
}

.row-current {
  background: color-mix(in srgb, var(--p-primary-color) 8%, transparent);
}

.actions-bar {
  display: flex;
  justify-content: flex-start;
}
</style>
