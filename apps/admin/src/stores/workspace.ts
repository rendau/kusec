import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

import { getAppDrift, getAppKeys } from '@/api/app'
import { listConfigItems } from '@/api/configitem'
import { listConfigMaps } from '@/api/configmap'
import { listItems } from '@/api/item'
import { listSecrets } from '@/api/secret'
import type {
  AppDriftObjectSt,
  AppDriftRep,
  AppKeySt,
  ConfigItemMain,
  ConfigMapMain,
  ItemMain,
  SecretMain,
} from '@/api/types'

export type KeyDriftStatus = 'synced' | 'modified' | 'missing' | 'unknown'

/**
 * Shared state for the currently opened application workspace.
 * Keeps the middle sidebar (`AppNavSidebar`), the main workspace view
 * (`AppWorkspaceView`) and the Command Palette (`⌘K`) in sync without
 * duplicate network requests.
 */
export const useWorkspaceStore = defineStore('workspace', () => {
  const appId = ref<string | null>(null)

  const secrets = ref<SecretMain[]>([])
  const configMaps = ref<ConfigMapMain[]>([])
  const itemsBySecret = ref<Record<string, ItemMain[]>>({})
  const itemsByConfigMap = ref<Record<string, ConfigItemMain[]>>({})

  const loadingObjects = ref(false)
  const loadingItems = ref(false)

  const drift = ref<AppDriftRep | null>(null)
  const driftLoading = ref(false)
  const driftError = ref<string | null>(null)

  /** Metadata keyed by `item_id` (updated_by, synced) from `GET /app/{id}/keys`. */
  const keyMetaById = ref<Record<string, AppKeySt>>({})

  /** Modal triggers exposed so the middle sidebar can open creation modals directly. */
  const createSecretSignal = ref(0)
  const createConfigMapSignal = ref(0)

  let loadSeq = 0

  /** Map `object_id` → drift entry for O(1) lookup on cards and sidebar items. */
  const driftByObjectId = computed<Record<string, AppDriftObjectSt>>(() => {
    const map: Record<string, AppDriftObjectSt> = {}
    for (const obj of drift.value?.objects ?? []) {
      if (obj.object_id) map[obj.object_id] = obj
    }
    return map
  })

  function objectHasDrift(objectId: string): boolean {
    const d = driftByObjectId.value[objectId]
    if (!d) return false
    return (
      !d.exists_in_cluster ||
      d.foreign ||
      (d.missing_in_cluster?.length ?? 0) > 0 ||
      (d.extra_in_cluster?.length ?? 0) > 0 ||
      (d.value_differs?.length ?? 0) > 0 ||
      Boolean(d.not_synced_since)
    )
  }

  function objectDriftCount(objectId: string): number {
    const d = driftByObjectId.value[objectId]
    if (!d) return 0
    const keyChanges =
      (d.missing_in_cluster?.length ?? 0) +
      (d.extra_in_cluster?.length ?? 0) +
      (d.value_differs?.length ?? 0)
    if (keyChanges > 0) return keyChanges
    if (!d.exists_in_cluster || d.foreign || d.not_synced_since) return 1
    return 0
  }

  /** Total number of drifted objects in the current app (when running in-cluster). */
  const driftedObjectCount = computed<number>(() => {
    if (!drift.value?.in_cluster) return 0
    return (drift.value.objects ?? []).filter((o) => objectHasDrift(o.object_id)).length
  })

  /** Total count of key-level drift diffs across all objects of the current app. */
  const totalDriftChanges = computed<number>(() => {
    if (!drift.value?.in_cluster) return 0
    return (drift.value.objects ?? []).reduce(
      (sum, o) => sum + objectDriftCount(o.object_id),
      0,
    )
  })

  function keyDriftStatus(objectId: string, key: string, active: boolean): KeyDriftStatus {
    if (!active || !drift.value?.in_cluster) return 'unknown'
    const d = driftByObjectId.value[objectId]
    if (!d) return 'unknown'
    if (d.foreign) return 'unknown'
    if (!d.exists_in_cluster || (d.missing_in_cluster ?? []).includes(key)) {
      return 'missing'
    }
    if ((d.value_differs ?? []).includes(key)) return 'modified'
    return 'synced'
  }

  async function loadApp(id: string | null): Promise<void> {
    if (!id) {
      reset()
      return
    }
    if (appId.value !== id) {
      reset()
      appId.value = id
    }
    const seq = ++loadSeq
    loadingObjects.value = true
    loadingItems.value = true

    try {
      const [secRep, cmRep, itemsRep, cfgItemsRep] = await Promise.all([
        listSecrets({ app_id: id }),
        listConfigMaps({ app_id: id }),
        listItems({ app_id: id }),
        listConfigItems({ app_id: id }),
      ])
      if (seq !== loadSeq) return

      const nextSecrets = secRep.results ?? []
      const nextCMs = cmRep.results ?? []
      secrets.value = nextSecrets
      configMaps.value = nextCMs

      const secMap: Record<string, ItemMain[]> = {}
      for (const s of nextSecrets) secMap[s.id] = []
      for (const item of itemsRep.results ?? []) {
        ;(secMap[item.secret_id] ??= []).push(item)
      }
      itemsBySecret.value = secMap

      const cmMap: Record<string, ConfigItemMain[]> = {}
      for (const cm of nextCMs) cmMap[cm.id] = []
      for (const item of cfgItemsRep.results ?? []) {
        ;(cmMap[item.configmap_id] ??= []).push(item)
      }
      itemsByConfigMap.value = cmMap
    } finally {
      if (seq === loadSeq) {
        loadingObjects.value = false
        loadingItems.value = false
      }
    }

    // Load drift and key metadata in the background — never blocks primary view.
    void refreshMonitoring(id, seq)
  }

  async function refreshMonitoring(targetAppId?: string, seq?: number): Promise<void> {
    const id = targetAppId ?? appId.value
    if (!id) return
    const checkSeq = seq ?? loadSeq

    driftLoading.value = true
    driftError.value = null
    try {
      const [driftRep, keysRep] = await Promise.all([
        getAppDrift(id).catch((err) => {
          driftError.value = err instanceof Error ? err.message : 'drift_failed'
          return null
        }),
        getAppKeys(id).catch(() => null),
      ])
      if (checkSeq !== loadSeq || appId.value !== id) return
      if (driftRep) drift.value = driftRep
      if (keysRep) {
        const meta: Record<string, AppKeySt> = {}
        for (const k of keysRep.keys ?? []) {
          if (k.item_id) meta[k.item_id] = k
        }
        keyMetaById.value = meta
      }
    } finally {
      if (checkSeq === loadSeq) driftLoading.value = false
    }
  }

  async function reloadSecrets(): Promise<void> {
    const id = appId.value
    if (!id) return
    const [secRep, itemsRep] = await Promise.all([
      listSecrets({ app_id: id }),
      listItems({ app_id: id }),
    ])
    if (appId.value !== id) return
    secrets.value = secRep.results ?? []
    const secMap: Record<string, ItemMain[]> = {}
    for (const s of secrets.value) secMap[s.id] = []
    for (const item of itemsRep.results ?? []) {
      ;(secMap[item.secret_id] ??= []).push(item)
    }
    itemsBySecret.value = secMap
    void refreshMonitoring(id)
  }

  async function reloadConfigMaps(): Promise<void> {
    const id = appId.value
    if (!id) return
    const [cmRep, cfgItemsRep] = await Promise.all([
      listConfigMaps({ app_id: id }),
      listConfigItems({ app_id: id }),
    ])
    if (appId.value !== id) return
    configMaps.value = cmRep.results ?? []
    const cmMap: Record<string, ConfigItemMain[]> = {}
    for (const cm of configMaps.value) cmMap[cm.id] = []
    for (const item of cfgItemsRep.results ?? []) {
      ;(cmMap[item.configmap_id] ??= []).push(item)
    }
    itemsByConfigMap.value = cmMap
    void refreshMonitoring(id)
  }

  async function reloadSecretItems(secretId: string): Promise<void> {
    const id = appId.value
    const rep = await listItems({ secret_id: secretId })
    if (appId.value !== id) return
    itemsBySecret.value = { ...itemsBySecret.value, [secretId]: rep.results ?? [] }
    void refreshMonitoring()
  }

  async function reloadConfigMapItems(configmapId: string): Promise<void> {
    const id = appId.value
    const rep = await listConfigItems({ configmap_id: configmapId })
    if (appId.value !== id) return
    itemsByConfigMap.value = {
      ...itemsByConfigMap.value,
      [configmapId]: rep.results ?? [],
    }
    void refreshMonitoring()
  }

  function triggerCreateSecret(): void {
    createSecretSignal.value += 1
  }

  function triggerCreateConfigMap(): void {
    createConfigMapSignal.value += 1
  }

  function reset(): void {
    loadSeq += 1
    appId.value = null
    secrets.value = []
    configMaps.value = []
    itemsBySecret.value = {}
    itemsByConfigMap.value = {}
    loadingObjects.value = false
    loadingItems.value = false
    drift.value = null
    driftLoading.value = false
    driftError.value = null
    keyMetaById.value = {}
  }

  return {
    appId,
    secrets,
    configMaps,
    itemsBySecret,
    itemsByConfigMap,
    loadingObjects,
    loadingItems,
    drift,
    driftLoading,
    driftError,
    keyMetaById,
    driftByObjectId,
    driftedObjectCount,
    totalDriftChanges,
    createSecretSignal,
    createConfigMapSignal,
    objectHasDrift,
    objectDriftCount,
    keyDriftStatus,
    loadApp,
    refreshMonitoring,
    reloadSecrets,
    reloadConfigMaps,
    reloadSecretItems,
    reloadConfigMapItems,
    triggerCreateSecret,
    triggerCreateConfigMap,
    reset,
  }
})
