<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  NButton,
  NEmpty,
  NIcon,
  NInput,
  NRadioButton,
  NRadioGroup,
  NSpin,
  NTag,
} from 'naive-ui'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  CloudUpload,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash,
} from '@vicons/tabler'
import { storeToRefs } from 'pinia'

import { getApp } from '@/api/app'
import type { AppMain, ConfigMapMain, SecretMain } from '@/api/types'
import { useKubeSync } from '@/composables/useKubeSync'
import { useAppStore } from '@/stores/app'
import { useAppsStore } from '@/stores/apps'
import { useAuthStore } from '@/stores/auth'
import { useWorkspaceStore } from '@/stores/workspace'

import AppAccessSection from '@/components/app/AppAccessSection.vue'
import AppDeleteModal from '@/components/app/AppDeleteModal.vue'
import AppFormModal from '@/components/app/AppFormModal.vue'
import AuditSection from '@/components/audit/AuditSection.vue'
import ConfigMapFormModal from '@/components/configmap/ConfigMapFormModal.vue'
import SecretFormModal from '@/components/secret/SecretFormModal.vue'
import SyncRunSection from '@/components/syncrun/SyncRunSection.vue'
import AppDriftPanel from '@/components/workspace/AppDriftPanel.vue'
import ResourceObjectCard from '@/components/workspace/ResourceObjectCard.vue'

const route = useRoute()
const router = useRouter()

const appStore = useAppStore()
const appsStore = useAppsStore()
const workspaceStore = useWorkspaceStore()

const { apps, loading: appsLoading } = storeToRefs(appsStore)
const { isAdmin, appAccess } = storeToRefs(useAuthStore())
const { secretsRevealed } = storeToRefs(appStore)
const {
  secrets,
  configMaps,
  itemsBySecret,
  itemsByConfigMap,
  loadingObjects,
  drift,
  totalDriftChanges,
  createSecretSignal,
  createConfigMapSignal,
} = storeToRefs(workspaceStore)

const { syncing, confirmSync } = useKubeSync()

const appId = computed(() =>
  route.name === 'app-workspace' && typeof route.params.id === 'string'
    ? route.params.id
    : null,
)

const fetchedApp = ref<AppMain | null>(null)
const app = computed<AppMain | null>(
  () => (appId.value ? appsStore.getById(appId.value) : null) ?? fetchedApp.value,
)

/**
 * Active view from `?view=` query param:
 * `all` | `secret:<id>` | `configmap:<id>` | `drift` | `audit` | `sync` | `access`
 */
const activeView = computed<string>(() =>
  typeof route.query.view === 'string' && route.query.view ? route.query.view : 'all',
)

const focusedSecret = computed<SecretMain | null>(() => {
  if (!activeView.value.startsWith('secret:')) return null
  const id = activeView.value.slice('secret:'.length)
  return secrets.value.find((s) => s.id === id) ?? null
})

const focusedConfigMap = computed<ConfigMapMain | null>(() => {
  if (!activeView.value.startsWith('configmap:')) return null
  const id = activeView.value.slice('configmap:'.length)
  return configMaps.value.find((cm) => cm.id === id) ?? null
})

const isAuxiliaryView = computed(() =>
  ['drift', 'audit', 'sync', 'access'].includes(activeView.value),
)

// Filters inside workspace
type KindFilter = 'all' | 'secret' | 'configmap'
type StatusFilter = 'all' | 'active' | 'inactive'

const kindFilter = ref<KindFilter>('all')
const statusFilter = ref<StatusFilter>('all')
const searchQuery = ref('')
const searchInputRef = ref<{ focus: () => void } | null>(null)

// Sync `?q=` from Command Palette deep-links into search box.
watch(
  () => route.query.q,
  (q) => {
    if (typeof q === 'string') searchQuery.value = q
  },
  { immediate: true },
)

function setView(view: string): void {
  if (!appId.value) return
  void router.replace({
    name: 'app-workspace',
    params: { id: appId.value },
    query: view === 'all' ? {} : { view },
  })
}

// Apps overview (when on `/app` without `:id`)
const appsByNamespace = computed<[string, AppMain[]][]>(() => {
  const groups = new Map<string, AppMain[]>()
  for (const a of apps.value) {
    const ns = a.namespace || 'default'
    const bucket = groups.get(ns)
    if (bucket) bucket.push(a)
    else groups.set(ns, [a])
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
})

const emptyHint = computed(() => {
  if (isAdmin.value) return 'Create an application to start storing secrets and config maps.'
  if (appAccess.value === 'none') {
    return 'You do not have access to any application yet. Ask an administrator to grant it.'
  }
  return 'Select an application from the sidebar.'
})

// Filtered secrets & configMaps for `view === 'all'`
function matchesSecret(s: SecretMain): boolean {
  const items = itemsBySecret.value[s.id] ?? []
  if (statusFilter.value === 'active' && !s.active) return false
  if (statusFilter.value === 'inactive' && s.active && !items.some((i) => !i.active)) {
    return false
  }
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return true
  if (
    s.slug_name.toLowerCase().includes(q) ||
    s.kube_secret_name.toLowerCase().includes(q) ||
    s.description.toLowerCase().includes(q)
  ) {
    return true
  }
  return items.some(
    (i) =>
      i.key.toLowerCase().includes(q) ||
      i.description.toLowerCase().includes(q) ||
      (secretsRevealed.value &&
        i.encoding !== 'base64' &&
        i.value.toLowerCase().includes(q)),
  )
}

function matchesConfigMap(cm: ConfigMapMain): boolean {
  const items = itemsByConfigMap.value[cm.id] ?? []
  if (statusFilter.value === 'active' && !cm.active) return false
  if (statusFilter.value === 'inactive' && cm.active && !items.some((i) => !i.active)) {
    return false
  }
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return true
  if (
    cm.slug_name.toLowerCase().includes(q) ||
    cm.kube_configmap_name.toLowerCase().includes(q) ||
    cm.description.toLowerCase().includes(q)
  ) {
    return true
  }
  return items.some(
    (i) =>
      i.key.toLowerCase().includes(q) ||
      i.description.toLowerCase().includes(q) ||
      (i.encoding !== 'base64' && i.value.toLowerCase().includes(q)),
  )
}

const visibleSecrets = computed(() =>
  kindFilter.value === 'configmap' ? [] : secrets.value.filter(matchesSecret),
)
const visibleConfigMaps = computed(() =>
  kindFilter.value === 'secret' ? [] : configMaps.value.filter(matchesConfigMap),
)

// Modals
const showAppForm = ref(false)
const editingApp = ref<AppMain | null>(null)
const showAppDelete = ref(false)

const showSecretForm = ref(false)
const editingSecret = ref<SecretMain | null>(null)

const showConfigMapForm = ref(false)
const editingConfigMap = ref<ConfigMapMain | null>(null)

function openAppCreate(): void {
  editingApp.value = null
  showAppForm.value = true
}

function openAppEdit(): void {
  if (!app.value) return
  editingApp.value = app.value
  showAppForm.value = true
}

function openSecretCreate(): void {
  editingSecret.value = null
  showSecretForm.value = true
}

function openSecretEdit(secret: SecretMain): void {
  editingSecret.value = secret
  showSecretForm.value = true
}

function openConfigMapCreate(): void {
  editingConfigMap.value = null
  showConfigMapForm.value = true
}

function openConfigMapEdit(cm: ConfigMapMain): void {
  editingConfigMap.value = cm
  showConfigMapForm.value = true
}

// Listen to sidebar "+" triggers.
watch(createSecretSignal, () => {
  if (appId.value) openSecretCreate()
})
watch(createConfigMapSignal, () => {
  if (appId.value) openConfigMapCreate()
})

async function onAppSaved(createdId?: string): Promise<void> {
  await appsStore.refresh()
  if (createdId) {
    void router.push({ name: 'app-workspace', params: { id: createdId } })
    return
  }
  await ensureApp()
}

async function onAppDeleted(): Promise<void> {
  await appsStore.refresh()
  void router.push({ name: 'app-home' })
}

async function ensureApp(): Promise<void> {
  fetchedApp.value = null
  if (!appId.value) return
  await appsStore.ensureLoaded()
  if (!appsStore.getById(appId.value)) {
    try {
      fetchedApp.value = await getApp(appId.value)
    } catch {
      fetchedApp.value = null
    }
  }
}

watch(
  appId,
  (id) => {
    searchQuery.value = typeof route.query.q === 'string' ? route.query.q : ''
    kindFilter.value = 'all'
    statusFilter.value = 'all'
    void ensureApp()
    void workspaceStore.loadApp(id)
  },
  { immediate: true },
)

// Press `/` anywhere (outside inputs) to jump to key filter.
function onShortcut(event: KeyboardEvent): void {
  if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
  const target = event.target as HTMLElement | null
  if (
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable)
  ) {
    return
  }
  if (appId.value && !isAuxiliaryView.value) {
    event.preventDefault()
    searchInputRef.value?.focus()
  }
}

onMounted(() => {
  void appsStore.ensureLoaded()
  window.addEventListener('keydown', onShortcut)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onShortcut)
})
</script>

<template>
  <div class="ws">
  <!-- Level 1: Applications Overview Grid (when `/app` without selected id) -->
  <template v-if="!appId">
    <header class="ws__header">
      <div>
        <h1 class="ws__title">Applications</h1>
        <p class="ws__sub">
          Select an application to inspect its Secrets, ConfigMaps and cluster sync state.
        </p>
      </div>
      <NButton v-if="isAdmin" type="primary" size="small" @click="openAppCreate">
        <template #icon>
          <NIcon :component="Plus" />
        </template>
        New application
      </NButton>
    </header>

    <div class="ws__scroll">
      <NSpin :show="appsLoading">
        <div v-if="!appsLoading && !apps.length" class="ws__empty">
          <NEmpty :description="emptyHint">
            <template v-if="isAdmin" #extra>
              <NButton type="primary" @click="openAppCreate">
                <template #icon>
                  <NIcon :component="Plus" />
                </template>
                Create application
              </NButton>
            </template>
          </NEmpty>
        </div>

        <div v-else class="apps-grid-wrap">
          <div v-for="[ns, list] in appsByNamespace" :key="ns" class="apps-ns-block">
            <div class="apps-ns-block__title k-mono">namespace: {{ ns }}</div>
            <div class="apps-grid">
              <button
                v-for="item in list"
                :key="item.id"
                type="button"
                class="app-tile"
                :class="{ 'app-tile--inactive': !item.active }"
                @click="router.push({ name: 'app-workspace', params: { id: item.id } })"
              >
                <div class="app-tile__top">
                  <span class="app-tile__name">{{ item.name }}</span>
                  <NTag
                    size="tiny"
                    :bordered="false"
                    :type="item.active ? 'success' : 'default'"
                  >
                    {{ item.active ? 'Active' : 'Inactive' }}
                  </NTag>
                </div>
                <div class="app-tile__slug k-mono">{{ item.slug_name }}</div>
                <div v-if="item.description" class="app-tile__desc">
                  {{ item.description }}
                </div>
              </button>
            </div>
          </div>
        </div>
      </NSpin>
    </div>

    <AppFormModal v-model:show="showAppForm" :app="null" @saved="onAppSaved" />
  </template>

  <!-- Level 2: Application Workspace -->
  <template v-else>
    <!-- Compact Workspace Header -->
    <header class="ws__header">
      <div class="ws__head-main">
        <div class="ws__crumbs">
          <button
            type="button"
            class="ws__crumb"
            @click="router.push({ name: 'app-home' })"
          >
            Applications
          </button>
          <span v-if="app?.namespace">/</span>
          <span v-if="app?.namespace" class="k-mono">{{ app.namespace }}</span>
          <span>/</span>
          <button
            type="button"
            class="ws__crumb"
            :class="{ 'ws__crumb--current': activeView === 'all' }"
            @click="setView('all')"
          >
            {{ app?.name ?? '…' }}
          </button>
          <template v-if="focusedSecret">
            <span>/</span>
            <span class="k-mono ws__crumb--sec">{{ focusedSecret.slug_name }}</span>
          </template>
          <template v-else-if="focusedConfigMap">
            <span>/</span>
            <span class="k-mono ws__crumb--cm">{{ focusedConfigMap.slug_name }}</span>
          </template>
          <template v-else-if="isAuxiliaryView">
            <span>/</span>
            <span class="ws__crumb--current">{{ activeView }}</span>
          </template>
        </div>

        <div class="ws__title-row">
          <h1 class="ws__title">
            {{
              focusedSecret
                ? focusedSecret.kube_secret_name || focusedSecret.slug_name
                : focusedConfigMap
                  ? focusedConfigMap.kube_configmap_name || focusedConfigMap.slug_name
                  : (app?.name ?? '…')
            }}
          </h1>
          <NTag v-if="app?.slug_name" size="small" :bordered="false" class="k-mono">
            {{ app.slug_name }}
          </NTag>
          <NTag v-if="app?.namespace" size="small" type="info" :bordered="false" class="k-mono">
            {{ app.namespace }}
          </NTag>
          <NTag
            v-if="app"
            size="small"
            :bordered="false"
            :type="app.active ? 'success' : 'default'"
          >
            {{ app.active ? 'Active' : 'Inactive' }}
          </NTag>

          <!-- Live Drift Status Pill -->
          <button
            v-if="drift?.in_cluster && totalDriftChanges > 0"
            type="button"
            class="ws__drift-pill ws__drift-pill--warn"
            @click="setView('drift')"
          >
            <NIcon :component="AlertTriangle" />
            <span>{{ totalDriftChanges }} unsynced → Drift</span>
          </button>
          <button
            v-else-if="drift?.in_cluster"
            type="button"
            class="ws__drift-pill ws__drift-pill--ok"
            @click="setView('drift')"
          >
            <NIcon :component="Check" />
            <span>In sync</span>
          </button>
        </div>

        <p v-if="app?.description" class="ws__sub">{{ app.description }}</p>
      </div>

      <div v-if="app" class="ws__head-actions">
        <NButton
          size="small"
          :type="drift?.in_cluster && totalDriftChanges > 0 ? 'primary' : 'default'"
          :loading="syncing"
          @click="confirmSync({ appId: app.id, appName: app.name })"
        >
          <template #icon>
            <NIcon :component="CloudUpload" />
          </template>
          Sync
        </NButton>
        <template v-if="isAdmin">
          <NButton
            size="small"
            @click="router.push({ name: 'inactive', query: { app: app.id } })"
          >
            <template #icon>
              <NIcon :component="EyeOff" />
            </template>
            Inactive
          </NButton>
          <NButton size="small" @click="openAppEdit">
            <template #icon>
              <NIcon :component="Pencil" />
            </template>
            Edit
          </NButton>
          <NButton
            size="small"
            type="error"
            secondary
            aria-label="Delete application"
            @click="showAppDelete = true"
          >
            <template #icon>
              <NIcon :component="Trash" />
            </template>
          </NButton>
        </template>
      </div>
    </header>

    <!-- Toolbar (shown for All Objects and Single Object views) -->
    <div v-if="!isAuxiliaryView" class="ws__toolbar">
      <div class="ws__toolbar-left">
        <NButton
          v-if="focusedSecret || focusedConfigMap"
          size="small"
          @click="setView('all')"
        >
          <template #icon>
            <NIcon :component="ChevronLeft" />
          </template>
          All objects ({{ secrets.length + configMaps.length }})
        </NButton>

        <NRadioGroup v-else v-model:value="kindFilter" size="small">
          <NRadioButton value="all">
            All ({{ secrets.length + configMaps.length }})
          </NRadioButton>
          <NRadioButton value="secret">Secrets ({{ secrets.length }})</NRadioButton>
          <NRadioButton value="configmap">
            ConfigMaps ({{ configMaps.length }})
          </NRadioButton>
        </NRadioGroup>

        <NInput
          ref="searchInputRef"
          v-model:value="searchQuery"
          size="small"
          placeholder="Filter keys… (/)"
          clearable
          class="ws__search"
        >
          <template #prefix>
            <NIcon :component="Search" />
          </template>
        </NInput>

        <NRadioGroup v-model:value="statusFilter" size="small">
          <NRadioButton value="all">All</NRadioButton>
          <NRadioButton value="active">Active</NRadioButton>
          <NRadioButton value="inactive">Inactive</NRadioButton>
        </NRadioGroup>
      </div>

      <div class="ws__toolbar-right">
        <NButton size="small" @click="appStore.toggleSecretsRevealed()">
          <template #icon>
            <NIcon :component="secretsRevealed ? EyeOff : Eye" />
          </template>
          {{ secretsRevealed ? 'Mask secrets' : 'Reveal secrets' }}
        </NButton>
        <NButton size="small" @click="openConfigMapCreate">
          <template #icon>
            <NIcon :component="Plus" />
          </template>
          ConfigMap
        </NButton>
        <NButton size="small" type="primary" @click="openSecretCreate">
          <template #icon>
            <NIcon :component="Plus" />
          </template>
          Secret
        </NButton>
      </div>
    </div>

    <!-- Scrollable Body -->
    <div class="ws__scroll">
      <NSpin :show="loadingObjects && !isAuxiliaryView">
        <!-- Auxiliary App Tabs -->
        <AppDriftPanel
          v-if="activeView === 'drift' && app"
          :app-id="app.id"
          :app-name="app.name"
          @open-object="setView"
        />

        <div v-else-if="activeView === 'audit'" class="ws__panel">
          <AuditSection :key="appId" :app-id="appId" />
        </div>

        <div v-else-if="activeView === 'sync'" class="ws__panel">
          <SyncRunSection :key="appId" :app-id="appId" />
        </div>

        <div v-else-if="activeView === 'access' && isAdmin" class="ws__panel">
          <AppAccessSection :key="appId" :app-id="appId" />
        </div>

        <!-- Focused Single Secret -->
        <ResourceObjectCard
          v-else-if="focusedSecret"
          :key="`sec:${focusedSecret.id}`"
          kind="secret"
          :secret="focusedSecret"
          :items="itemsBySecret[focusedSecret.id] ?? []"
          :status-filter="statusFilter"
          :search-query="searchQuery"
          focused
          @edit-object="openSecretEdit(focusedSecret)"
          @deleted-object="setView('all')"
        />

        <!-- Focused Single ConfigMap -->
        <ResourceObjectCard
          v-else-if="focusedConfigMap"
          :key="`cm:${focusedConfigMap.id}`"
          kind="configmap"
          :config-map="focusedConfigMap"
          :items="itemsByConfigMap[focusedConfigMap.id] ?? []"
          :status-filter="statusFilter"
          :search-query="searchQuery"
          focused
          @edit-object="openConfigMapEdit(focusedConfigMap)"
          @deleted-object="setView('all')"
        />

        <!-- Default: All Secrets & ConfigMaps together -->
        <div v-else class="ws__groups">
          <div v-if="visibleSecrets.length" class="ws__group">
            <div class="ws__group-title">
              <NIcon :component="Lock" class="ws__group-icon--sec" />
              <span>Secrets ({{ visibleSecrets.length }})</span>
              <span class="ws__group-hint">
                · {{ secretsRevealed ? 'values revealed' : 'values masked by default' }}
              </span>
            </div>
            <ResourceObjectCard
              v-for="s in visibleSecrets"
              :key="s.id"
              kind="secret"
              :secret="s"
              :items="itemsBySecret[s.id] ?? []"
              :status-filter="statusFilter"
              :search-query="searchQuery"
              :default-collapsed="visibleSecrets.length + visibleConfigMaps.length > 6"
              @focus-object="setView(`secret:${s.id}`)"
              @edit-object="openSecretEdit(s)"
            />
          </div>

          <div v-if="visibleConfigMaps.length" class="ws__group">
            <div class="ws__group-title">
              <NIcon :component="FileText" class="ws__group-icon--cm" />
              <span>Config maps ({{ visibleConfigMaps.length }})</span>
              <span class="ws__group-hint">· plain text variables</span>
            </div>
            <ResourceObjectCard
              v-for="cm in visibleConfigMaps"
              :key="cm.id"
              kind="configmap"
              :config-map="cm"
              :items="itemsByConfigMap[cm.id] ?? []"
              :status-filter="statusFilter"
              :search-query="searchQuery"
              :default-collapsed="visibleSecrets.length + visibleConfigMaps.length > 6"
              @focus-object="setView(`configmap:${cm.id}`)"
              @edit-object="openConfigMapEdit(cm)"
            />
          </div>

          <NEmpty
            v-if="!loadingObjects && !visibleSecrets.length && !visibleConfigMaps.length"
            :description="
              secrets.length + configMaps.length
                ? 'No objects match the current filter'
                : 'No secrets or config maps yet — create one to begin'
            "
            style="padding: 40px 0"
          />
        </div>
      </NSpin>
    </div>

    <!-- App, Secret & ConfigMap Modals -->
    <AppFormModal v-model:show="showAppForm" :app="editingApp" @saved="onAppSaved" />
    <AppDeleteModal
      v-model:show="showAppDelete"
      :app="app"
      :secret-count="secrets.length"
      @deleted="onAppDeleted"
    />
    <SecretFormModal
      v-model:show="showSecretForm"
      :secret="editingSecret"
      :default-app-id="appId"
      :default-slug="secrets.length === 0 ? 'main' : null"
      lock-app
      @saved="workspaceStore.reloadSecrets()"
    />
    <ConfigMapFormModal
      v-model:show="showConfigMapForm"
      :config-map="editingConfigMap"
      :default-app-id="appId"
      :default-slug="configMaps.length === 0 ? 'main' : null"
      lock-app
      @saved="workspaceStore.reloadConfigMaps()"
    />
  </template>
  </div>
</template>

<style scoped>
.ws {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--k-bg);
}

.ws__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 20px;
  background: var(--k-surface);
  border-bottom: 1px solid var(--k-border);
  flex-shrink: 0;
}

.ws__head-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ws__crumbs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--k-text-3);
}

.ws__crumb {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--k-text-3);
  font: inherit;
  cursor: pointer;
}

.ws__crumb:hover {
  color: var(--k-text);
  text-decoration: underline;
}

.ws__crumb--current {
  color: var(--k-text);
  font-weight: 600;
}

.ws__crumb--sec {
  color: var(--k-brand-bright);
  font-weight: 600;
}

.ws__crumb--cm {
  color: var(--k-blue);
  font-weight: 600;
}

.ws__title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.ws__title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--k-text);
  line-height: 1.25;
}

.ws__sub {
  margin: 0;
  font-size: 12.5px;
  color: var(--k-text-3);
}

.ws__drift-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
}

.ws__drift-pill--warn {
  background: var(--k-amber-soft);
  color: var(--k-amber);
  border-color: var(--k-amber-border);
}

.ws__drift-pill--ok {
  background: var(--k-brand-soft);
  color: var(--k-brand-bright);
  border-color: var(--k-brand-border);
}

.ws__head-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.ws__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 20px;
  background: var(--k-surface-2);
  border-bottom: 1px solid var(--k-border);
  flex-shrink: 0;
}

.ws__toolbar-left,
.ws__toolbar-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.ws__search {
  width: 210px;
}

.ws__scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 20px 28px;
}

.ws__empty {
  padding: 64px 16px;
}

.ws__panel {
  background: var(--k-surface);
  border: 1px solid var(--k-border);
  border-radius: 10px;
  padding: 16px;
  box-shadow: var(--k-shadow);
}

.ws__groups {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.ws__group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ws__group-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--k-text-2);
}

.ws__group-icon--sec {
  color: var(--k-brand-bright);
  font-size: 14px;
}

.ws__group-icon--cm {
  color: var(--k-blue);
  font-size: 14px;
}

.ws__group-hint {
  text-transform: none;
  font-weight: 400;
  letter-spacing: 0;
  color: var(--k-text-3);
}

/* Applications Overview Grid */
.apps-grid-wrap {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.apps-ns-block__title {
  font-size: 11.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--k-text-3);
  margin-bottom: 10px;
}

.apps-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 12px;
}

.app-tile {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  background: var(--k-surface);
  border: 1px solid var(--k-border);
  border-radius: 10px;
  box-shadow: var(--k-shadow);
  color: var(--k-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 120ms ease,
    transform 120ms ease;
}

.app-tile:hover {
  border-color: var(--k-brand-border);
  transform: translateY(-1px);
}

.app-tile--inactive {
  opacity: 0.6;
}

.app-tile__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.app-tile__name {
  font-size: 14px;
  font-weight: 600;
}

.app-tile__slug {
  font-size: 12px;
  color: var(--k-text-3);
}

.app-tile__desc {
  font-size: 12.5px;
  color: var(--k-text-2);
  margin-top: 4px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

@media (max-width: 768px) {
  .ws__header,
  .ws__toolbar {
    padding: 12px;
  }

  .ws__scroll {
    padding: 12px 12px 24px;
  }

  .ws__search {
    width: 100%;
  }
}
</style>
