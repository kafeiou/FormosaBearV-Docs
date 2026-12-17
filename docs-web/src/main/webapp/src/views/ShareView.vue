<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import DOMPurify from 'dompurify'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Checkbox from 'primevue/checkbox'
import InputNumber from 'primevue/inputnumber'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import FilePreviewModal from '@/components/FilePreviewModal.vue'
import { buildDocumentPdfUrl, getDocument, type DocumentDetail } from '@/api/document'
import { fileDataUrl, fileZipUrl, listFiles, type FileItem } from '@/api/file'
import { listComments, type CommentItem } from '@/api/comment'
import {
  formatDate,
  formatDateTime,
  formatFileSize,
  getFileIconClass,
  getFileIconColor,
} from '@/utils/format'
import { useThemeStore } from '@/stores/theme'
import { useAppStore } from '@/stores/app'
import { getLanguageLabel } from '@/constants/locales'

const { t } = useI18n()
const route = useRoute()
const themeStore = useThemeStore()
const appStore = useAppStore()

const documentId = computed(() => String(route.params.documentId || ''))
const shareId = computed(() => String(route.params.shareId || ''))

const loading = ref(true)
const denied = ref(false)
const doc = ref<DocumentDetail | null>(null)
const files = ref<FileItem[]>([])
const comments = ref<CommentItem[]>([])
const displayMode = ref<'grid' | 'list'>(
  localStorage.getItem('fileDisplayMode') === 'list' ? 'list' : 'grid',
)

const previewOpen = ref(false)
const previewFileId = ref('')
const thumbErrors = ref<Set<string>>(new Set())

function markThumbError(fileId: string) {
  const next = new Set(thumbErrors.value)
  next.add(fileId)
  thumbErrors.value = next
}

const pdfDialogOpen = ref(false)
const pdfForm = reactive({
  metadata: false,
  comments: false,
  fitimagetopage: true,
  margin: 10,
})

const allowExport = computed(() => Boolean(doc.value?.share_allow_export))
const sanitizedDescription = computed(() =>
  doc.value?.description ? DOMPurify.sanitize(doc.value.description) : '',
)

watch(displayMode, (v) => {
  localStorage.setItem('fileDisplayMode', v)
})

async function loadShared() {
  if (!documentId.value || !shareId.value) {
    denied.value = true
    loading.value = false
    return
  }
  loading.value = true
  denied.value = false
  try {
    const [d, fList, cList] = await Promise.all([
      getDocument(documentId.value, shareId.value),
      listFiles(documentId.value, shareId.value).catch(() => [] as FileItem[]),
      listComments(documentId.value, shareId.value).catch(() => [] as CommentItem[]),
    ])
    doc.value = d
    files.value = fList
    comments.value = cList
  } catch {
    denied.value = true
    doc.value = null
  } finally {
    loading.value = false
  }
}

watch([documentId, shareId], () => {
  loadShared()
})

onMounted(() => {
  void appStore.refresh()
  loadShared()
})

function openPreview(file: FileItem) {
  previewFileId.value = file.id
  previewOpen.value = true
}

function submitPdfExport() {
  if (!doc.value) return
  const url = buildDocumentPdfUrl(doc.value.id, {
    metadata: pdfForm.metadata,
    comments: pdfForm.comments,
    fitimagetopage: pdfForm.fitimagetopage,
    margin: pdfForm.margin,
    share: shareId.value,
  })
  window.open(url, '_blank', 'noopener')
  pdfDialogOpen.value = false
}
</script>

<template>
  <div class="share-page" data-testid="share-view">
    <header class="share-header">
      <div class="share-brand">
        <img :src="'api/theme/image/logo?v=3.03'" alt="Logo" class="share-logo" />
        <span class="brand-wordmark">
          <span class="brand-formosa">Formosa</span><span class="brand-bear">Bear</span><span class="brand-v">V</span>
        </span>
      </div>
      <div class="share-header-actions">
        <template v-if="doc && allowExport">
          <a v-if="files.length > 0" :href="fileZipUrl(doc.id, shareId)" target="_blank" rel="noopener" class="btn-link">
            <Button :label="t('document.view.download_files')" icon="pi pi-download" severity="secondary" outlined size="small" />
          </a>
          <Button
            :label="t('document.view.export_pdf')"
            icon="pi pi-file-pdf"
            severity="secondary"
            outlined
            size="small"
            @click="pdfDialogOpen = true"
          />
        </template>
        <Button
          :icon="themeStore.isDark ? 'pi pi-sun' : 'pi pi-moon'"
          severity="secondary"
          text
          rounded
          @click="themeStore.toggleDarkMode()"
        />
      </div>
    </header>

    <main class="share-main">
      <div v-if="loading" class="state-card">
        <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
      </div>

      <div v-else-if="denied || !doc" class="state-card" data-testid="share-denied">
        <Message severity="error" :closable="false">
          {{ t('document.view.forbidden') }}
        </Message>
      </div>

      <div v-else class="share-grid">
        <div class="share-card">
          <h1 class="share-title" data-testid="share-doc-title">{{ doc.title }}</h1>
          <div class="share-meta">
            <span>{{ formatDateTime(doc.create_date) }}</span>
            <span v-if="doc.language">· {{ getLanguageLabel(doc.language) }}</span>
            <Tag
              :severity="allowExport ? 'success' : 'secondary'"
              :value="allowExport ? t('document.share.mode_allow_export') : t('document.share.mode_preview_only')"
            />
          </div>

          <div v-if="doc.tags?.length" class="tag-row">
            <span
              v-for="tg in doc.tags"
              :key="tg.id"
              class="tag-pill"
              :style="{ backgroundColor: tg.color || '#64748b' }"
            >
              {{ tg.name }}
            </span>
          </div>

          <div v-if="sanitizedDescription" class="share-desc" v-html="sanitizedDescription" />

          <div class="files-bar">
            <h3>
              <i class="pi pi-paperclip" />
              {{ t('document.view.content.content') }} ({{ files.length }})
            </h3>
            <div class="mode-btns">
              <Button
                icon="pi pi-list"
                :severity="displayMode === 'list' ? 'primary' : 'secondary'"
                :outlined="displayMode !== 'list'"
                size="small"
                @click="displayMode = 'list'"
              />
              <Button
                icon="pi pi-th-large"
                :severity="displayMode === 'grid' ? 'primary' : 'secondary'"
                :outlined="displayMode !== 'grid'"
                size="small"
                @click="displayMode = 'grid'"
              />
            </div>
          </div>

          <div v-if="files.length > 0 && displayMode === 'grid'" class="file-grid">
            <div v-for="file in files" :key="file.id" class="file-card" data-testid="share-file-card" @click="openPreview(file)">
              <div class="file-thumb">
                <img
                  v-if="!thumbErrors.has(file.id)"
                  :src="fileDataUrl(file.id, { size: 'thumb', share: shareId })"
                  :alt="file.name"
                  @error="markThumbError(file.id)"
                />
                <i
                  v-else
                  :class="getFileIconClass(file.mimetype, file.name)"
                  class="file-icon"
                  :style="{ color: getFileIconColor(file.mimetype, file.name) }"
                />
              </div>
              <div class="file-name" :title="file.name">{{ file.name }}</div>
              <div class="file-sub">
                <span>{{ formatFileSize(file.size) }}</span>
                <span>v{{ (file.version ?? 0) + 1 }}.0</span>
              </div>
            </div>
          </div>

          <div v-else-if="files.length > 0 && displayMode === 'list'" class="table-wrap">
            <table class="file-table">
              <thead>
                <tr>
                  <th>{{ t('document.view.content.col_filename') }}</th>
                  <th>{{ t('document.view.content.col_type') }}</th>
                  <th>{{ t('document.view.content.col_size') }}</th>
                  <th>{{ t('document.view.content.col_version') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="file in files" :key="file.id" class="clickable-row" @click="openPreview(file)">
                  <td>{{ file.name }}</td>
                  <td>{{ file.mimetype }}</td>
                  <td>{{ formatFileSize(file.size) }}</td>
                  <td>v{{ (file.version ?? 0) + 1 }}.0</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <aside class="share-comments">
          <div class="comments-title">
            <i class="pi pi-comments" />
            <span>{{ t('document.view.comments') }}</span>
          </div>
          <div v-if="comments.length === 0" class="comments-empty">
            {{ t('document.view.no_comments') }}
          </div>
          <div v-else class="comments-list">
            <div v-for="c in comments" :key="c.id" class="comment-box">
              <strong>{{ c.creator_name || c.creator }}</strong>
              <p>{{ c.content }}</p>
              <span class="comment-date">{{ formatDate(c.create_date) }}</span>
            </div>
          </div>
        </aside>
      </div>
    </main>

    <FilePreviewModal
      v-model:visible="previewOpen"
      v-model:active-file-id="previewFileId"
      :files="files"
      :document="doc"
      :share-id="shareId"
      :share-allow-export="allowExport"
    />

    <Dialog v-model:visible="pdfDialogOpen" modal :header="t('document.pdf.export_title')" :style="{ width: '26rem', maxWidth: '95vw' }">
      <div class="dialog-stack">
        <label class="check-row">
          <Checkbox v-model="pdfForm.metadata" binary />
          <span>{{ t('document.pdf.export_metadata') }}</span>
        </label>
        <label class="check-row">
          <Checkbox v-model="pdfForm.comments" binary />
          <span>{{ t('document.pdf.export_comments') }}</span>
        </label>
        <label class="check-row">
          <Checkbox v-model="pdfForm.fitimagetopage" binary />
          <span>{{ t('document.pdf.fit_to_page') }}</span>
        </label>
        <div class="margin-row">
          <label>{{ t('document.pdf.margin') }} ({{ t('document.pdf.millimeter') }})</label>
          <InputNumber v-model="pdfForm.margin" :min="0" :max="50" show-buttons />
        </div>
        <div class="dialog-footer">
          <Button :label="t('cancel')" severity="secondary" outlined @click="pdfDialogOpen = false" />
          <Button :label="t('document.view.export_pdf')" icon="pi pi-file-pdf" @click="submitPdfExport" />
        </div>
      </div>
    </Dialog>
  </div>
</template>

<style scoped>
.share-page {
  min-height: 100vh;
  background: var(--fbv-bg-page);
  color: var(--fbv-text-color);
  display: flex;
  flex-direction: column;
}

.share-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 20px;
  background: var(--fbv-surface-card);
  border-bottom: 1px solid var(--fbv-border-color);
}

.share-brand {
  display: flex;
  align-items: center;
  gap: 8px;
}

.share-logo {
  height: 28px;
  width: auto;
}

.brand-wordmark {
  font-weight: 800;
  font-size: 1.05rem;
}

.brand-formosa {
  color: #0284c7;
}

.brand-bear {
  color: var(--fbv-text-color);
}

.brand-v {
  display: inline-block;
  margin-left: 2px;
  padding: 0 5px;
  border-radius: 4px;
  background: #f59e0b;
  color: #111827;
  font-size: 0.85rem;
}

.share-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.btn-link {
  text-decoration: none;
}

.share-main {
  max-width: 1200px;
  width: 100%;
  margin: 20px auto;
  padding: 0 16px;
}

.state-card {
  background: var(--fbv-surface-card);
  border: 1px solid var(--fbv-border-color);
  border-radius: 10px;
  padding: 36px;
  text-align: center;
}

.share-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 16px;
  align-items: start;
}

.share-card,
.share-comments {
  background: var(--fbv-surface-card);
  border: 1px solid var(--fbv-border-color);
  border-radius: 10px;
  padding: 20px;
}

.share-title {
  margin: 0;
  font-size: 1.4rem;
}

.share-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 6px;
  font-size: 0.86rem;
  color: var(--fbv-text-muted);
}

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}

.tag-pill {
  color: #fff;
  font-size: 0.76rem;
  padding: 2px 9px;
  border-radius: 999px;
}

.share-desc {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--fbv-surface-subtle);
  white-space: pre-wrap;
}

.files-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 18px;
  margin-bottom: 10px;
}

.files-bar h3 {
  margin: 0;
  font-size: 1rem;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.mode-btns {
  display: flex;
  gap: 4px;
}

.file-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 12px;
}

.file-card {
  border: 1px solid var(--fbv-border-color);
  border-radius: 8px;
  padding: 10px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.file-card:hover {
  border-color: var(--p-primary-color);
}

.file-thumb {
  height: 110px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--fbv-surface-subtle);
  border-radius: 6px;
  overflow: hidden;
}

.file-thumb img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.file-icon {
  font-size: 2rem;
  color: var(--p-primary-color);
}

.file-name {
  font-weight: 600;
  font-size: 0.85rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.file-sub {
  display: flex;
  justify-content: space-between;
  font-size: 0.75rem;
  color: var(--fbv-text-muted);
}

.table-wrap {
  overflow-x: auto;
}

.file-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}

.file-table th,
.file-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--fbv-border-color);
  text-align: left;
}

.clickable-row {
  cursor: pointer;
}

.clickable-row:hover {
  background: var(--fbv-surface-subtle);
}

.comments-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--fbv-border-color);
  margin-bottom: 10px;
}

.comments-empty {
  text-align: center;
  color: var(--fbv-text-muted);
  font-size: 0.86rem;
  padding: 14px 0;
}

.comments-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.comment-box {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--fbv-surface-subtle);
}

.comment-box p {
  margin: 4px 0;
  font-size: 0.88rem;
  white-space: pre-wrap;
}

.comment-date {
  font-size: 0.74rem;
  color: var(--fbv-text-muted);
}

.dialog-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.check-row {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.margin-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

@media (max-width: 900px) {
  .share-grid {
    grid-template-columns: 1fr;
  }
}
</style>
