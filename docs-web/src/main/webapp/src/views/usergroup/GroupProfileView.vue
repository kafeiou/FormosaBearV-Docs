<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import { getGroup, type GroupDetail } from '@/api/group'
import { extractApiError } from '@/api/client'
import { getGroupOrgLevel, getOrgLevelLabel } from '@/utils/orgTree'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useDirectoryStore } from '@/stores/directory'

const { t } = useI18n()
const route = useRoute()
const appStore = useAppStore()
const authStore = useAuthStore()
const directory = useDirectoryStore()

const groupName = computed(() => String(route.params.name || ''))
const loading = ref(false)
const loadError = ref('')
const group = ref<GroupDetail | null>(null)

const orgLevel = computed(() => getGroupOrgLevel(group.value))

async function loadGroup() {
  if (!groupName.value) return
  loading.value = true
  loadError.value = ''
  try {
    group.value = await getGroup(groupName.value)
  } catch (err) {
    group.value = null
    loadError.value = extractApiError(err).message
  } finally {
    loading.value = false
  }
}

watch(groupName, () => {
  void loadGroup()
})

onMounted(() => {
  void directory.ensureLoaded()
  void loadGroup()
})
</script>

<template>
  <div class="profile-card" data-testid="group-profile-view">
    <div v-if="loading" class="loading-box">
      <i class="pi pi-spin pi-spinner" style="font-size: 1.6rem" />
    </div>

    <Message v-else-if="loadError" severity="error" :closable="false">
      {{ loadError }}
    </Message>

    <template v-else-if="group">
      <div class="profile-header">
        <h1 class="profile-title">
          <span>{{ directory.formatGroupDisplay(group.name, group.display_names) }}</span>
          <small
            v-if="directory.formatGroupDisplay(group.name, group.display_names) !== group.name"
            class="code-muted"
          >
            [{{ group.name }}]
          </small>
          <Tag
            v-if="orgLevel > 0"
            :value="getOrgLevelLabel(orgLevel, appStore.info, t)"
            :severity="orgLevel === 4 ? 'warn' : orgLevel === 3 ? 'info' : 'secondary'"
          />
        </h1>
        <p v-if="group.description" class="group-desc">{{ group.description }}</p>
      </div>

      <div class="profile-section">
        <h3>{{ t('group.profile.members') }}</h3>
        <ul class="link-list">
          <li v-for="member in group.members" :key="member">
            <RouterLink
              :to="{ name: 'user-profile', params: { username: member } }"
              :title="directory.getUserTooltip(member)"
            >
              {{ directory.formatUserDisplay(member) }}
            </RouterLink>
          </li>
          <li v-if="group.members.length === 0" class="empty-li">
            {{ t('group.profile.no_members') }}
          </li>
        </ul>
      </div>

      <div v-if="authStore.isAdmin" class="profile-section">
        <h3>{{ t('group.profile.related_links') }}</h3>
        <ul class="link-list">
          <li>
            <RouterLink :to="{ name: 'settings-group-edit', params: { name: group.name } }">
              {{ t('group.profile.edit_group', { name: group.name }) }}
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

.code-muted {
  font-size: 0.9rem;
  font-weight: 400;
  color: var(--fbv-text-muted);
}

.group-desc {
  margin: 6px 0 0;
  color: var(--fbv-text-muted);
  font-size: 0.92rem;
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

.empty-li {
  color: var(--fbv-text-muted);
  list-style: none;
  margin-left: -20px;
}
</style>
