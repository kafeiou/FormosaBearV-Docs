<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import DOMPurify from 'dompurify'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import RadioButton from 'primevue/radiobutton'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { SUPPORTED_LOCALES } from '@/constants/locales'
import { getActiveLocale, setLocale } from '@/i18n'
import { submitInitialSetup } from '@/api/app'
import { extractApiError } from '@/api/client'
import { useAppStore } from '@/stores/app'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'completed'): void
  (e: 'logout'): void
}>()

const { t } = useI18n()
const appStore = useAppStore()

const selectedLocale = ref<string>(getActiveLocale())
const fileEncrypt = ref<boolean | null>(null)
const submitting = ref(false)
const errorMsg = ref('')

watch(
  () => props.visible,
  (val) => {
    if (val) {
      selectedLocale.value = getActiveLocale()
      fileEncrypt.value = null
      errorMsg.value = ''
    }
  },
)

const sanitizedEncryptMessage = computed(() =>
  DOMPurify.sanitize(t('settings.config.first_time_encrypt_message')),
)

const canSubmit = computed(
  () => !submitting.value && Boolean(selectedLocale.value) && fileEncrypt.value !== null,
)

async function onLocalePreviewChange() {
  if (selectedLocale.value) {
    await setLocale(selectedLocale.value, true)
  }
}

async function onSubmit() {
  if (!canSubmit.value || fileEncrypt.value === null) return
  submitting.value = true
  errorMsg.value = ''
  try {
    await submitInitialSetup(selectedLocale.value, fileEncrypt.value)
    await setLocale(selectedLocale.value, true)
    await appStore.refresh()
    emit('completed')
  } catch (err) {
    errorMsg.value = extractApiError(err).message
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Dialog
    :visible="visible"
    modal
    :closable="false"
    :close-on-escape="false"
    :dismissable-mask="false"
    :draggable="false"
    :style="{ width: '36rem', maxWidth: '95vw' }"
    data-testid="initial-setup-dialog"
  >
    <template #header>
      <div style="display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 1.1rem;">
        <i class="pi pi-cog" style="color: var(--p-primary-color);" />
        <span>{{ t('settings.config.initial_setup_title') }}</span>
      </div>
    </template>

    <div style="display: flex; flex-direction: column; gap: 14px;">
      <p style="margin: 0; color: var(--fbv-text-muted); font-size: 0.92rem;">
        {{ t('settings.config.initial_setup_desc') }}
      </p>

      <Message v-if="errorMsg" severity="error" :closable="false">{{ errorMsg }}</Message>

      <div class="fbv-form-frame">
        <div style="font-weight: 600; margin-bottom: 6px;">
          1. {{ t('settings.config.initial_setup_lang_title') }}
        </div>
        <p style="margin: 0 0 8px; font-size: 0.85rem; color: var(--fbv-text-muted);">
          {{ t('settings.config.initial_setup_lang_hint') }}
        </p>
        <Select
          v-model="selectedLocale"
          :options="SUPPORTED_LOCALES"
          option-label="label"
          option-value="code"
          :disabled="submitting"
          style="width: 100%;"
          data-testid="initial-setup-locale"
          @change="onLocalePreviewChange"
        />
      </div>

      <div class="fbv-form-frame">
        <div style="font-weight: 600; margin-bottom: 6px;">
          2. {{ t('settings.config.first_time_encrypt_title') }}
        </div>
        <div
          style="margin: 0 0 12px; font-size: 0.85rem; color: var(--fbv-text-muted); line-height: 1.5;"
          v-html="sanitizedEncryptMessage"
        />
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600;">
            <RadioButton
              v-model="fileEncrypt"
              input-id="initEncryptFalse"
              name="initFileEncrypt"
              :value="false"
              :disabled="submitting"
            />
            <span>{{ t('settings.config.lock_unencrypted_btn') }}</span>
          </label>
          <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600;">
            <RadioButton
              v-model="fileEncrypt"
              input-id="initEncryptTrue"
              name="initFileEncrypt"
              :value="true"
              :disabled="submitting"
            />
            <span>{{ t('settings.config.lock_encrypted_btn') }}</span>
          </label>
        </div>
      </div>

      <div v-if="submitting" style="text-align: center; color: var(--p-primary-color); font-size: 0.9rem;">
        <i class="pi pi-spin pi-spinner" style="margin-right: 6px;" />
        {{ t('settings.config.file_encrypt_processing') }}
      </div>
    </div>

    <template #footer>
      <div style="width: 100%; display: flex; justify-content: space-between; align-items: center;">
        <Button
          :label="t('index.logout')"
          icon="pi pi-power-off"
          severity="secondary"
          text
          :disabled="submitting"
          @click="emit('logout')"
        />
        <Button
          :label="t('settings.config.initial_setup_submit')"
          icon="pi pi-check"
          :disabled="!canSubmit"
          :loading="submitting"
          data-testid="initial-setup-submit"
          @click="onSubmit"
        />
      </div>
    </template>
  </Dialog>
</template>
