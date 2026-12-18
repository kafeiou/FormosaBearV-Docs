import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ImportPreviewResult } from '@/api/workflow'

export interface PendingWorkflowDraft {
  source: 'json' | 'builtin'
  preview: ImportPreviewResult
  rawJson?: string
  builtinFolder?: string
  builtinLocale?: string
}

export const useWorkflowDraftStore = defineStore('workflowDraft', () => {
  const pendingDraft = ref<PendingWorkflowDraft | null>(null)

  function setDraft(draft: PendingWorkflowDraft) {
    pendingDraft.value = draft
  }

  function consumeDraft(): PendingWorkflowDraft | null {
    const val = pendingDraft.value
    pendingDraft.value = null
    return val
  }

  function clearDraft() {
    pendingDraft.value = null
  }

  return {
    pendingDraft,
    setDraft,
    consumeDraft,
    clearDraft,
  }
})
