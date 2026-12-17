import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fetchAppInfo, type AppInfo, type ReindexingStatus } from '@/api/app'

export const useAppStore = defineStore('app', () => {
  const info = ref<AppInfo | null>(null)
  const loaded = ref(false)
  const unavailable = ref(false)
  let reindexPollTimer: ReturnType<typeof setInterval> | null = null

  const isReindexing = computed(() => Boolean(info.value?.reindexing?.running))
  const isStartupMaintenance = computed(() => Boolean(info.value?.reindexing?.startup_maintenance))
  const needsInitialSetup = computed(
    () => Boolean(info.value && info.value.file_encrypt_locked === false),
  )

  async function refresh(): Promise<AppInfo | null> {
    try {
      const data = await fetchAppInfo()
      info.value = data
      loaded.value = true
      unavailable.value = false
      syncReindexPolling(data.reindexing)
      return data
    } catch {
      unavailable.value = true
      return null
    }
  }

  function setReindexingStatus(status: ReindexingStatus | undefined) {
    if (!info.value) {
      info.value = {
        current_version: '',
        default_language: 'eng',
        reindexing: status,
      }
    } else {
      info.value = { ...info.value, reindexing: status }
    }
    syncReindexPolling(status)
  }

  function syncReindexPolling(status?: ReindexingStatus) {
    if (status?.running) {
      if (!reindexPollTimer) {
        reindexPollTimer = setInterval(() => {
          void refresh()
        }, 2500)
      }
    } else if (reindexPollTimer) {
      clearInterval(reindexPollTimer)
      reindexPollTimer = null
    }
  }

  function stopPolling() {
    if (reindexPollTimer) {
      clearInterval(reindexPollTimer)
      reindexPollTimer = null
    }
  }

  return {
    info,
    loaded,
    unavailable,
    isReindexing,
    isStartupMaintenance,
    needsInitialSetup,
    refresh,
    setReindexingStatus,
    stopPolling,
  }
})
