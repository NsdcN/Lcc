<script setup lang="ts">
interface CellListItem {
  id: string;
  slug: string;
  modelName: string;
  brand: { slug: string; nameZh: string | null; nameEn: string };
  formFactorCode: string | null;
  capacityTypMah: number | null;
  nominalVoltageV: number | null;
  diameterMm: number | null;
  heightMm: number | null;
  continuousDischargeC: number | null;
}

const config = useRuntimeConfig();
const apiBase = config.public.apiBase;

const keyword = ref('');
const searchedKeyword = ref<string | null>(null);
const items = ref<CellListItem[]>([]);
const loading = ref(false);
const errorMessage = ref<string | null>(null);

async function search(): Promise<void> {
  const value = keyword.value.trim();
  if (!value) return;

  loading.value = true;
  errorMessage.value = null;
  try {
    const response = await $fetch<{ data: CellListItem[] }>(`${apiBase}/cells`, {
      query: { q: value, limit: 5 },
    });
    items.value = response.data;
    searchedKeyword.value = value;
  } catch {
    items.value = [];
    searchedKeyword.value = value;
    errorMessage.value = '接口暂时不可用，请确认 API 已启动（npm run dev:api）';
  } finally {
    loading.value = false;
  }
}

const capabilities = [
  {
    title: '按条件筛，不是按关键词猜',
    body: '外形、化学体系、容量、电压、持续放电、尺寸区间，多条件同时设定，结果实时收敛。',
  },
  {
    title: '和 AA 电池摆在一起',
    body: '按真实毫米等比例绘制，切换参照物时比例不变。带保护板的型号会同时标出裸电芯与带板高度。',
  },
  {
    title: '每个数字都标着它从哪来',
    body: '参数来自原厂 datasheet、厂商官网与授权代理商，逐条标注来源等级与访问日期。',
  },
];
</script>

<template>
  <div class="container">
    <section class="hero">
      <p class="hero__eyebrow">锂查查 · 锂电池型号速查</p>
      <h1 class="hero__title">查一颗电芯，不用再开五个网页</h1>
      <p class="hero__sub">
        电气参数、真实尺寸、外观图，一处查全。按参数反查、按尺寸比对，每个数字都能追到来源。
      </p>

      <form class="search" role="search" @submit.prevent="search">
        <label class="search__label" for="keyword">查找型号</label>
        <div class="search__row">
          <input
            id="keyword"
            v-model="keyword"
            class="search__input"
            type="search"
            placeholder="输入型号或品牌，如 21700、INR21700-50E、Samsung"
            autocomplete="off"
            data-testid="home-search-input"
          />
          <button class="btn" type="submit" :disabled="loading" data-testid="home-search-submit">
            {{ loading ? '查询中…' : '查一查' }}
          </button>
        </div>
        <p class="search__hint">免注册即可查询 · 每个参数标注来源与访问日期</p>
      </form>

      <div v-if="errorMessage" class="notice notice--warn" data-testid="api-error">
        {{ errorMessage }}
      </div>

      <div v-if="searchedKeyword && !errorMessage" class="results" data-testid="search-results">
        <p class="results__meta">「{{ searchedKeyword }}」共 {{ items.length }} 个结果</p>
        <p v-if="items.length === 0" class="results__empty">
          没有匹配的型号。W1 阶段仅支持关键词匹配，完整搜索与筛选在 P2–P3 实现。
        </p>
        <ul v-else class="results__list">
          <li v-for="item in items" :key="item.id" class="cell-card">
            <NuxtLink :to="`/cells/${item.slug}`" class="cell-card__link">
              <span class="cell-card__brand">{{ item.brand.nameZh ?? item.brand.nameEn }}</span>
              <strong class="cell-card__model">{{ item.modelName }}</strong>
              <span class="cell-card__specs">
                {{ item.formFactorCode ?? item.brand.slug }} ·
                {{ formatCapacity(item.capacityTypMah) }} ·
                {{ formatVoltage(item.nominalVoltageV) }} ·
                {{ formatSize(item) }}
              </span>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </section>

    <section class="caps" aria-label="核心能力">
      <article v-for="cap in capabilities" :key="cap.title" class="card caps__item">
        <h2 class="caps__title">{{ cap.title }}</h2>
        <p class="caps__body">{{ cap.body }}</p>
      </article>
    </section>

    <section class="scope">
      <h2 class="scope__title">当前进度</h2>
      <p class="scope__body">
        这是 W1 阶段的地基版本：数据库、API、Web
        骨架已跑通，型号数据与差异化功能（尺寸对照、对比、纠错）在 P1–P4
        逐步补齐。详见项目进度计划。
      </p>
    </section>
  </div>
</template>

<style scoped>
.hero {
  padding: var(--sp-12) 0 var(--sp-8);
  max-width: 760px;
}

.hero__eyebrow {
  margin: 0 0 var(--sp-3);
  font-size: var(--fs-sm);
  color: var(--c-accent);
  letter-spacing: 0.06em;
}

.hero__title {
  margin: 0 0 var(--sp-4);
  font-size: var(--fs-3xl);
  line-height: var(--lh-tight);
  letter-spacing: -0.01em;
}

.hero__sub {
  margin: 0 0 var(--sp-8);
  color: var(--c-ink-2);
  font-size: var(--fs-lg);
  line-height: var(--lh-loose);
}

.search__label {
  display: block;
  margin-bottom: var(--sp-2);
  font-size: var(--fs-sm);
  color: var(--c-muted);
}

.search__row {
  display: flex;
  gap: var(--sp-2);
}

.search__input {
  flex: 1;
  min-width: 0;
  padding: 11px 14px;
  border: 1px solid var(--c-line-strong);
  border-radius: var(--radius);
  background: var(--c-bg);
  font-size: var(--fs-base);
}

.search__input:focus {
  border-color: var(--c-accent);
  outline: none;
  box-shadow: 0 0 0 3px var(--c-accent-soft);
}

.search__hint {
  margin: var(--sp-3) 0 0;
  font-size: var(--fs-xs);
  color: var(--c-faint);
}

.notice {
  margin-top: var(--sp-4);
  padding: var(--sp-3) var(--sp-4);
  border-radius: var(--radius);
  font-size: var(--fs-sm);
}

.notice--warn {
  background: var(--c-warn-soft);
  border: 1px solid #fde68a;
  color: var(--c-warn);
}

.results {
  margin-top: var(--sp-6);
}

.results__meta {
  margin: 0 0 var(--sp-3);
  font-size: var(--fs-sm);
  color: var(--c-muted);
}

.results__empty {
  margin: 0;
  padding: var(--sp-4);
  border: 1px dashed var(--c-line-strong);
  border-radius: var(--radius);
  color: var(--c-muted);
  font-size: var(--fs-sm);
}

.results__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--sp-2);
}

.cell-card__link {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: var(--sp-1) var(--sp-4);
  align-items: baseline;
  padding: var(--sp-3) var(--sp-4);
  border: 1px solid var(--c-line);
  border-radius: var(--radius);
  color: var(--c-ink);
}

.cell-card__link:hover {
  border-color: var(--c-accent);
  text-decoration: none;
}

.cell-card__brand {
  grid-row: span 2;
  font-size: var(--fs-xs);
  color: var(--c-muted);
}

.cell-card__model {
  font-family: var(--font-mono);
  font-size: var(--fs-base);
}

.cell-card__specs {
  font-size: var(--fs-sm);
  color: var(--c-ink-2);
}

.caps {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--sp-4);
  margin-top: var(--sp-10);
}

.caps__title {
  margin: 0 0 var(--sp-2);
  font-size: var(--fs-base);
}

.caps__body {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--c-muted);
  line-height: var(--lh-loose);
}

.scope {
  margin-top: var(--sp-10);
  padding: var(--sp-5);
  background: var(--c-bg-soft);
  border-radius: var(--radius-lg);
}

.scope__title {
  margin: 0 0 var(--sp-2);
  font-size: var(--fs-base);
}

.scope__body {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--c-ink-2);
  line-height: var(--lh-loose);
}

@media (max-width: 768px) {
  .hero {
    padding: var(--sp-8) 0 var(--sp-6);
  }

  .hero__title {
    font-size: var(--fs-2xl);
  }

  .search__row {
    flex-direction: column;
  }

  .caps {
    grid-template-columns: 1fr;
  }

  .cell-card__link {
    grid-template-columns: 1fr;
  }

  .cell-card__brand {
    grid-row: auto;
  }
}
</style>
