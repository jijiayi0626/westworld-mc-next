<template>
  <main class="flex min-h-screen flex-col items-center justify-center bg-[#0b1220] px-6 text-center">
    <p class="select-none text-[clamp(4rem,12vw,7rem)] font-black leading-none text-white/15 tabular-nums">404</p>
    <h1 class="mt-4 text-[1.5rem] font-bold text-white">这个方块被挖掉了</h1>
    <p class="mb-8 mt-3 max-w-[420px] text-[0.95rem] leading-relaxed text-white/60">
      你要找的页面不存在或已被移除。回主世界看看吧。
    </p>
    <div class="flex flex-wrap justify-center gap-3">
      <RouterLink
        to="/"
        class="inline-flex items-center rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-6 py-3 font-semibold text-white transition hover:from-emerald-400 hover:to-emerald-500"
      >
        返回首页
      </RouterLink>
      <RouterLink
        to="/status"
        class="inline-flex items-center rounded-xl border border-white/15 bg-white/5 px-6 py-3 font-semibold text-white/90 transition hover:bg-white/10"
      >
        查看服务器状态
      </RouterLink>
      <RouterLink
        to="/forum"
        class="inline-flex items-center rounded-xl border border-white/15 bg-white/5 px-6 py-3 font-semibold text-white/90 transition hover:bg-white/10"
      >
        进入社区
      </RouterLink>
    </div>
  </main>
</template>
