import api, { toFormBody } from './client'

export interface AclTargetUser {
  name: string
  display_name?: string
  email?: string
  job_title?: string
  job_rank?: number
  groups?: string[]
  type: 'USER'
}

export interface AclTargetGroup {
  name: string
  display_names?: Record<string, string>
  org_level?: number
  type: 'GROUP'
}

export type AclTarget = AclTargetUser | AclTargetGroup

export async function searchAclTargets(search = ''): Promise<{ users: AclTargetUser[]; groups: AclTargetGroup[] }> {
  const { data } = await api.get<{ users?: Omit<AclTargetUser, 'type'>[]; groups?: Omit<AclTargetGroup, 'type'>[] }>(
    '/acl/target/search',
    { params: { search } },
  )
  return {
    users: (data?.users ?? []).map((u) => ({ ...u, type: 'USER' as const })),
    groups: (data?.groups ?? []).map((g) => ({ ...g, type: 'GROUP' as const })),
  }
}

export interface AclAddResult {
  id?: string
  type?: 'USER' | 'GROUP' | 'SHARE'
  perm?: 'READ' | 'WRITE'
  name?: string
}

export async function addAcl(payload: {
  source: string
  perm: 'READ' | 'WRITE'
  target: string
  type: 'USER' | 'GROUP'
}): Promise<AclAddResult> {
  const { data } = await api.put<AclAddResult>('/acl', toFormBody(payload))
  return data || {}
}

export async function deleteAcl(sourceId: string, perm: string, targetId: string): Promise<void> {
  await api.delete(
    `/acl/${encodeURIComponent(sourceId)}/${encodeURIComponent(perm)}/${encodeURIComponent(targetId)}`,
  )
}

export async function createShare(payload: {
  id: string
  name?: string
  allow_export?: boolean
}): Promise<{ id: string; name: string; type: 'SHARE'; perm: 'READ'; allow_export?: boolean }> {
  const { data } = await api.put('/share', toFormBody(payload as Record<string, unknown>))
  return data
}

export async function deleteShare(shareId: string): Promise<void> {
  await api.delete(`/share/${encodeURIComponent(shareId)}`)
}
