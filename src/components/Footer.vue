<script setup lang="ts">
import { useSiteContent } from "@/stores/site";

const content = useSiteContent();
</script>

<template>
  <footer class="footer bg-bg-dark text-slate-400 pt-14 border-t border-white/10">
    <div class="container-mc flex flex-wrap justify-between gap-10">
      <div class="footer-brand flex-1 min-w-[300px]">
        <RouterLink to="/" class="footer-logo flex items-center gap-2.5 text-2xl font-bold text-white mb-5">
          <svg
            class="footer-logo-svg text-accent-emerald flex-shrink-0"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M4 4H20V20H4V4Z" />
            <path d="M4 12H20" />
            <path d="M12 4V20" />
          </svg>
          <span class="footer-logo-text">{{ content.site.name }}</span>
        </RouterLink>
        <p class="footer-desc leading-[1.8] max-w-[400px]">
          {{ content.site.footer_description }}
        </p>
      </div>

      <div class="footer-links flex flex-wrap gap-12">
        <div class="footer-column">
          <h4 class="text-white text-[1.1rem] mb-5 relative pb-2.5 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-7 after:h-0.5 after:bg-emerald-500">
            快速导航
          </h4>
          <ul>
            <li class="mb-3">
              <RouterLink
                to="/"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                首页
              </RouterLink>
            </li>
            <li class="mb-3">
              <RouterLink
                to="/status"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                服务器状态
              </RouterLink>
            </li>
            <li class="mb-3">
              <RouterLink
                to="/specs"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                服务器配置
              </RouterLink>
            </li>
            <li class="mb-3">
              <RouterLink
                to="/help"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                如何加入
              </RouterLink>
            </li>
            <li class="mb-3">
              <RouterLink
                to="/features"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                游戏特色
              </RouterLink>
            </li>
            <li class="mb-3">
              <RouterLink
                to="/rules"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                服务器规则
              </RouterLink>
            </li>
            <li class="mb-3">
              <RouterLink
                to="/faq"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                常见问题
              </RouterLink>
            </li>
          </ul>
        </div>

        <div class="footer-column">
          <h4 class="text-white text-[1.1rem] mb-5 relative pb-2.5 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-7 after:h-0.5 after:bg-emerald-500">
            社区互动
          </h4>
          <ul>
            <li class="mb-3">
              <RouterLink
                to="/gallery"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                游戏截图
              </RouterLink>
            </li>
            <li class="mb-3">
              <RouterLink
                to="/team"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                管理团队
              </RouterLink>
            </li>
            <li class="mb-3">
              <RouterLink
                to="/contact"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                联系我们
              </RouterLink>
            </li>
            <li class="mb-3">
              <RouterLink
                to="/community"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                加入社区
              </RouterLink>
            </li>
          </ul>
        </div>

        <div class="footer-column">
          <h4 class="text-white text-[1.1rem] mb-5 relative pb-2.5 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-7 after:h-0.5 after:bg-emerald-500">
            友情链接
          </h4>
          <ul>
            <li v-for="(link, i) in content.site.friend_links" :key="i" class="mb-3">
              <a
                :href="link.url"
                :target="link.url.startsWith('http') ? '_blank' : undefined"
                :rel="link.url.startsWith('http') ? 'noopener noreferrer' : undefined"
                class="text-slate-400 transition-all duration-300 hover:text-accent-emerald hover:pl-1.5"
              >
                {{ link.name }}
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <div class="footer-bottom bg-bg-darker py-4 text-center text-[0.9rem] border-t border-white/5">
      <div class="container-mc">
        <p>{{ content.site.footer_copyright }}</p>
        <p v-if="content.site.footer_disclaimer" class="disclaimer text-slate-500 text-[0.8rem] mt-1.5 uppercase">
          {{ content.site.footer_disclaimer }}
        </p>
      </div>
    </div>
  </footer>
</template>
