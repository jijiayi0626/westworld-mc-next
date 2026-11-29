import type { SiteContent } from "@/lib/content";

export type Setter = <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void;

export { default as Row } from "./Row.vue";
export { default as Txt } from "./Txt.vue";
export { default as LongTxt } from "./LongTxt.vue";
export { default as ImgTxt } from "./ImgTxt.vue";
export { default as Section } from "./Section.vue";
export { default as ListEditor } from "./ListEditor.vue";
export { default as ObjectsEditor } from "./ObjectsEditor.vue";
