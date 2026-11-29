/** D1 datetime('now') 为 UTC 字符串，转本地可读时间 */
export function fmtTime(v: string | null | undefined): string {
  if (!v) return "-";
  const t = new Date(v.includes("T") ? v : `${v.replace(" ", "T")}Z`);
  if (Number.isNaN(t.getTime())) return v;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())} ${pad(t.getHours())}:${pad(t.getMinutes())}`;
}

type BadgeColor = "green" | "red" | "yellow" | "blue" | "gray";

export function statusBadge(status: string): { color: BadgeColor; label: string } {
  const map: Record<string, { color: BadgeColor; label: string }> = {
    active: { color: "green", label: "正常" },
    banned: { color: "red", label: "已封禁" },
    pending: { color: "yellow", label: "待处理" },
    approved: { color: "green", label: "已通过" },
    rejected: { color: "red", label: "已拒绝" },
    open: { color: "blue", label: "待回复" },
    closed: { color: "gray", label: "已关闭" },
    published: { color: "green", label: "已发布" },
    draft: { color: "gray", label: "草稿" },
    archived: { color: "gray", label: "已归档" },
    paid: { color: "green", label: "已支付" },
    completed: { color: "blue", label: "已完成" },
    cancelled: { color: "gray", label: "已取消" },
    refunded: { color: "yellow", label: "已退款" },
    online: { color: "green", label: "在线" },
    offline: { color: "red", label: "离线" },
    new: { color: "yellow", label: "新留言" },
    replied: { color: "green", label: "已回复" },
    low: { color: "gray", label: "低" },
    normal: { color: "yellow", label: "中" },
    high: { color: "red", label: "高" },
    general: { color: "gray", label: "综合" },
    apply: { color: "blue", label: "入服" },
    bug: { color: "red", label: "Bug" },
    payment: { color: "green", label: "支付" },
    java: { color: "gray", label: "Java" },
    bedrock: { color: "blue", label: "基岩" },
  };
  return map[status] || { color: "gray", label: status };
}
