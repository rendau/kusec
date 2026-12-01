<script setup lang="ts">
import { computed } from 'vue'
import { NAlert, NButton, NEmpty, NIcon, NSpin, NTag, NText } from 'naive-ui'
import {
  AlertTriangle,
  Check,
  CloudUpload,
  FileText,
  Lock,
  Refresh,
} from '@vicons/tabler'
import { storeToRefs } from 'pinia'

import type { AppDriftObjectSt } from '@/api/types'
import { useKubeSync } from '@/composables/useKubeSync'
import { useWorkspaceStore } from '@/stores/workspace'
import { formatDate } from '@/utils/format'

const props = defineProps<{
  appId: string
  appName: string
}>()

const emit = defineEmits<{
  openObject: [view: string]
}>()

const workspaceStore = useWorkspaceStore()
const { drift, driftLoading, driftError, totalDriftChanges } = storeToRefs(workspaceStore)
const { syncing, confirmSync } = useKubeSync()

const objects = computed<AppDriftObjectSt[]>(() => drift.value?.objects ?? [])

function openObj(obj: AppDriftObjectSt): void {
  if (!obj.object_id) return
  const prefix = obj.kube_kind === 'ConfigMap' ? 'configmap' : 'secret'
  emit('openObject', `${prefix}:${obj.object_id}`)
}

function isObjectClean(obj: AppDriftObjectSt): boolean {
  return !workspaceStore.objectHasDrift(obj.object_id)
}
</script>

<template>
  <div class="drift">
    <NSpin :show="driftLoading">
      <div class="drift__body">
        <NAlert v-if="driftError" type="error" title="Could not check cluster drift">
          {{ driftError }}
        </NAlert>

        <NAlert
          v-else-if="drift && !drift.in_cluster"
          type="info"
          title="Backend is running outside a Kubernetes cluster"
        >
          Live drift comparison is only available when kusec runs inside Kubernetes.
        </NAlert>

        <template v-else-if="drift">
          <!-- Summary Banner -->
          <div class="drift__banner">
            <div class="drift__banner-left">
              <div
                class="drift__badge-icon"
                :class="totalDriftChanges > 0 ? 'drift__badge-icon--warn' : 'drift__badge-icon--ok'"
              >
                <NIcon :component="totalDriftChanges > 0 ? AlertTriangle : Check" />
              </div>
              <div>
                <div class="drift__banner-title">
                  {{
                    totalDriftChanges > 0
                      ? `${totalDriftChanges} change${totalDriftChanges === 1 ? '' : 's'} not yet in cluster`
                      : 'Cluster is in sync with kusec'
                  }}
                </div>
                <div class="drift__banner-sub">
                  Byte-level comparison of active keys without exposing foreign cluster values.
                </div>
              </div>
            </div>

            <div class="drift__banner-actions">
              <NButton
                size="small"
                :loading="driftLoading"
                @click="workspaceStore.refreshMonitoring()"
              >
                <template #icon>
                  <NIcon :component="Refresh" />
                </template>
                Refresh
              </NButton>
              <NButton
                size="small"
                type="primary"
                :loading="syncing"
                @click="confirmSync({ appId: props.appId, appName: props.appName })"
              >
                <template #icon>
                  <NIcon :component="CloudUpload" />
                </template>
                Sync to Kubernetes
              </NButton>
            </div>
          </div>

          <NEmpty
            v-if="!objects.length"
            description="No active secrets or config maps to compare"
            style="padding: 32px 0"
          />

          <div v-else class="drift__list">
            <div
              v-for="obj in objects"
              :key="`${obj.kube_kind}:${obj.namespace}:${obj.kube_name}`"
              class="drift__card"
              :class="{
                'drift__card--clean': isObjectClean(obj),
                'drift__card--warn': !isObjectClean(obj),
              }"
            >
              <div class="drift__card-head">
                <div class="drift__card-title">
                  <NTag
                    size="small"
                    :bordered="false"
                    :type="obj.kube_kind === 'Secret' ? 'success' : 'info'"
                  >
                    <template #icon>
                      <NIcon :component="obj.kube_kind === 'Secret' ? Lock : FileText" />
                    </template>
                    {{ obj.kube_kind }}
                  </NTag>
                  <button
                    type="button"
                    class="drift__obj-link k-mono"
                    @click="openObj(obj)"
                  >
                    {{ obj.namespace }}/{{ obj.kube_name }}
                  </button>
                  <NTag v-if="obj.foreign" size="small" type="error" :bordered="false">
                    foreign object
                  </NTag>
                  <NTag
                    v-else-if="!obj.exists_in_cluster"
                    size="small"
                    type="warning"
                    :bordered="false"
                  >
                    not in cluster yet
                  </NTag>
                  <NTag
                    v-else-if="obj.managed"
                    size="small"
                    :bordered="false"
                    type="success"
                  >
                    managed
                  </NTag>
                </div>

                <div class="drift__card-status">
                  <NText v-if="obj.not_synced_since" depth="3" style="font-size: 12px">
                    changed {{ formatDate(obj.not_synced_since) }}
                  </NText>
                  <NTag
                    size="small"
                    :bordered="false"
                    :type="isObjectClean(obj) ? 'success' : 'warning'"
                  >
                    {{ isObjectClean(obj) ? 'In sync' : 'Drift' }}
                  </NTag>
                </div>
              </div>

              <div v-if="!isObjectClean(obj)" class="drift__diffs">
                <div v-if="obj.foreign" class="drift__diff-row drift__diff-row--err">
                  <span class="drift__sym">!</span>
                  <span>
                    An object with this name exists in the cluster, but belongs to another
                    record or was created outside kusec.
                  </span>
                </div>

                <div
                  v-for="k in obj.value_differs"
                  :key="`mod:${k}`"
                  class="drift__diff-row drift__diff-row--mod"
                >
                  <span class="drift__sym">~</span>
                  <code class="k-mono drift__key">{{ k }}</code>
                  <span class="drift__note">Value differs from cluster</span>
                </div>

                <div
                  v-for="k in obj.missing_in_cluster"
                  :key="`add:${k}`"
                  class="drift__diff-row drift__diff-row--add"
                >
                  <span class="drift__sym">+</span>
                  <code class="k-mono drift__key">{{ k }}</code>
                  <span class="drift__note">Missing in cluster (will be added on Sync)</span>
                </div>

                <div
                  v-for="k in obj.extra_in_cluster"
                  :key="`del:${k}`"
                  class="drift__diff-row drift__diff-row--del"
                >
                  <span class="drift__sym">−</span>
                  <code class="k-mono drift__key">{{ k }}</code>
                  <span class="drift__note">Extra key in cluster (will be removed on Sync)</span>
                </div>

                <div
                  v-if="
                    !obj.foreign &&
                    !obj.exists_in_cluster &&
                    !obj.missing_in_cluster?.length
                  "
                  class="drift__diff-row drift__diff-row--add"
                >
                  <span class="drift__sym">+</span>
                  <span class="drift__note">Object will be created in cluster on next Sync</span>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>
    </NSpin>
  </div>
</template>

<style scoped>
.drift__body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.drift__banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 16px;
  background: var(--k-surface);
  border: 1px solid var(--k-border);
  border-radius: 10px;
  box-shadow: var(--k-shadow);
}

.drift__banner-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.drift__badge-icon {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  flex-shrink: 0;
}

.drift__badge-icon--ok {
  background: var(--k-brand-soft);
  color: var(--k-brand-bright);
}

.drift__badge-icon--warn {
  background: var(--k-amber-soft);
  color: var(--k-amber);
}

.drift__banner-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--k-text);
}

.drift__banner-sub {
  font-size: 12px;
  color: var(--k-text-3);
  margin-top: 2px;
}

.drift__banner-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.drift__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.drift__card {
  background: var(--k-surface);
  border: 1px solid var(--k-border);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: var(--k-shadow);
}

.drift__card--clean {
  border-left: 3px solid var(--k-brand);
}

.drift__card--warn {
  border-left: 3px solid var(--k-amber);
}

.drift__card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 14px;
  background: var(--k-surface-2);
}

.drift__card-title,
.drift__card-status {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.drift__obj-link {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--k-text);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.drift__obj-link:hover {
  text-decoration: underline;
  color: var(--k-brand-bright);
}

.drift__diffs {
  padding: 10px 14px;
  border-top: 1px solid var(--k-border);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.drift__diff-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 7px;
  font-size: 12.5px;
}

.drift__diff-row--mod {
  background: var(--k-amber-soft);
  border: 1px solid var(--k-amber-border);
}

.drift__diff-row--add {
  background: var(--k-blue-soft);
  border: 1px solid var(--k-blue-border);
}

.drift__diff-row--del,
.drift__diff-row--err {
  background: var(--k-red-soft);
  border: 1px solid var(--k-red-border);
}

.drift__sym {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  background: var(--k-surface);
  color: var(--k-text);
}

.drift__key {
  font-weight: 600;
  color: var(--k-text);
}

.drift__note {
  color: var(--k-text-2);
  font-size: 12px;
}
</style>
