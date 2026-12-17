import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  revertImpersonation as apiRevertImpersonation,
  type UserInfo,
} from '@/api/user'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<UserInfo>({ anonymous: true })
  const initialized = ref(false)
  const serverUnavailable = ref(false)

  const isAnonymous = computed(() => !user.value || user.value.anonymous === true)
  const isAuthenticated = computed(() => !isAnonymous.value)
  const isAdmin = computed(() => Boolean(user.value?.base_functions?.includes('ADMIN')))
  const isImpersonating = computed(() => Boolean(user.value?.impersonating))
  const isDirectAdmin = computed(() => isAdmin.value && !isImpersonating.value)

  const canManageTags = computed(() => {
    if (!isAuthenticated.value) return false
    if (isAdmin.value) return true
    const groups = user.value?.groups ?? []
    return groups.includes('administrators') || groups.includes('tag_editor')
  })

  const canManageWorkflows = computed(() => {
    if (!isAuthenticated.value) return false
    return isAdmin.value || Boolean(user.value?.can_manage_workflows)
  })

  const displayName = computed(() => {
    const u = user.value
    if (!u || u.anonymous) return ''
    return (u.name && u.name.trim()) ? u.name.trim() : (u.username || '')
  })

  async function refreshUser(force = false): Promise<UserInfo> {
    if (initialized.value && !force) {
      return user.value
    }
    try {
      const data = await fetchCurrentUser()
      user.value = data || { anonymous: true }
      initialized.value = true
      serverUnavailable.value = false
      return user.value
    } catch {
      serverUnavailable.value = true
      user.value = { anonymous: true }
      initialized.value = true
      return user.value
    }
  }

  async function login(payload: {
    username: string
    password: string
    code?: string
    remember?: boolean
  }): Promise<UserInfo> {
    await loginUser(payload)
    return await refreshUser(true)
  }

  async function logout(): Promise<void> {
    try {
      await logoutUser()
    } finally {
      user.value = { anonymous: true }
      initialized.value = true
    }
  }

  async function revertImpersonation(): Promise<UserInfo> {
    await apiRevertImpersonation()
    return await refreshUser(true)
  }

  return {
    user,
    initialized,
    serverUnavailable,
    isAnonymous,
    isAuthenticated,
    isAdmin,
    isImpersonating,
    isDirectAdmin,
    canManageTags,
    canManageWorkflows,
    displayName,
    refreshUser,
    login,
    logout,
    revertImpersonation,
  }
})
