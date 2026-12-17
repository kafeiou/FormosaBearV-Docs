<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import DOMPurify from 'dompurify'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import AclEdit from '@/components/AclEdit.vue'
import { deleteShare } from '@/api/acl'
import type { DocumentAclItem, DocumentDetail } from '@/api/document'
import { extractApiError } from '@/api/client'
import { useDirectoryStore } from '@/stores/directory'

const props = defineProps<{
  document: DocumentDetail
}>()

const emit = defineEmits<{
  (e: 'updated', acls: DocumentAclItem[]): void
}>()

const { t } = useI18n()
const toast = useToast()
const directory = useDirectoryStore()

const shares = computed(() => (props.document.acls || []).filter((a) => a.type === 'SHARE'))
const sanitizedIntro = computed(() => DOMPurify.sanitize(t('document.view.permissions.message')))

interface GroupedInherited {
  key: string
  sourceId: string
  sourceName: string
  sourceColor: string
  targetType: 'USER' | 'GROUP' | 'SHARE'
  targetName: string
  perms: Array<'READ' | 'WRITE'>
}

const groupedInheritedAcls = computed<GroupedInherited[]>(() => {
  const map = new Map<string, GroupedInherited>()
  for (const acl of props.document.inherited_acls || []) {
    const key = `${acl.source_id || ''}:${acl.type}:${acl.id}`
    if (!map.has(key)) {
      map.set(key, {
        key,
        sourceId: acl.source_id || '',
        sourceName: acl.source_name || '',
        sourceColor: acl.source_color || '#64748b',
        targetType: acl.type,
        targetName: acl.name,
        perms: [],
      })
    }
    const group = map.get(key)!
    if (!group.perms.includes(acl.perm)) {
      group.perms.push(acl.perm)
    }
  }
  return Array.from(map.values()).map((g) => ({
    ...g,
    perms: [...g.perms].sort(),
  }))
})

function buildShareUrl(shareId: string): string {
  const base = `${window.location.origin}${window.location.pathname}`
  return `${base}#/share/${props.document.id}/${shareId}`
}

async function copyShareUrl(shareId: string) {
  const url = buildShareUrl(shareId)
  try {
    await navigator.clipboard.writeText(url)
    toast.add({
      severity: 'success',
      summary: t('document.view.shared_document_title'),
      detail: url,
      life: 3000,
    })
  } catch {
    toast.add({
      severity: 'info',
      summary: t('document.view.shared_document_title'),
      detail: url,
      life: 5000,
    })
  }
}

async function revokeShare(share: DocumentAclItem) {
  try {
    await deleteShare(share.id)
    emit(
      'updated',
      props.document.acls.filter((a) => a.id !== share.id),
    )
    toast.add({
      severity: 'success',
      summary: t('delete'),
      detail: share.name || share.id,
      life: 3000,
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: t('delete'),
      detail: extractApiError(err).message,
      life: 4000,
    })
  }
}

function formatInheritedTarget(g: GroupedInherited): string {
  if (g.targetType === 'GROUP') return directory.formatGroupDisplay(g.targetName)
  return directory.formatUserDisplay(g.targetName)
}
</script>

<template>
  <div class="perm-wrap" data-testid="doc-permissions-tab">
    <p class="perm-intro" v-html="sanitizedIntro" />

    <!-- Applied Permissions Card (matches legacy well) -->
    <div class="perm-well">
      <h3>{{ t('document.view.permissions.title') }}</h3>
      <AclEdit
        :source-id="document.id"
        :acls="document.acls"
        :writable="document.writable"
        :creator="document.creator"
        @updated="(next) => emit('updated', next)"
      />
    </div>

    <!-- Inherited Tag ACLs Table (matches legacy 3-column table) -->
    <div v-if="groupedInheritedAcls.length > 0" class="perm-well">
      <h3>
        <i class="pi pi-tags" />
        {{ t('document.view.permissions.inherited_tags') }}
      </h3>
      <table class="inherited-table">
        <thead>
          <tr>
            <th style="width: 30%;">{{ t('document.view.permissions.acl_source') }}</th>
            <th style="width: 35%;">{{ t('document.view.permissions.acl_target') }}</th>
            <th style="width: 35%;">{{ t('document.view.permissions.acl_permission') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in groupedInheritedAcls" :key="row.key">
            <td>
              <span class="tag-source">
                <i class="pi pi-tag" :style="{ color: row.sourceColor }" />
                <span>{{ row.sourceName || row.sourceId }}</span>
              </span>
            </td>
            <td>
              <span class="target-cell">
                <i :class="row.targetType === 'GROUP' ? 'pi pi-users' : 'pi pi-user'" />
                <span>{{ formatInheritedTarget(row) }}</span>
              </span>
            </td>
            <td>
              <div class="perm-chips">
                <Tag
                  v-for="p in row.perms"
                  :key="p"
                  :severity="p === 'WRITE' ? 'warn' : 'info'"
                  :value="t(`acl.${p}`)"
                />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Active Public Shares -->
    <div v-if="shares.length > 0" class="perm-well">
      <h3>
        <i class="pi pi-share-alt" />
        {{ t('document.shared') }} ({{ shares.length }})
      </h3>
      <div class="share-list">
        <div v-for="s in shares" :key="s.id" class="share-row">
          <div class="share-info">
            <div class="share-name">{{ s.name || s.id }}</div>
            <div class="share-url">{{ buildShareUrl(s.id) }}</div>
          </div>
          <Tag
            :severity="s.allow_export ? 'success' : 'secondary'"
            :value="s.allow_export ? t('document.share.mode_allow_export') : t('document.share.mode_preview_only')"
          />
          <Button icon="pi pi-copy" severity="secondary" text rounded size="small" @click="copyShareUrl(s.id)" />
          <a :href="buildShareUrl(s.id)" target="_blank" rel="noopener">
            <Button icon="pi pi-external-link" severity="secondary" text rounded size="small" />
          </a>
          <Button
            v-if="document.writable"
            icon="pi pi-trash"
            severity="danger"
            text
            rounded
            size="small"
            @click="revokeShare(s)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.perm-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.perm-intro {
  margin: 0;
  color: var(--fbv-text-muted);
  font-size: 0.9rem;
}

.perm-well {
  border: 1px solid var(--fbv-border);
  border-radius: 8px;
  padding: 16px;
  background: var(--fbv-surface-alt);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.perm-well h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.inherited-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

.inherited-table th,
.inherited-table td {
  padding: 8px;
  border-bottom: 1px solid var(--fbv-border);
  text-align: left;
}

.tag-source,
.target-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.perm-chips {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.share-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.share-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--fbv-surface);
  border: 1px solid var(--fbv-border);
}

.share-info {
  flex: 1;
  min-width: 180px;
}

.share-name {
  font-weight: 600;
  font-size: 0.9rem;
}

.share-url {
  font-size: 0.78rem;
  color: var(--fbv-text-muted);
  word-break: break-all;
}
</style>
