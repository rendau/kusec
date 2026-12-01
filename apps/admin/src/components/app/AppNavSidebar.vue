<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  NButton,
  NDropdown,
  NEmpty,
  NIcon,
  NInput,
  NScrollbar,
  NSpin,
  NTag,
} from 'naive-ui'
import type { DropdownOption } from 'naive-ui'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  FileText,
  GitCompare,
  History,
  Lock,
  Plus,
  Search,
  Stack2,
  Users,
} from '@vicons/tabler'
import { storeToRefs } from 'pinia'

import type { AppMain } from '@/api/types'
import { useKubeSync } from '@/composables/useKubeSync'
import { useAppsStore } from '@/stores/apps'
import { useAuthStore } from '@/stores/auth'
import { useWorkspaceStore } from '@/stores/workspace'

import AppFormModal from '@/components/app/AppFormModal.vue'

const route = useRoute()
const router = useRouter()

const appsStore = useAppsStore()
const { apps, loading } = storeToRefs(appsStore)
const { isAdmin, appAccess } = storeToRefs(useAuthStore())
const workspaceStore = useWorkspaceStore()
const {
  secrets,
  configMaps,
  itemsBySecret,
  itemsByConfigMap,
  loadingObjects,
  totalDriftChanges,
  drift,
} = storeToRefs(workspaceStore)

const { syncing, confirmSync } = useKubeSync()

const search = ref('')
const showAppListOverride = ref(false)
const showForm = ref(false)

const currentAppId = computed(() =>
  typeof route.params.id === 'string' ? route.params.id : null,
)

const currentApp = computed<AppMain | null>(() =>
  currentAppId.value ? appsStore.getById(currentAppId.value) : null,
)

/** Active view inside the workspace (`all` | `secret:<id>` | `configmap:<id>` | `drift` | `audit` | `sync` | `access`). */
const currentView = computed<string>(() =>
  typeof route.query.view === 'string' && route.query.view ? route.query.view : 'all',
)

// Whenever route switches to a specific app, drill into that app's objects list.
watch(currentAppId, (id) => {
  showAppListOverride.value = !id
  search.value = ''
})

const inAppMode = computed(() => Boolean(currentAppId.value) && !showAppListOverride.value)

const filteredApps = computed<AppMain[]>(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return apps.value
  return apps.value.filter(
    (a) =>
      a.name.toLowerCase().includes(q) ||
      a.namespace.toLowerCase().includes(q) ||
      a.slug_name.toLowerCase().includes(q),
  )
})

const appsByNamespace = computed<[string, AppMain[]][]>(() => {
  const groups = new Map<string, AppMain[]>()
  for (const app of filteredApps.value) {
    const ns = app.namespace || 'default'
    const bucket = groups.get(ns)
    if (bucket) bucket.push(app)
    else groups.set(ns, [app])
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
})

const appSwitcherOptions = computed<DropdownOption[]>(() =>
  apps.value.map((a) => ({
    label: a.namespace ? `${a.name} · ${a.namespace}` : a.name,
    key: a.id,
  })),
)

const emptyText = computed(() =>
  appAccess.value === 'none' && !search.value.trim()
    ? 'No access to any application yet — ask an administrator'
    : 'No applications',
)

const totalObjects = computed(() => secrets.value.length + configMaps.value.length)

function openApp(appId: string): void {
  showAppListOverride.value = false
  void router.push({ name: 'app-workspace', params: { id: appId } })
}

function showAllApps(): void {
  showAppListOverride.value = true
  void router.push({ name: 'app-home' })
}

function selectView(view: string): void {
  if (!currentAppId.value) return
  void router.replace({
    name: 'app-workspace',
    params: { id: currentAppId.value },
    query: view === 'all' ? {} : { view },
  })
}

function onSwitcherSelect(key: string | number): void {
  openApp(String(key))
}

async function onSaved(createdId?: string): Promise<void> {
  await appsStore.refresh()
  if (createdId) {
    openApp(createdId)
  }
}

onMounted(() => {
  void appsStore.ensureLoaded()
})
</script>

<template>
  <div class="app-nav">
    <!-- Mode 1: Applications List grouped by namespace -->
    <template v-if="!inAppMode">
      <div class="app-nav__head">
        <span class="app-nav__title">Applications ({{ apps.length }})</span>
        <NButton v-if="isAdmin" size="tiny" type="primary" @click="showForm = true">
          <template #icon>
            <NIcon :component="Plus" />
          </template>
          New
        </NButton>
      </div>

      <div class="app-nav__search">
        <NInput
          v-model:value="search"
          size="small"
          placeholder="Search applications…"
          clearable
        >
          <template #prefix>
            <NIcon :component="Search" />
          </template>
        </NInput>
      </div>

      <NScrollbar class="app-nav__list">
        <NSpin :show="loading">
          <div v-if="appsByNamespace.length === 0" class="app-nav__empty">
            <NEmpty size="small" :description="emptyText" />
          </div>

          <div v-else class="app-nav__groups">
            <div v-for="[ns, list] in appsByNamespace" :key="ns" class="app-nav__group">
              <div class="app-nav__ns k-mono">{{ ns }}</div>
              <button
                v-for="app in list"
                :key="app.id"
                type="button"
                class="app-nav__item"
                :class="{
                  'app-nav__item--active': app.id === currentAppId,
                  'app-nav__item--dim': !app.active,
                }"
                @click="openApp(app.id)"
              >
                <span class="app-nav__item-main">
                  <span class="app-nav__name">{{ app.name }}</span>
                  <span class="app-nav__slug k-mono">{{ app.slug_name }}</span>
                </span>
                <span class="app-nav__item-right">
                  <NTag v-if="!app.active" size="tiny" :bordered="false" type="warning">
                    off
                  </NTag>
                  <NIcon :component="ChevronRight" class="app-nav__chev" />
                </span>
              </button>
            </div>
          </div>
        </NSpin>
      </NScrollbar>
    </template>

    <!-- Mode 2: Inside an Application (Objects: All / Secrets / ConfigMaps + App sections) -->
    <template v-else>
      <div class="app-nav__app-head">
        <div class="app-nav__back-row">
          <button type="button" class="app-nav__back" @click="showAllApps">
            <NIcon :component="ChevronLeft" />
            <span>All applications</span>
          </button>
          <span v-if="currentApp?.namespace" class="app-nav__ns-pill k-mono">
            {{ currentApp.namespace }}
          </span>
        </div>

        <NDropdown
          trigger="click"
          :options="appSwitcherOptions"
          placement="bottom-start"
          @select="onSwitcherSelect"
        >
          <button type="button" class="app-nav__switcher">
            <span class="app-nav__switcher-text">
              <span class="app-nav__switcher-name">{{ currentApp?.name ?? '…' }}</span>
              <span v-if="currentApp?.slug_name" class="app-nav__switcher-slug k-mono">
                {{ currentApp.slug_name }}
              </span>
            </span>
            <NIcon :component="ChevronDown" class="app-nav__chev" />
          </button>
        </NDropdown>
      </div>

      <NScrollbar class="app-nav__list">
        <NSpin :show="loadingObjects">
          <div class="app-nav__sections">
            <!-- All objects shortcut -->
            <button
              type="button"
              class="app-nav__obj"
              :class="{ 'app-nav__obj--active': currentView === 'all' }"
              @click="selectView('all')"
            >
              <span class="app-nav__obj-left">
                <NIcon :component="Stack2" class="app-nav__obj-icon" />
                <span>All objects</span>
              </span>
              <span class="app-nav__count">{{ totalObjects }}</span>
            </button>

            <!-- Secrets -->
            <div class="app-nav__sec">
              <div class="app-nav__sec-head">
                <span>Secrets ({{ secrets.length }})</span>
                <button
                  type="button"
                  class="app-nav__sec-add"
                  title="New secret"
                  aria-label="New secret"
                  @click="workspaceStore.triggerCreateSecret()"
                >
                  <NIcon :component="Plus" />
                </button>
              </div>
              <div v-if="!secrets.length" class="app-nav__sec-empty">No secrets</div>
              <button
                v-for="s in secrets"
                :key="s.id"
                type="button"
                class="app-nav__obj"
                :class="{
                  'app-nav__obj--active': currentView === `secret:${s.id}`,
                  'app-nav__item--dim': !s.active,
                }"
                @click="selectView(`secret:${s.id}`)"
              >
                <span class="app-nav__obj-left">
                  <NIcon :component="Lock" class="app-nav__obj-icon app-nav__obj-icon--sec" />
                  <span class="app-nav__obj-name k-mono">{{ s.slug_name }}</span>
                </span>
                <span class="app-nav__obj-right">
                  <span
                    v-if="workspaceStore.objectHasDrift(s.id)"
                    class="app-nav__drift-dot"
                    title="Out of sync with cluster"
                  />
                  <span class="app-nav__count">
                    {{ itemsBySecret[s.id]?.length ?? 0 }}
                  </span>
                </span>
              </button>
            </div>

            <!-- ConfigMaps -->
            <div class="app-nav__sec">
              <div class="app-nav__sec-head">
                <span>Config maps ({{ configMaps.length }})</span>
                <button
                  type="button"
                  class="app-nav__sec-add app-nav__sec-add--cm"
                  title="New config map"
                  aria-label="New config map"
                  @click="workspaceStore.triggerCreateConfigMap()"
                >
                  <NIcon :component="Plus" />
                </button>
              </div>
              <div v-if="!configMaps.length" class="app-nav__sec-empty">No config maps</div>
              <button
                v-for="cm in configMaps"
                :key="cm.id"
                type="button"
                class="app-nav__obj"
                :class="{
                  'app-nav__obj--active': currentView === `configmap:${cm.id}`,
                  'app-nav__item--dim': !cm.active,
                }"
                @click="selectView(`configmap:${cm.id}`)"
              >
                <span class="app-nav__obj-left">
                  <NIcon :component="FileText" class="app-nav__obj-icon app-nav__obj-icon--cm" />
                  <span class="app-nav__obj-name k-mono">{{ cm.slug_name }}</span>
                </span>
                <span class="app-nav__obj-right">
                  <span
                    v-if="workspaceStore.objectHasDrift(cm.id)"
                    class="app-nav__drift-dot"
                    title="Out of sync with cluster"
                  />
                  <span class="app-nav__count">
                    {{ itemsByConfigMap[cm.id]?.length ?? 0 }}
                  </span>
                </span>
              </button>
            </div>

            <!-- App-scoped auxiliary tabs -->
            <div class="app-nav__sec app-nav__sec--divider">
              <div class="app-nav__sec-head">
                <span>Application</span>
              </div>
              <button
                type="button"
                class="app-nav__obj"
                :class="{ 'app-nav__obj--active': currentView === 'drift' }"
                @click="selectView('drift')"
              >
                <span class="app-nav__obj-left">
                  <NIcon :component="GitCompare" class="app-nav__obj-icon" />
                  <span>Cluster drift</span>
                </span>
                <span
                  v-if="drift?.in_cluster && totalDriftChanges > 0"
                  class="app-nav__drift-badge"
                >
                  {{ totalDriftChanges }}
                </span>
              </button>
              <button
                type="button"
                class="app-nav__obj"
                :class="{ 'app-nav__obj--active': currentView === 'audit' }"
                @click="selectView('audit')"
              >
                <span class="app-nav__obj-left">
                  <NIcon :component="History" class="app-nav__obj-icon" />
                  <span>Audit</span>
                </span>
              </button>
              <button
                type="button"
                class="app-nav__obj"
                :class="{ 'app-nav__obj--active': currentView === 'sync' }"
                @click="selectView('sync')"
              >
                <span class="app-nav__obj-left">
                  <NIcon :component="CloudUpload" class="app-nav__obj-icon" />
                  <span>Sync log</span>
                </span>
              </button>
              <button
                v-if="isAdmin"
                type="button"
                class="app-nav__obj"
                :class="{ 'app-nav__obj--active': currentView === 'access' }"
                @click="selectView('access')"
              >
                <span class="app-nav__obj-left">
                  <NIcon :component="Users" class="app-nav__obj-icon" />
                  <span>Access</span>
                </span>
              </button>
            </div>
          </div>
        </NSpin>
      </NScrollbar>

      <!-- Bottom App Sync CTA -->
      <div v-if="currentApp" class="app-nav__foot">
        <NButton
          type="primary"
          block
          size="small"
          :loading="syncing"
          @click="confirmSync({ appId: currentApp.id, appName: currentApp.name })"
        >
          <template #icon>
            <NIcon :component="CloudUpload" />
          </template>
          Sync to Kubernetes
          <span v-if="drift?.in_cluster && totalDriftChanges > 0" class="app-nav__sync-cnt">
            {{ totalDriftChanges }}
          </span>
        </NButton>
      </div>
    </template>

    <AppFormModal v-model:show="showForm" :app="null" @saved="onSaved" />
  </div>
</template>

<style scoped>
.app-nav {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--k-sidebar);
  color: var(--k-text);
}

.app-nav__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 12px 8px;
}

.app-nav__title {
  font-size: 12px;
  font-weight: 600;
  color: var(--k-text-2);
}

.app-nav__search {
  padding: 0 12px 10px;
  border-bottom: 1px solid var(--k-border);
}

.app-nav__list {
  flex: 1;
  min-height: 0;
}

.app-nav__empty {
  padding: 28px 12px;
}

.app-nav__groups {
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.app-nav__group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.app-nav__ns {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--k-text-3);
  padding: 2px 8px 4px;
}

.app-nav__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--k-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    background 110ms ease,
    border-color 110ms ease;
}

.app-nav__item:hover {
  background: var(--k-sidebar-hover);
}

.app-nav__item--active {
  background: var(--k-sidebar-active);
  border-color: var(--k-brand-border);
  box-shadow: var(--k-shadow);
}

.app-nav__item--dim {
  opacity: 0.55;
}

.app-nav__item-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.app-nav__name {
  font-size: 13px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-nav__slug {
  font-size: 11px;
  color: var(--k-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-nav__item-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.app-nav__chev {
  color: var(--k-text-3);
  font-size: 14px;
}

/* Mode 2: inside app */
.app-nav__app-head {
  padding: 10px 12px 12px;
  border-bottom: 1px solid var(--k-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.app-nav__back-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.app-nav__back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 6px;
  margin-left: -6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--k-text-2);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.app-nav__back:hover {
  background: var(--k-sidebar-hover);
  color: var(--k-text);
}

.app-nav__ns-pill {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--k-blue-soft);
  color: var(--k-blue);
  font-weight: 500;
}

.app-nav__switcher {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 6px 9px;
  border-radius: 8px;
  border: 1px solid var(--k-border);
  background: var(--k-surface);
  color: var(--k-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.app-nav__switcher:hover {
  border-color: var(--k-border-strong);
}

.app-nav__switcher-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.app-nav__switcher-name {
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-nav__switcher-slug {
  font-size: 11px;
  color: var(--k-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-nav__sections {
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.app-nav__sec {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.app-nav__sec--divider {
  padding-top: 10px;
  border-top: 1px solid var(--k-border);
}

.app-nav__sec-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 2px 8px 4px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--k-text-3);
}

.app-nav__sec-add {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--k-brand-bright);
  cursor: pointer;
}

.app-nav__sec-add--cm {
  color: var(--k-blue);
}

.app-nav__sec-add:hover {
  background: var(--k-sidebar-hover);
}

.app-nav__sec-empty {
  padding: 4px 10px;
  font-size: 12px;
  color: var(--k-text-3);
}

.app-nav__obj {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 6px 9px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--k-text-2);
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
  transition:
    background 110ms ease,
    color 110ms ease,
    border-color 110ms ease;
}

.app-nav__obj:hover {
  background: var(--k-sidebar-hover);
  color: var(--k-text);
}

.app-nav__obj--active {
  background: var(--k-sidebar-active);
  color: var(--k-text);
  font-weight: 600;
  border-color: var(--k-brand-border);
  box-shadow: var(--k-shadow);
}

.app-nav__obj-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.app-nav__obj-icon {
  font-size: 14px;
  color: var(--k-text-3);
  flex-shrink: 0;
}

.app-nav__obj-icon--sec {
  color: var(--k-brand-bright);
}

.app-nav__obj-icon--cm {
  color: var(--k-blue);
}

.app-nav__obj-name {
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-nav__obj-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.app-nav__count {
  font-size: 11.5px;
  color: var(--k-text-3);
}

.app-nav__drift-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--k-amber);
}

.app-nav__drift-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--k-amber-soft);
  color: var(--k-amber);
}

.app-nav__foot {
  padding: 10px 12px;
  border-top: 1px solid var(--k-border);
}

.app-nav__sync-cnt {
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  font-size: 11px;
  font-weight: 700;
}
</style>
