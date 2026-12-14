<script setup lang="ts">
const year = new Date().getFullYear();
</script>

<template>
  <div class="shell">
    <header class="header">
      <div class="container header__inner">
        <NuxtLink to="/" class="brand" data-testid="brand">
          <span class="brand__mark" aria-hidden="true">锂</span>
          <span class="brand__text">
            锂查查
            <em>Lithium Cell Catalog</em>
          </span>
        </NuxtLink>
        <nav class="nav" aria-label="主导航">
          <NuxtLink to="/">首页</NuxtLink>
          <a href="/api/v1/cells" rel="nofollow">数据接口</a>
        </nav>
      </div>
    </header>

    <main class="main">
      <slot />
    </main>

    <footer class="footer">
      <div class="container">
        <p class="footer__brand">锂查查 · Lithium Cell Catalog</p>
        <p class="footer__links">
          <a href="/about">数据说明</a>
          <span aria-hidden="true">·</span>
          <a href="/about">免责声明</a>
          <span aria-hidden="true">·</span>
          <a href="/about">隐私政策</a>
          <span aria-hidden="true">·</span>
          <a href="mailto:hi@lcc.example.com">联系我们</a>
        </p>
        <p class="footer__legal">
          本站为独立第三方信息平台，与各品牌厂商无隶属或合作关系。文中品牌与型号仅用于指称对应产品，商标权归各自权利人所有。
        </p>
        <p class="footer__legal">
          本站不实测、不评级、不提供选型或安全建议。参数以原厂 datasheet 为准。
        </p>
        <p class="footer__copy">© {{ year }} 锂查查 ｜ ICP 备案号：待填写</p>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.header {
  border-bottom: 1px solid var(--c-line);
  background: var(--c-bg);
  position: sticky;
  top: 0;
  z-index: 10;
}

.header__inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: var(--header-h);
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  color: var(--c-ink);
}

.brand:hover {
  text-decoration: none;
}

.brand__mark {
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  background: var(--c-accent);
  color: #fff;
  font-size: var(--fs-sm);
}

.brand__text {
  display: inline-flex;
  align-items: baseline;
  gap: var(--sp-2);
  font-weight: 600;
  letter-spacing: 0.02em;
}

.brand__text em {
  font-style: normal;
  font-weight: 400;
  font-size: var(--fs-xs);
  color: var(--c-muted);
  letter-spacing: 0.04em;
}

.nav {
  display: flex;
  gap: var(--sp-5);
  font-size: var(--fs-sm);
}

.nav a {
  color: var(--c-ink-2);
}

.main {
  flex: 1;
}

.footer {
  border-top: 1px solid var(--c-line);
  background: var(--c-bg-soft);
  padding: var(--sp-8) 0 var(--sp-10);
  margin-top: var(--sp-16);
  font-size: var(--fs-sm);
  color: var(--c-muted);
}

.footer__brand {
  margin: 0 0 var(--sp-2);
  color: var(--c-ink);
  font-weight: 600;
}

.footer__links {
  margin: 0 0 var(--sp-3);
  display: flex;
  gap: var(--sp-2);
  flex-wrap: wrap;
}

.footer__legal {
  margin: 0 0 var(--sp-2);
  line-height: var(--lh-loose);
  max-width: 72ch;
}

.footer__copy {
  margin: var(--sp-4) 0 0;
  color: var(--c-faint);
}
</style>
