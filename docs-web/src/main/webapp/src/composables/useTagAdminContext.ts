import type { InjectionKey, Ref } from 'vue'
import type { TagItem } from '@/api/tag'

export interface TagAdminContext {
  tags: Ref<TagItem[]>
  canManageTags: Ref<boolean>
  focusRootId: Ref<string | null>
  loadTags: () => Promise<void>
  notifyDocumentTagsUpdated: (payload?: {
    documentId?: string
    tagIds?: string[]
    isNew?: boolean
  }) => Promise<void>
  notifyDocumentFilesUpdated: () => Promise<void>
  notifyDocumentDeleted: () => Promise<void>
}

export const TAG_ADMIN_CONTEXT_KEY: InjectionKey<TagAdminContext> = Symbol('tagAdminContext')
