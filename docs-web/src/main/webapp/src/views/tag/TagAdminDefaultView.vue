<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import DOMPurify from 'dompurify'

const { t } = useI18n()

const guideMessages = computed(() => [
  DOMPurify.sanitize(t('tag.default.message_1')),
  DOMPurify.sanitize(t('tag.default.message_2')),
  DOMPurify.sanitize(t('tag.default.message_3')),
  DOMPurify.sanitize(t('tag.default.message_4')),
  DOMPurify.sanitize(t('tag.default.message_5')),
])
</script>

<template>
  <div class="tag-default-card">
    <h1 class="tag-default-title">{{ t('index.nav_tag_management') }}</h1>
    <div class="fbv-i18n-html tag-default-body">
      <p v-for="(html, idx) in guideMessages" :key="idx" v-html="html" />
    </div>
  </div>
</template>

<style scoped>
.tag-default-card {
  background: var(--fbv-surface);
  border: 1px solid var(--fbv-border);
  border-radius: 8px;
  padding: 24px 28px;
}

.tag-default-title {
  margin: 0 0 16px;
  font-size: 1.55rem;
  font-weight: 700;
  color: var(--fbv-text);
  padding-bottom: 10px;
  border-bottom: 1px solid var(--fbv-border);
}

.tag-default-body p {
  margin: 0 0 10px;
  line-height: 1.7;
  font-size: 0.96rem;
  color: var(--fbv-text);
}
</style>
