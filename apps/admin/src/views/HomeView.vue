<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  NButton,
  NEmpty,
  NIcon,
  NSpin,
  NTag,
  NText,
  useMessage,
} from 'naive-ui'
import {
  Apps,
  ChevronRight,
  CloudUpload,
  FileText,
  Lock,
  Plus,
  Users,
} from '@vicons/tabler'
import type { Component } from 'vue'

import { getDashboard } from '@/api/dashboard'
import { apiErrorMessage } from '@/api/http'
import { listSyncRuns } from '@/api/syncrun'
import type { DashboardRecentSecret, DashboardRep, SyncRunMain } from '@/api/types'
import { useAppsStore } from '@/stores/apps'
import { useAuthStore } from '@/stores/auth'
import { formatDate } from '@/utils/format'

import AppFormModal from '@/components/app/AppFormModal.vue'

const router = useRouter()
const message = useMessage()
const appsStore = useAppsStore()
const authStore = useAuthStore()

const dashboard = ref<DashboardRep | null>(null)
const syncRuns = ref<SyncRunMain[]>([])
const loading = ref(false)
const syncLoading = ref(false)
const showAppForm = ref(false)

interface StatTile {
  key: string
  label: string
  icon: Component
  total: number | null
  sub: string
  tone: 'green' | 'blue' | 'neutral'
  to: string
}

function toCount(value: number | string | undefined): number | null {
  if (value == null) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const stats = computed<StatTile[]>(() => {
  const rep = dashboard.value
  const appTotal = toCount(rep?.app?.total)
  const appActive = toCount(rep?.app?.active)
  const secTotal = toCount(rep?.secret?.total)
  const itemTotal = toCount(rep?.item?.total)
  const cmTotal = toCount(rep?.configmap?.total)
  const cmItemTotal = toCount(rep?.config_item?.total)
  const usrTotal = toCount(rep?.usr?.total)
  const usrActive = toCount(rep?.usr?.active)

  const tiles: StatTile[] = [
    {
      key: 'apps',
      label: 'Applications',
      icon: Apps,
      total: appTotal,
      sub: appActive !== null ? `${appActive} active` : '—',
      tone: 'green',
      to: '/app',
    },
    {
      key: 'secrets',
      label: 'Secrets',
      icon: Lock,
      total: secTotal,
      sub: itemTotal !== null ? `${itemTotal} keys` : '—',
      tone: 'green',
      to: '/app',
    },
    {
      key: 'configmaps',
      label: 'Config maps',
      icon: FileText,
      total: cmTotal,
      sub: cmItemTotal !== null ? `${cmItemTotal} vars` : '—',
      tone: 'blue',
      to: '/app',
    },
  ]

  if (authStore.isAdmin) {
    tiles.push({
      key: 'users',
      label: 'Users',
      icon: Users,
      total: usrTotal,
      sub: usrActive !== null ? `${usrActive} active` : '—',
      tone: 'neutral',
      to: '/usr',
    })
  }

  return tiles
})

const recentSecrets = computed<DashboardRecentSecret[]>(
  () => dashboard.value?.recent_secrets ?? [],
)

const statusTagType: Record<string, 'success' | 'warning' | 'error' | 'info'> = {
  ok: 'success',
  partial: 'warning',
  error: 'error',
  running: 'info',
}

function durationLabel(run: SyncRunMain): string {
  const ms = Number(run.duration_ms ?? 0)
  if (!ms) return '—'
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`
}

function appNameForRun(run: SyncRunMain): string {
  if (!run.app_id) return 'All accessible apps'
  return appsStore.getById(run.app_id)?.name || 'Single app'
}

async function loadDashboard(): Promise<void> {
  loading.value = true
  try {
    dashboard.value = await getDashboard()
  } catch (error) {
    message.error(apiErrorMessage(error, 'Failed to load dashboard'))
  } finally {
    loading.value = false
  }
}

async function loadRecentSyncRuns(): Promise<void> {
  syncLoading.value = true
  try {
    const rep = await listSyncRuns({
      list_params: { page: 0, page_size: 6 },
    })
    syncRuns.value = rep.results ?? []
  } catch {
    // Non-critical widget — keep dashboard usable even if sync log fails.
    syncRuns.value = []
  } finally {
    syncLoading.value = false
  }
}

function openSecret(secret: DashboardRecentSecret): void {
  // Jump straight to the clicked secret inside its application workspace.
  void router.push({
    name: 'app-workspace',
    params: { id: secret.app_id },
    query: { view: `secret:${secret.id}` },
  })
}

async function onAppSaved(createdId?: string): Promise<void> {
  await appsStore.refresh()
  if (createdId) {
    void router.push({ name: 'app-workspace', params: { id: createdId } })
    return
  }
  await loadDashboard()
}

onMounted(() => {
  void appsStore.ensureLoaded()
  void loadDashboard()
  void loadRecentSyncRuns()
})
</script>

<template>
  <div class="dash">
    <header class="dash__head">
      <div>
        <h1 class="dash__title">Dashboard</h1>
        <p class="dash__sub">Overview of secrets, config maps and recent Kubernetes sync runs</p>
      </div>
      <div class="dash__actions">
        <NButton size="small" @click="router.push({ name: 'app-home' })">
          <template #icon>
            <NIcon :component="Apps" />
          </template>
          Applications
        </NButton>
        <NButton
          v-if="authStore.isAdmin"
          size="small"
          type="primary"
          @click="showAppForm = true"
        >
          <template #icon>
            <NIcon :component="Plus" />
          </template>
          New application
        </NButton>
      </div>
    </header>

    <!-- Symmetric Clickable KPI Tiles -->
    <div
      class="dash__kpis"
      :class="stats.length === 3 ? 'dash__kpis--3' : 'dash__kpis--4'"
    >
      <button
        v-for="stat in stats"
        :key="stat.key"
        type="button"
        class="kpi-tile"
        @click="router.push(stat.to)"
      >
        <div class="kpi-tile__top">
          <span class="kpi-tile__label">{{ stat.label }}</span>
          <NIcon :component="stat.icon" class="kpi-tile__icon" />
        </div>
        <div class="kpi-tile__bottom">
          <span class="kpi-tile__val">{{ stat.total ?? '—' }}</span>
          <span class="kpi-tile__pill" :class="`kpi-tile__pill--${stat.tone}`">
            {{ stat.sub }}
          </span>
        </div>
      </button>
    </div>

    <!-- Two-Column Activity Area -->
    <div class="dash__cols">
      <!-- Left: Recently Updated Secrets -->
      <section class="dash__card dash__card--main">
        <div class="dash__card-head">
          <span class="dash__card-title">
            <NIcon :component="Lock" class="dash__card-icon--sec" />
            Recently updated secrets
          </span>
          <button
            type="button"
            class="dash__link"
            @click="router.push({ name: 'app-home' })"
          >
            All apps
            <NIcon :component="ChevronRight" />
          </button>
        </div>

        <NSpin :show="loading">
          <NEmpty
            v-if="!loading && recentSecrets.length === 0"
            :description="
              authStore.isAdmin
                ? 'No secrets yet — create an application and add one.'
                : 'No secrets yet.'
            "
            style="padding: 32px 16px"
          />
          <div v-else class="dash__list">
            <button
              v-for="secret in recentSecrets"
              :key="secret.id"
              type="button"
              class="recent-row"
              @click="openSecret(secret)"
            >
              <div class="recent-row__main">
                <div class="recent-row__top">
                  <span class="recent-row__slug k-mono">{{ secret.slug_name }}</span>
                  <NTag size="tiny" type="info" :bordered="false">
                    {{ secret.app_name || secret.app_id }}
                  </NTag>
                  <NTag size="tiny" :bordered="false">
                    {{ toCount(secret.item_count) ?? 0 }}
                    item{{ toCount(secret.item_count) === 1 ? '' : 's' }}
                  </NTag>
                  <NTag
                    v-if="!secret.active"
                    size="tiny"
                    :bordered="false"
                    type="warning"
                  >
                    inactive
                  </NTag>
                </div>
                <div v-if="secret.description" class="recent-row__desc">
                  {{ secret.description }}
                </div>
              </div>
              <NText depth="3" class="recent-row__date">
                {{ formatDate(secret.updated_at) }}
              </NText>
            </button>
          </div>
        </NSpin>
      </section>

      <!-- Right: Recent Sync Runs -->
      <section class="dash__card dash__card--side">
        <div class="dash__card-head">
          <span class="dash__card-title">
            <NIcon :component="CloudUpload" class="dash__card-icon--sync" />
            Recent sync runs
          </span>
          <button
            type="button"
            class="dash__link"
            @click="router.push({ name: 'audit', query: { tab: 'sync' } })"
          >
            All runs
            <NIcon :component="ChevronRight" />
          </button>
        </div>

        <NSpin :show="syncLoading">
          <NEmpty
            v-if="!syncLoading && !syncRuns.length"
            description="No sync runs yet"
            style="padding: 32px 16px"
          />
          <div v-else class="dash__list">
            <div v-for="run in syncRuns" :key="run.id" class="sync-row">
              <div class="sync-row__main">
                <div class="sync-row__top">
                  <NTag
                    size="tiny"
                    :bordered="false"
                    :type="statusTagType[run.status] ?? 'info'"
                  >
                    {{ run.status }}
                  </NTag>
                  <span class="sync-row__scope">{{ appNameForRun(run) }}</span>
                  <NTag size="tiny" :bordered="false">{{ run.source || '—' }}</NTag>
                </div>
                <div class="sync-row__meta">
                  {{ run.actor_name || '—' }} · {{ durationLabel(run) }}
                </div>
                <div v-if="run.error" class="sync-row__err">
                  {{ run.error }}
                </div>
              </div>
              <NText depth="3" class="sync-row__date">
                {{ formatDate(run.started_at) }}
              </NText>
            </div>
          </div>
        </NSpin>
      </section>
    </div>

    <AppFormModal v-model:show="showAppForm" :app="null" @saved="onAppSaved" />
  </div>
</template>

<style scoped>
.dash {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.dash__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.dash__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: var(--k-text);
  line-height: 1.25;
}

.dash__sub {
  margin: 3px 0 0;
  font-size: 13px;
  color: var(--k-text-3);
}

.dash__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dash__kpis {
  display: grid;
  gap: 12px;
}

.dash__kpis--4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.dash__kpis--3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.kpi-tile {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 15px 16px;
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

.kpi-tile:hover {
  border-color: var(--k-brand-border);
  transform: translateY(-1px);
}

.kpi-tile__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.kpi-tile__label {
  font-size: 12.5px;
  color: var(--k-text-2);
  font-weight: 500;
}

.kpi-tile__icon {
  font-size: 16px;
  color: var(--k-text-3);
}

.kpi-tile__bottom {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.kpi-tile__val {
  font-size: 24px;
  font-weight: 700;
  line-height: 1;
}

.kpi-tile__pill {
  font-size: 11.5px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 999px;
}

.kpi-tile__pill--green {
  background: var(--k-brand-soft);
  color: var(--k-brand-bright);
}

.kpi-tile__pill--blue {
  background: var(--k-blue-soft);
  color: var(--k-blue);
}

.kpi-tile__pill--neutral {
  background: var(--k-code-bg);
  color: var(--k-text-2);
}

.dash__cols {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  gap: 16px;
  align-items: start;
}

.dash__card {
  background: var(--k-surface);
  border: 1px solid var(--k-border);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: var(--k-shadow);
}

.dash__card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 16px;
  background: var(--k-surface-2);
  border-bottom: 1px solid var(--k-border);
}

.dash__card-title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 600;
  color: var(--k-text);
}

.dash__card-icon--sec {
  color: var(--k-brand-bright);
}

.dash__card-icon--sync {
  color: var(--k-blue);
}

.dash__link {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  border: none;
  background: transparent;
  color: var(--k-text-2);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.dash__link:hover {
  color: var(--k-brand-bright);
}

.dash__list {
  display: flex;
  flex-direction: column;
}

.recent-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 11px 16px;
  border: none;
  border-top: 1px solid var(--k-border);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 110ms ease;
}

.recent-row:first-child {
  border-top: none;
}

.recent-row:hover {
  background: var(--k-hover);
}

.recent-row__main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.recent-row__top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.recent-row__slug {
  font-size: 13px;
  font-weight: 600;
  color: var(--k-text);
}

.recent-row__desc {
  font-size: 12px;
  color: var(--k-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recent-row__date,
.sync-row__date {
  font-size: 11.5px;
  white-space: nowrap;
  flex-shrink: 0;
}

.sync-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-top: 1px solid var(--k-border);
}

.sync-row:first-child {
  border-top: none;
}

.sync-row__main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.sync-row__top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.sync-row__scope {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--k-text);
}

.sync-row__meta {
  font-size: 11.5px;
  color: var(--k-text-3);
}

.sync-row__err {
  font-size: 11.5px;
  color: var(--k-red);
  word-break: break-word;
}

@media (max-width: 960px) {
  .dash__kpis--4,
  .dash__kpis--3 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dash__cols {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 520px) {
  .recent-row,
  .sync-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }
}
</style>
