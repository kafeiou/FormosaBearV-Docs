<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Tag from 'primevue/tag'
import ProgressBar from 'primevue/progressbar'
import Message from 'primevue/message'
import { getUser, type UserDetail } from '@/api/user'
import { extractApiError } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import { useDirectoryStore } from '@/stores/directory'

const { t } = useI18n()
const route = useRoute()
const authStore = useAuthStore()
const directory = useDirectoryStore()

const username = computed(() => String(route.params.username || ''))
const loading = ref(false)
const loadError = ref('')
const user = ref<UserDetail | null>(null)

const quotaPercent = computed(() => {
  if (!user.value || !user.value.storage_quota || user.value.storage_quota <= 0) return 0
  const cur = user.value.storage_current || 0
  return Math.min(100, Math.round((cur / user.value.storage_quota) * 100))
})

const usedMb = computed(() => {
  const cur = user.value?.storage_current || 0
  return Math.round(cur / 1_000_000)
})

async function loadProfile() {
  if (!username.value) return
  loading.value = true
  loadError.value = ''
  try {
    user.value = await getUser(username.value)
  } catch (err) {
    user.value = null
    loadError.value = extractApiError(err).message
  } finally {
    loading.value = false
  }
}

watch(username, () => {
  void loadProfile()
})

onMounted(() => {
  void directory.ensureLoaded()
  void loadProfile()
})
</script>

<template>
  <div class="profile-card" data-testid="user-profile-view">
    <div v-if="loading" class="loading-box">
      <i class="pi pi-spin pi-spinner" style="font-size: 1.6rem" />
    </div>

    <Message v-else-if="loadError" severity="error" :closable="false">
      {{ loadError }}
    </Message>

    <template v-else-if="user">
      <div class="profile-header">
        <h1 class="profile-title">
          <span :title="directory.getUserTooltip(user.username, user.name)">
            {{ directory.formatUserDisplay(user.username, user.name) }}
          </span>
          <Tag v-if="user.job_title" :value="user.job_title" severity="secondary" />
          <small v-if="user.email" class="profile-email">{{ user.email }}</small>
        </h1>
      </div>

      <div v-if="user.groups && user.groups.length > 0" class="profile-section">
        <h3>{{ t('user.profile.groups') }}</h3>
        <ul class="link-list">
          <li v-for="g in user.groups" :key="g">
            <RouterLink :to="{ name: 'group-profile', params: { name: g } }">
              {{ directory.formatGroupDisplay(g) }}
              <span v-if="directory.formatGroupDisplay(g) !== g" class="code-muted">({{ g }})</span>
            </RouterLink>
          </li>
        </ul>
      </div>

      <div v-if="user.can_view_storage" class="profile-section" data-testid="user-profile-storage">
        <h3>{{ t('user.profile.quota_used') }}</h3>
        <div v-if="(user.storage_quota || 0) > 0" class="quota-bar-wrap">
          <ProgressBar :value="quotaPercent" />
          <small class="quota-caption">
            {{ t('user.profile.percent_used', { percent: quotaPercent }) }}
          </small>
        </div>
        <div v-else class="unlimited-wrap">
          <Tag :value="t('user.profile.unlimited')" severity="success" />
          <span class="quota-caption">({{ usedMb }} MB {{ t('user.profile.used') }})</span>
        </div>
      </div>

      <div class="profile-section">
        <h3>{{ t('user.profile.related_links') }}</h3>
        <ul class="link-list">
          <li>
            <RouterLink :to="{ name: 'document-default', query: { search: `by:${user.username}` } }">
              {{ t('user.profile.document_created', { username: user.username }) }}
            </RouterLink>
          </li>
          <li v-if="authStore.isAdmin">
            <RouterLink :to="{ name: 'settings-user-edit', params: { username: user.username } }">
              {{ t('user.profile.edit_user', { username: user.username }) }}
            </RouterLink>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>

<style scoped>
.profile-card {
  background: var(--fbv-surface);
  border: 1px solid var(--fbv-border);
  border-radius: 8px;
  padding: 22px 26px;
}

.loading-box {
  text-align: center;
  padding: 36px;
  color: var(--fbv-text-muted);
}

.profile-header {
  padding-bottom: 12px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--fbv-border);
}

.profile-title {
  margin: 0;
  font-size: 1.45rem;
  font-weight: 700;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.profile-email {
  font-size: 0.9rem;
  font-weight: 400;
  color: var(--fbv-text-muted);
}

.profile-section {
  margin-bottom: 18px;
}

.profile-section h3 {
  margin: 0 0 8px;
  font-size: 1rem;
  font-weight: 700;
}

.link-list {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.link-list a {
  color: var(--p-primary-color, #2563eb);
  text-decoration: none;
}

.link-list a:hover {
  text-decoration: underline;
}

.code-muted {
  color: var(--fbv-text-muted);
  font-size: 0.85em;
}

.quota-bar-wrap {
  max-width: 420px;
}

.quota-caption {
  display: inline-block;
  margin-top: 4px;
  font-size: 0.84rem;
  color: var(--fbv-text-muted);
}

.unlimited-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
}
</style>
