<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import Card from 'primevue/card'
import Password from 'primevue/password'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { resetPassword } from '@/api/user'
import { extractApiError } from '@/api/client'

const props = defineProps<{
  resetKey: string
}>()

const { t } = useI18n()
const router = useRouter()
const toast = useToast()

const newPassword = ref('')
const confirmPassword = ref('')
const submitting = ref(false)
const errorMsg = ref('')

async function handleSubmit() {
  if (!newPassword.value || newPassword.value.length < 8) {
    errorMsg.value = t('validation.too_short')
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    errorMsg.value = t('validation.password_confirm')
    return
  }
  submitting.value = true
  errorMsg.value = ''
  try {
    await resetPassword(props.resetKey, newPassword.value)
    toast.add({
      severity: 'success',
      summary: t('ok'),
      detail: t('passwordreset.submit'),
      life: 4000,
    })
    await router.replace({ name: 'login' })
  } catch (err) {
    errorMsg.value = extractApiError(err).message
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div style="min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px;">
    <Card style="width: 100%; max-width: 420px;">
      <template #title>{{ t('login.password_lost_btn') }}</template>
      <template #content>
        <p style="margin-top: 0; color: var(--fbv-text-muted); font-size: 0.9rem;">
          {{ t('passwordreset.message') }}
        </p>
        <Message v-if="errorMsg" severity="error" :closable="false" style="margin-bottom: 12px;">
          {{ errorMsg }}
        </Message>
        <form style="display: flex; flex-direction: column; gap: 14px;" @submit.prevent="handleSubmit">
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label for="pr-pass">{{ t('login.password') }}</label>
            <Password
              input-id="pr-pass"
              v-model="newPassword"
              toggle-mask
              fluid
              :input-props="{ autocomplete: 'new-password' }"
            />
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label for="pr-confirm">{{ t('validation.password_confirm') }}</label>
            <Password
              input-id="pr-confirm"
              v-model="confirmPassword"
              :feedback="false"
              toggle-mask
              fluid
              :input-props="{ autocomplete: 'new-password' }"
            />
          </div>
          <Button type="submit" :label="t('passwordreset.submit')" icon="pi pi-check" :loading="submitting" fluid />
        </form>
      </template>
    </Card>
  </div>
</template>
