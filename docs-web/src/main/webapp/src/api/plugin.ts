import api from './client'

export interface EnabledPlugin {
  id: string
  name: string
  nav_label?: string
  nav_label_i18n?: Record<string, string>
  version: string
  entry: string
  icon?: string
  default_locale?: string
  display_names?: Record<string, string>
  [key: string]: unknown
}

export async function fetchEnabledPlugins(): Promise<EnabledPlugin[]> {
  const { data } = await api.get<{ plugins?: EnabledPlugin[] }>('/plugin/enabled')
  return data?.plugins ?? []
}

export interface WorkflowSummaryCounts {
  pending_count: number
  unassigned_count: number
}

export async function fetchWorkflowSummary(): Promise<WorkflowSummaryCounts> {
  const { data } = await api.get<WorkflowSummaryCounts>('/route/summary')
  return {
    pending_count: data?.pending_count ?? 0,
    unassigned_count: data?.unassigned_count ?? 0,
  }
}
