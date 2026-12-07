<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import DataTable from '../../../components/DataTable.vue';
import SearchComponent from '../../../components/SearchComponent/index.vue';
import { clubApi } from '../../../api/modules/club';
import { playerApi } from '../../../api/modules/player';
import { gameApi } from '../../../api/modules/game';
import { financeApi } from '../../../api/modules/finance';
import { createRemoteOptions } from '../remoteOptions';

/**
 * 财务管理 > 经营收益
 * 接口：GET /api/admin/finance/profit/summary、GET /api/admin/finance/profit/channels
 * - 两个接口使用同一组筛选参数，保证汇总卡与分渠道表口径一致
 * - 渠道下拉取自 GET /api/admin/finance/channels 字典（后端真实落库编码），不在前端写死
 * - 合计行直接用后端 total，不把 list 各渠道相加，避免与 summary 出现小数差异
 */

function pad(value) {
  return String(value).padStart(2, '0');
}

function formatDate(date, endOfDay = false) {
  const time = endOfDay ? '23:59:59' : '00:00:00';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}`;
}

function currentMonthRange() {
  const now = new Date();
  return [formatDate(new Date(now.getFullYear(), now.getMonth(), 1)), formatDate(now, true)];
}

/**
 * 后端只接受 yyyy-MM-dd 或 yyyy-MM-ddTHH:mm:ss，日期与时间之间用空格会 400，
 * 这里统一把界面上的 “yyyy-MM-dd HH:mm:ss” 转成 T 分隔；空值不传（后端按不限处理）。
 * 结束时间若停在 00:00:00（只选了日期），补到当天最后一秒，否则查不到当天数据。
 */
function toRequestTime(value, isEnd = false) {
  if (!value) return undefined;
  let text;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return undefined;
    const pad2 = (n) => String(n).padStart(2, '0');
    text = `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())} ${pad2(value.getHours())}:${pad2(value.getMinutes())}:${pad2(value.getSeconds())}`;
  } else {
    text = String(value).trim();
  }
  if (isEnd && / 00:00:00$/.test(text)) text = text.replace(' 00:00:00', ' 23:59:59');
  return text.replace(' ', 'T');
}

const filter = reactive({
  timeRange: currentMonthRange(),
  channelCode: '',
  clubId: '',
  playerId: '',
  specKeyword: '',
  orderNo: '',
});

/* ===== 渠道字典：以后端编码为准（如企微为 C1793277216285002），平级渲染，不做上层归并 ===== */
const channelOptions = ref([]);
const channelsLoading = ref(false);

async function loadChannels() {
  channelsLoading.value = true;
  try {
    const result = await financeApi.channels();
    const list = Array.isArray(result) ? result : [];
    channelOptions.value = list
      // enabled 为布尔值时按启用状态过滤；后端未返回该字段则默认展示
      .filter((item) => item && item.code && item.enabled !== false)
      .map((item) => ({ label: item.name || item.code, value: item.code }));
  } catch (e) {
    // 渠道字典失败不阻塞页面：汇总与表格仍可查，只是渠道筛选为空
    channelOptions.value = [];
  } finally {
    channelsLoading.value = false;
  }
}

// 俱乐部：按名称或手机号检索，选项展示“名称 · ID”便于区分同名俱乐部
const clubSource = createRemoteOptions({
  fetch: ({ keyword, page, pageSize }) => clubApi.list({ keyword, page, pageSize }),
  toOption: (item) => ({ value: item.id, label: `${item.name || item.clubName || `俱乐部 ${item.id}`} · ${item.id}` }),
  getSelectedValue: () => filter.clubId,
});

// 打手：按姓名检索（打手列表接口的模糊参数是 name，不是 keyword），选项带上所属俱乐部
const playerSource = createRemoteOptions({
  fetch: ({ keyword, page, pageSize }) => playerApi.list({ name: keyword, page, pageSize }),
  toOption: (item) => ({
    value: item.id,
    label: item.clubName ? `${item.name || item.id}（${item.clubName}）` : String(item.name || item.id),
  }),
  getSelectedValue: () => filter.playerId,
});

/**
 * 游戏/规格：远程检索规格，选项形如“王者荣耀 - 星耀-王者（货架号）”。
 * 规格搜索接口返回数组而非分页对象，这里统一包成 { list } 供下拉复用。
 * 允许自由输入（allow-create）：没有匹配项时可直接用输入的关键字筛选。
 */
const specSource = createRemoteOptions({
  fetch: async (params) => {
    const result = await gameApi.searchSpecs(params);
    return { list: Array.isArray(result) ? result : (result?.list || result?.specs || []) };
  },
  toOption: (item) => {
    const specName = String(item?.specName || item?.name || item?.label || '').trim();
    const gameName = String(item?.gameName || item?.game?.name || '').trim();
    const shelfNo = String(item?.specNo || item?.shelfNo || '').trim();
    const title = gameName && specName ? `${gameName} - ${specName}` : (gameName || specName);
    const label = shelfNo ? `${title}（${shelfNo}）` : title;
    return { value: gameName && specName ? `${gameName} - ${specName}` : specName, label };
  },
  getSelectedValue: () => filter.specKeyword,
});

const searchFields = computed(() => [
  {
    prop: 'timeRange',
    label: '统计时间',
    type: 'daterange',
    startPlaceholder: '开始时间',
    endPlaceholder: '结束时间',
    shortcuts: [
      { text: '今天', value: () => { const now = new Date(); return [formatDate(now), formatDate(now, true)]; } },
      {
        text: '最近7天',
        value: () => {
          const end = new Date();
          const start = new Date();
          start.setDate(start.getDate() - 6);
          return [formatDate(start), formatDate(end, true)];
        },
      },
      {
        text: '最近30天',
        value: () => {
          const end = new Date();
          const start = new Date();
          start.setDate(start.getDate() - 29);
          return [formatDate(start), formatDate(end, true)];
        },
      },
    ],
  },
  {
    prop: 'channelCode',
    label: '渠道',
    type: 'select',
    placeholder: '全部渠道',
    filterable: true,
    loading: channelsLoading.value,
    // 渠道编码来自后端字典（真实落库码），新增渠道后台加一条即可，无需改前端
    options: [{ label: '全部渠道', value: '' }, ...channelOptions.value],
  },
  {
    prop: 'clubId',
    label: '俱乐部',
    type: 'select',
    placeholder: '全部俱乐部',
    filterable: true,
    remote: true,
    clearable: true,
    remoteMethod: clubSource.search,
    onVisibleChange: clubSource.onVisibleChange,
    onEndReached: clubSource.onEndReached,
    loading: clubSource.loading.value,
    options: clubSource.options.value,
  },
  {
    prop: 'playerId',
    label: '打手',
    type: 'select',
    placeholder: '全部打手',
    filterable: true,
    remote: true,
    clearable: true,
    remoteMethod: playerSource.search,
    onVisibleChange: playerSource.onVisibleChange,
    onEndReached: playerSource.onEndReached,
    loading: playerSource.loading.value,
    options: playerSource.options.value,
  },
  {
    prop: 'specKeyword',
    label: '游戏/规格',
    type: 'select',
    placeholder: '输入游戏名、规格名或货架编号',
    filterable: true,
    remote: true,
    allowCreate: true,
    clearable: true,
    remoteMethod: specSource.search,
    onVisibleChange: specSource.onVisibleChange,
    onEndReached: specSource.onEndReached,
    loading: specSource.loading.value,
    options: specSource.options.value,
  },
  { prop: 'orderNo', label: '订单号', type: 'input', placeholder: '请输入平台订单号' },
]);

/* ===== 接口数据 ===== */
// 汇总（顶部卡片）与分渠道（表格）分别来自两个接口，同一组筛选参数
const summary = ref(null);
const channelList = ref([]);
const channelTotal = ref(null);
const loading = ref(false);
const summaryFailed = ref(false);
const channelsFailed = ref(false);

/** 汇总字段兜底：后端无数据时返回 0，这里再兜一层，避免卡片出现 NaN */
const EMPTY_SUMMARY = {
  orderAmount: 0, orderCount: 0, dispatchAmount: 0, platformProfit: 0, profitRate: 0,
  refundAmount: 0, refundCount: 0, refundRate: 0,
  playerShareAmount: 0, playerCount: 0, clubShareAmount: 0, clubCount: 0,
  expenseAmount: 0, expenseCount: 0,
  withdrawalAmount: 0, withdrawalSuccessAmount: 0, withdrawalProcessingAmount: 0, withdrawalFailedAmount: 0,
};

// 请求序列：翻筛选很快时只认最后一次返回，防止旧响应覆盖新结果
let requestSequence = 0;

// 接口响应太快时 loading 会一闪而过，看不出在查询；保证至少展示这么久
const MIN_LOADING_MS = 260;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function buildProfitParams() {
  const [start, end] = filter.timeRange || [];
  return {
    from: toRequestTime(start),
    to: toRequestTime(end, true),
    channelCode: filter.channelCode,
    clubId: filter.clubId,
    playerId: filter.playerId,
    specKeyword: filter.specKeyword,
    orderNo: filter.orderNo,
  };
}

async function fetchProfitData() {
  const current = ++requestSequence;
  const startedAt = Date.now();
  loading.value = true;
  summaryFailed.value = false;
  channelsFailed.value = false;
  const params = buildProfitParams();

  // 汇总与分渠道独立请求：任一接口失败只影响对应区块，另一区块照常展示，避免整页空白
  const summaryPromise = financeApi.profitSummary(params);
  const channelsPromise = financeApi.profitChannels(params);

  await Promise.allSettled([
    summaryPromise.then((result) => {
      if (current !== requestSequence) return;
      summary.value = result || { ...EMPTY_SUMMARY };
    }).catch(() => {
      // 错误提示由 request.js 统一弹出。
      // 保留上一次汇总值而不是归零：归零会让“平台收益 0”被误读为真实结果，
      // 卡片上以「未刷新」角标提示数据已过期。
      if (current !== requestSequence) return;
      summaryFailed.value = true;
    }),
    channelsPromise.then((result) => {
      if (current !== requestSequence) return;
      channelList.value = Array.isArray(result?.list) ? result.list : [];
      channelTotal.value = result?.total || null;
    }).catch(() => {
      if (current !== requestSequence) return;
      channelsFailed.value = true;
      channelList.value = [];
      channelTotal.value = null;
    }),
  ]);

  if (current === requestSequence) {
    const elapsed = Date.now() - startedAt;
    if (elapsed < MIN_LOADING_MS) await sleep(MIN_LOADING_MS - elapsed);
    // 等待期间若又发起了新查询，交由新查询收尾，避免提前关掉 loading
    if (current === requestSequence) loading.value = false;
  }
}

onMounted(() => {
  loadChannels();
  fetchProfitData();
});

/** 汇总指标：直接用接口返回值，页面不做二次推算，保证与后端口径一致 */
const totals = computed(() => summary.value || { ...EMPTY_SUMMARY });

const primaryCards = computed(() => [
  { key: 'orderAmount', title: '平台下单金额', value: totals.value.orderAmount, hint: `订单数：${totals.value.orderCount} 笔`, tone: 'primary' },
  { key: 'dispatchAmount', title: '派单金额', value: totals.value.dispatchAmount, hint: '打手分成 + 俱乐部分成 + 代练通派单价', tone: 'warning' },
  { key: 'platformProfit', title: '平台收益', value: totals.value.platformProfit, hint: '下单金额 − 派单金额 − 退款金额', tone: 'success' },
  { key: 'refundAmount', title: '退款金额', value: totals.value.refundAmount, hint: `退款率 ${percent(totals.value.refundRate)} · ${totals.value.refundCount} 笔`, tone: 'danger' },
]);

const secondaryCards = computed(() => [
  { key: 'playerShareAmount', title: '打手分成', value: totals.value.playerShareAmount, hint: `涉及 ${totals.value.playerCount} 名打手` },
  { key: 'clubShareAmount', title: '俱乐部分成', value: totals.value.clubShareAmount, hint: `涉及 ${totals.value.clubCount} 家俱乐部` },
  { key: 'expenseAmount', title: '平台加价支出', value: totals.value.expenseAmount, hint: `不含派单、退款与提现（${totals.value.expenseCount} 笔）` },
  {
    key: 'withdrawalAmount',
    title: '提现金额',
    value: totals.value.withdrawalAmount,
    hint: `成功 ${money(totals.value.withdrawalSuccessAmount)} · 处理中 ${money(totals.value.withdrawalProcessingAmount)} · 失败 ${money(totals.value.withdrawalFailedAmount)}`,
  },
]);

/**
 * 渠道汇总：每个渠道一行，末行合计。
 * 合计直接用后端 total，不把 list 各行相加，避免与汇总接口出现小数差异。
 */
const channelRows = computed(() => {
  const rows = channelList.value.map((item) => ({
    id: item.channelCode,
    channelCode: item.channelCode,
    channelName: item.channelName || item.channelCode,
    orderCount: item.orderCount || 0,
    orderAmount: item.orderAmount || 0,
    dispatchAmount: item.dispatchAmount || 0,
    playerShareAmount: item.playerShareAmount || 0,
    clubShareAmount: item.clubShareAmount || 0,
    platformProfit: item.platformProfit || 0,
    profitRate: item.profitRate || 0,
    refundAmount: item.refundAmount || 0,
    refundRate: item.refundRate || 0,
  }));

  if (channelTotal.value) {
    rows.push({
      id: 'total',
      isTotal: true,
      channelCode: channelTotal.value.channelCode || '',
      channelName: channelTotal.value.channelName || '合计',
      orderCount: channelTotal.value.orderCount || 0,
      orderAmount: channelTotal.value.orderAmount || 0,
      dispatchAmount: channelTotal.value.dispatchAmount || 0,
      playerShareAmount: channelTotal.value.playerShareAmount || 0,
      clubShareAmount: channelTotal.value.clubShareAmount || 0,
      platformProfit: channelTotal.value.platformProfit || 0,
      profitRate: channelTotal.value.profitRate || 0,
      refundAmount: channelTotal.value.refundAmount || 0,
      refundRate: channelTotal.value.refundRate || 0,
    });
  }
  return rows;
});

const channelColumns = [
  { key: 'channelName', title: '渠道', width: 100 },
  { key: 'orderCount', title: '订单数', width: 90 },
  { key: 'orderAmount', title: '下单金额(元)', width: 130 },
  { key: 'dispatchAmount', title: '派单金额(元)', width: 130 },
  { key: 'playerShareAmount', title: '打手分成(元)', width: 130 },
  { key: 'clubShareAmount', title: '俱乐部分成(元)', width: 140 },
  { key: 'platformProfit', title: '平台收益(元)', width: 130 },
  { key: 'profitRate', title: '收益率', width: 90 },
  { key: 'refundAmount', title: '退款金额(元)', width: 130 },
  { key: 'refundRate', title: '退款率', width: 90 },
];

function money(value) {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return number.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function percent(value) {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  return Number.isFinite(number) ? `${number.toFixed(2)}%` : '—';
}

function handleSearch(values) {
  Object.assign(filter, values);
  // 汇总与分渠道用同一组筛选条件，一次请求同时刷新卡片与表格
  fetchProfitData();
}

function handleReset() {
  Object.assign(filter, {
    timeRange: currentMonthRange(),
    channelCode: '',
    clubId: '',
    playerId: '',
    specKeyword: '',
    orderNo: '',
  });
  fetchProfitData();
}
</script>

<template>
  <div class="profit-page list-page">
    <header class="page-header">
      <div>
        <h1>经营收益</h1>
        <p>按渠道查看下单、派单、平台收益及打手/俱乐部分成</p>
      </div>
      <!-- <span class="api-live-badge">数据来源：经营收益接口 · 与后端汇总口径一致</span> -->
    </header>

    <SearchComponent
      :fields="searchFields"
      :initial-values="filter"
      :row-columns="3"
      :label-width="86"
      :confirm-reset="false"
      @search="handleSearch"
      @reset="handleReset"
    />

    <section
      class="summary-section"
      aria-label="经营收益汇总"
      v-loading="loading"
      element-loading-text="查询中..."
      element-loading-background="var(--bg-card)"
    >
      <div class="metric-grid metric-grid--primary">
        <article v-for="card in primaryCards" :key="card.key" class="metric-card" :class="`metric-card--${card.tone}`">
          <div class="metric-card__title">
            {{ card.title }}
            <!-- 汇总接口失败时保留上次数值，防止把 0 当成真实经营结果 -->
            <span v-if="summaryFailed" class="metric-stale-tag" title="汇总数据加载失败，当前为上次查询结果，请重新查询">未刷新</span>
          </div>
          <div class="metric-card__value">
            <template v-if="card.value !== null">¥{{ money(card.value) }}</template>
            <template v-else>—</template>
          </div>
          <div class="metric-card__hint">{{ card.hint }}</div>
        </article>
      </div>
      <div class="metric-grid metric-grid--secondary">
        <article v-for="card in secondaryCards" :key="card.key" class="metric-card metric-card--compact">
          <div class="metric-card__title">
            {{ card.title }}
            <span v-if="summaryFailed" class="metric-stale-tag" title="汇总数据加载失败，当前为上次查询结果，请重新查询">未刷新</span>
          </div>
          <div class="metric-card__value">
            <template v-if="card.value !== null">¥{{ money(card.value) }}</template>
            <template v-else>—</template>
          </div>
          <div class="metric-card__hint">{{ card.hint }}</div>
        </article>
      </div>
    </section>

    <section class="finance-section">
      <div class="section-heading">
        <div>
          <h2>分渠道经营情况</h2>
          <p>渠道按字典平级展示，合计行为当前筛选全量</p>
          <p class="channel-note">
            <span><strong>平台收益</strong>＝下单金额 − 派单金额 − 退款金额，即派单并扣除退款后平台真正留下的钱</span>
          </p>
        </div>
      </div>
      <DataTable
        :columns="channelColumns"
        :data="channelRows"
        :loading="loading"
        :show-pagination="false"
        :empty-text="channelsFailed ? '分渠道经营数据加载失败，请重试' : '暂无渠道经营数据'"
      >
        <template v-for="key in ['orderAmount', 'dispatchAmount', 'playerShareAmount', 'clubShareAmount', 'platformProfit', 'refundAmount']" :key="key" #[`cell-${key}`]="{ row }">
          <span :class="{ 'amount-success': key === 'platformProfit', 'amount-danger': key === 'refundAmount', 'total-cell': row.isTotal }">
            {{ money(row[key]) }}
          </span>
        </template>
        <template #cell-profitRate="{ row }">{{ percent(row.profitRate) }}</template>
        <template #cell-refundRate="{ row }"><span class="refund-rate">{{ percent(row.refundRate) }}</span></template>
        <template #cell-channelName="{ row }">
          <span :class="{ 'total-cell': row.isTotal }">{{ row.channelName }}</span>
        </template>
      </DataTable>
    </section>
  </div>
</template>

<style scoped>
.profit-page {
  min-height: 100%;
  box-sizing: border-box;
  padding-bottom: 20px;
  overflow-y: auto;
}

/* 本页内容较多，由页面整体纵向滚动；各区块不参与 flex 收缩，防止表格和卡片被压扁。 */
.profit-page > * { flex: 0 0 auto; }

.page-header,
.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.page-header { margin-bottom: 16px; }
.page-header h1,
.section-heading h2 { margin: 0; color: var(--text-main); font-size: 18px; }
.page-header p,
.section-heading p { margin: 6px 0 0; color: var(--text-sub); font-size: 13px; }

.api-live-badge {
  flex: 0 0 auto;
  padding: 6px 12px;
  border: 1px solid var(--primary-border, var(--border));
  border-radius: 999px;
  color: var(--primary);
  background: var(--bg-card);
  font-size: 12px;
}

.summary-section { margin-bottom: 16px; }
.metric-grid { display: grid; gap: 12px; }
.metric-grid--primary { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.metric-grid--secondary { grid-template-columns: repeat(4, minmax(0, 1fr)); margin-top: 12px; }

.metric-card {
  position: relative;
  min-width: 0;
  padding: 16px 18px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-card);
  overflow: hidden;
}
.metric-card::before {
  content: '';
  position: absolute;
  inset: 0 auto 0 0;
  width: 3px;
  background: var(--border);
}
.metric-card--primary::before { background: var(--primary); }
.metric-card--warning::before { background: #d97706; }
.metric-card--success::before { background: #0f9f6e; }
.metric-card--danger::before { background: #d92d20; }
.metric-card__title { color: var(--text-sub); font-size: 13px; }
.metric-stale-tag {
  margin-left: 8px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(245, 158, 11, 0.12);
  color: #b45309;
  font-size: 11px;
}
.metric-card__value { margin-top: 10px; color: var(--text-main); font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; }
.metric-card--success .metric-card__value { color: #0f9f6e; }
.metric-card--danger .metric-card__value { color: #d92d20; }
.metric-card__hint { margin-top: 8px; color: var(--text-sub); font-size: 12px; line-height: 1.5; }
.metric-card--compact .metric-card__value { font-size: 21px; }

.finance-section { margin-top: 16px; }
.section-heading { margin-bottom: 12px; }
.section-heading h2 { font-size: 16px; }
/* 表头口径说明：讲清平台收益是净额（已减退款），避免被理解成“下单减派单”的毛收益 */
.channel-note { display: flex; flex-wrap: wrap; gap: 6px 24px; font-size: 12px; line-height: 1.6; }
.channel-note strong { color: var(--text-main); font-weight: 600; }
.amount-success { color: #0f9f6e; font-weight: 600; }
.amount-danger { color: #d92d20; }
/* 退款率是比例指标，不做成红色，避免整张表被误读成异常 */
.refund-rate { color: var(--text-main); font-variant-numeric: tabular-nums; }
.total-cell { color: var(--text-main); font-weight: 700; }

@media (max-width: 1200px) {
  .metric-grid--primary,
  .metric-grid--secondary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 680px) {
  .metric-grid--primary,
  .metric-grid--secondary { grid-template-columns: 1fr; }
  .page-header,
  .section-heading { align-items: flex-start; flex-direction: column; }
}
</style>
