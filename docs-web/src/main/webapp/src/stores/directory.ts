import { defineStore } from 'pinia'
import { ref } from 'vue'
import { searchAclTargets, type AclTargetGroup, type AclTargetUser } from '@/api/acl'
import { listUsers } from '@/api/user'
import { getActiveLocale } from '@/i18n'
import { useAuthStore } from './auth'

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
        const [res, allUsers] = await Promise.all([
          searchAclTargets(''),
          listUsers(1, true).catch(() => []),
        ])
        const userMap = new Map<string, AclTargetUser>()
        for (const u of res.users) {
          userMap.set(u.name, u)
        }
        for (const u of allUsers) {
          if (!userMap.has(u.username)) {
            userMap.set(u.username, {
              name: u.username,
              type: 'USER',
              display_name: u.name,
              email: u.email,
              job_title: u.job_title,
            })
          } else if (u.name && !userMap.get(u.username)!.display_name) {
            userMap.get(u.username)!.display_name = u.name
          }
        }
        users.value = Array.from(userMap.values())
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
    const authStore = useAuthStore()
    if (authStore.user?.username === username && authStore.user?.name?.trim()) {
      return authStore.user.name.trim()
    }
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
