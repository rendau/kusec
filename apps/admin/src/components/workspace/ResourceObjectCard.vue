<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  NButton,
  NDropdown,
  NIcon,
  NPopconfirm,
  NTag,
  NTooltip,
  useDialog,
  useMessage,
} from 'naive-ui'
import type { DropdownOption } from 'naive-ui'
import {
  ChevronDown,
  ChevronRight,
  Clipboard,
  Download,
  FileText,
  InfoCircle,
  Lock,
  Pencil,
  Plus,
  Trash,
} from '@vicons/tabler'
import { storeToRefs } from 'pinia'

import { deleteConfigItem, updateConfigItem } from '@/api/configitem'
import { deleteConfigMap } from '@/api/configmap'
import { apiErrorMessage } from '@/api/http'
import { deleteItem, updateItem } from '@/api/item'
import { deleteSecret } from '@/api/secret'
import type {
  ConfigItemMain,
  ConfigMapMain,
  ItemMain,
  SecretMain,
} from '@/api/types'
import { useClipboard } from '@/composables/useClipboard'
import { useAppStore } from '@/stores/app'
import { useWorkspaceStore } from '@/stores/workspace'
import { downloadText, formatKeyValues } from '@/utils/export'
import type { ExportFormat } from '@/utils/export'

import ConfigItemBulkPasteModal from '@/components/configitem/ConfigItemBulkPasteModal.vue'
import ConfigItemDetailDrawer from '@/components/configitem/ConfigItemDetailDrawer.vue'
import ConfigItemFormModal from '@/components/configitem/ConfigItemFormModal.vue'
import ConfigMapDetailDrawer from '@/components/configmap/ConfigMapDetailDrawer.vue'
import ItemBulkPasteModal from '@/components/item/ItemBulkPasteModal.vue'
import ItemDetailDrawer from '@/components/item/ItemDetailDrawer.vue'
import ItemFormModal from '@/components/item/ItemFormModal.vue'
import SecretDetailDrawer from '@/components/secret/SecretDetailDrawer.vue'
import ResourceKeyRow from '@/components/workspace/ResourceKeyRow.vue'
import type { KeyRowItem } from '@/components/workspace/ResourceKeyRow.vue'

const props = defineProps<{
  kind: 'secret' | 'configmap'
  secret?: SecretMain
  configMap?: ConfigMapMain
  items: (ItemMain | ConfigItemMain)[]
  statusFilter: 'all' | 'active' | 'inactive'
  searchQuery: string
  /** Focused single-object view keeps card always expanded. */
  focused?: boolean
  defaultCollapsed?: boolean
}>()

const emit = defineEmits<{
  focusObject: []
  editObject: []
  deletedObject: []
}>()

const message = useMessage()
const dialog = useDialog()
const { copy } = useClipboard()
const { secretsRevealed } = storeToRefs(useAppStore())
const workspaceStore = useWorkspaceStore()

const collapsed = ref(Boolean(props.defaultCollapsed && !props.focused))

const objId = computed(() => props.secret?.id ?? props.configMap?.id ?? '')
const slugName = computed(
  () => props.secret?.slug_name ?? props.configMap?.slug_name ?? '',
)
const kubeName = computed(
  () => props.secret?.kube_secret_name ?? props.configMap?.kube_configmap_name ?? '',
)
const kubeType = computed(() => props.secret?.kube_type ?? '')
const exactSlug = computed(
  () => props.secret?.exact_slug ?? props.configMap?.exact_slug ?? false,
)
const active = computed(() => props.secret?.active ?? props.configMap?.active ?? true)
const description = computed(
  () => props.secret?.description ?? props.configMap?.description ?? '',
)

const driftCount = computed(() => workspaceStore.objectDriftCount(objId.value))
const hasDrift = computed(() => workspaceStore.objectHasDrift(objId.value))

const visibleItems = computed<KeyRowItem[]>(() => {
  const q = props.searchQuery.trim().toLowerCase()
  return props.items.filter((item) => {
    if (props.statusFilter === 'active' && !item.active) return false
    if (props.statusFilter === 'inactive' && active.value && item.active) return false
    if (!q) return true
    if (item.key.toLowerCase().includes(q)) return true
    if (item.description.toLowerCase().includes(q)) return true
    // Search by value for config maps or when secrets are explicitly revealed.
    if (
      (props.kind === 'configmap' || secretsRevealed.value) &&
      item.encoding !== 'base64' &&
      item.value.toLowerCase().includes(q)
    ) {
      return true
    }
    return false
  })
})

const isExpanded = computed(
  () => props.focused || Boolean(props.searchQuery.trim()) || !collapsed.value,
)

// Export dropdown right on the card header.
const exportOptions: DropdownOption[] = [
  { label: 'Copy as .env', key: 'copy:env' },
  { label: 'Copy as JSON', key: 'copy:json' },
  { label: 'Copy as YAML', key: 'copy:yaml' },
  { type: 'divider', key: 'd1' },
  { label: 'Download .env', key: 'dl:env' },
  { label: 'Download JSON', key: 'dl:json' },
  { label: 'Download YAML', key: 'dl:yaml' },
]

function onExportSelect(key: string | number): void {
  if (!props.items.length) {
    message.warning('Nothing to export')
    return
  }
  const [mode, fmt] = String(key).split(':') as ['copy' | 'dl', ExportFormat]
  const pairs = props.items.map((i) => ({ key: i.key, value: i.value }))
  const text = formatKeyValues(pairs, fmt)
  if (mode === 'copy') {
    void copy(text, `Copied as ${fmt.toUpperCase()}`)
  } else {
    downloadText(text, kubeName.value || slugName.value || props.kind, fmt)
  }
}

// Modals & drawers
const showObjDetail = ref(false)
const showItemDetail = ref(false)
const itemDetailId = ref<string | null>(null)
const showItemForm = ref(false)
const editingItem = ref<ItemMain | ConfigItemMain | null>(null)
const showPaste = ref(false)

function openItemCreate(): void {
  editingItem.value = null
  showItemForm.value = true
}

function openItemEdit(item: KeyRowItem): void {
  editingItem.value = props.items.find((i) => i.id === item.id) ?? null
  showItemForm.value = true
}

function openItemDetail(item: KeyRowItem): void {
  itemDetailId.value = item.id
  showItemDetail.value = true
}

async function reloadItems(): Promise<void> {
  if (props.kind === 'secret') {
    await workspaceStore.reloadSecretItems(objId.value)
  } else {
    await workspaceStore.reloadConfigMapItems(objId.value)
  }
}

async function saveItemValue(item: KeyRowItem, value: string): Promise<void> {
  try {
    if (props.kind === 'secret') {
      await updateItem(item.id, { value })
    } else {
      await updateConfigItem(item.id, { value })
    }
    message.success('Value updated')
    await reloadItems()
  } catch (error) {
    message.error(apiErrorMessage(error, 'Failed to update value'))
    throw error
  }
}

async function toggleItemActive(item: KeyRowItem, next: boolean): Promise<void> {
  try {
    if (props.kind === 'secret') {
      await updateItem(item.id, { active: next })
    } else {
      await updateConfigItem(item.id, { active: next })
    }
    message.success(next ? `${item.key} enabled` : `${item.key} disabled`)
    await reloadItems()
  } catch (error) {
    message.error(apiErrorMessage(error, 'Failed to update status'))
  }
}

function confirmRemoveItem(item: KeyRowItem): void {
  dialog.warning({
    title: props.kind === 'secret' ? 'Delete item' : 'Delete config item',
    content: `Delete "${item.key}"?`,
    positiveText: 'Delete',
    negativeText: 'Cancel',
    onPositiveClick: async () => {
      try {
        if (props.kind === 'secret') await deleteItem(item.id)
        else await deleteConfigItem(item.id)
        message.success('Item deleted')
        await reloadItems()
      } catch (error) {
        message.error(apiErrorMessage(error, 'Failed to delete item'))
      }
    },
  })
}

async function removeObject(): Promise<void> {
  try {
    if (props.kind === 'secret') {
      await deleteSecret(objId.value)
      message.success('Secret deleted')
      await workspaceStore.reloadSecrets()
    } else {
      await deleteConfigMap(objId.value)
      message.success('Config map deleted')
      await workspaceStore.reloadConfigMaps()
    }
    emit('deletedObject')
  } catch (error) {
    message.error(apiErrorMessage(error, 'Failed to delete object'))
  }
}
</script>

<template>
  <section
    class="res-card"
    :class="[
      kind === 'secret' ? 'res-card--sec' : 'res-card--cm',
      { 'res-card--inactive': !active },
    ]"
  >
    <!-- Header -->
    <header class="res-card__head">
      <div class="res-card__head-left">
        <button
          v-if="!focused"
          type="button"
          class="res-card__toggle"
          :aria-label="isExpanded ? 'Collapse' : 'Expand'"
          @click="collapsed = !collapsed"
        >
          <NIcon :component="isExpanded ? ChevronDown : ChevronRight" />
        </button>

        <NTag
          size="small"
          :bordered="false"
          :type="kind === 'secret' ? 'success' : 'info'"
        >
          <template #icon>
            <NIcon :component="kind === 'secret' ? Lock : FileText" />
          </template>
          {{ kind === 'secret' ? 'Secret' : 'ConfigMap' }}
        </NTag>

        <button
          type="button"
          class="res-card__slug k-mono"
          @click="emit('focusObject')"
        >
          {{ slugName }}
        </button>

        <NTooltip v-if="kubeName">
          <template #trigger>
            <button
              type="button"
              class="res-card__kube k-mono"
              @click="copy(kubeName, 'K8s object name copied')"
            >
              {{ kubeName }}
            </button>
          </template>
          Copy Kubernetes name
        </NTooltip>

        <NTag v-if="exactSlug" size="tiny" type="warning" :bordered="false">
          exact
        </NTag>
        <NTag v-if="kubeType" size="tiny" :bordered="false" class="k-mono">
          {{ kubeType }}
        </NTag>
        <NTag v-if="!active" size="tiny" :bordered="false">Inactive</NTag>
        <NTag v-else-if="hasDrift" size="tiny" type="warning" :bordered="false">
          {{ driftCount }} unsynced
        </NTag>
      </div>

      <div class="res-card__head-actions">
        <NDropdown trigger="click" :options="exportOptions" @select="onExportSelect">
          <NButton size="tiny" quaternary title="Export .env / JSON / YAML">
            <template #icon>
              <NIcon :component="Download" />
            </template>
            Export
          </NButton>
        </NDropdown>

        <NButton
          size="tiny"
          quaternary
          title="Details & live cluster state"
          @click="showObjDetail = true"
        >
          <template #icon>
            <NIcon :component="InfoCircle" />
          </template>
          Live
        </NButton>

        <NButton size="tiny" quaternary @click="showPaste = true">
          <template #icon>
            <NIcon :component="Clipboard" />
          </template>
          Paste
        </NButton>

        <NButton size="tiny" type="primary" secondary @click="openItemCreate">
          <template #icon>
            <NIcon :component="Plus" />
          </template>
          Key
        </NButton>

        <NButton
          size="tiny"
          quaternary
          circle
          title="Edit object"
          aria-label="Edit object"
          @click="emit('editObject')"
        >
          <template #icon>
            <NIcon :component="Pencil" />
          </template>
        </NButton>

        <NPopconfirm @positive-click="removeObject">
          <template #trigger>
            <NButton
              size="tiny"
              quaternary
              circle
              type="error"
              title="Delete object"
              aria-label="Delete object"
            >
              <template #icon>
                <NIcon :component="Trash" />
              </template>
            </NButton>
          </template>
          Delete "{{ slugName }}"? This also deletes all its items.
        </NPopconfirm>
      </div>
    </header>

    <div v-if="description && isExpanded" class="res-card__desc">
      {{ description }}
    </div>

    <!-- Items Body -->
    <div v-if="isExpanded" class="res-card__body">
      <div v-if="!visibleItems.length" class="res-card__empty">
        {{ items.length ? 'No keys match the active filter' : 'No keys yet — add a key or paste .env' }}
      </div>

      <ResourceKeyRow
        v-for="item in visibleItems"
        :key="item.id"
        :item="item"
        :kind="kind"
        :global-revealed="secretsRevealed"
        :drift-status="workspaceStore.keyDriftStatus(objId, item.key, active && item.active)"
        :updated-by="workspaceStore.keyMetaById[item.id]?.updated_by"
        :save-value="(v) => saveItemValue(item, v)"
        :toggle-active="(next) => toggleItemActive(item, next)"
        @open-detail="openItemDetail(item)"
        @open-edit="openItemEdit(item)"
        @remove="confirmRemoveItem(item)"
      />
    </div>

    <!-- Secret Modals & Drawers -->
    <template v-if="kind === 'secret'">
      <SecretDetailDrawer v-model:show="showObjDetail" :secret-id="objId" />
      <ItemDetailDrawer v-model:show="showItemDetail" :item-id="itemDetailId" />
      <ItemBulkPasteModal
        v-model:show="showPaste"
        :secret-id="objId"
        :items="(items as ItemMain[])"
        @saved="reloadItems"
      />
      <ItemFormModal
        v-model:show="showItemForm"
        :item="(editingItem as ItemMain | null)"
        :default-secret-id="objId"
        lock-secret
        @saved="reloadItems"
      />
    </template>

    <!-- ConfigMap Modals & Drawers -->
    <template v-else>
      <ConfigMapDetailDrawer v-model:show="showObjDetail" :config-map-id="objId" />
      <ConfigItemDetailDrawer v-model:show="showItemDetail" :item-id="itemDetailId" />
      <ConfigItemBulkPasteModal
        v-model:show="showPaste"
        :configmap-id="objId"
        :items="(items as ConfigItemMain[])"
        @saved="reloadItems"
      />
      <ConfigItemFormModal
        v-model:show="showItemForm"
        :item="(editingItem as ConfigItemMain | null)"
        :default-config-map-id="objId"
        lock-config-map
        @saved="reloadItems"
      />
    </template>
  </section>
</template>

<style scoped>
.res-card {
  background: var(--k-surface);
  border: 1px solid var(--k-border);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: var(--k-shadow);
}

.res-card--sec {
  border-left: 3px solid var(--k-brand);
}

.res-card--cm {
  border-left: 3px solid var(--k-blue);
}

.res-card--inactive {
  opacity: 0.72;
}

.res-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 9px 14px;
  background: var(--k-surface-2);
  border-bottom: 1px solid var(--k-border);
}

.res-card__head-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  min-width: 0;
}

.res-card__toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--k-text-2);
  cursor: pointer;
}

.res-card__toggle:hover {
  background: var(--k-hover);
  color: var(--k-text);
}

.res-card__slug {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--k-text);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.res-card__slug:hover {
  color: var(--k-brand-bright);
  text-decoration: underline;
}

.res-card__kube {
  border: none;
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--k-code-bg);
  color: var(--k-text-2);
  font-size: 11.5px;
  cursor: pointer;
}

.res-card__kube:hover {
  color: var(--k-text);
}

.res-card__head-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.res-card__desc {
  padding: 7px 14px;
  font-size: 12px;
  color: var(--k-text-3);
  border-bottom: 1px solid var(--k-border);
}

.res-card__empty {
  padding: 16px 14px;
  font-size: 12.5px;
  color: var(--k-text-3);
  text-align: center;
}
</style>
