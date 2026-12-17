<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import { useConfirm } from 'primevue/useconfirm'
import DOMPurify from 'dompurify'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Paginator from 'primevue/paginator'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import {
  emptyTrash,
  listTrash,
  purgeTrashDocument,
  purgeTrashFile,
  restoreTrashDocument,
  restoreTrashFile,
  type TrashDocumentItem,
  type TrashFileItem,
} from '@/api/auditlog'
import { extractApiError } from '@/api/client'
import { formatDateTime, formatFileSize } from '@/utils/format'
import { getLanguageLabel } from '@/constants/locales'
import { useDirectoryStore } from '@/stores/directory'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const toast = useToast()
const confirm = useConfirm()
const directory = useDirectoryStore()
const authStore = useAuthStore()

const activeTab = ref<'documents' | 'files'>('documents')
const showAll = ref(false)
const searchText = ref('')
const loading = ref(false)
const isAdmin = ref(false)
const fileDeleteMode = ref(false)
const sanitizedPermanentWarning = computed(() => DOMPurify.sanitize(t('trash.permanent_mode_warning')))

const documents = ref<TrashDocumentItem[]>([])
const files = ref<TrashFileItem[]>([])

const pageSizeOptions = [20, 50, 100]
const docPageSize = ref(20)
const docFirst = ref(0)
const filePageSize = ref(20)
const fileFirst = ref(0)

const filteredDocuments = computed(() => {
  const q = searchText.value.trim().toLowerCase()
  if (!q) return documents.value
  return documents.value.filter((d) => {
    const hay = `${d.title || ''} ${d.language || ''} ${d.creator || ''} ${directory.formatUserDisplay(d.creator)}`.toLowerCase()
    return hay.includes(q)
  })
})

const pagedDocuments = computed(() =>
  filteredDocuments.value.slice(docFirst.value, docFirst.value + docPageSize.value),
)

const filteredFiles = computed(() => {
  const q = searchText.value.trim().toLowerCase()
  if (!q) return files.value
  return files.value.filter((f) => {
    const hay = `${f.name || ''} ${f.id || ''} ${f.document_title || ''} ${f.creator || ''} ${directory.formatUserDisplay(f.creator)}`.toLowerCase()
    return hay.includes(q)
  })
})

const pagedFiles = computed(() =>
  filteredFiles.value.slice(fileFirst.value, fileFirst.value + filePageSize.value),
)

function onSearchChange() {
  docFirst.value = 0
  fileFirst.value = 0
}

function clearSearch() {
  searchText.value = ''
  onSearchChange()
}

async function loadTrash() {
  loading.value = true
  try {
    const res = await listTrash(showAll.value)
    documents.value = res.documents
    files.value = res.files
    isAdmin.value = res.is_admin
    fileDeleteMode.value = res.file_delete
    if (docFirst.value >= filteredDocuments.value.length) docFirst.value = 0
    if (fileFirst.value >= filteredFiles.value.length) fileFirst.value = 0
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('trash.title'),
      detail: extractApiError(err).message,
      life: 4000,
    })
  } finally {
    loading.value = false
  }
}

function toggleShowAll() {
  showAll.value = !showAll.value
  loadTrash()
}

function showRestoreError(err: unknown) {
  const apiErr = extractApiError(err)
  let summary = t('trash.error_restore_title')
  let detail = t('trash.error_restore_message')
  if (apiErr.type === 'QuotaReached') {
    summary = t('trash.error_quota_title')
    detail = t('trash.error_quota_message')
  } else if (apiErr.type === 'FileNameDuplicate') {
    summary = t('trash.error_duplicate_title')
    detail = t('trash.error_duplicate_message')
  } else if (apiErr.type === 'ParentDocumentInTrash') {
    summary = t('trash.error_parent_in_trash_title')
    detail = t('trash.error_parent_in_trash_message')
  } else if (apiErr.message) {
    detail = apiErr.message
  }
  toast.add({ severity: 'error', summary, detail, life: 5000 })
}

async function onRestoreDocument(doc: TrashDocumentItem) {
  try {
    await restoreTrashDocument(doc.id)
    await authStore.refreshUser()
    await loadTrash()
    toast.add({
      severity: 'success',
      summary: t('trash.restore'),
      detail: doc.title,
      life: 3000,
    })
  } catch (err) {
    showRestoreError(err)
  }
}

function onPurgeDocument(doc: TrashDocumentItem) {
  confirm.require({
    header: t('trash.purge_document_title'),
    message: t('trash.purge_document_message', { title: doc.title }),
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: t('trash.purge'),
    rejectLabel: t('cancel'),
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await purgeTrashDocument(doc.id)
        await authStore.refreshUser()
        await loadTrash()
      } catch (err) {
        toast.add({ severity: 'error', summary: t('trash.purge'), detail: extractApiError(err).message, life: 4000 })
      }
    },
  })
}

async function onRestoreFile(file: TrashFileItem) {
  try {
    await restoreTrashFile(file.id)
    await authStore.refreshUser()
    await loadTrash()
    toast.add({
      severity: 'success',
      summary: t('trash.restore'),
      detail: file.name || file.id,
      life: 3000,
    })
  } catch (err) {
    showRestoreError(err)
  }
}

function onPurgeFile(file: TrashFileItem) {
  confirm.require({
    header: t('trash.purge_file_title'),
    message: t('trash.purge_file_message', { name: file.name || file.id }),
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: t('trash.purge'),
    rejectLabel: t('cancel'),
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await purgeTrashFile(file.id)
        await authStore.refreshUser()
        await loadTrash()
      } catch (err) {
        toast.add({ severity: 'error', summary: t('trash.purge'), detail: extractApiError(err).message, life: 4000 })
      }
    },
  })
}

function onEmptyTrash() {
  confirm.require({
    header: t('trash.empty_trash_title'),
    message: t('trash.empty_trash_message'),
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: t('trash.empty_trash'),
    rejectLabel: t('cancel'),
    acceptClass: 'p-button-danger',
    accept: async () => {
      try {
        await emptyTrash(showAll.value)
        await authStore.refreshUser()
        await loadTrash()
      } catch (err) {
        toast.add({ severity: 'error', summary: t('trash.empty_trash'), detail: extractApiError(err).message, life: 4000 })
      }
    },
  })
}

onMounted(() => {
  directory.ensureLoaded()
  loadTrash()
})
</script>

<template>
  <div class="trash-card" data-testid="trash-view">
    <div class="trash-header">
      <div>
        <h2>
          <i class="pi pi-trash" />
          {{ t('trash.title') }}
        </h2>
        <p class="trash-subtitle">{{ t('trash.subtitle') }}</p>
      </div>
      <div class="trash-actions">
        <Button
          v-if="isAdmin"
          :label="t('trash.show_all_users')"
          icon="pi pi-users"
          :severity="showAll ? 'info' : 'secondary'"
          :outlined="!showAll"
          size="small"
          data-testid="trash-show-all-btn"
          @click="toggleShowAll"
        />
        <Button
          :label="t('trash.refresh')"
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          size="small"
          @click="loadTrash"
        />
        <Button
          :label="t('trash.empty_trash')"
          icon="pi pi-trash"
          severity="danger"
          size="small"
          :disabled="documents.length === 0 && files.length === 0"
          data-testid="trash-empty-btn"
          @click="onEmptyTrash"
        />
      </div>
    </div>

    <Message v-if="fileDeleteMode" severity="warn" :closable="false">
      <span v-html="sanitizedPermanentWarning" />
    </Message>

    <!-- Search -->
    <div class="trash-search-row">
      <div class="search-wrap">
        <i class="pi pi-search search-icon" />
        <InputText
          v-model="searchText"
          :placeholder="t('trash.search_placeholder')"
          class="search-input"
          data-testid="trash-search-input"
          @input="onSearchChange"
        />
        <button
          v-if="searchText"
          type="button"
          class="clear-btn"
          :title="t('document.search_clear')"
          @click="clearSearch"
        >
          <i class="pi pi-times" />
        </button>
      </div>
    </div>

    <!-- Tabs -->
    <div class="tab-bar">
      <button
        type="button"
        class="tab-btn"
        :class="{ active: activeTab === 'documents' }"
        data-testid="trash-tab-documents"
        @click="activeTab = 'documents'"
      >
        <i class="pi pi-book" />
        {{ t('trash.tab_documents') }}
        <Tag severity="secondary" :value="String(documents.length)" />
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: activeTab === 'files' }"
        data-testid="trash-tab-files"
        @click="activeTab = 'files'"
      >
        <i class="pi pi-file" />
        {{ t('trash.tab_files') }}
        <Tag severity="secondary" :value="String(files.length)" />
      </button>
    </div>

    <div v-if="loading" class="state-box">
      <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
    </div>

    <!-- Deleted Documents Tab -->
    <div v-else-if="activeTab === 'documents'" data-testid="trash-documents-panel">
      <div v-if="filteredDocuments.length === 0" class="state-box">
        {{ t('trash.empty_documents') }}
      </div>
      <template v-else>
        <div class="table-wrap">
          <table class="trash-table">
            <thead>
              <tr>
                <th>{{ t('document.title') }}</th>
                <th>{{ t('trash.col_files_size') }}</th>
                <th>{{ t('document.search_creator') }}</th>
                <th>{{ t('document.creation_date') }}</th>
                <th>{{ t('trash.col_delete_date') }}</th>
                <th style="text-align: right;">{{ t('trash.col_actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="doc in pagedDocuments" :key="doc.id" data-testid="trash-doc-row">
                <td>
                  <strong>{{ doc.title }}</strong>
                  <Tag v-if="doc.language" severity="secondary" :value="getLanguageLabel(doc.language)" class="lang-tag" />
                </td>
                <td>
                  <Tag severity="secondary" :value="String(doc.file_count ?? 0)" />
                  <span v-if="doc.total_size" class="muted-small"> ({{ formatFileSize(doc.total_size) }})</span>
                </td>
                <td>{{ directory.formatUserDisplay(doc.creator) }}</td>
                <td>{{ formatDateTime(doc.create_date) }}</td>
                <td>{{ formatDateTime(doc.delete_date) }}</td>
                <td style="text-align: right; white-space: nowrap;">
                  <Button
                    :label="t('trash.restore')"
                    icon="pi pi-undo"
                    severity="success"
                    size="small"
                    style="margin-right: 6px;"
                    data-testid="trash-doc-restore-btn"
                    @click="onRestoreDocument(doc)"
                  />
                  <Button
                    :label="t('trash.purge')"
                    icon="pi pi-times"
                    severity="danger"
                    outlined
                    size="small"
                    @click="onPurgeDocument(doc)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="pager-bar">
          <Paginator
            :first="docFirst"
            :rows="docPageSize"
            :total-records="filteredDocuments.length"
            @page="(e) => { docFirst = e.first; docPageSize = e.rows }"
          />
          <Select v-model="docPageSize" :options="pageSizeOptions" size="small" @change="docFirst = 0" />
        </div>
      </template>
    </div>

    <!-- Deleted Files Tab -->
    <div v-else data-testid="trash-files-panel">
      <div v-if="filteredFiles.length === 0" class="state-box">
        {{ t('trash.empty_files') }}
      </div>
      <template v-else>
        <div class="table-wrap">
          <table class="trash-table">
            <thead>
              <tr>
                <th>{{ t('trash.col_file_name') }}</th>
                <th>{{ t('trash.col_file_size') }}</th>
                <th>{{ t('trash.col_parent_document') }}</th>
                <th>{{ t('document.search_creator') }}</th>
                <th>{{ t('trash.col_delete_date') }}</th>
                <th style="text-align: right;">{{ t('trash.col_actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="file in pagedFiles" :key="file.id" data-testid="trash-file-row">
                <td><strong>{{ file.name || file.id }}</strong></td>
                <td>{{ formatFileSize(file.size) }}</td>
                <td>{{ file.document_title || t('trash.unattached_file') }}</td>
                <td>{{ directory.formatUserDisplay(file.creator) }}</td>
                <td>{{ formatDateTime(file.delete_date) }}</td>
                <td style="text-align: right; white-space: nowrap;">
                  <Button
                    :label="t('trash.restore')"
                    icon="pi pi-undo"
                    severity="success"
                    size="small"
                    style="margin-right: 6px;"
                    @click="onRestoreFile(file)"
                  />
                  <Button
                    :label="t('trash.purge')"
                    icon="pi pi-times"
                    severity="danger"
                    outlined
                    size="small"
                    @click="onPurgeFile(file)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="pager-bar">
          <Paginator
            :first="fileFirst"
            :rows="filePageSize"
            :total-records="filteredFiles.length"
            @page="(e) => { fileFirst = e.first; filePageSize = e.rows }"
          />
          <Select v-model="filePageSize" :options="pageSizeOptions" size="small" @change="fileFirst = 0" />
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.trash-card {
  background: var(--fbv-surface-card);
  border: 1px solid var(--fbv-border-color);
  border-radius: 10px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.trash-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}

.trash-header h2 {
  margin: 0;
  font-size: 1.3rem;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.trash-subtitle {
  margin: 4px 0 0;
  font-size: 0.88rem;
  color: var(--fbv-text-muted);
}

.trash-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.trash-search-row {
  max-width: 420px;
}

.search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 10px;
  color: var(--fbv-text-muted);
  font-size: 0.85rem;
}

.search-input {
  width: 100%;
  padding-left: 30px !important;
  padding-right: 28px !important;
}

.clear-btn {
  position: absolute;
  right: 6px;
  border: none;
  background: transparent;
  cursor: pointer;
  color: var(--fbv-text-muted);
}

.tab-bar {
  display: flex;
  gap: 6px;
  border-bottom: 1px solid var(--fbv-border-color);
}

.tab-btn {
  border: none;
  background: transparent;
  color: var(--fbv-text-muted);
  padding: 8px 14px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
  border-bottom: 2px solid transparent;
}

.tab-btn.active {
  color: var(--p-primary-color);
  border-bottom-color: var(--p-primary-color);
}

.state-box {
  padding: 32px;
  text-align: center;
  color: var(--fbv-text-muted);
}

.table-wrap {
  overflow-x: auto;
}

.trash-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

.trash-table th,
.trash-table td {
  padding: 10px;
  border-bottom: 1px solid var(--fbv-border-color);
  text-align: left;
}

.lang-tag {
  margin-left: 6px;
  font-size: 0.72rem;
}

.muted-small {
  font-size: 0.8rem;
  color: var(--fbv-text-muted);
}

.pager-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
}
</style>
