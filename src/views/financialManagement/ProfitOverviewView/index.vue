<script setup>
import { computed, reactive } from 'vue';
import DataTable from '../../../components/DataTable.vue';
import SearchComponent from '../../../components/SearchComponent/index.vue';
import { clubApi } from '../../../api/modules/club';
import { playerApi } from '../../../api/modules/player';
import { gameApi } from '../../../api/modules/game';
import { MOCK_PROFIT_CHANNELS, MOCK_PROFIT_PARTY_TOTALS } from '../mockFinanceData';
import { createRemoteOptions } from '../remoteOptions';

/**
 * 财务管理 > 经营收益
 * 当前为界面先行版本：接口尚未提供，不请求后端、不展示模拟金额。
 * 后续接入时保持同一组筛选条件驱动：顶部汇总、渠道汇总。
 * 订单收益明细暂不展示，后续需要时再单独接入。
 */

// 所有渠道平级展示；后续新增渠道直接追加，不归入“私域”等上层分类。
const CHANNEL_OPTIONS = [
  { label: '企微', value: 'WECOM' },
  { label: '微信', value: 'WECHAT' },
  { label: '支付宝', value: 'ALIPAY' },
  { label: '小红书', value: 'XIAOHONGSHU' },
  { label: '抖音', value: 'DOUYIN' },
  { label: '代练通', value: 'DAI_LIANTONG' },
];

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

const filter = reactive({
  timeRange: currentMonthRange(),
  channelCode: '',
  clubId: '',
  playerId: '',
  specKeyword: '',
  orderNo: '',
});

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
    options: [{ label: '全部渠道', value: '' }, ...CHANNEL_OPTIONS],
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

/** 金额累加统一保留两位小数，避免浮点误差让合计对不上 */
function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

/**
 * 本地演示数据：当前筛选渠道（空 = 全部）。
 * 汇总卡片、渠道汇总表、合计行都由这一份数据派生，保证三处金额始终一致。
 * 接口接入后改为 setChannelRows(接口返回) 即可。
 */
const activeChannels = computed(() => (
  filter.channelCode
    ? MOCK_PROFIT_CHANNELS.filter((item) => item.channelCode === filter.channelCode)
    : MOCK_PROFIT_CHANNELS
));

/** 汇总指标：逐渠道累加得出，不在页面里另写一套数字 */
const totals = computed(() => {
  const result = {
    orderAmount: 0,
    orderCount: 0,
    dispatchAmount: 0,
    platformProfit: 0,
    refundAmount: 0,
    refundCount: 0,
    playerShareAmount: 0,
    clubShareAmount: 0,
    expenseAmount: 0,
    expenseCount: 0,
    withdrawalAmount: 0,
    withdrawalSuccessAmount: 0,
    withdrawalProcessingAmount: 0,
    withdrawalFailedAmount: 0,
  };
  activeChannels.value.forEach((item) => {
    result.orderAmount += item.orderAmount;
    result.orderCount += item.orderCount;
    result.dispatchAmount += item.dispatchAmount;
    // 平台收益按“下单 - 派单 - 退款”净额累加，退款直接冲减收益
    result.platformProfit += item.platformProfitBeforeRefund - item.refundAmount;
    result.refundAmount += item.refundAmount;
    result.refundCount += item.refundCount;
    result.playerShareAmount += item.playerShareAmount;
    result.clubShareAmount += item.clubShareAmount;
    result.expenseAmount += item.expenseAmount;
    result.expenseCount += item.expenseCount;
    result.withdrawalAmount += item.withdrawalAmount;
    result.withdrawalSuccessAmount += item.withdrawalSuccessAmount;
    result.withdrawalProcessingAmount += item.withdrawalProcessingAmount;
    result.withdrawalFailedAmount += item.withdrawalFailedAmount;
  });
  Object.keys(result).forEach((key) => { result[key] = roundMoney(result[key]); });
  return result;
});

/** 打手/俱乐部数量：同一人可能跨渠道接单，全渠道时用去重后的人数，不能按渠道累加 */
const partyTotals = computed(() => {
  if (!filter.channelCode) return MOCK_PROFIT_PARTY_TOTALS;
  const current = activeChannels.value[0];
  return { playerCount: current?.playerCount || 0, clubCount: current?.clubCount || 0 };
});

const primaryCards = computed(() => [
  { key: 'orderAmount', title: '平台下单金额', value: totals.value.orderAmount, hint: `订单数：${totals.value.orderCount} 笔`, tone: 'primary' },
  { key: 'dispatchAmount', title: '派单金额', value: totals.value.dispatchAmount, hint: '打手与俱乐部分成的派单总额', tone: 'warning' },
  { key: 'platformProfit', title: '平台收益', value: totals.value.platformProfit, hint: '下单金额 − 派单金额 − 退款金额', tone: 'success' },
  { key: 'refundAmount', title: '退款金额', value: totals.value.refundAmount, hint: `退款率 ${percent(totals.value.orderAmount ? (totals.value.refundAmount / totals.value.orderAmount) * 100 : 0)} · ${totals.value.refundCount} 笔`, tone: 'danger' },
]);

const secondaryCards = computed(() => [
  { key: 'playerShareAmount', title: '打手分成', value: totals.value.playerShareAmount, hint: `涉及 ${partyTotals.value.playerCount} 名打手` },
  { key: 'clubShareAmount', title: '俱乐部分成', value: totals.value.clubShareAmount, hint: `涉及 ${partyTotals.value.clubCount} 家俱乐部` },
  { key: 'expenseAmount', title: '平台加价支出', value: totals.value.expenseAmount, hint: `不含派单、退款与提现（${totals.value.expenseCount} 笔）` },
  {
    key: 'withdrawalAmount',
    title: '提现金额',
    value: totals.value.withdrawalAmount,
    hint: `成功 ${money(totals.value.withdrawalSuccessAmount)} · 处理中 ${money(totals.value.withdrawalProcessingAmount)} · 失败 ${money(totals.value.withdrawalFailedAmount)}`,
  },
]);

/** 渠道汇总：每个渠道一行，末行为合计；选择单个渠道时合计即该渠道 */
const channelRows = computed(() => [
  ...activeChannels.value.map((item) => {
    // 平台收益扣掉本渠道退款，与顶部卡片、合计行保持同一口径
    const platformProfit = roundMoney(item.platformProfitBeforeRefund - item.refundAmount);
    return {
      id: item.channelCode,
      channelCode: item.channelCode,
      channelName: item.channelName,
      orderCount: item.orderCount,
      orderAmount: item.orderAmount,
      dispatchAmount: item.dispatchAmount,
      playerShareAmount: item.playerShareAmount,
      clubShareAmount: item.clubShareAmount,
      platformProfit,
      profitRate: item.orderAmount ? roundMoney((platformProfit / item.orderAmount) * 100) : 0,
      refundAmount: item.refundAmount,
      refundRate: item.orderAmount ? roundMoney((item.refundAmount / item.orderAmount) * 100) : 0,
    };
  }),
  {
    id: 'total',
    channelCode: '',
    channelName: '合计',
    orderCount: totals.value.orderCount,
    orderAmount: totals.value.orderAmount,
    dispatchAmount: totals.value.dispatchAmount,
    playerShareAmount: totals.value.playerShareAmount,
    clubShareAmount: totals.value.clubShareAmount,
    platformProfit: totals.value.platformProfit,
    profitRate: totals.value.orderAmount
      ? roundMoney((totals.value.platformProfit / totals.value.orderAmount) * 100)
      : 0,
    refundAmount: totals.value.refundAmount,
    refundRate: totals.value.orderAmount
      ? roundMoney((totals.value.refundAmount / totals.value.orderAmount) * 100)
      : 0,
  },
]);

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
  // 接口接入点：使用同一组筛选条件请求汇总与分渠道汇总数据。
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
}
</script>

<template>
  <div class="profit-page list-page">
    <header class="page-header">
      <div>
        <h1>经营收益</h1>
        <p>按渠道查看下单、派单、平台收益及打手/俱乐部分成</p>
      </div>
      <span class="api-pending" title="当前为本地演示数据，渠道、金额均为虚拟值；接口接入后按真实账务展示">界面预览 · 本地演示数据</span>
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

    <section class="summary-section" aria-label="经营收益汇总">
      <div class="metric-grid metric-grid--primary">
        <article v-for="card in primaryCards" :key="card.key" class="metric-card" :class="`metric-card--${card.tone}`">
          <div class="metric-card__title">{{ card.title }}</div>
          <div class="metric-card__value">
            <template v-if="card.value !== null">¥{{ money(card.value) }}</template>
            <template v-else>—</template>
          </div>
          <div class="metric-card__hint">{{ card.hint }}</div>
        </article>
      </div>
      <div class="metric-grid metric-grid--secondary">
        <article v-for="card in secondaryCards" :key="card.key" class="metric-card metric-card--compact">
          <div class="metric-card__title">{{ card.title }}</div>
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
          <p>企微 / 微信 / 支付宝 / 小红书 / 抖音 / 代练通等渠道平级对比，合计为当前筛选全量（演示数据按渠道口径生成）</p>
          <p class="channel-note">
            <span><strong>平台收益</strong>＝下单金额 − 派单金额 − 退款金额，即派单并扣除退款后平台真正留下的钱</span>
          </p>
        </div>
      </div>
      <DataTable
        :columns="channelColumns"
        :data="channelRows"
        :show-pagination="false"
        empty-text="暂无渠道经营数据"
      >
        <template v-for="key in ['orderAmount', 'dispatchAmount', 'playerShareAmount', 'clubShareAmount', 'platformProfit', 'refundAmount']" :key="key" #[`cell-${key}`]="{ row }">
          <span :class="{ 'amount-success': key === 'platformProfit', 'amount-danger': key === 'refundAmount', 'total-cell': row.id === 'total' }">
            {{ money(row[key]) }}
          </span>
        </template>
        <template #cell-profitRate="{ row }">{{ percent(row.profitRate) }}</template>
        <template #cell-refundRate="{ row }"><span class="refund-rate">{{ percent(row.refundRate) }}</span></template>
        <template #cell-channelName="{ row }">
          <span :class="{ 'total-cell': row.id === 'total' }">{{ row.channelName }}</span>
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

.api-pending {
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
