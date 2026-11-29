<script setup lang="ts">
import { useSiteContent } from "@/stores/site";

const NAV_LINKS = [
  { href: "/", label: "首页" },
  { href: "/features", label: "玩法" },
  { href: "/specs", label: "配置" },
  { href: "/gallery", label: "画廊" },
  { href: "/rules", label: "规则" },
  { href: "/community", label: "社区" },
];

const MORE_LINKS = [
  { href: "/faq", label: "常见问题" },
  { href: "/help", label: "新手指引" },
  { href: "/about", label: "关于我们" },
  { href: "/team", label: "管理团队" },
  { href: "/contact", label: "联系我们" },
];

const content = useSiteContent();
</script>

<template>
  <footer class="m3-footer">
    <div class="m3-footer-inner">
      <div class="m3-footer-brand">
        <span class="m3-logo" aria-hidden="true">W</span>
        <div>
          <strong>{{ content.site.name }}</strong>
          <p>{{ content.site.footer_description || content.site.description }}</p>
        </div>
      </div>
      <div class="m3-footer-cols">
        <div>
          <h4>探索</h4>
          <RouterLink v-for="l in NAV_LINKS" :key="l.href" :to="l.href">{{ l.label }}</RouterLink>
        </div>
        <div>
          <h4>支持</h4>
          <RouterLink v-for="l in MORE_LINKS" :key="l.href" :to="l.href">{{ l.label }}</RouterLink>
        </div>
        <div>
          <h4>加入</h4>
          <p class="m3-footer-ip">{{ content.site.server_ip }}</p>
          <a href="https://jq.qq.com/?_wv=1027&k=838177210" target="_blank" rel="noreferrer noopener">
            QQ 群 838177210
          </a>
        </div>
      </div>
    </div>
    <div class="m3-footer-bottom">
      <span>{{ content.site.footer_copyright }}</span>
      <span>Powered by Westworld</span>
    </div>
  </footer>
</template>
