import api from './client'

export interface AuditLogItem {
  id: string
  username: string
  target: string
  class: string
  type: 'CREATE' | 'UPDATE' | 'DELETE' | 'DOWNLOAD' | 'RESTORE'
  message?: string
  create_date: number
}

export interface AuditLogResponse {
  total: number
  logs: AuditLogItem[]
}

export async function listAuditLogs(params: {
  document?: string
  limit?: number
  offset?: number
  type?: string
  entity_class?: string
}): Promise<AuditLogResponse> {
  const clean: Record<string, string | number> = {}
  if (params.document) clean.document = params.document
  if (params.limit) clean.limit = params.limit
  if (params.offset !== undefined) clean.offset = params.offset
  if (params.type) clean.type = params.type
  if (params.entity_class) clean.entity_class = params.entity_class
  const { data } = await api.get<AuditLogResponse>('/auditlog', { params: clean })
  return {
    total: data?.total ?? 0,
    logs: data?.logs ?? [],
  }
}

export interface TrashDocumentItem {
  id: string
  title: string
  language?: string
  creator: string
  create_date?: number
  delete_date?: number
  file_count?: number
  total_size?: number
}

export interface TrashFileItem {
  id: string
  name: string
  mimetype?: string
  size?: number
  document_id?: string
  document_title?: string
  creator: string
  delete_date?: number
}

export interface TrashListResponse {
  documents: TrashDocumentItem[]
  files: TrashFileItem[]
  is_admin: boolean
  file_delete: boolean
}

export async function listTrash(all = false): Promise<TrashListResponse> {
  const { data } = await api.get<TrashListResponse>('/trash', { params: { all } })
  return {
    documents: data?.documents ?? [],
    files: data?.files ?? [],
    is_admin: Boolean(data?.is_admin),
    file_delete: Boolean(data?.file_delete),
  }
}

export async function restoreTrashDocument(id: string): Promise<void> {
  await api.post(`/trash/document/${encodeURIComponent(id)}/restore`)
}

export async function purgeTrashDocument(id: string): Promise<void> {
  await api.delete(`/trash/document/${encodeURIComponent(id)}`)
}

export async function restoreTrashFile(id: string): Promise<void> {
  await api.post(`/trash/file/${encodeURIComponent(id)}/restore`)
}

export async function purgeTrashFile(id: string): Promise<void> {
  await api.delete(`/trash/file/${encodeURIComponent(id)}`)
}

export async function emptyTrash(all = false): Promise<void> {
  await api.delete('/trash/empty', { params: { all } })
}
