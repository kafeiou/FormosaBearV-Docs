import { defineStore } from 'pinia'
import { ref } from 'vue'
import { searchAclTargets, type AclTargetGroup, type AclTargetUser } from '@/api/acl'
import { getActiveLocale } from '@/i18n'

export const useDirectoryStore = defineStore('directory', () => {
  const users = ref<AclTargetUser[]>([])
  const groups = ref<AclTargetGroup[]>([])
  const loaded = ref(false)
  let inflight: Promise<void> | null = null

  async function ensureLoaded(force = false): Promise<void> {
    if (loaded.value && !force) return
    if (inflight && !force) return inflight
    inflight = (async () => {
      try {
        const res = await searchAclTargets('')
        users.value = res.users
        groups.value = res.groups
        loaded.value = true
      } catch {
        // Keep existing cache on transient error
      } finally {
        inflight = null
      }
    })()
    return inflight
  }

  function invalidate() {
    loaded.value = false
  }

  function formatUserDisplay(username?: string | null, explicitName?: string | null): string {
    if (!username) return ''
    if (explicitName && explicitName.trim()) return explicitName.trim()
    const found = users.value.find((u) => u.name === username)
    if (found?.display_name && found.display_name.trim()) return found.display_name.trim()
    return username
  }

  function getUserTooltip(username?: string | null, explicitName?: string | null): string {
    if (!username) return ''
    const disp = formatUserDisplay(username, explicitName)
    return disp && disp !== username ? `${username} (${disp})` : username
  }

  function formatGroupDisplay(groupName?: string | null, explicitMap?: Record<string, string> | null): string {
    if (!groupName) return ''
    const map = explicitMap ?? groups.value.find((g) => g.name === groupName)?.display_names
    if (map && typeof map === 'object') {
      const lang = getActiveLocale()
      if (map[lang]?.trim()) return map[lang].trim()
      const prefix = lang.split('_')[0]
      if (map[prefix]?.trim()) return map[prefix].trim()
      if (map.en?.trim()) return map.en.trim()
    }
    return groupName
  }

  function getGroupTooltip(groupName?: string | null, explicitMap?: Record<string, string> | null): string {
    if (!groupName) return ''
    const disp = formatGroupDisplay(groupName, explicitMap)
    return disp && disp !== groupName ? `${disp} [${groupName}]` : groupName
  }

  return {
    users,
    groups,
    loaded,
    ensureLoaded,
    invalidate,
    formatUserDisplay,
    getUserTooltip,
    formatGroupDisplay,
    getGroupTooltip,
  }
})
