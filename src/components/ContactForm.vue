<script setup lang="ts">
import { ref } from "vue";
import ScrollFadeUp from "@/components/ScrollFadeUp.vue";
import { useSiteContent } from "@/stores/site";

const content = useSiteContent();
const submitting = ref(false);
const submitted = ref(false);
const error = ref("");

async function handleSubmit(e: Event) {
  e.preventDefault();
  const form = e.currentTarget as HTMLFormElement;
  const fd = new FormData(form);
  const payload = {
    name: String(fd.get("name") || "").trim(),
    email: String(fd.get("email") || "").trim(),
    subject: String(fd.get("subject") || "").trim(),
    message: String(fd.get("message") || "").trim(),
  };
  if (!payload.name || !payload.message) {
    error.value = "请填写昵称与详细内容";
    return;
  }
  error.value = "";
  submitting.value = true;
  try {
    const res = await fetch("/api/contact/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = (await res.json()) as { code: number; message: string };
    if (body.code !== 0) {
      error.value = body.message || "提交失败";
    } else {
      submitted.value = true;
      form.reset();
      setTimeout(() => (submitted.value = false), 3500);
    }
  } catch {
    error.value = "网络异常，请稍后重试";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section
    id="contact"
    class="contact-section relative bg-bg-dark bg-fixed bg-cover bg-center overflow-hidden py-24"
    :style="{ backgroundImage: `url('${content.contact.bg_image}')` }"
  >
    <div class="container-mc relative z-[2]">
      <ScrollFadeUp>
        <div class="section-header mb-10 text-center">
          <h2 class="section-title text-[clamp(1.8rem,4vw,2.5rem)] font-extrabold text-white mb-3">
            {{ content.contact.title }}
          </h2>
          <p class="section-subtitle text-[1.1rem] text-white/80 max-w-[600px] mx-auto">
            {{ content.contact.subtitle }}
          </p>
        </div>
      </ScrollFadeUp>

      <ScrollFadeUp :delay="200">
        <div class="contact-container max-w-[1000px] mx-auto bg-white/5 backdrop-blur-glass p-8 rounded-3xl border border-white/10 shadow-glass">
          <div class="contact-grid grid grid-cols-1 md:grid-cols-2 gap-12 items-start">
            <div class="contact-rules text-left md:pr-6 md:border-r md:border-white/10 h-full">
              <h3 class="rules-title text-[1.5rem] mb-6 text-white flex items-center gap-2.5">
                <svg viewBox="0 0 24 24" width="24" height="24">
                  <path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" />
                </svg>
                邮件填写指南
              </h3>
              <ul class="rules-list flex flex-col gap-4">
                <li class="flex gap-4 items-start text-slate-300 text-[0.95rem] leading-relaxed">
                  <span class="rule-icon flex items-center justify-center w-6 h-6 bg-accent-emerald/20 text-accent-emerald rounded-full text-[0.8rem] font-bold flex-shrink-0 mt-0.5">
                    1
                  </span>
                  <span class="rule-text">
                    请务必填写真实有效的<strong class="text-white font-semibold">邮箱地址</strong>，以便接收回复。
                  </span>
                </li>
                <li class="flex gap-4 items-start text-slate-300 text-[0.95rem] leading-relaxed">
                  <span class="rule-icon flex items-center justify-center w-6 h-6 bg-accent-emerald/20 text-accent-emerald rounded-full text-[0.8rem] font-bold flex-shrink-0 mt-0.5">
                    2
                  </span>
                  <span class="rule-text">
                    标题请简明扼要，如“<strong class="text-white font-semibold">[Bug反馈]</strong>
                    交易系统金币丢失”。
                  </span>
                </li>
                <li class="flex gap-4 items-start text-slate-300 text-[0.95rem] leading-relaxed">
                  <span class="rule-icon flex items-center justify-center w-6 h-6 bg-accent-emerald/20 text-accent-emerald rounded-full text-[0.8rem] font-bold flex-shrink-0 mt-0.5">
                    3
                  </span>
                  <span class="rule-text">
                    详细描述中请包含<strong class="text-white font-semibold">发生时间、坐标、复现步骤</strong>
                    等信息。
                  </span>
                </li>
                <li class="flex gap-4 items-start text-slate-300 text-[0.95rem] leading-relaxed">
                  <span class="rule-icon flex items-center justify-center w-6 h-6 bg-accent-emerald/20 text-accent-emerald rounded-full text-[0.8rem] font-bold flex-shrink-0 mt-0.5">
                    4
                  </span>
                  <span class="rule-text">
                    举报违规请提供<strong class="text-white font-semibold">截图或视频证据链接</strong>。
                  </span>
                </li>
                <li class="flex gap-4 items-start text-slate-300 text-[0.95rem] leading-relaxed">
                  <span class="rule-icon flex items-center justify-center w-6 h-6 bg-accent-emerald/20 text-accent-emerald rounded-full text-[0.8rem] font-bold flex-shrink-0 mt-0.5">
                    5
                  </span>
                  <span class="rule-text">
                    处理时间通常为<strong class="text-white font-semibold">1-3个工作日</strong>，请耐心等待。
                  </span>
                </li>
              </ul>
              <div class="contact-note mt-8 px-4 py-4 bg-[rgba(239,68,68,0.1)] border-l-[3px] border-red-500 rounded">
                <p class="text-red-300 text-[0.85rem]">
                  注：恶意骚扰或发送垃圾邮件将被永久拉黑。
                </p>
              </div>
            </div>

            <form class="contact-form flex flex-col gap-6" @submit.prevent="handleSubmit">
              <div class="form-group flex flex-col gap-2 text-left">
                <label for="name" class="text-slate-400 text-[0.9rem] font-medium ml-1">
                  您的昵称
                </label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  placeholder="请输入游戏ID或昵称"
                  required
                  class="bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-white text-[1rem] transition-all duration-300 focus:outline-none focus:border-accent-emerald focus:bg-white/10 focus:shadow-[0_0_0_3px_rgba(16,185,129,0.2)]"
                />
              </div>

              <div class="form-group flex flex-col gap-2 text-left">
                <label for="email" class="text-slate-400 text-[0.9rem] font-medium ml-1">
                  联系邮箱
                </label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  placeholder="用于接收回复的邮箱地址"
                  required
                  class="bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-white text-[1rem] transition-all duration-300 focus:outline-none focus:border-accent-emerald focus:bg-white/10 focus:shadow-[0_0_0_3px_rgba(16,185,129,0.2)]"
                />
              </div>

              <div class="form-group flex flex-col gap-2 text-left">
                <label for="subject" class="text-slate-400 text-[0.9rem] font-medium ml-1">
                  主题
                </label>
                <select
                  id="subject"
                  name="subject"
                  class="bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-white text-[1rem] transition-all duration-300 focus:outline-none focus:border-accent-emerald focus:bg-white/10 focus:shadow-[0_0_0_3px_rgba(16,185,129,0.2)] [&>option]:bg-[#1a1a2e] [&>option]:text-white"
                >
                  <option value="report">举报违规</option>
                  <option value="bug">Bug反馈</option>
                  <option value="appeal">封禁申诉</option>
                  <option value="suggestion">服务器建议</option>
                  <option value="other">其他事项</option>
                </select>
              </div>

              <div class="form-group flex flex-col gap-2 text-left">
                <label for="message" class="text-slate-400 text-[0.9rem] font-medium ml-1">
                  详细内容
                </label>
                <textarea
                  id="message"
                  name="message"
                  rows="5"
                  placeholder="请详细描述您遇到的问题..."
                  required
                  class="bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-white text-[1rem] resize-y min-h-[100px] leading-relaxed transition-all duration-300 focus:outline-none focus:border-accent-emerald focus:bg-white/10 focus:shadow-[0_0_0_3px_rgba(16,185,129,0.2)]"
                />
              </div>

              <div v-if="error" class="px-4 py-3 rounded-lg text-center text-[0.85rem] bg-red-500/10 border border-red-500/30 text-red-300">
                {{ error }}
              </div>

              <button
                type="submit"
                :disabled="submitting"
                class="submit-btn mt-2 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white border-none px-6 py-3 rounded-xl font-semibold text-[1.1rem] cursor-pointer transition-colors duration-150 flex items-center justify-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <span>{{ submitting ? "发送中..." : submitted ? "已提交" : "发送邮件" }}</span>
                <svg viewBox="0 0 24 24" width="20" height="20">
                  <path fill="currentColor" d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
              </button>
            </form>
          </div>
        </div>
      </ScrollFadeUp>
    </div>
  </section>
</template>
