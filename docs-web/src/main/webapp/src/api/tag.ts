import api from './client'

export interface TagItem {
  id: string
  name: string
  color?: string
  parent?: string
  description?: string
  order?: number
  count?: number
  is_container?: boolean
  writable?: boolean
}

export interface MetadataDef {
  id: string
  name: string
  type: 'STRING' | 'INTEGER' | 'FLOAT' | 'DATE' | 'BOOLEAN'
}

export async function listTags(): Promise<TagItem[]> {
  const { data } = await api.get<{ tags?: TagItem[] }>('/tag/list')
  return data?.tags ?? []
}

export async function listMetadataDefs(): Promise<MetadataDef[]> {
  const { data } = await api.get<{ metadata?: MetadataDef[] }>('/metadata', {
    params: { sort_column: 1, asc: true },
  })
  return data?.metadata ?? []
}

export async function listVocabulary(name: string): Promise<string[]> {
  const { data } = await api.get<{ entries?: Array<{ value: string }> }>(`/vocabulary/${encodeURIComponent(name)}`)
  return (data?.entries ?? []).map((e) => e.value)
}
