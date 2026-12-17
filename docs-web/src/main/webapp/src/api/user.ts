import api, { toFormBody } from './client'

export interface UserDepartment {
  id: string
  name: string
  org_level?: number
  display_names?: Record<string, string>
}

export interface UserInfo {
  anonymous: boolean
  username?: string
  name?: string
  email?: string
  storage_quota?: number
  storage_current?: number
  totp_enabled?: boolean
  first_connection?: boolean
  onboarding?: boolean
  base_functions?: string[]
  groups?: string[]
  departments?: UserDepartment[]
  can_manage_workflows?: boolean
  impersonating?: boolean
  impersonator?: string | { username: string; name?: string }
  job_title?: string
  job_rank?: number
  [key: string]: unknown
}

export async function fetchCurrentUser(): Promise<UserInfo> {
  const { data } = await api.get<UserInfo>('/user')
  return data
}

export async function loginUser(payload: {
  username: string
  password: string
  code?: string
  remember?: boolean
}): Promise<void> {
  await api.post(
    '/user/login',
    toFormBody({
      username: payload.username,
      password: payload.password,
      code: payload.code || '',
      remember: payload.remember ? 'true' : 'false',
    }),
  )
}

export async function logoutUser(): Promise<void> {
  await api.post('/user/logout')
}

export async function requestPasswordLost(username: string): Promise<void> {
  await api.post('/user/password_lost', toFormBody({ username }))
}

export async function resetPassword(key: string, password: string): Promise<void> {
  await api.post('/user/password_reset', toFormBody({ key, password }))
}

export async function revertImpersonation(): Promise<void> {
  await api.post('/user/impersonate/revert')
}
