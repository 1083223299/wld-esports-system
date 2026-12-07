<script setup>
import { computed, reactive, ref } from 'vue';
import AppModal from '../../../components/AppModal.vue';
import DataTable from '../../../components/DataTable.vue';
import SearchComponent from '../../../components/SearchComponent/index.vue';
import { clubApi } from '../../../api/modules/club';
import { playerApi } from '../../../api/modules/player';
import { MOCK_FUND_RECORDS } from '../mockFinanceData';
import { createRemoteOptions } from '../remoteOptions';

/**
 * 财务管理 > 资金支出
 * 当前为界面先行版本：接口尚未提供，不请求后端、不展示模拟资金记录。
 * 业务类型：支出 EXPENSE / 退款 REFUND / 提现 WITHDRAWAL；空值表示全部。
 * 渠道平级展示：企微 / 微信 / 支付宝 / 小红书 / 抖音 / 代练通等；编码以后端最终字典为准。
 */

const BIZ_TABS = [
  { label: '全部', value: '' },
  { label: '支出', value: 'EXPENSE' },
  { label: '退款', value: 'REFUND' },
  { label: '提现', value: 'WITHDRAWAL' },
];

// 不归入“私域”分类；后续新增渠道与现有渠道平级追加。
const CHANNEL_TABS = [
  { label: '全部渠道', value: '' },
  { label: '企微', value: 'WECOM' },
  { label: '微信', value: 'WECHAT' },
  { label: '支付宝', value: 'ALIPAY' },
  { label: '小红书', value: 'XIAOHONGSHU' },
  { label: '抖音', value: 'DOUYIN' },
  { label: '代练通', value: 'DAI_LIANTONG' },
];

const STATUS_OPTIONS = [
  { label: '全部状态', value: '' },
  { label: '成功', value: 'SUCCESS' },
  { label: '失败', value: 'FAILED' },
  { label: '处理中', value: 'PROCESSING' },
  { label: '挂起', value: 'HOLD' },
];

const BIZ_TYPE_MAP = {
  EXPENSE: '支出',
  REFUND: '退款',
  WITHDRAWAL: '提现',
};

const STATUS_MAP = {
  SUCCESS: { text: '成功', className: 'status-success' },
  FAILED: { text: '失败', className: 'status-danger' },
  PROCESSING: { text: '处理中', className: 'status-warning' },
  HOLD: { text: '挂起', className: 'status-warning' },
};

function pad(value) {
  return String(value).padStart(2, '0');
}

function formatDate(date, endOfDay = false) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${endOfDay ? '23:59:59' : '00:00:00'}`;
}

function currentMonthRange() {
  const now = new Date();
  return [formatDate(new Date(now.getFullYear(), now.getMonth(), 1)), formatDate(now, true)];
}

const activeBizType = ref('');
const activeChannel = ref('');
const filter = reactive({
  timeRange: currentMonthRange(),
  clubId: '',
  playerId: '',
  orderNo: '',
  thirdOrderNo: '',
  status: '',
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

const searchFields = computed(() => [
  {
    prop: 'timeRange',
    label: '发生时间',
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
  { prop: 'orderNo', label: '关联订单号', type: 'input', placeholder: '请输入平台订单号' },
  { prop: 'thirdOrderNo', label: '第三方单号', type: 'input', placeholder: '请输入渠道订单号' },
  { prop: 'status', label: '状态', type: 'select', placeholder: '全部状态', options: STATUS_OPTIONS },
]);

/** 金额累加统一保留两位小数，避免浮点误差让合计对不上 */
function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

/**
 * 本地演示数据：按时间、渠道、交易对象、单号、状态过滤。
 * 业务类型不在这里过滤，汇总卡片要保持支出/退款/提现各类型的横向对比。
 */
const scopeRecords = computed(() => {
  const [start, end] = filter.timeRange || [];
  const orderNo = String(filter.orderNo || '').trim();
  const thirdOrderNo = String(filter.thirdOrderNo || '').trim();
  return MOCK_FUND_RECORDS.filter((row) => {
    if (activeChannel.value && row.channelCode !== activeChannel.value) return false;
    if (filter.status && row.status !== filter.status) return false;
    if (filter.clubId && Number(row.clubId) !== Number(filter.clubId)) return false;
    if (filter.playerId && Number(row.playerId) !== Number(filter.playerId)) return false;
    if (orderNo && !String(row.orderNo || '').includes(orderNo)) return false;
    if (thirdOrderNo && !String(row.thirdOrderNo || '').includes(thirdOrderNo)) return false;
    // 发生时间与筛选值同为 yyyy-MM-dd HH:mm:ss，可直接按字符串比较
    if (start && row.occurredAt < start) return false;
    if (end && row.occurredAt > end) return false;
    return true;
  });
});

/** 明细数据：再按顶部业务类型 Tab 过滤，决定表格内容与底部合计 */
const displayRecords = computed(() => (
  activeBizType.value
    ? scopeRecords.value.filter((row) => row.bizType === activeBizType.value)
    : scopeRecords.value
));

/** 当前筛选金额合计，与明细条数同口径 */
const displayAmountTotal = computed(() => (
  roundMoney(displayRecords.value.reduce((sum, row) => sum + row.amount, 0))
));

/** 汇总卡片指标：按业务类型分别累加存储 */
const summary = computed(() => {
  const result = {
    expenseAmount: 0,
    expenseCount: 0,
    refundAmount: 0,
    refundCount: 0,
    withdrawalSuccessAmount: 0,
    withdrawalProcessingAmount: 0,
    withdrawalFailedAmount: 0,
  };
  scopeRecords.value.forEach((row) => {
    if (row.bizType === 'EXPENSE') {
      result.expenseAmount += row.amount;
      result.expenseCount += 1;
    } else if (row.bizType === 'REFUND') {
      result.refundAmount += row.amount;
      result.refundCount += 1;
    } else if (row.bizType === 'WITHDRAWAL') {
      if (row.status === 'SUCCESS') result.withdrawalSuccessAmount += row.amount;
      else if (row.status === 'FAILED') result.withdrawalFailedAmount += row.amount;
      else result.withdrawalProcessingAmount += row.amount;
    }
  });
  Object.keys(result).forEach((key) => { result[key] = roundMoney(result[key]); });
  return result;
});

const summaryCards = computed(() => [
  { title: '支出合计', value: summary.value.expenseAmount, hint: `共 ${summary.value.expenseCount} 笔`, tone: 'warning' },
  { title: '退款合计', value: summary.value.refundAmount, hint: `共 ${summary.value.refundCount} 笔`, tone: 'danger' },
  { title: '提现成功', value: summary.value.withdrawalSuccessAmount, hint: '已成功打款金额', tone: 'success' },
  { title: '处理中金额', value: summary.value.withdrawalProcessingAmount, hint: '提现处理中 / 挂起', tone: 'warning' },
  { title: '失败金额', value: summary.value.withdrawalFailedAmount, hint: '打款失败需核查原因', tone: 'danger' },
]);

const total = computed(() => displayRecords.value.length);

/** 本地分页：接口接入前在前端切片，接入后改为服务端分页 */
const pagedRows = computed(() => {
  const start = (page.value - 1) * pageSize.value;
  return displayRecords.value.slice(start, start + pageSize.value);
});

const page = ref(1);
const pageSize = ref(10);
const detailVisible = ref(false);
const selectedRow = ref(null);

/** 根据业务类型补充差异列，避免支出、退款、提现所有字段同时堆在列表中。 */
const columns = computed(() => {
  const result = [
    { key: 'bizType', title: '业务类型', width: 90 },
    { key: 'channelName', title: '渠道', width: 90 },
    { key: 'amount', title: '金额(元)', width: 120 },
    { key: 'counterpartyName', title: '交易对象', width: 140 },
  ];

  if (activeBizType.value === 'WITHDRAWAL') {
    result.push({ key: 'receiverAccount', title: '收款账户', width: 160 });
  }

  result.push(
    { key: 'orderNo', title: activeBizType.value === 'REFUND' ? '原订单号' : '关联订单号', width: 170 },
    { key: 'thirdOrderNo', title: '第三方单号', width: 170 },
    { key: 'status', title: '状态', width: 90 },
  );

  if (activeBizType.value === 'EXPENSE') {
    result.push({ key: 'expenseTypeText', title: '支出类型', width: 120 });
  }

  result.push(
    { key: 'reason', title: activeBizType.value === 'WITHDRAWAL' ? '失败原因' : '事由/原因', width: 180 },
    { key: 'occurredAt', title: '发生时间', width: 165 },
    { key: 'op', title: '操作', width: 80 },
  );
  return result;
});

function money(value) {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return number.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function resetData() {
  page.value = 1;
}

function switchBizType(value) {
  if (activeBizType.value === value) return;
  activeBizType.value = value;
  resetData();
  // 接口接入点：bizType 为空表示全部，其余值直接传后端。
}

function switchChannel(value) {
  if (activeChannel.value === value) return;
  activeChannel.value = value;
  resetData();
  // 接口接入点：channelCode 与业务类型、搜索条件一起传递。
}

function handleSearch(values) {
  Object.assign(filter, values);
  resetData();
  // 接口接入点：clubId / playerId 与业务类型、渠道、时间等条件一起传给后端。
}

function handleReset() {
  Object.assign(filter, {
    timeRange: currentMonthRange(),
    clubId: '',
    playerId: '',
    orderNo: '',
    thirdOrderNo: '',
    status: '',
  });
  resetData();
}

function changePage(nextPage) {
  page.value = nextPage;
  // 接口接入后重新请求当前页，不在前端对全量数据做假分页。
}

function changePageSize(size) {
  pageSize.value = size;
  page.value = 1;
  // 接口接入后从第一页重新查询。
}

function openDetail(row) {
  selectedRow.value = row;
  detailVisible.value = true;
}
</script>

<template>
  <div class="expense-page list-page">
    <header class="page-header">
      <div>
        <h1>资金支出</h1>
        <p>集中核对支出、退款、提现及其所属渠道；提现不重复计入经营成本</p>
      </div>
      <span class="api-pending" title="当前为本地演示数据，资金记录与金额均为虚拟值；接口接入后按真实账务展示">界面预览 · 本地演示数据</span>
    </header>

    <section class="filter-tabs" aria-label="资金类型与渠道筛选">
      <div class="filter-tabs__row">
        <span class="filter-tabs__label">业务类型</span>
        <div class="tab-group">
          <button
            v-for="item in BIZ_TABS"
            :key="item.value || 'all'"
            type="button"
            :class="['tab-button', { active: activeBizType === item.value }]"
            @click="switchBizType(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
      <div class="filter-tabs__row">
        <span class="filter-tabs__label">渠道</span>
        <div class="tab-group">
          <button
            v-for="item in CHANNEL_TABS"
            :key="item.value || 'all'"
            type="button"
            :class="['tab-button', { active: activeChannel === item.value }]"
            @click="switchChannel(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
    </section>

    <section class="summary-grid" aria-label="资金支出汇总">
      <article v-for="card in summaryCards" :key="card.title" class="summary-card" :class="`summary-card--${card.tone}`">
        <div class="summary-card__title">{{ card.title }}</div>
        <div class="summary-card__value">
          <template v-if="card.value !== null">¥{{ money(card.value) }}</template>
          <template v-else>—</template>
        </div>
        <div class="summary-card__hint">{{ card.hint }}</div>
      </article>
    </section>

    <SearchComponent
      :fields="searchFields"
      :initial-values="filter"
      :row-columns="3"
      :label-width="90"
      :confirm-reset="false"
      @search="handleSearch"
      @reset="handleReset"
    />

    <section class="expense-list">
      <div class="section-heading">
        <div>
          <h2>资金明细</h2>
          <p>支出看事由与凭证，退款关联原订单，提现查看收款账户及失败原因</p>
        </div>
        <span class="current-filter">{{ BIZ_TYPE_MAP[activeBizType] || '全部类型' }} · {{ CHANNEL_TABS.find((item) => item.value === activeChannel)?.label }}</span>
      </div>

      <DataTable
        :columns="columns"
        :data="pagedRows"
        :total="total"
        :page="page"
        :page-size="pageSize"
        empty-text="资金支出接口接入后展示明细"
        @page-change="changePage"
        @page-size-change="changePageSize"
      >
        <template #cell-bizType="{ row }">
          <span class="biz-badge" :class="`biz-badge--${String(row.bizType || '').toLowerCase()}`">{{ BIZ_TYPE_MAP[row.bizType] || row.bizType || '—' }}</span>
        </template>
        <template #cell-amount="{ row }"><span class="amount-text">{{ money(row.amount) }}</span></template>
        <template #cell-status="{ row }">
          <span class="status-badge" :class="STATUS_MAP[row.status]?.className">{{ STATUS_MAP[row.status]?.text || row.status || '—' }}</span>
        </template>
        <template #cell-op="{ row }"><button class="link-button" type="button" @click="openDetail(row)">查看</button></template>
        <template #footer-extra>
          <span class="footer-total">当前筛选金额合计：<strong>¥{{ money(displayAmountTotal) }}</strong></span>
        </template>
      </DataTable>
    </section>

    <AppModal v-model="detailVisible" title="资金明细详情" width="560px" :close-on-click-outside="true">
      <div v-if="selectedRow" class="expense-detail">
        <div class="expense-detail__row"><span>业务类型</span><strong>{{ BIZ_TYPE_MAP[selectedRow.bizType] || selectedRow.bizType || '—' }}</strong></div>
        <div class="expense-detail__row"><span>所属渠道</span><span>{{ selectedRow.channelName || '—' }}</span></div>
        <div class="expense-detail__row"><span>金额</span><strong class="amount-text">¥{{ money(selectedRow.amount) }}</strong></div>
        <div class="expense-detail__row"><span>交易对象</span><span>{{ selectedRow.counterpartyName || '—' }}</span></div>
        <div class="expense-detail__row"><span>关联订单号</span><span>{{ selectedRow.orderNo || '—' }}</span></div>
        <div class="expense-detail__row"><span>第三方单号</span><span>{{ selectedRow.thirdOrderNo || '—' }}</span></div>
        <div v-if="selectedRow.receiverAccount" class="expense-detail__row"><span>收款账户</span><span>{{ selectedRow.receiverAccount }}</span></div>
        <div class="expense-detail__row"><span>事由/原因</span><span>{{ selectedRow.reason || '—' }}</span></div>
        <div class="expense-detail__row"><span>发生时间</span><span>{{ selectedRow.occurredAt || '—' }}</span></div>
      </div>
      <template #footer><button class="plain-button" type="button" @click="detailVisible = false">关闭</button></template>
    </AppModal>
  </div>
</template>

<style scoped>
.expense-page {
  min-height: 100%;
  box-sizing: border-box;
  padding-bottom: 20px;
  overflow-y: auto;
}

/* 页面整体纵向滚动；各区块保持自然高度，避免窗口较矮时筛选区和表格被压缩。 */
.expense-page > * { flex: 0 0 auto; }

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

.filter-tabs {
  margin-bottom: 14px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-card);
}
.filter-tabs__row { display: flex; align-items: center; gap: 14px; }
.filter-tabs__row + .filter-tabs__row { margin-top: 10px; }
.filter-tabs__label { flex: 0 0 56px; color: var(--text-sub); font-size: 13px; }
.tab-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tab-button {
  min-width: 72px;
  height: 32px;
  padding: 0 15px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: transparent;
  color: var(--text-sub);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.18s ease;
}
.tab-button.active { border-color: var(--primary); background: var(--primary); color: var(--text-invert); }

.summary-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.summary-card { min-width: 0; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); }
.summary-card__title { color: var(--text-sub); font-size: 13px; }
.summary-card__value { margin-top: 9px; color: var(--text-main); font-size: 23px; font-weight: 700; font-variant-numeric: tabular-nums; }
.summary-card__hint { margin-top: 7px; color: var(--text-sub); font-size: 12px; }
.summary-card--danger .summary-card__value { color: #d92d20; }
.summary-card--success .summary-card__value { color: #0f9f6e; }
.summary-card--warning .summary-card__value { color: #d97706; }

.expense-list { margin-top: 16px; }
.section-heading { margin-bottom: 12px; }
.section-heading h2 { font-size: 16px; }
.current-filter { flex: 0 0 auto; color: var(--primary); font-size: 13px; }
.amount-text { color: #d92d20; font-weight: 600; font-variant-numeric: tabular-nums; }
.biz-badge,
.status-badge { display: inline-flex; align-items: center; padding: 3px 9px; border-radius: 999px; font-size: 12px; white-space: nowrap; }
.biz-badge { color: var(--text-sub); background: var(--bg-hover); }
.biz-badge--expense { color: #b45309; background: rgba(245, 158, 11, 0.12); }
.biz-badge--refund { color: #d92d20; background: rgba(217, 45, 32, 0.08); }
.biz-badge--withdrawal { color: #2563eb; background: rgba(37, 99, 235, 0.1); }
.status-success { color: #0f9f6e; background: rgba(15, 159, 110, 0.08); }
.status-warning { color: #b45309; background: rgba(245, 158, 11, 0.12); }
.status-danger { color: #d92d20; background: rgba(217, 45, 32, 0.08); }
.footer-total { color: var(--text-sub); font-size: 13px; }
.footer-total strong { color: var(--text-main); }
.link-button { padding: 0; border: 0; background: none; color: var(--primary); cursor: pointer; }
.plain-button { min-width: 88px; height: 36px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card); color: var(--text-main); cursor: pointer; }
.expense-detail__row { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; padding: 12px 0; border-bottom: 1px solid var(--border-faint, var(--border)); color: var(--text-main); font-size: 13px; }
.expense-detail__row > span:first-child { flex: 0 0 84px; color: var(--text-sub); }
.expense-detail__row > span:last-child { text-align: right; overflow-wrap: anywhere; }

@media (max-width: 1280px) {
  .summary-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@media (max-width: 720px) {
  .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .page-header,
  .section-heading,
  .filter-tabs__row { align-items: flex-start; flex-direction: column; }
}
</style>
