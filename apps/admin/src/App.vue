<script setup lang="ts">
import { computed, onMounted, onUnmounted, watchEffect } from 'vue'
import { useRouter } from 'vue-router'
import { darkTheme } from 'naive-ui'
import type { GlobalTheme, GlobalThemeOverrides } from 'naive-ui'
import { storeToRefs } from 'pinia'

import {
  NConfigProvider,
  NDialogProvider,
  NLoadingBarProvider,
  NMessageProvider,
  NNotificationProvider,
  NGlobalStyle,
} from 'naive-ui'

import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { nordicDarkOverrides, nordicLightOverrides } from '@/theme/nordic'

const appStore = useAppStore()
const { isDark } = storeToRefs(appStore)

const theme = computed<GlobalTheme | null>(() => (isDark.value ? darkTheme : null))
const themeOverrides = computed<GlobalThemeOverrides>(() =>
  isDark.value ? nordicDarkOverrides : nordicLightOverrides,
)

// Keep the root CSS token attribute in sync with the active Nordic theme.
watchEffect(() => {
  document.documentElement.dataset.kusecTheme = isDark.value ? 'dark' : 'light'
})

const router = useRouter()
const authStore = useAuthStore()

// Dispatched by the API layer when a request fails auth and silent
// renewal is impossible — drop the session and return to login.
function onAuthRequired(): void {
  authStore.dropSession()
  void router.push({ name: 'login' })
}

// Global ⌘K / Ctrl+K shortcut for the Command Palette (authenticated routes only).
function onGlobalKeydown(event: KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    if (!authStore.isAuthenticated) return
    event.preventDefault()
    if (appStore.commandPaletteOpen) appStore.closeCommandPalette()
    else appStore.openCommandPalette()
  }
}

onMounted(() => {
  window.addEventListener('auth:required', onAuthRequired)
  window.addEventListener('keydown', onGlobalKeydown)
})

onUnmounted(() => {
  window.removeEventListener('auth:required', onAuthRequired)
  window.removeEventListener('keydown', onGlobalKeydown)
})
</script>

<template>
  <NConfigProvider :theme="theme" :theme-overrides="themeOverrides">
    <NLoadingBarProvider>
      <NMessageProvider>
        <NNotificationProvider>
          <NDialogProvider>
            <NGlobalStyle />
            <RouterView v-slot="{ Component }">
              <Transition name="root-fade" mode="out-in">
                <component :is="Component" />
              </Transition>
            </RouterView>
          </NDialogProvider>
        </NNotificationProvider>
      </NMessageProvider>
    </NLoadingBarProvider>
  </NConfigProvider>
</template>
