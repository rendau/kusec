<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { NIcon, NInput, NModal, NSpin, NTag, NText, useMessage } from 'naive-ui'
import type { Component } from 'vue'
import {
  Apps,
  Archive,
  CloudDownload,
  CloudUpload,
  FileText,
  GitCompare,
  History,
  Home,
  Key,
  Lock,
  Moon,
  Search,
  Sun,
  User,
  Users,
} from '@vicons/tabler'
import { storeToRefs } from 'pinia'

import { resolveAppObject } from '@/api/app'
import { apiErrorMessage } from '@/api/http'
import { useAppStore } from '@/stores/app'
import { useAppsStore } from '@/stores/apps'
import { useAuthStore } from '@/stores/auth'
import { useWorkspaceStore } from '@/stores/workspace'

const props = defineProps<{
  show: boolean
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  import: []
  syncAll: []
  syncApp: [payload: { appId: string; appName: string }]
}>()

const router = useRouter()
const message = useMessage()
const appStore = useAppStore()
const appsStore = useAppsStore()
const authStore = useAuthStore()
const workspaceStore = useWorkspaceStore()

const { apps } = storeToRefs(appsStore)
const { isAdmin } = storeToRefs(authStore)

const query = ref('')
const activeIndex = ref(0)
const inputRef = ref<{ focus: () => void } | null>(null)
const resolving = ref(false)

interface PaletteEntry {
  id: string
  group: string
  label: string
  meta?: string
  icon: Component
  mono?: boolean
  run: () => void | Promise<void>
}

const currentApp = computed(() =>
  workspaceStore.appId ? appsStore.getById(workspaceStore.appId) : null,
)

/** Detect `namespace/kube-name` input to offer direct `GET /app/resolve`. */
const parsedResolveRef = computed<{ namespace: string; kubeName: string } | null>(() => {
  const trimmed = query.value.trim()
  const idx = trimmed.indexOf('/')
  if (idx <= 0 || idx === trimmed.length - 1) return null
  const namespace = trimmed.slice(0, idx).trim()
  const kubeName = trimmed.slice(idx + 1).trim()
  if (!namespace || !kubeName || kubeName.includes('/')) return null
  return { namespace, kubeName }
})

async function runResolve(namespace: string, kubeName: string): Promise<void> {
  resolving.value = true
  try {
    const rep = await resolveAppObject(namespace, kubeName)
    if (!rep.found || !rep.app) {
      message.warning(`Object "${namespace}/${kubeName}" is not managed in kusec`)
      return
    }
    const viewPrefix = rep.kube_kind === 'ConfigMap' ? 'configmap' : 'secret'
    close()
    await router.push({
      name: 'app-workspace',
      params: { id: rep.app.id },
      query: rep.object_id ? { view: `${viewPrefix}:${rep.object_id}` } : {},
    })
  } catch (error) {
    message.error(apiErrorMessage(error, 'Failed to resolve cluster object'))
  } finally {
    resolving.value = false
  }
}

const allEntries = computed<PaletteEntry[]>(() => {
  const entries: PaletteEntry[] = []

  // Resolve k8s object (`ns/kube-name`) via GET /app/resolve.
  if (parsedResolveRef.value) {
    const { namespace, kubeName } = parsedResolveRef.value
    entries.push({
      id: 'resolve-k8s',
      group: 'Kubernetes resolve',
      label: `${namespace}/${kubeName}`,
      meta: 'Find owning app & object',
      icon: GitCompare,
      mono: true,
      run: () => runResolve(namespace, kubeName),
    })
  }

  // Applications
  for (const app of apps.value) {
    entries.push({
      id: `app:${app.id}`,
      group: 'Applications',
      label: app.name,
      meta: `${app.namespace} · ${app.slug_name}`,
      icon: Apps,
      run: () => {
        close()
        void router.push({ name: 'app-workspace', params: { id: app.id } })
      },
    })
  }

  // Current application objects & keys (loaded in workspace store)
  if (workspaceStore.appId && currentApp.value) {
    const appId = workspaceStore.appId
    const appName = currentApp.value.name

    for (const s of workspaceStore.secrets) {
      entries.push({
        id: `sec:${s.id}`,
        group: `Objects · ${appName}`,
        label: s.slug_name,
        meta: s.kube_secret_name || 'Secret',
        icon: Lock,
        mono: true,
        run: () => {
          close()
          void router.push({
            name: 'app-workspace',
            params: { id: appId },
            query: { view: `secret:${s.id}` },
          })
        },
      })
      for (const item of workspaceStore.itemsBySecret[s.id] ?? []) {
        entries.push({
          id: `item:${item.id}`,
          group: `Keys · ${appName}`,
          label: item.key,
          meta: `Secret · ${s.slug_name}`,
          icon: Key,
          mono: true,
          run: () => {
            close()
            void router.push({
              name: 'app-workspace',
              params: { id: appId },
              query: { view: `secret:${s.id}`, q: item.key },
            })
          },
        })
      }
    }

    for (const cm of workspaceStore.configMaps) {
      entries.push({
        id: `cm:${cm.id}`,
        group: `Objects · ${appName}`,
        label: cm.slug_name,
        meta: cm.kube_configmap_name || 'ConfigMap',
        icon: FileText,
        mono: true,
        run: () => {
          close()
          void router.push({
            name: 'app-workspace',
            params: { id: appId },
            query: { view: `configmap:${cm.id}` },
          })
        },
      })
      for (const item of workspaceStore.itemsByConfigMap[cm.id] ?? []) {
        entries.push({
          id: `citem:${item.id}`,
          group: `Keys · ${appName}`,
          label: item.key,
          meta: `ConfigMap · ${cm.slug_name}`,
          icon: FileText,
          mono: true,
          run: () => {
            close()
            void router.push({
              name: 'app-workspace',
              params: { id: appId },
              query: { view: `configmap:${cm.id}`, q: item.key },
            })
          },
        })
      }
    }
  }

  // Navigation pages
  entries.push(
    {
      id: 'nav:home',
      group: 'Navigation',
      label: 'Dashboard',
      icon: Home,
      run: () => {
        close()
        void router.push({ name: 'home' })
      },
    },
    {
      id: 'nav:apps',
      group: 'Navigation',
      label: 'Applications',
      icon: Apps,
      run: () => {
        close()
        void router.push({ name: 'app-home' })
      },
    },
    {
      id: 'nav:audit',
      group: 'Navigation',
      label: 'Audit & Sync runs',
      icon: History,
      run: () => {
        close()
        void router.push({ name: 'audit' })
      },
    },
    {
      id: 'nav:apikeys',
      group: 'Navigation',
      label: 'API keys',
      icon: Key,
      run: () => {
        close()
        void router.push({ name: 'api-key-list' })
      },
    },
  )

  if (isAdmin.value) {
    entries.push(
      {
        id: 'nav:users',
        group: 'Navigation',
        label: 'Users',
        icon: Users,
        run: () => {
          close()
          void router.push({ name: 'usr-list' })
        },
      },
      {
        id: 'nav:inactive',
        group: 'Navigation',
        label: 'Inactive elements',
        icon: Archive,
        run: () => {
          close()
          void router.push({ name: 'inactive' })
        },
      },
    )
  }

  entries.push({
    id: 'nav:profile',
    group: 'Navigation',
    label: 'My profile',
    icon: User,
    run: () => {
      close()
      void router.push({ name: 'profile' })
    },
  })

  // Quick actions
  if (currentApp.value) {
    const app = currentApp.value
    entries.push(
      {
        id: 'act:drift',
        group: 'Actions',
        label: `Cluster drift · ${app.name}`,
        meta: 'Compare kusec ↔ Kubernetes',
        icon: GitCompare,
        run: () => {
          close()
          void router.push({
            name: 'app-workspace',
            params: { id: app.id },
            query: { view: 'drift' },
          })
        },
      },
      {
        id: 'act:sync-app',
        group: 'Actions',
        label: `Sync "${app.name}" to Kubernetes`,
        icon: CloudUpload,
        run: () => {
          close()
          emit('syncApp', { appId: app.id, appName: app.name })
        },
      },
    )
  }

  if (isAdmin.value) {
    entries.push({
      id: 'act:import',
      group: 'Actions',
      label: 'Import from Kubernetes cluster',
      icon: CloudDownload,
      run: () => {
        close()
        emit('import')
      },
    })
  }

  entries.push(
    {
      id: 'act:sync-all',
      group: 'Actions',
      label: 'Sync all accessible apps to Kubernetes',
      icon: CloudUpload,
      run: () => {
        close()
        emit('syncAll')
      },
    },
    {
      id: 'act:theme',
      group: 'Actions',
      label: appStore.isDark ? 'Switch to Nordic Slate (Light)' : 'Switch to Nordic Night (Dark)',
      icon: appStore.isDark ? Sun : Moon,
      run: () => {
        appStore.setThemeMode(appStore.isDark ? 'light' : 'dark')
        close()
      },
    },
  )

  return entries
})

const filtered = computed<PaletteEntry[]>(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return allEntries.value.slice(0, 14)
  return allEntries.value
    .filter(
      (e) =>
        e.id === 'resolve-k8s' ||
        e.label.toLowerCase().includes(q) ||
        (e.meta && e.meta.toLowerCase().includes(q)) ||
        e.group.toLowerCase().includes(q),
    )
    .slice(0, 18)
})

watch(filtered, () => {
  activeIndex.value = 0
})

watch(
  () => props.show,
  async (open) => {
    if (!open) return
    query.value = ''
    activeIndex.value = 0
    void appsStore.ensureLoaded()
    await nextTick()
    inputRef.value?.focus()
  },
)

function close(): void {
  emit('update:show', false)
}

function onKeydown(event: KeyboardEvent): void {
  if (!filtered.value.length) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % filtered.value.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex.value =
      (activeIndex.value - 1 + filtered.value.length) % filtered.value.length
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const entry = filtered.value[activeIndex.value]
    if (entry) void entry.run()
  }
}
</script>

<template>
  <NModal
    :show="show"
    class="cmd-modal"
    :bordered="false"
    @update:show="emit('update:show', $event)"
  >
    <div class="cmd" @keydown="onKeydown">
      <div class="cmd__head">
        <NIcon :component="Search" class="cmd__search-icon" />
        <NInput
          ref="inputRef"
          v-model:value="query"
          :bordered="false"
          placeholder="Search apps, keys, actions, or ns/kube-name…"
          clearable
        />
        <span class="cmd__kbd">ESC</span>
      </div>

      <NSpin :show="resolving">
        <div class="cmd__list">
          <div v-if="!filtered.length" class="cmd__empty">
            <NText depth="3">No matches found</NText>
          </div>
          <button
            v-for="(entry, idx) in filtered"
            :key="entry.id"
            type="button"
            class="cmd__item"
            :class="{ 'cmd__item--active': idx === activeIndex }"
            @mouseenter="activeIndex = idx"
            @click="entry.run()"
          >
            <div class="cmd__item-left">
              <NIcon :component="entry.icon" class="cmd__item-icon" />
              <span class="cmd__item-label" :class="{ 'k-mono': entry.mono }">
                {{ entry.label }}
              </span>
              <NTag size="tiny" :bordered="false" class="cmd__item-group">
                {{ entry.group }}
              </NTag>
            </div>
            <span v-if="entry.meta" class="cmd__item-meta k-mono">
              {{ entry.meta }}
            </span>
          </button>
        </div>
      </NSpin>

      <div class="cmd__foot">
        <span>Tip: type <code class="k-mono">namespace/kusec-name</code> to resolve a k8s object</span>
        <span>↑↓ navigate · ↵ open</span>
      </div>
    </div>
  </NModal>
</template>

<style scoped>
.cmd {
  width: min(600px, calc(100vw - 24px));
  max-height: min(520px, calc(100dvh - 48px));
  display: flex;
  flex-direction: column;
  background: var(--k-surface);
  border: 1px solid var(--k-border-strong);
  border-radius: 12px;
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.35);
  overflow: hidden;
}

.cmd__head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--k-border);
}

.cmd__search-icon {
  color: var(--k-text-3);
  font-size: 16px;
  flex-shrink: 0;
}

.cmd__kbd {
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  color: var(--k-text-3);
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid var(--k-border);
  flex-shrink: 0;
}

.cmd__list {
  max-height: 360px;
  overflow-y: auto;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.cmd__empty {
  padding: 28px 12px;
  text-align: center;
  font-size: 13px;
}

.cmd__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--k-text);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}

.cmd__item--active {
  background: var(--k-active);
  border-color: var(--k-brand-border);
}

.cmd__item-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.cmd__item-icon {
  color: var(--k-text-2);
  font-size: 15px;
  flex-shrink: 0;
}

.cmd__item-label {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cmd__item-group {
  flex-shrink: 0;
}

.cmd__item-meta {
  font-size: 11.5px;
  color: var(--k-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 210px;
}

.cmd__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 14px;
  border-top: 1px solid var(--k-border);
  background: var(--k-surface-2);
  font-size: 11.5px;
  color: var(--k-text-3);
}
</style>
