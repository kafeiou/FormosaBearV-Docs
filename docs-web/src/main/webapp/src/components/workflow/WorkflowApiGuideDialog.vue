<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import {
  getRouteModelApiSpec,
  getRouteModelOpenApiUrl,
  type RouteModelApiSpec,
} from '@/api/workflow'
import { extractApiError } from '@/api/client'

const props = defineProps<{
  visible: boolean
  modelId: string
  modelName?: string
}>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
}>()

const { t } = useI18n()

const dialogVisible = computed({
  get: () => props.visible,
  set: (v) => emit('update:visible', v),
})

const loading = ref(false)
const errorMsg = ref('')
const spec = ref<RouteModelApiSpec | null>(null)
const authMode = ref<'self' | 'on_behalf'>('self')
const formatMode = ref<'json' | 'multipart'>('json')
const snippetLang = ref<'curl' | 'python' | 'javascript' | 'java'>('curl')
const copied = ref(false)

const baseUrl = computed(() =>
  window.location.origin + window.location.pathname.replace(/\/[^/]*$/, ''),
)

const triggerEndpoint = computed(() => {
  const path = spec.value?.trigger_path || `/api/route/trigger/${spec.value?.api_slug || props.modelId}`
  return `${baseUrl.value}${path}`
})

const openApiUrl = computed(() => getRouteModelOpenApiUrl(props.modelId))

const samplePayloadObj = computed<Record<string, unknown>>(() => {
  if (!spec.value) return {}
  const base: Record<string, unknown> = spec.value.sample_payload
    ? { ...spec.value.sample_payload }
    : { title: `${spec.value.name || 'Request'} #1001`, form_data: {} }
  if (authMode.value === 'on_behalf' && !base.initiator) {
    base.initiator = 'alice'
  } else if (authMode.value === 'self' && 'initiator' in base) {
    delete base.initiator
  }
  return base
})

const snippetText = computed(() => {
  const url = triggerEndpoint.value
  const jsonStr = JSON.stringify(samplePayloadObj.value, null, 2)
  const oneLineJson = JSON.stringify(samplePayloadObj.value)

  if (snippetLang.value === 'curl') {
    if (formatMode.value === 'multipart') {
      return [
        `curl -X POST "${url}" \\`,
        `  -H "Authorization: Bearer fbv_YOUR_API_KEY" \\`,
        `  -F 'payload=${oneLineJson};type=application/json' \\`,
        `  -F "files=@/path/to/attachment.pdf"`,
      ].join('\n')
    }
    return [
      `curl -X POST "${url}" \\`,
      `  -H "Authorization: Bearer fbv_YOUR_API_KEY" \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '${jsonStr}'`,
    ].join('\n')
  }

  if (snippetLang.value === 'python') {
    if (formatMode.value === 'multipart') {
      return [
        'import json, requests',
        `url = "${url}"`,
        'headers = {"Authorization": "Bearer fbv_YOUR_API_KEY"}',
        `payload = ${jsonStr}`,
        'files = [',
        '    ("payload", (None, json.dumps(payload), "application/json")),',
        '    ("files", ("attachment.pdf", open("attachment.pdf", "rb"), "application/pdf")),',
        ']',
        'resp = requests.post(url, headers=headers, files=files)',
        'print(resp.status_code, resp.json())',
      ].join('\n')
    }
    return [
      'import requests',
      `url = "${url}"`,
      'headers = {"Authorization": "Bearer fbv_YOUR_API_KEY"}',
      `payload = ${jsonStr}`,
      'resp = requests.post(url, headers=headers, json=payload)',
      'print(resp.status_code, resp.json())',
    ].join('\n')
  }

  if (snippetLang.value === 'javascript') {
    if (formatMode.value === 'multipart') {
      return [
        'const form = new FormData();',
        `form.append("payload", new Blob([JSON.stringify(${jsonStr})], { type: "application/json" }));`,
        'form.append("files", fileInput.files[0]);',
        `const res = await fetch("${url}", {`,
        '  method: "POST",',
        '  headers: { Authorization: "Bearer fbv_YOUR_API_KEY" },',
        '  body: form,',
        '});',
        'console.log(await res.json());',
      ].join('\n')
    }
    return [
      `const res = await fetch("${url}", {`,
      '  method: "POST",',
      '  headers: {',
      '    Authorization: "Bearer fbv_YOUR_API_KEY",',
      '    "Content-Type": "application/json",',
      '  },',
      `  body: JSON.stringify(${jsonStr}),`,
      '});',
      'console.log(await res.json());',
    ].join('\n')
  }

  // Java (HttpClient)
  const escaped = oneLineJson.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return [
    'HttpClient client = HttpClient.newHttpClient();',
    `String body = "${escaped}";`,
    'HttpRequest request = HttpRequest.newBuilder()',
    `    .uri(URI.create("${url}"))`,
    '    .header("Authorization", "Bearer fbv_YOUR_API_KEY")',
    '    .header("Content-Type", "application/json")',
    '    .POST(HttpRequest.BodyPublishers.ofString(body))',
    '    .build();',
    'HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());',
    'System.out.println(response.statusCode() + " " + response.body());',
  ].join('\n')
})

async function loadSpec() {
  if (!props.modelId) return
  loading.value = true
  errorMsg.value = ''
  spec.value = null
  try {
    spec.value = await getRouteModelApiSpec(props.modelId)
    if (spec.value.require_files) {
      formatMode.value = 'multipart'
    } else {
      formatMode.value = 'json'
    }
  } catch (err) {
    errorMsg.value = extractApiError(err).message
  } finally {
    loading.value = false
  }
}

async function copySnippet() {
  try {
    await navigator.clipboard.writeText(snippetText.value)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    // Ignore clipboard error
  }
}

watch(
  () => [props.visible, props.modelId],
  ([vis]) => {
    if (vis) void loadSpec()
  },
)
</script>

<template>
  <Dialog
    v-model:visible="dialogVisible"
    modal
    :header="`${t('settings.workflow.api_guide_title')}${modelName ? ' — ' + modelName : ''}`"
    :style="{ width: '56rem', maxWidth: '95vw' }"
    data-testid="wf-api-guide-dialog"
  >
    <div v-if="loading" class="api-loading">
      <i class="pi pi-spin pi-spinner" /> {{ t('loading') }}
    </div>

    <Message v-else-if="errorMsg" severity="error" :closable="false">
      {{ errorMsg }}
    </Message>

    <div v-else-if="spec" class="api-guide-body">
      <Message v-if="spec.api_enabled === false" severity="warn" :closable="false">
        {{ t('settings.workflow.api_guide_disabled_warning') }}
      </Message>

      <div class="api-endpoint-bar">
        <Tag value="POST" severity="success" />
        <code class="api-url">{{ triggerEndpoint }}</code>
        <a :href="openApiUrl" target="_blank" rel="noopener" style="text-decoration: none;">
          <Button label="OpenAPI 3.0 JSON" icon="pi pi-download" severity="secondary" outlined size="small" />
        </a>
      </div>

      <!-- Fields Schema Table -->
      <div v-if="spec.form_fields && spec.form_fields.length > 0" class="api-section">
        <h4 class="api-subhead">{{ t('settings.workflow.api_guide_fields') }}</h4>
        <div class="api-table-wrap">
          <table class="api-table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Label</th>
                <th>Type</th>
                <th>{{ t('workflow_form.required') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="f in spec.form_fields" :key="f.key">
                <td><code>{{ f.key }}</code></td>
                <td>{{ f.label }}</td>
                <td><Tag :value="f.type" severity="info" /></td>
                <td>{{ f.required ? t('yes') : t('no') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Mode & Language Controls -->
      <div class="api-controls">
        <div class="api-btn-group">
          <Button
            type="button"
            :label="t('settings.workflow.api_mode_self')"
            size="small"
            :severity="authMode === 'self' ? 'primary' : 'secondary'"
            :outlined="authMode !== 'self'"
            @click="authMode = 'self'"
          />
          <Button
            type="button"
            :label="t('settings.workflow.api_mode_on_behalf')"
            size="small"
            :severity="authMode === 'on_behalf' ? 'primary' : 'secondary'"
            :outlined="authMode !== 'on_behalf'"
            @click="authMode = 'on_behalf'"
          />
        </div>

        <div class="api-btn-group">
          <Button
            type="button"
            label="JSON"
            size="small"
            :severity="formatMode === 'json' ? 'info' : 'secondary'"
            :outlined="formatMode !== 'json'"
            @click="formatMode = 'json'"
          />
          <Button
            type="button"
            label="Multipart (Files)"
            size="small"
            :severity="formatMode === 'multipart' ? 'info' : 'secondary'"
            :outlined="formatMode !== 'multipart'"
            @click="formatMode = 'multipart'"
          />
        </div>

        <div class="api-btn-group">
          <Button
            v-for="lang in (['curl', 'python', 'javascript', 'java'] as const)"
            :key="lang"
            type="button"
            :label="lang.toUpperCase()"
            size="small"
            :severity="snippetLang === lang ? 'contrast' : 'secondary'"
            :outlined="snippetLang !== lang"
            @click="snippetLang = lang"
          />
        </div>
      </div>

      <div class="api-code-box">
        <Button
          type="button"
          :label="copied ? t('workflow_share.copied') : t('workflow_share.copy')"
          :icon="copied ? 'pi pi-check' : 'pi pi-copy'"
          size="small"
          severity="secondary"
          class="api-copy-btn"
          @click="copySnippet"
        />
        <pre class="api-pre"><code>{{ snippetText }}</code></pre>
      </div>
    </div>

    <template #footer>
      <Button :label="t('close')" @click="dialogVisible = false" />
    </template>
  </Dialog>
</template>

<style scoped>
.api-loading {
  text-align: center;
  padding: 28px;
  color: var(--fbv-text-muted);
}

.api-guide-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.api-endpoint-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--fbv-surface-alt);
  border: 1px solid var(--fbv-border);
}

.api-url {
  flex: 1;
  font-size: 0.85rem;
  word-break: break-all;
}

.api-subhead {
  margin: 0 0 6px;
  font-size: 0.9rem;
}

.api-table-wrap {
  max-height: 180px;
  overflow: auto;
  border: 1px solid var(--fbv-border);
  border-radius: 6px;
}

.api-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.84rem;
}

.api-table th,
.api-table td {
  padding: 6px 8px;
  border-bottom: 1px solid var(--fbv-border);
  text-align: left;
}

.api-table th {
  background: var(--fbv-surface-alt);
  position: sticky;
  top: 0;
}

.api-controls {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}

.api-btn-group {
  display: inline-flex;
  gap: 4px;
}

.api-code-box {
  position: relative;
}

.api-copy-btn {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
}

.api-pre {
  margin: 0;
  padding: 12px;
  border-radius: 6px;
  background: #0f172a;
  color: #e2e8f0;
  font-size: 0.8rem;
  overflow: auto;
  max-height: 300px;
}
</style>
