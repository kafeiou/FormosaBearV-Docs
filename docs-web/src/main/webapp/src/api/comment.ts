import api, { toFormBody } from './client'

export interface CommentItem {
  id: string
  content: string
  creator: string
  creator_name?: string
  creator_gravatar?: string
  create_date: number
}

export async function listComments(documentId: string, shareId?: string): Promise<CommentItem[]> {
  const params = shareId ? { share: shareId } : undefined
  const { data } = await api.get<{ comments?: CommentItem[] }>(`/comment/${encodeURIComponent(documentId)}`, { params })
  return data?.comments ?? []
}

export async function addComment(documentId: string, content: string): Promise<CommentItem> {
  const { data } = await api.put<CommentItem>('/comment', toFormBody({ id: documentId, content }))
  return data
}

export async function deleteComment(commentId: string): Promise<void> {
  await api.delete(`/comment/${encodeURIComponent(commentId)}`)
}
