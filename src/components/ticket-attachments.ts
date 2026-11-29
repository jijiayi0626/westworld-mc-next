export interface TicketAttachment {
  key: string;
  url: string;
  name: string;
  size: number;
  type: string;
}

export function fmtSize(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function isImageAttachment(a: TicketAttachment): boolean {
  return a.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(a.key);
}
