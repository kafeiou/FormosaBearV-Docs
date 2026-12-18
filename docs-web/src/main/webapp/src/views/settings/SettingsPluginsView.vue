<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import DOMPurify from 'dompurify'
import { useConfirm } from 'primevue/useconfirm'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import Message from 'primevue/message'
import { listManagedPlugins, runPluginAction, type ManagedPluginItem } from '@/api/settings'
import { extractApiError } from '@/api/client'
import { useWorkspaceStore } from '@/stores/workspace'

const { t } = useI18n()
const confirm = useConfirm()
const workspaceStore = useWorkspaceStore()

const plugins = ref<ManagedPluginItem[]>([])
const loading = ref(false)
const busyId = ref('')
const busyAction = ref<'' | 'enable' | 'disable' | 'upgrade'>('')
const busyName = ref('')
const actionSuccess = ref('')
const actionError = ref('')

async function loadPlugins() {
  loading.value = true
  try {
    plugins.value = await listManagedPlugins()
  } catch {
    plugins.value = []
  } finally {
    loading.value = false
  }
}

async function execAction(
  plugin: ManagedPluginItem,
  action: 'enable' | 'disable' | 'upgrade',
  successMsg: string,
) {
  busyId.value = plugin.id
  busyAction.value = action
  busyName.value = plugin.name
  actionSuccess.value = ''
  actionError.value = ''
  try {
    await runPluginAction(plugin.id, action)
    actionSuccess.value = successMsg
    await Promise.all([loadPlugins(), workspaceStore.refreshEnabledPlugins()])
  } catch (err) {
    actionError.value = extractApiError(err).message || t('settings.plugins.action_failed')
  } finally {
    busyId.value = ''
    busyAction.value = ''
    busyName.value = ''
  }
}

function toggleEnable(plugin: ManagedPluginItem, enable: boolean) {
  if (enable) {
    void execAction(
      plugin,
      'enable',
      t('settings.plugins.enable_success', {
        name: plugin.name,
        version: plugin.bundled_version || plugin.version,
      }),
    )
    return
  }

  const msgKey = plugin.purge_on_disable
    ? 'settings.plugins.disable_purge_message'
    : 'settings.plugins.disable_message'
  confirm.require({
    header: t('settings.plugins.disable_title'),
    message: t(msgKey, { name: plugin.name }),
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: t('settings.plugins.disable'),
    rejectLabel: t('cancel'),
    acceptClass: plugin.purge_on_disable ? 'p-button-danger' : 'p-button-warning',
    accept: () =>
      execAction(plugin, 'disable', t('settings.plugins.disable_success', { name: plugin.name })),
  })
}

function handleUpgrade(plugin: ManagedPluginItem) {
  confirm.require({
    header: t('settings.plugins.upgrade_title'),
    message: t('settings.plugins.upgrade_message', {
      name: plugin.name,
      from: plugin.version,
      to: plugin.bundled_version || plugin.version,
    }),
    icon: 'pi pi-arrow-circle-up',
    acceptLabel: t('settings.plugins.upgrade', { version: plugin.bundled_version || plugin.version }),
    rejectLabel: t('cancel'),
    accept: () =>
      execAction(
        plugin,
        'upgrade',
        t('settings.plugins.upgrade_success', {
          name: plugin.name,
          version: plugin.bundled_version || plugin.version,
        }),
      ),
  })
}

onMounted(() => {
  void loadPlugins()
})
</script>

<template>
  <div class="settings-plugins" data-testid="settings-plugins-view">
    <h1 class="page-title" v-html="DOMPurify.sanitize(t('settings.plugins.title'))" />

    <Message severity="info" :closable="false">
      <span v-html="DOMPurify.sanitize(t('settings.plugins.official_notice'))" />
    </Message>

    <Message v-if="busyId && busyAction" severity="info" :closable="false" data-testid="plugin-busy-notice">
      <span class="busy-notice-content">
        <i class="pi pi-spin pi-spinner" />
        {{
          busyAction === 'enable'
            ? t('settings.plugins.enabling_notice', { name: busyName })
            : busyAction === 'disable'
              ? t('settings.plugins.disabling_notice', { name: busyName })
              : t('settings.plugins.upgrading_notice', { name: busyName })
        }}
      </span>
    </Message>

    <Message v-if="actionSuccess" severity="success" closable @close="actionSuccess = ''">
      {{ actionSuccess }}
    </Message>
    <Message v-if="actionError" severity="error" closable @close="actionError = ''">
      {{ actionError }}
    </Message>

    <section class="plugins-card">
      <div class="card-head">
        <i class="pi pi-box" />
        <strong>{{ t('settings.plugins.catalog_title') }}</strong>
      </div>

      <div v-if="loading" class="loading-box">
        <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
      </div>
      <p v-else-if="plugins.length === 0" class="empty-note">{{ t('settings.plugins.empty') }}</p>
      <div v-else class="table-wrap">
        <table class="fbv-table">
          <thead>
            <tr>
              <th>{{ t('settings.plugins.col_name') }}</th>
              <th>{{ t('settings.plugins.col_version') }}</th>
              <th>{{ t('settings.plugins.col_protected_tags') }}</th>
              <th>{{ t('settings.plugins.col_status') }}</th>
              <th class="text-right">{{ t('settings.plugins.col_actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in plugins" :key="p.id" :data-testid="`plugin-row-${p.id}`">
              <td>
                <strong>{{ p.name }}</strong>
                <div class="plugin-desc"><code>{{ p.id }}</code> — {{ p.description }}</div>
              </td>
              <td class="nowrap">
                <Tag :value="`v${p.version}`" severity="secondary" />
                <Tag
                  v-if="p.upgrade_available && p.bundled_version"
                  :value="`↑ v${p.bundled_version}`"
                  severity="info"
                  class="ml-xs"
                />
              </td>
              <td>
                <div v-if="p.protected_tags?.length" class="tag-pills">
                  <span
                    v-for="pt in p.protected_tags"
                    :key="pt.name"
                    class="tag-pill"
                    :style="{ backgroundColor: p.enabled ? (pt.color || '#0f766e') : '#94a3b8' }"
                    v-tooltip.top="p.enabled ? '' : t('settings.plugins.tag_created_on_enable')"
                  >
                    <i :class="p.enabled ? 'pi pi-lock' : 'pi pi-tag'" /> {{ pt.name }}
                  </span>
                </div>
                <span v-else class="text-muted">-</span>
              </td>
              <td class="nowrap">
                <Tag
                  v-if="busyId === p.id && busyAction"
                  :value="
                    busyAction === 'enable'
                      ? t('settings.plugins.enabling')
                      : busyAction === 'disable'
                        ? t('settings.plugins.disabling')
                        : t('settings.plugins.upgrading')
                  "
                  severity="warn"
                />
                <Tag
                  v-else
                  :value="p.enabled ? t('enabled') : t('disabled')"
                  :severity="p.enabled ? 'success' : 'secondary'"
                />
              </td>
              <td class="text-right nowrap-actions">
                <RouterLink v-if="p.enabled && busyId !== p.id" :to="`/plugin/${p.id}`" class="open-link">
                  <i class="pi pi-external-link" /> {{ t('settings.plugins.open') }}
                </RouterLink>
                <Button
                  v-if="p.upgrade_available"
                  :label="
                    busyId === p.id && busyAction === 'upgrade'
                      ? t('settings.plugins.upgrading')
                      : t('settings.plugins.upgrade', { version: p.bundled_version })
                  "
                  icon="pi pi-arrow-circle-up"
                  severity="info"
                  size="small"
                  :loading="busyId === p.id && busyAction === 'upgrade'"
                  :disabled="Boolean(busyId)"
                  @click="handleUpgrade(p)"
                />
                <Button
                  v-if="!p.enabled"
                  :label="
                    busyId === p.id && busyAction === 'enable'
                      ? t('settings.plugins.enabling')
                      : t('settings.plugins.enable')
                  "
                  icon="pi pi-power-off"
                  severity="success"
                  size="small"
                  :loading="busyId === p.id && busyAction === 'enable'"
                  :disabled="Boolean(busyId)"
                  @click="toggleEnable(p, true)"
                />
                <Button
                  v-else
                  :label="
                    busyId === p.id && busyAction === 'disable'
                      ? t('settings.plugins.disabling')
                      : t('settings.plugins.disable')
                  "
                  icon="pi pi-ban"
                  severity="warn"
                  size="small"
                  :loading="busyId === p.id && busyAction === 'disable'"
                  :disabled="Boolean(busyId)"
                  @click="toggleEnable(p, false)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.settings-plugins {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.page-title {
  margin: 0;
  font-size: 1.45rem;
}

.busy-notice-content {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
}

.plugins-card {
  background: var(--fbv-surface-card);
  border: 1px solid var(--fbv-border-color);
  border-radius: 10px;
  overflow: hidden;
}

.card-head {
  padding: 12px 16px;
  background: var(--fbv-surface-subtle);
  border-bottom: 1px solid var(--fbv-border-color);
  display: flex;
  align-items: center;
  gap: 8px;
}

.loading-box,
.empty-note {
  padding: 24px;
  text-align: center;
  color: var(--fbv-text-muted);
}

.table-wrap {
  overflow-x: auto;
}

.fbv-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}

.fbv-table th,
.fbv-table td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--fbv-border-color);
  text-align: left;
  vertical-align: middle;
}

.plugin-desc {
  font-size: 0.8rem;
  color: var(--fbv-text-muted);
  margin-top: 2px;
}

.tag-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.tag-pill {
  color: #fff;
  font-size: 0.74rem;
  padding: 2px 8px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.nowrap {
  white-space: nowrap;
}

.text-right {
  text-align: right !important;
}

.nowrap-actions {
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  justify-content: flex-end;
  width: 100%;
}

.open-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--fbv-border-color);
  color: var(--fbv-text);
  text-decoration: none;
  font-size: 0.82rem;
}

.ml-xs {
  margin-left: 4px;
}

.text-muted {
  color: var(--fbv-text-muted);
}
</style>
