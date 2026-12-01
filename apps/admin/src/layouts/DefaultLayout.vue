<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Component as VueComponent } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  NDropdown,
  NIcon,
  NTooltip,
  useDialog,
  useThemeVars,
} from 'naive-ui'
import type { DropdownOption } from 'naive-ui'
import {
  Apps,
  Archive,
  CloudDownload,
  CloudUpload,
  DeviceDesktop,
  History,
  Home,
  Key,
  Menu2,
  Moon,
  Search,
  Sun,
  Users,
  X,
} from '@vicons/tabler'
import { storeToRefs } from 'pinia'

import { useAppStore } from '@/stores/app'
import type { ThemeMode } from '@/stores/app'
import { useAppsStore } from '@/stores/apps'
import { useAuthStore } from '@/stores/auth'
import { useBreakpoint } from '@/composables/useBreakpoint'
import { useKubeSync } from '@/composables/useKubeSync'

import AppNavSidebar from '@/components/app/AppNavSidebar.vue'
import CommandPaletteModal from '@/components/common/CommandPaletteModal.vue'
import KubeImportModal from '@/components/kube/KubeImportModal.vue'
import KubeSyncReportModal from '@/components/kube/KubeSyncReportModal.vue'

const appStore = useAppStore()
const { sidebarWidth, themeMode, isDark, commandPaletteOpen } = storeToRefs(appStore)
const themeVars = useThemeVars()
const { isMobile } = useBreakpoint()
const mobileNavOpen = ref(false)

const authStore = useAuthStore()
const appsStore = useAppsStore()
const router = useRouter()
const route = useRoute()
const dialog = useDialog()

const { syncing, confirmSync, report, reportVisible } = useKubeSync()
const showImport = ref(false)

async function onImported(): Promise<void> {
  await appsStore.refresh()
}

// Show the middle sidebar only on Application routes; wide tables get 100% width.
const showMiddleSidebar = computed(
  () => route.name === 'app-home' || route.name === 'app-workspace',
)

watch(
  () => route.fullPath,
  () => {
    mobileNavOpen.value = false
  },
)

// Drag the right edge of the middle sidebar to resize it.
function startResize(event: MouseEvent): void {
  event.preventDefault()
  const startX = event.clientX
  const startWidth = sidebarWidth.value

  function onMove(e: MouseEvent): void {
    appStore.setSidebarWidth(startWidth + (e.clientX - startX))
  }

  function onUp(): void {
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
    document.body.style.userSelect = ''
    document.body.style.cursor = ''
  }

  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
  document.body.style.userSelect = 'none'
  document.body.style.cursor = 'col-resize'
}

interface NavLink {
  key: string
  label: string
  to: string
  icon: VueComponent
}

const navItems = computed<NavLink[]>(() => [
  { key: 'home', label: 'Dashboard', to: '/', icon: Home },
  { key: 'apps', label: 'Applications', to: '/app', icon: Apps },
  { key: 'audit', label: 'Audit', to: '/audit', icon: History },
  { key: 'api-keys', label: 'API keys', to: '/api-key', icon: Key },
  ...(authStore.isAdmin
    ? [
        { key: 'users', label: 'Users', to: '/usr', icon: Users },
        { key: 'inactive', label: 'Inactive', to: '/inactive', icon: Archive },
      ]
    : []),
])

const activeNavKey = computed<string>(() => {
  const name = route.name as string | undefined
  if (name === 'app-home' || name === 'app-workspace') return 'apps'
  if (name === 'usr-list') return 'users'
  if (name === 'api-key-list') return 'api-keys'
  if (name === 'audit') return 'audit'
  if (name === 'inactive') return 'inactive'
  if (name === 'home') return 'home'
  return ''
})

const currentPageTitle = computed<string>(() => {
  const title = route.meta.title
  return typeof title === 'string' && title ? title : 'Kusec'
})

const profileName = computed(
  () => authStore.profile?.name || authStore.profile?.username || 'User',
)
const profileInitial = computed(() => profileName.value.slice(0, 1).toUpperCase())
const profileRole = computed(() => (authStore.isAdmin ? 'admin' : 'user'))

const themeIcon = computed<VueComponent>(() => {
  if (themeMode.value === 'system') return DeviceDesktop
  return isDark.value ? Moon : Sun
})

const themeTooltip = computed<string>(() => {
  if (themeMode.value === 'system') return 'Theme: System'
  return isDark.value ? 'Theme: Nordic Night (Dark)' : 'Theme: Nordic Slate (Light)'
})

const themeMenuOptions = computed<DropdownOption[]>(() => [
  {
    label: `${themeMode.value === 'system' ? '✓ ' : ''}System`,
    key: 'system',
  },
  {
    label: `${themeMode.value === 'dark' ? '✓ ' : ''}Nordic Night (Dark)`,
    key: 'dark',
  },
  {
    label: `${themeMode.value === 'light' ? '✓ ' : ''}Nordic Slate (Light)`,
    key: 'light',
  },
])

function onThemeSelect(key: string | number): void {
  appStore.setThemeMode(key as ThemeMode)
}

const userMenuOptions = computed<DropdownOption[]>(() => [
  {
    label: `${profileName.value} (${profileRole.value})`,
    key: 'identity',
    disabled: true,
  },
  { type: 'divider', key: 'd0' },
  { label: 'My profile', key: 'profile' },
  { type: 'divider', key: 'd1' },
  { label: 'Log out', key: 'logout' },
])

function onUserMenuSelect(key: string | number): void {
  if (key === 'profile') {
    void router.push({ name: 'profile' })
  } else if (key === 'logout') {
    confirmLogout()
  }
}

function confirmLogout(): void {
  const logoutDialog = dialog.warning({
    title: 'Log out',
    content: 'You will be signed out on all your devices. Continue?',
    positiveText: 'Log out',
    negativeText: 'Cancel',
    onPositiveClick: async () => {
      logoutDialog.loading = true
      await authStore.logout()
      void router.push({ name: 'login' })
    },
  })
}
</script>

<template>
  <div class="shell" :class="{ 'shell--mobile': isMobile }">
    <!-- Mobile Top Bar -->
    <header v-if="isMobile" class="m-bar">
      <div class="m-bar__left">
        <button
          type="button"
          class="rail-btn"
          aria-label="Toggle navigation"
          @click="mobileNavOpen = !mobileNavOpen"
        >
          <NIcon :component="Menu2" />
        </button>
        <RouterLink to="/" class="m-bar__brand">
          <img src="/favicon.svg" alt="" class="m-bar__logo" />
          <span class="m-bar__title">{{ currentPageTitle }}</span>
        </RouterLink>
      </div>
      <div class="m-bar__right">
        <button
          type="button"
          class="rail-btn"
          aria-label="Search (Cmd+K)"
          @click="appStore.openCommandPalette()"
        >
          <NIcon :component="Search" />
        </button>
        <NDropdown trigger="click" :options="themeMenuOptions" @select="onThemeSelect">
          <button type="button" class="rail-btn" :aria-label="themeTooltip">
            <NIcon :component="themeIcon" />
          </button>
        </NDropdown>
        <NDropdown trigger="click" :options="userMenuOptions" @select="onUserMenuSelect">
          <button type="button" class="avatar-btn" :aria-label="profileName">
            {{ profileInitial }}
          </button>
        </NDropdown>
      </div>
    </header>

    <!-- Desktop Left Icon Rail -->
    <nav v-else class="rail" aria-label="Primary navigation">
      <div class="rail__group">
        <NTooltip placement="right">
          <template #trigger>
            <RouterLink to="/" class="rail__brand" aria-label="Kusec Dashboard">
              <img src="/mark.svg" alt="Kusec" class="rail__logo" />
            </RouterLink>
          </template>
          Kusec
        </NTooltip>

        <div class="rail__sep" />

        <NTooltip v-for="item in navItems" :key="item.key" placement="right">
          <template #trigger>
            <RouterLink
              :to="item.to"
              class="rail-btn"
              :class="{ 'rail-btn--active': activeNavKey === item.key }"
              :aria-label="item.label"
            >
              <NIcon :component="item.icon" />
            </RouterLink>
          </template>
          {{ item.label }}
        </NTooltip>
      </div>

      <div class="rail__group">
        <NTooltip placement="right">
          <template #trigger>
            <button
              type="button"
              class="rail-btn"
              aria-label="Quick search (⌘K)"
              @click="appStore.openCommandPalette()"
            >
              <NIcon :component="Search" />
            </button>
          </template>
          Quick search (⌘K)
        </NTooltip>

        <div class="rail__sep" />

        <NTooltip v-if="authStore.isAdmin" placement="right">
          <template #trigger>
            <button
              type="button"
              class="rail-btn"
              aria-label="Import from cluster"
              @click="showImport = true"
            >
              <NIcon :component="CloudDownload" />
            </button>
          </template>
          Import from cluster
        </NTooltip>

        <NTooltip placement="right">
          <template #trigger>
            <button
              type="button"
              class="rail-btn"
              :class="{ 'rail-btn--spin': syncing }"
              :disabled="syncing"
              aria-label="Sync all apps to Kubernetes"
              @click="confirmSync()"
            >
              <NIcon :component="CloudUpload" />
            </button>
          </template>
          Sync all accessible apps to Kubernetes
        </NTooltip>

        <div class="rail__sep" />

        <NDropdown
          trigger="click"
          placement="right-end"
          :options="themeMenuOptions"
          @select="onThemeSelect"
        >
          <NTooltip placement="right">
            <template #trigger>
              <button type="button" class="rail-btn" :aria-label="themeTooltip">
                <NIcon :component="themeIcon" />
              </button>
            </template>
            {{ themeTooltip }}
          </NTooltip>
        </NDropdown>

        <NDropdown
          trigger="click"
          placement="right-end"
          :options="userMenuOptions"
          @select="onUserMenuSelect"
        >
          <NTooltip placement="right">
            <template #trigger>
              <button type="button" class="avatar-btn" :aria-label="profileName">
                {{ profileInitial }}
              </button>
            </template>
            {{ profileName }} ({{ profileRole }})
          </NTooltip>
        </NDropdown>
      </div>
    </nav>

    <!-- Desktop Middle Sidebar (only on Applications routes) -->
    <aside
      v-if="!isMobile && showMiddleSidebar"
      class="mid-sider"
      :style="{ width: `${sidebarWidth}px` }"
    >
      <AppNavSidebar />
      <div class="mid-sider__resizer" @mousedown="startResize" />
    </aside>

    <!-- Unified Mobile Drawer (Global Nav + Applications/Objects together) -->
    <div
      v-if="isMobile && mobileNavOpen"
      class="m-drawer-backdrop"
      @click.self="mobileNavOpen = false"
    >
      <aside class="m-drawer">
        <div class="m-drawer__head">
          <span class="m-drawer__title">Navigation</span>
          <button
            type="button"
            class="m-drawer__close"
            aria-label="Close navigation"
            @click="mobileNavOpen = false"
          >
            <NIcon :component="X" />
          </button>
        </div>

        <div class="m-drawer__nav">
          <RouterLink
            v-for="item in navItems"
            :key="item.key"
            :to="item.to"
            class="m-drawer__link"
            :class="{ 'm-drawer__link--active': activeNavKey === item.key }"
          >
            <NIcon :component="item.icon" />
            <span>{{ item.label }}</span>
          </RouterLink>
        </div>

        <div class="m-drawer__quick">
          <button
            v-if="authStore.isAdmin"
            type="button"
            class="m-drawer__action"
            @click="
              mobileNavOpen = false;
              showImport = true
            "
          >
            <NIcon :component="CloudDownload" />
            <span>Import</span>
          </button>
          <button
            type="button"
            class="m-drawer__action"
            :disabled="syncing"
            @click="
              mobileNavOpen = false;
              confirmSync()
            "
          >
            <NIcon :component="CloudUpload" />
            <span>Sync all</span>
          </button>
        </div>

        <div class="m-drawer__apps">
          <AppNavSidebar />
        </div>
      </aside>
    </div>

    <!-- Main Workspace / Page Content -->
    <main class="shell__main" :class="{ 'shell__main--flush': showMiddleSidebar }">
      <RouterView v-slot="{ Component, route: current }">
        <Transition name="page" mode="out-in">
          <div :key="current.path" class="shell__view">
            <component :is="Component" />
          </div>
        </Transition>
      </RouterView>
    </main>

    <CommandPaletteModal
      v-model:show="commandPaletteOpen"
      @import="showImport = true"
      @sync-all="confirmSync()"
      @sync-app="(payload) => confirmSync(payload)"
    />
    <KubeImportModal v-model:show="showImport" @imported="onImported" />
    <KubeSyncReportModal v-model:show="reportVisible" :report="report" />
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--k-bg);
  color: var(--k-text);
}

.shell--mobile {
  flex-direction: column;
}

/* Desktop Left Icon Rail */
.rail {
  width: 54px;
  flex-shrink: 0;
  background: var(--k-rail);
  border-right: 1px solid var(--k-rail-border);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  z-index: 10;
}

.rail__group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.rail__brand {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 8px;
}

.rail__logo {
  width: 26px;
  height: 26px;
  display: block;
}

.rail__sep {
  width: 24px;
  height: 1px;
  background: var(--k-rail-border);
  margin: 4px 0;
}

.rail-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--k-rail-text);
  font-size: 18px;
  cursor: pointer;
  text-decoration: none;
  transition:
    background 120ms ease,
    color 120ms ease;
}

.rail-btn:hover {
  background: var(--k-rail-hover);
  color: #ffffff;
}

.rail-btn--active {
  background: var(--k-rail-active-bg);
  color: var(--k-rail-active-fg);
}

.rail-btn--active:hover {
  background: var(--k-rail-active-bg);
  color: var(--k-rail-active-fg);
}

.rail-btn--spin {
  opacity: 0.6;
}

.avatar-btn {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  border: none;
  background: var(--k-brand);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 2px;
}

.avatar-btn:hover {
  filter: brightness(1.08);
}

/* Middle Sidebar */
.mid-sider {
  position: relative;
  flex-shrink: 0;
  height: 100%;
  background: var(--k-sidebar);
  border-right: 1px solid var(--k-border);
  overflow: hidden;
}

.mid-sider__resizer {
  position: absolute;
  top: 0;
  right: 0;
  width: 5px;
  height: 100%;
  cursor: col-resize;
  z-index: 2;
}

.mid-sider__resizer:hover,
.mid-sider__resizer:active {
  background: v-bind('`${themeVars.primaryColor}55`');
}

/* Main Content */
.shell__main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 24px;
}

.shell__main--flush {
  padding: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.shell__view {
  min-height: 0;
}

.shell__main--flush > .shell__view {
  flex: 1;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

/* Mobile Header */
.m-bar {
  height: 52px;
  flex-shrink: 0;
  padding: 0 10px;
  background: var(--k-rail);
  border-bottom: 1px solid var(--k-rail-border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.m-bar__left,
.m-bar__right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.m-bar__brand {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #ffffff;
  text-decoration: none;
  min-width: 0;
}

.m-bar__logo {
  width: 22px;
  height: 22px;
  flex-shrink: 0;
}

.m-bar__title {
  font-size: 14px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Mobile Drawer */
.m-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
}

.m-drawer {
  width: min(300px, 86vw);
  height: 100%;
  background: var(--k-sidebar);
  border-right: 1px solid var(--k-border);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.m-drawer__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--k-border);
}

.m-drawer__title {
  font-size: 13px;
  font-weight: 600;
}

.m-drawer__close {
  border: none;
  background: transparent;
  color: var(--k-text-2);
  cursor: pointer;
  padding: 4px;
  display: inline-flex;
  font-size: 18px;
}

.m-drawer__nav {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 8px;
  border-bottom: 1px solid var(--k-border);
}

.m-drawer__link {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 9px;
  border-radius: 7px;
  text-decoration: none;
  color: var(--k-text-2);
  font-size: 12.5px;
  font-weight: 500;
}

.m-drawer__link--active {
  background: var(--k-sidebar-active);
  color: var(--k-brand-bright);
  font-weight: 600;
}

.m-drawer__quick {
  display: flex;
  gap: 6px;
  padding: 8px;
  border-bottom: 1px solid var(--k-border);
}

.m-drawer__action {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid var(--k-border);
  background: var(--k-surface);
  color: var(--k-text);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.m-drawer__apps {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

@media (max-width: 768px) {
  .shell__main {
    padding: 14px 12px;
  }

  .shell__main--flush {
    padding: 0;
  }
}
</style>
