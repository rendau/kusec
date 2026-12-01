<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import { NButton, NIcon, NSpace, NSwitch, NTag, useMessage } from 'naive-ui'
import {
  Binary,
  Copy,
  Download,
  Eye,
  EyeOff,
  Pencil,
  Trash,
} from '@vicons/tabler'

import { useClipboard } from '@/composables/useClipboard'
import { useValuePrettify } from '@/composables/useValuePrettify'
import type { KeyDriftStatus } from '@/stores/workspace'
import {
  base64ByteSize,
  base64ToText,
  downloadBase64,
  formatBytes,
  isProbablyBase64,
} from '@/utils/binary'
import { normalizeValueFormat } from '@/utils/format'

const ValueEditor = defineAsyncComponent(
  () => import('@/components/common/ValueEditor.vue'),
)

export interface KeyRowItem {
  id: string
  key: string
  value: string
  value_format: string
  encoding: string
  file_name: string
  content_type: string
  description: string
  active: boolean
  updated_at: string
}

const props = defineProps<{
  item: KeyRowItem
  kind: 'secret' | 'configmap'
  /** Global secret reveal switch (ignored for config maps, which are always visible). */
  globalRevealed: boolean
  /** Optional drift status from `GET /app/{id}/drift`. */
  driftStatus: KeyDriftStatus
  /** Optional last actor from `GET /app/{id}/keys`. */
  updatedBy?: string | undefined
  /** Persist inline value edit. */
  saveValue: (value: string) => Promise<void>
  /** Toggle active flag inline without opening modal. */
  toggleActive: (active: boolean) => Promise<void>
}>()

const emit = defineEmits<{
  openDetail: []
  openEdit: []
  remove: []
}>()

const message = useMessage()
const { copy } = useClipboard()
const { prettify } = useValuePrettify()

const localRevealed = ref(false)
const editing = ref(false)
const saving = ref(false)
const toggling = ref(false)
const draft = ref('')

const isFile = computed(() => props.item.encoding === 'base64')
const fileSize = computed(() => formatBytes(base64ByteSize(props.item.value)))
const editorFormat = computed(() => normalizeValueFormat(props.item.value_format))
const isMultiline = computed(() => props.item.value.includes('\n'))

const valueVisible = computed(
  () => props.kind === 'configmap' || props.globalRevealed || localRevealed.value,
)

const maskedDisplay = computed(() => {
  const len = props.item.value.length
  if (!len) return '(empty)'
  return '•'.repeat(Math.min(Math.max(len, 10), 20))
})

function startEdit(): void {
  if (isFile.value) {
    emit('openEdit')
    return
  }
  draft.value = props.item.value
  editing.value = true
}

function cancelEdit(): void {
  if (saving.value) return
  editing.value = false
}

function onPrettify(): void {
  const formatted = prettify(draft.value, editorFormat.value)
  if (formatted !== null) draft.value = formatted
}

async function submitEdit(): Promise<void> {
  saving.value = true
  try {
    await props.saveValue(draft.value)
    editing.value = false
  } catch {
    // Caller surfaces the error; keep draft open for retry.
  } finally {
    saving.value = false
  }
}

function onEditorKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.stopPropagation()
    event.preventDefault()
    cancelEdit()
  } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    if (!saving.value) void submitEdit()
  }
}

async function onToggleActive(next: boolean): Promise<void> {
  toggling.value = true
  try {
    await props.toggleActive(next)
  } finally {
    toggling.value = false
  }
}

async function copyDecoded(): Promise<void> {
  try {
    await copy(base64ToText(props.item.value.trim()), 'Decoded value copied')
  } catch {
    message.error('Invalid base64 value')
  }
}

function downloadFile(): void {
  try {
    downloadBase64(
      props.item.value,
      props.item.file_name || props.item.key,
      props.item.content_type,
    )
  } catch {
    message.error('Failed to download file')
  }
}
</script>

<template>
  <div class="kv-row" :class="{ 'kv-row--inactive': !item.active }">
    <!-- Key Column -->
    <div class="kv-row__key-col">
      <span
        class="kv-row__dot"
        :class="{
          'kv-row__dot--mod': driftStatus === 'modified',
          'kv-row__dot--add': driftStatus === 'missing',
          'kv-row__dot--off': !item.active,
          'kv-row__dot--cm': kind === 'configmap' && item.active && driftStatus !== 'modified' && driftStatus !== 'missing',
        }"
      />
      <div class="kv-row__key-wrap">
        <button
          type="button"
          class="kv-row__key k-mono"
          :title="item.key"
          @click="emit('openDetail')"
        >
          {{ item.key }}
        </button>
        <span v-if="updatedBy || item.description" class="kv-row__meta">
          <template v-if="updatedBy">{{ updatedBy }}</template>
          <template v-if="updatedBy && item.description"> · </template>
          <template v-if="item.description">{{ item.description }}</template>
        </span>
      </div>
    </div>

    <!-- Value Column -->
    <div class="kv-row__val-col">
      <template v-if="editing">
        <div class="kv-row__editor" @keydown="onEditorKeydown">
          <ValueEditor
            v-model:value="draft"
            :format="editorFormat"
            min-height="0"
            max-height="280px"
            autofocus
          />
          <NSpace :size="6" justify="end" style="margin-top: 6px">
            <NButton
              v-if="editorFormat !== 'text'"
              size="tiny"
              tertiary
              :disabled="saving || !draft.trim()"
              @click="onPrettify"
            >
              Prettify
            </NButton>
            <NButton size="tiny" :disabled="saving" title="Esc" @click="cancelEdit">
              Cancel
            </NButton>
            <NButton
              size="tiny"
              type="primary"
              :loading="saving"
              title="⌘S / Ctrl+S"
              @click="submitEdit"
            >
              Save
            </NButton>
          </NSpace>
        </div>
      </template>

      <template v-else-if="isFile">
        <div class="kv-row__file">
          <span class="k-mono kv-row__file-name">{{ item.file_name || 'file' }}</span>
          <NTag size="tiny" :bordered="false">{{ fileSize }}</NTag>
          <NTag v-if="item.content_type" size="tiny" :bordered="false" type="info">
            {{ item.content_type }}
          </NTag>
          <NButton
            quaternary
            circle
            size="tiny"
            title="Download file"
            aria-label="Download file"
            @click="downloadFile"
          >
            <template #icon>
              <NIcon :component="Download" />
            </template>
          </NButton>
        </div>
      </template>

      <template v-else>
        <div class="kv-row__val-view" @dblclick="startEdit">
          <span v-if="!valueVisible" class="kv-row__masked k-mono">
            {{ maskedDisplay }}
          </span>
          <pre v-else-if="isMultiline" class="kv-row__pre k-mono">{{ item.value }}</pre>
          <code v-else class="kv-row__inline k-mono" :title="item.value">
            {{ item.value || '""' }}
          </code>

          <span v-if="editorFormat !== 'text'" class="kv-row__fmt k-mono">
            {{ editorFormat }}
          </span>
        </div>
      </template>
    </div>

    <!-- Status + Actions Column -->
    <div class="kv-row__act-col">
      <NTag
        v-if="driftStatus === 'modified'"
        size="tiny"
        type="warning"
        :bordered="false"
      >
        ~ modified
      </NTag>
      <NTag
        v-else-if="driftStatus === 'missing'"
        size="tiny"
        type="info"
        :bordered="false"
      >
        + unsynced
      </NTag>

      <NButton
        v-if="kind === 'secret' && !isFile && !editing"
        quaternary
        circle
        size="tiny"
        :title="valueVisible ? 'Mask value' : 'Reveal value'"
        :aria-label="valueVisible ? 'Mask value' : 'Reveal value'"
        @click="localRevealed = !localRevealed"
      >
        <template #icon>
          <NIcon :component="valueVisible ? EyeOff : Eye" />
        </template>
      </NButton>

      <NButton
        v-if="!isFile"
        quaternary
        circle
        size="tiny"
        title="Copy value"
        aria-label="Copy value"
        @click="copy(item.value, `Copied ${item.key}`)"
      >
        <template #icon>
          <NIcon :component="Copy" />
        </template>
      </NButton>

      <NButton
        v-if="!isFile && isProbablyBase64(item.value)"
        quaternary
        circle
        size="tiny"
        title="Copy decoded (base64)"
        aria-label="Copy decoded value"
        @click="copyDecoded"
      >
        <template #icon>
          <NIcon :component="Binary" />
        </template>
      </NButton>

      <NButton
        quaternary
        circle
        size="tiny"
        title="Edit item"
        aria-label="Edit item"
        @click="emit('openEdit')"
      >
        <template #icon>
          <NIcon :component="Pencil" />
        </template>
      </NButton>

      <NSwitch
        :value="item.active"
        size="small"
        :loading="toggling"
        aria-label="Toggle active"
        @update:value="onToggleActive"
      />

      <NButton
        quaternary
        circle
        size="tiny"
        type="error"
        title="Delete item"
        aria-label="Delete item"
        @click="emit('remove')"
      >
        <template #icon>
          <NIcon :component="Trash" />
        </template>
      </NButton>
    </div>
  </div>
</template>

<style scoped>
.kv-row {
  display: grid;
  grid-template-columns: minmax(160px, 240px) minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 9px 14px;
  border-top: 1px solid var(--k-border);
  transition: background 110ms ease;
}

.kv-row:first-child {
  border-top: none;
}

.kv-row:hover {
  background: var(--k-hover);
}

.kv-row--inactive .kv-row__key-col,
.kv-row--inactive .kv-row__val-col {
  opacity: 0.5;
}

.kv-row__key-col {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.kv-row__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--k-brand);
  flex-shrink: 0;
}

.kv-row__dot--cm {
  background: var(--k-blue);
}

.kv-row__dot--mod {
  background: var(--k-amber);
}

.kv-row__dot--add {
  background: var(--k-blue);
}

.kv-row__dot--off {
  background: var(--k-text-3);
}

.kv-row__key-wrap {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.kv-row__key {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--k-text);
  font-size: 12.5px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kv-row__key:hover {
  color: var(--k-brand-bright);
  text-decoration: underline;
}

.kv-row__meta {
  font-size: 11px;
  color: var(--k-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kv-row__val-col {
  min-width: 0;
}

.kv-row__val-view {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  cursor: text;
}

.kv-row__masked {
  font-size: 12.5px;
  letter-spacing: 0.12em;
  color: var(--k-text-3);
  user-select: none;
}

.kv-row__inline {
  font-size: 12.5px;
  background: var(--k-code-bg);
  color: var(--k-text);
  padding: 2px 7px;
  border-radius: 5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.kv-row__pre {
  margin: 0;
  padding: 6px 9px;
  background: var(--k-code-bg);
  border: 1px solid var(--k-border);
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.45;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 180px;
  overflow: auto;
  flex: 1;
  min-width: 0;
}

.kv-row__fmt {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--k-brand-soft);
  color: var(--k-brand-bright);
  flex-shrink: 0;
}

.kv-row__file {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.kv-row__file-name {
  font-size: 12.5px;
  color: var(--k-text-2);
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kv-row__editor {
  width: 100%;
}

.kv-row__act-col {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  flex-shrink: 0;
}

@media (max-width: 768px) {
  .kv-row {
    grid-template-columns: 1fr;
    gap: 8px;
    padding: 10px 12px;
  }

  .kv-row__act-col {
    justify-content: flex-start;
    flex-wrap: wrap;
  }
}
</style>
