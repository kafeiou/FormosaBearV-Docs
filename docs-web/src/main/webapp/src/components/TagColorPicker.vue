<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ColorPicker from 'primevue/colorpicker'
import InputText from 'primevue/inputtext'
import Button from 'primevue/button'

const PRESET_COLORS = [
  '#3a87ad', '#2563eb', '#0284c7', '#0d9488',
  '#16a34a', '#65a30d', '#ca8a04', '#ea580c',
  '#dc2626', '#db2777', '#9333ea', '#4f46e5',
  '#475569', '#64748b', '#92400e', '#1e293b',
]

const props = withDefaults(
  defineProps<{
    modelValue: string
    title?: string
    disabled?: boolean
  }>(),
  {
    modelValue: '#3a87ad',
    title: '',
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { t } = useI18n()
const open = ref(false)
const rootRef = ref<HTMLElement | null>(null)

const displayHex = computed(() => {
  const raw = (props.modelValue || '').trim()
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#3a87ad'
})

const pickerHex = computed({
  get: () => displayHex.value.replace(/^#/, ''),
  set: (val: string) => {
    const clean = (val || '').replace(/^#/, '').trim()
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
      emit('update:modelValue', `#${clean.toLowerCase()}`)
    }
  },
})

function togglePopover() {
  if (props.disabled) return
  open.value = !open.value
}

function selectPreset(hex: string) {
  emit('update:modelValue', hex)
  open.value = false
}

function onHexInput(val: string | undefined) {
  const raw = (val || '').trim()
  if (!raw) return
  const normalized = raw.startsWith('#') ? raw : `#${raw}`
  emit('update:modelValue', normalized)
}

function closePopover() {
  open.value = false
}

function handleDocumentClick(ev: MouseEvent) {
  if (!open.value) return
  if (rootRef.value && !rootRef.value.contains(ev.target as Node)) {
    open.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div ref="rootRef" class="tag-color-picker">
    <button
      type="button"
      class="swatch-trigger"
      :disabled="disabled"
      :title="title || t('tag.edit.color')"
      :style="{ backgroundColor: displayHex }"
      data-testid="tag-color-trigger"
      @click.stop="togglePopover"
    >
      <i class="pi pi-palette" />
    </button>

    <div v-if="open" class="color-popover" data-testid="tag-color-popover" @click.stop>
      <div class="preset-grid">
        <button
          v-for="hex in PRESET_COLORS"
          :key="hex"
          type="button"
          class="preset-dot"
          :class="{ 'is-selected': displayHex.toLowerCase() === hex }"
          :style="{ backgroundColor: hex }"
          :title="hex"
          @click="selectPreset(hex)"
        />
      </div>

      <div class="spectrum-wrap">
        <ColorPicker v-model="pickerHex" inline format="hex" />
      </div>

      <div class="popover-footer">
        <InputText
          :model-value="modelValue"
          size="small"
          maxlength="7"
          class="hex-input"
          placeholder="#3a87ad"
          @update:model-value="onHexInput"
        />
        <Button
          type="button"
          size="small"
          :label="t('ok')"
          data-testid="tag-color-ok"
          @click="closePopover"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.tag-color-picker {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
}

.swatch-trigger {
  width: 38px;
  min-height: 34px;
  border-radius: 6px;
  border: 1px solid var(--fbv-border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  text-shadow: 0 0 2px rgba(0, 0, 0, 0.75);
  cursor: pointer;
}

.swatch-trigger:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.color-popover {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 80;
  width: 244px;
  background: var(--fbv-surface);
  border: 1px solid var(--fbv-border);
  border-radius: 8px;
  padding: 10px;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.22);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 6px;
}

.preset-dot {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
  transition: transform 0.1s ease, border-color 0.1s ease;
}

.preset-dot:hover {
  transform: scale(1.12);
}

.preset-dot.is-selected {
  border-color: var(--fbv-text);
  box-shadow: 0 0 0 2px var(--fbv-surface) inset;
}

.spectrum-wrap {
  display: flex;
  justify-content: center;
}

.popover-footer {
  display: flex;
  align-items: center;
  gap: 6px;
}

.hex-input {
  flex: 1;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
</style>
