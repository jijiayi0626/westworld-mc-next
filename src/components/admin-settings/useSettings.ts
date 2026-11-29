import { ref } from "vue";
import { api } from "@/lib/api";
import type { Setting } from "./shared";

/**
 * 站点设置（site_settings 键值表）的读取与保存。
 * 各设置子页共用，避免每页重复实现加载、错误提示与保存后的刷新逻辑。
 *
 * 用法：
 *   const { list, error, success, busy, load, valueOf, saveSetting } = useSettings();
 *   onMounted(load);
 *   await saveSetting("frontend_theme", "v3", "已切换模板");
 */
export function useSettings() {
  const list = ref<Setting[] | null>(null);
  const error = ref("");
  const success = ref("");
  const busy = ref(false);

  async function load(): Promise<Setting[]> {
    try {
      list.value = await api<Setting[]>("/admin/settings");
    } catch (e) {
      error.value = e instanceof Error ? e.message : "加载失败";
    }
    return list.value ?? [];
  }

  function valueOf(key: string): string {
    return list.value?.find((s) => s.key === key)?.value ?? "";
  }

  /** 依次保存多条设置，成功后自动重新拉取列表 */
  async function saveAll(entries: Setting[], okText?: string): Promise<boolean> {
    error.value = "";
    success.value = "";
    busy.value = true;
    try {
      for (const { key, value } of entries) {
        await api("/admin/settings", { method: "POST", body: JSON.stringify({ key, value }) });
      }
      success.value = okText ?? (entries.length === 1 ? `已保存 ${entries[0].key}` : "已保存");
      await load();
      return true;
    } catch (e) {
      error.value = e instanceof Error ? e.message : "保存失败";
      return false;
    } finally {
      busy.value = false;
    }
  }

  function saveSetting(key: string, value: string, okText?: string): Promise<boolean> {
    return saveAll([{ key, value }], okText);
  }

  function resetNotes(): void {
    error.value = "";
    success.value = "";
  }

  return { list, error, success, busy, load, valueOf, saveAll, saveSetting, resetNotes };
}
