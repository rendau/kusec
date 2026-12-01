<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NCard, NTabPane, NTabs } from 'naive-ui'

import AuditSection from '@/components/audit/AuditSection.vue'
import SyncRunSection from '@/components/syncrun/SyncRunSection.vue'

const route = useRoute()
const router = useRouter()

// Global feed: the audit trail across all accessible apps plus the sync
// journal. Syncs `?tab=sync` so links from Dashboard open directly on Sync runs.
const activeTab = ref<'audit' | 'sync'>(route.query.tab === 'sync' ? 'sync' : 'audit')

watch(
  () => route.query.tab,
  (tab) => {
    activeTab.value = tab === 'sync' ? 'sync' : 'audit'
  },
)

function onTabChange(tab: 'audit' | 'sync'): void {
  activeTab.value = tab
  void router.replace({ name: 'audit', query: tab === 'sync' ? { tab: 'sync' } : {} })
}
</script>

<template>
  <NCard title="Audit">
    <NTabs
      :value="activeTab"
      type="line"
      animated
      display-directive="show:lazy"
      @update:value="(v) => onTabChange(v as 'audit' | 'sync')"
    >
      <NTabPane name="audit" tab="Changes">
        <AuditSection />
      </NTabPane>
      <NTabPane name="sync" tab="Sync runs">
        <SyncRunSection />
      </NTabPane>
    </NTabs>
  </NCard>
</template>
