// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  css: ['~/assets/css/tokens.css'],
  typescript: { strict: true },
  app: {
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      title: '锂查查 · 锂电池型号参数速查',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content:
            '按型号、尺寸、容量、电压筛选锂电池参数，查看外观图与等比例尺寸对照。每个参数标注来源与访问日期。',
        },
      ],
    },
  },
  runtimeConfig: {
    public: {
      // 兜底值与本机约定一致（8090）；.env 里的 NUXT_PUBLIC_API_BASE 优先
      apiBase: process.env.NUXT_PUBLIC_API_BASE ?? 'http://localhost:8090/api/v1',
    },
  },
});
