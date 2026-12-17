import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fetchEnabledPlugins, fetchWorkflowSummary, type EnabledPlugin } from '@/api/plugin'

export const useWorkspaceStore = defineStore('workspace', () => {
  const pendingWorkflowCount = ref(0)
  const unassignedWorkflowCount = ref(0)
  const enabledPlugins = ref<EnabledPlugin[]>([])
  let pollTimer: ReturnType<typeof setInterval> | null = null

  const totalWorkflowBadgeCount = computed(
    () => pendingWorkflowCount.value + unassignedWorkflowCount.value,
  )

  async function refreshWorkflowBadge(): Promise<void> {
    try {
      const res = await fetchWorkflowSummary()
      pendingWorkflowCount.value = res.pending_count
      unassignedWorkflowCount.value = res.unassigned_count
    } catch {
      // Ignore transient polling errors
    }
  }

  async function refreshEnabledPlugins(): Promise<void> {
    try {
      enabledPlugins.value = await fetchEnabledPlugins()
    } catch {
      enabledPlugins.value = []
    }
  }

  function startPolling() {
    if (pollTimer) return
    pollTimer = setInterval(() => {
      void refreshWorkflowBadge()
    }, 60_000)
  }

  function reset() {
    pendingWorkflowCount.value = 0
    unassignedWorkflowCount.value = 0
    enabledPlugins.value = []
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  return {
    pendingWorkflowCount,
    unassignedWorkflowCount,
    totalWorkflowBadgeCount,
    enabledPlugins,
    refreshWorkflowBadge,
    refreshEnabledPlugins,
    startPolling,
    reset,
  }
})
