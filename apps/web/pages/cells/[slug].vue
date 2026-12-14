<script setup lang="ts">
interface CellDetail {
  slug: string;
  modelName: string;
  series: string | null;
  brand: { slug: string; nameZh: string | null; nameEn: string };
  formFactor: string;
  formFactorCode: string | null;
  chemistry: string;
  chemistryDetail: string | null;
  summary: string | null;
  applications: string[];
  certifications: string[];
  electrical: {
    nominalVoltageV: number | null;
    chargeVoltageV: number | null;
    dischargeCutoffV: number | null;
    capacityTypMah: number | null;
    capacityWh: number | null;
    internalResistanceMohm: number | null;
    maxDischargeCurrentA: number | null;
    continuousDischargeC: number | null;
  };
  mechanical: { diameterMm: number | null; heightMm: number | null; weightG: number | null };
  environment: {
    cycleLife: number | null;
    energyDensityWhKg: number | null;
    tempDischargeMinC: number | null;
    tempDischargeMaxC: number | null;
  };
  qualityScore: number;
  updatedAt: string;
  media: { assetId: string; viewAngle: string; isPrimary: boolean; altText: string | null }[];
  sources: {
    id: string;
    grade: string;
    title: string;
    publisher: string | null;
    url: string | null;
    accessedAt: string;
  }[];
}

const route = useRoute();
const config = useRuntimeConfig();
const slug = String(route.params.slug ?? '');

const { data, error } = await useFetch<{ data: CellDetail }>(`/cells/${slug}`, {
  baseURL: config.public.apiBase,
});

const cell = computed(() => data.value?.data ?? null);
const notFound = computed(() => (error.value?.statusCode ?? 0) === 404);

const title = computed(() =>
  cell.value
    ? `${cell.value.brand.nameEn} ${cell.value.modelName} 参数与尺寸 | 锂查查`
    : '型号详情 | 锂查查',
);

useHead({
  title,
  meta: [{ name: 'description', content: cell.value?.summary ?? '锂电池型号参数与尺寸详情' }],
});

const paramRows = computed(() => {
  const c = cell.value;
  if (!c) return [];
  return [
    { label: '化学体系', value: c.chemistryDetail ?? c.chemistry },
    { label: '标称电压', value: formatVoltage(c.electrical.nominalVoltageV) },
    { label: '充电截止电压', value: formatVoltage(c.electrical.chargeVoltageV) },
    { label: '放电截止电压', value: formatVoltage(c.electrical.dischargeCutoffV) },
    { label: '典型容量', value: formatCapacity(c.electrical.capacityTypMah) },
    {
      label: '额定能量',
      value: c.electrical.capacityWh ? `${c.electrical.capacityWh}Wh` : MISSING,
    },
    {
      label: '交流内阻（AC 1kHz）',
      value: c.electrical.internalResistanceMohm
        ? `${c.electrical.internalResistanceMohm}mΩ`
        : MISSING,
    },
    { label: '最大持续放电', value: formatAmpere(c.electrical.maxDischargeCurrentA) },
    { label: '直径', value: formatMm(c.mechanical.diameterMm) },
    { label: '高度', value: formatMm(c.mechanical.heightMm) },
    { label: '重量', value: c.mechanical.weightG ? `${c.mechanical.weightG}g` : MISSING },
    {
      label: '循环寿命',
      value: c.environment.cycleLife ? `${c.environment.cycleLife} 次` : MISSING,
    },
    {
      label: '能量密度',
      value: c.environment.energyDensityWhKg ? `${c.environment.energyDensityWhKg}Wh/kg` : MISSING,
    },
    {
      label: '放电温度',
      value:
        c.environment.tempDischargeMinC !== null && c.environment.tempDischargeMaxC !== null
          ? `${c.environment.tempDischargeMinC}~${c.environment.tempDischargeMaxC}℃`
          : MISSING,
    },
  ];
});
</script>

<template>
  <div class="container">
    <div v-if="notFound" class="state">
      <h1 class="state__title">没有找到「{{ slug }}」</h1>
      <p class="state__body">可能是型号写法不同，或该型号尚未收录。W1 阶段库内仅有少量样例数据。</p>
      <NuxtLink to="/" class="btn">返回首页</NuxtLink>
    </div>

    <div v-else-if="error && !cell" class="state">
      <h1 class="state__title">接口暂时不可用</h1>
      <p class="state__body">请确认 API 已启动：<code>npm run dev:api</code></p>
      <NuxtLink to="/" class="btn btn--ghost">返回首页</NuxtLink>
    </div>

    <article v-else-if="cell" class="detail">
      <nav class="breadcrumb" aria-label="面包屑">
        <NuxtLink to="/">首页</NuxtLink>
        <span aria-hidden="true">/</span>
        <span>{{ cell.brand.nameZh ?? cell.brand.nameEn }}</span>
        <span aria-hidden="true">/</span>
        <span class="breadcrumb__current">{{ cell.modelName }}</span>
      </nav>

      <header class="head">
        <p class="head__brand">
          {{ cell.brand.nameZh ?? cell.brand.nameEn }}
          <span v-if="cell.formFactorCode" class="head__shape">{{ cell.formFactorCode }}</span>
        </p>
        <h1 class="head__model" data-testid="cell-model">{{ cell.modelName }}</h1>
        <p v-if="cell.summary" class="head__summary">{{ cell.summary }}</p>
      </header>

      <section class="capsules" aria-label="核心参数">
        <div class="capsule">
          <span class="capsule__value">{{ formatCapacity(cell.electrical.capacityTypMah) }}</span>
          <span class="capsule__label">典型容量</span>
        </div>
        <div class="capsule">
          <span class="capsule__value">{{ formatVoltage(cell.electrical.nominalVoltageV) }}</span>
          <span class="capsule__label">标称电压</span>
        </div>
        <div class="capsule">
          <span class="capsule__value">{{
            formatAmpere(cell.electrical.maxDischargeCurrentA)
          }}</span>
          <span class="capsule__label">持续放电</span>
        </div>
        <div class="capsule">
          <span class="capsule__value">{{ formatSize(cell.mechanical) }}</span>
          <span class="capsule__label">尺寸</span>
        </div>
      </section>

      <section class="params" aria-labelledby="params-title">
        <h2 id="params-title" class="section__title">参数</h2>
        <dl class="param-table">
          <div v-for="row in paramRows" :key="row.label" class="param-table__row">
            <dt class="param-table__label">{{ row.label }}</dt>
            <dd class="param-table__value" :class="{ missing: row.value === MISSING }">
              {{ row.value }}
            </dd>
          </div>
        </dl>
        <p class="param-note">
          缺失参数显示「{{ MISSING }}」，表示本站尚未查到可靠来源，不以估算值填充。
        </p>
      </section>

      <section v-if="cell.sources.length" class="sources" aria-labelledby="sources-title">
        <h2 id="sources-title" class="section__title">数据来源</h2>
        <ul class="sources__list">
          <li v-for="source in cell.sources" :key="source.id" class="sources__item">
            <span class="sources__grade">{{ source.grade }}</span>
            <span class="sources__title">{{ source.title }}</span>
            <span class="sources__meta">
              {{ source.publisher ?? '未注明发布方' }} · {{ source.accessedAt }} 访问
            </span>
          </li>
        </ul>
        <p class="param-note">本站不实测、不评级、不提供选型或安全建议。</p>
      </section>

      <p class="updated">数据更新于 {{ new Date(cell.updatedAt).toLocaleDateString('zh-CN') }}</p>
    </article>
  </div>
</template>

<style scoped>
.detail {
  padding: var(--sp-8) 0 0;
}

.breadcrumb {
  display: flex;
  gap: var(--sp-2);
  font-size: var(--fs-xs);
  color: var(--c-muted);
}

.breadcrumb__current {
  color: var(--c-ink);
}

.head {
  margin: var(--sp-4) 0 var(--sp-6);
}

.head__brand {
  margin: 0 0 var(--sp-2);
  font-size: var(--fs-sm);
  color: var(--c-muted);
}

.head__shape {
  margin-left: var(--sp-2);
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  background: var(--c-bg-sunken);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
}

.head__model {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-2xl);
  letter-spacing: -0.01em;
}

.head__summary {
  margin: var(--sp-3) 0 0;
  color: var(--c-ink-2);
  max-width: 60ch;
}

.capsules {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1px;
  background: var(--c-line);
  border: 1px solid var(--c-line);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.capsule {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  padding: var(--sp-4);
  background: var(--c-bg);
}

.capsule__value {
  font-family: var(--font-mono);
  font-size: var(--fs-lg);
  font-weight: 600;
}

.capsule__label {
  font-size: var(--fs-xs);
  color: var(--c-muted);
}

.section__title {
  margin: var(--sp-10) 0 var(--sp-4);
  font-size: var(--fs-lg);
}

.param-table {
  margin: 0;
  border-top: 1px solid var(--c-line);
}

.param-table__row {
  display: grid;
  grid-template-columns: 200px 1fr;
  gap: var(--sp-4);
  padding: var(--sp-3) 0;
  border-bottom: 1px solid var(--c-line);
}

.param-table__label {
  margin: 0;
  color: var(--c-muted);
  font-size: var(--fs-sm);
}

.param-table__value {
  margin: 0;
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
}

.param-note {
  margin: var(--sp-3) 0 0;
  font-size: var(--fs-xs);
  color: var(--c-faint);
}

.sources__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--sp-2);
}

.sources__item {
  display: grid;
  grid-template-columns: 24px 1fr;
  gap: var(--sp-1) var(--sp-3);
  padding: var(--sp-3);
  border: 1px solid var(--c-line);
  border-radius: var(--radius);
  font-size: var(--fs-sm);
}

.sources__grade {
  grid-row: span 2;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: var(--radius-sm);
  background: var(--c-accent-soft);
  color: var(--c-accent);
  font-weight: 600;
  font-size: var(--fs-xs);
}

.sources__meta {
  color: var(--c-muted);
  font-size: var(--fs-xs);
}

.updated {
  margin: var(--sp-8) 0 0;
  font-size: var(--fs-xs);
  color: var(--c-faint);
}

.state {
  padding: var(--sp-16) 0;
  max-width: 560px;
}

.state__title {
  margin: 0 0 var(--sp-3);
  font-size: var(--fs-xl);
}

.state__body {
  margin: 0 0 var(--sp-5);
  color: var(--c-ink-2);
}

@media (max-width: 768px) {
  .capsules {
    grid-template-columns: repeat(2, 1fr);
  }

  .param-table__row {
    grid-template-columns: 1fr;
    gap: var(--sp-1);
  }
}
</style>
