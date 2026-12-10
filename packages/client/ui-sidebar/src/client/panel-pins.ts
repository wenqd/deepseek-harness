/** In-memory pin choices for the global panel launchers. */
import { createSnapshotStore, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'

/** Panel whose launcher always shows and never enters the customization list. */
export const FIXED_PANEL_ID = 'plugins'

const NO_PANELS: readonly string[] = []

//AI-GENERATED-BEGIN
/**
 * 溯源: app/patches/dsh-client-ui-sidebar@0.2.3-alpha.2.patch ——
 * 侧栏 pin 选择持久化到 localStorage（含坏数据容错：不可解析/形状不符即清除；
 * 连清除都拒绝的存储退回纯内存）。
 * @returns 持久化配置；存储不可用时 undefined。
 */
function desktopPanelPinsPersistence(): { persist: { name: string } } | undefined {
  if (typeof localStorage === 'undefined') return undefined
  const name = 'dsh-desktop.sidebar.panel-pins'
  try {
    const raw = localStorage.getItem(name)
    const value = raw === null ? null : JSON.parse(raw)
    if (raw !== null && !(Array.isArray(value?.unpinned) && value.unpinned.every((id: unknown) => typeof id === 'string'))) localStorage.removeItem(name)
  } catch {
    // An unparsable value is dropped as well; storage that refuses even that keeps the choices in memory.
    try { localStorage.removeItem(name) } catch { return undefined }
  }
  return { persist: { name } }
}
//AI-GENERATED-END

/** Unpinned panel ids and their only mutation. */
export interface PanelPins {
  /** Unpinned panel ids; ids of panels that are not registered stay listed. */
  readonly unpinned: ObservableSnapshot<readonly string[]>
  /**
   * Pin or unpin one panel launcher; the fixed panel is ignored.
   * @param id - Panel id.
   * @param pinned - Whether the launcher is manually pinned.
   */
  readonly setPinned: (id: string, pinned: boolean) => void
}

/**
 * Create the in-memory panel pin list; the snapshot keeps its reference until the list changes.
 * @returns Unpinned panel ids and the pin mutation.
 */
export function createPanelPins(): PanelPins {
  //AI-GENERATED-BEGIN
  // 溯源: dsh-client-ui-sidebar@0.2.3-alpha.2.patch —— pin 选择跨重启持久化
  const store = createSnapshotStore<{ readonly unpinned: readonly string[] }>({ unpinned: NO_PANELS }, desktopPanelPinsPersistence())
  //AI-GENERATED-END
  return {
    unpinned: { getSnapshot: () => store.getSnapshot().unpinned, subscribe: listener => store.subscribe(listener) },
    setPinned: (id, pinned) => {
      const current = store.getSnapshot().unpinned
      if (id === FIXED_PANEL_ID || pinned !== current.includes(id)) return
      store.set({ unpinned: pinned ? current.filter(entry => entry !== id) : [...current, id] })
    },
  }
}
