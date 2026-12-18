<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import Message from 'primevue/message'
import ProgressSpinner from 'primevue/progressspinner'
import { fetchEnabledPlugins, type EnabledPlugin } from '@/api/plugin'
import { getActiveLocale, onLocaleChange } from '@/i18n'
import { useThemeStore } from '@/stores/theme'

const props = defineProps<{
  id: string
}>()

const { t } = useI18n()
const themeStore = useThemeStore()
const loading = ref(true)
const plugin = ref<EnabledPlugin | null>(null)
const errorMsg = ref('')
const currentLocale = ref(getActiveLocale())
const iframeRef = ref<HTMLIFrameElement | null>(null)

let unbindLocale: (() => void) | null = null

const iframeSrc = computed(() => {
  if (!plugin.value) return ''
  const lang = currentLocale.value || plugin.value.default_locale || 'en'
  return (
    `api/plugin/${encodeURIComponent(plugin.value.id)}/assets/${plugin.value.entry}`
    + `?v=${encodeURIComponent(plugin.value.version || '1.0')}`
    + `&lang=${encodeURIComponent(lang)}`
  )
})

async function loadPlugin() {
  loading.value = true
  plugin.value = null
  errorMsg.value = ''
  try {
    const list = await fetchEnabledPlugins()
    const found = list.find((p) => p.id === props.id) ?? null
    if (!found) {
      errorMsg.value = t('plugin.not_available')
    } else {
      plugin.value = found
    }
  } catch {
    errorMsg.value = t('plugin.not_available')
  } finally {
    loading.value = false
  }
}

function syncThemeToIframe() {
  const win = iframeRef.value?.contentWindow
  if (!win) return
  try {
    win.postMessage({ type: 'fbv-theme', dark: themeStore.isDark }, window.location.origin)
  } catch {
    // Ignore cross-origin or unloaded iframe errors
  }
}

watch(() => themeStore.isDark, () => {
  syncThemeToIframe()
})

watch(() => props.id, () => {
  void loadPlugin()
})

onMounted(() => {
  unbindLocale = onLocaleChange((loc) => {
    currentLocale.value = loc
  })
  void loadPlugin()
})

onUnmounted(() => {
  if (unbindLocale) unbindLocale()
})
</script>

<template>
  <div class="plugin-host">
    <div v-if="loading" style="display: flex; justify-content: center; padding: 40px;">
      <ProgressSpinner style="width: 40px; height: 40px;" />
    </div>

    <Message v-else-if="errorMsg" severity="warn" :closable="false">
      {{ errorMsg }}
    </Message>

    <iframe
      v-else-if="iframeSrc"
      ref="iframeRef"
      :src="iframeSrc"
      class="plugin-iframe"
      :title="plugin?.name || id"
      data-testid="plugin-iframe"
      @load="syncThemeToIframe"
    />
  </div>
</template>

<style scoped>
.plugin-host {
  margin: -16px -20px;
}

.plugin-iframe {
  width: 100%;
  height: calc(100vh - 56px);
  border: 0;
  display: block;
  background: transparent;
}
</style>
