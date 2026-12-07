<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import AppModal from '../../../components/AppModal.vue';
import DataTable from '../../../components/DataTable.vue';
import SearchComponent from '../../../components/SearchComponent/index.vue';
import { clubApi } from '../../../api/modules/club';
import { playerApi } from '../../../api/modules/player';
import { financeApi } from '../../../api/modules/finance';
import { createRemoteOptions } from '../remoteOptions';

/**
 * 财务管理 > 资金支出
 * 接口：GET /api/admin/finance/fund-expenses（明细，服务端分页）、
 *       GET /api/admin/finance/fund-expenses/summary（汇总卡片）
 * - 业务类型：支出 EXPENSE / 退款 REFUND；空值表示全部
 * - 不含提现：提现已整体归口「提现明细」，本页不再展示，避免同一笔打款两处出现
 * - 渠道取自 GET /api/admin/finance/channels 字典（后端真实落库编码），不在前端写死
 * - 关联订单号 / 第三方单号可点击跳转订单列表定位原单（与钱包明细跳转逻辑一致）
 */

const router = useRouter();

/**
 * 跳转订单管理-订单列表定位原单。
 * 财务页 orderNo 存的是第三方渠道单号（如 DJ1795…），与钱包明细一致按 thirdOrderNo 筛选；
 * 少数纯平台订单号场景兜底走 orderNo 参数。
 */
function goOrder(row) {
  const thirdOrderNo = String(row?.thirdOrderNo || '').trim();
  const orderNo = String(row?.orderNo || '').trim();
  const queryNo = thirdOrderNo || orderNo;
  if (!queryNo) return;
  router.push({ path: '/orders/list', query: { thirdOrderNo: queryNo } });
}

const BIZ_TABS = [
  { label: '全部', value: '' },
  { label: '支出', value: 'EXPENSE' },
  { label: '退款', value: 'REFUND' },
];

// 渠道 Tab 由后端字典动态生成（真实落库编码），不归入“私域”等上层分类。
const channelTabs = ref([{ label: '全部渠道', value: '' }]);
const channelsLoading = ref(false);

async function loadChannels() {
  channelsLoading.value = true;
  try {
    const result = await financeApi.channels();
    const list = Array.isArray(result) ? result : [];
    channelTabs.value = [
      { label: '全部渠道', value: '' },
      // enabled 为布尔值时按启用状态过滤；后端未返回该字段则默认展示
      ...list
        .filter((item) => item && item.code && item.enabled !== false)
        .map((item) => ({ label: item.name || item.code, value: item.code })),
    ];
  } catch (e) {
    // 字典失败时只保留“全部渠道”，不影响正文数据查询
    channelTabs.value = [{ label: '全部渠道', value: '' }];
  } finally {
    channelsLoading.value = false;
  }
}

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
};

const STATUS_MAP = {
  SUCCESS: { text: '成功', className: 'status-success' },
  FAILED: { text: '失败', className: 'status-danger' },
  PROCESSING: { text: '处理中', className: 'status-warning' },
  HOLD: { text: '挂起', className: 'status-warning' },
};

/* ================= 渠道展示文案兜底 ================= */

/**
 * 渠道名兜底：后端对「不挂在销售渠道上的账变」返回 channelCode/channelName = MANUAL（英文码），
 * 当前命中的是平台加价支出。这类账变渠道字典里没有对应项，会导致表格出现 MANUAL 这种英文码。
 * 这里补一层中文映射，仅在后端返回英文码时生效；后端一旦返回中文名就以接口为准，不被覆盖。
 */
const CHANNEL_TEXT_FALLBACK = { MANUAL: '手工调整' };

/** 是否含中文（含汉字说明后端已给了可读名称） */
const hasChinese = (text) => /[\u4e00-\u9fa5]/.test(String(text || ''));

/**
 * 解析渠道展示文案：
 * 1. channelName 含中文 → 直接返回（后端文案优先，映射表不参与）
 * 2. channelName 是英文码 → 查映射表，如 MANUAL → 手工调整
 * 3. 映射表没有 → 保持后端原值，最后兜底 channelCode / '—'
 */
function channelText(row = {}) {
  const name = String(row.channelName || '').trim();
  const code = String(row.channelCode || '').trim();
  if (hasChinese(name)) return name;
  const key = (name || code).toUpperCase();
  return CHANNEL_TEXT_FALLBACK[key] || name || code || '—';
}

/** 是否属于兜底文案（用于弱化展示，和真实销售渠道区分） */
const isFallbackChannel = (row = {}) => {
  const name = String(row.channelName || '').trim();
  const code = String(row.channelCode || '').trim();
  if (hasChinese(name)) return false;
  return Boolean(CHANNEL_TEXT_FALLBACK[(name || code).toUpperCase()]);
};

const activeBizType = ref('');
const activeChannel = ref('');
// 已去掉发生时间筛选：按业务类型、渠道、俱乐部/打手、单号、状态即可定位资金记录
const filter = reactive({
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

/* ===== 接口数据（明细服务端分页 + 汇总卡片） ===== */
const page = ref(1);
const pageSize = ref(10);
const rows = ref([]);
const total = ref(0);
const amountTotal = ref(0);
const loading = ref(false);
const listFailed = ref(false);
const loadFailed = computed(() => listFailed.value);
const summaryFailed = ref(false);
const detailVisible = ref(false);
const selectedRow = ref(null);

/** 汇总卡片数据，接口未返回时全部按 0 兜底，避免出现 NaN */
const summary = ref({ expenseAmount: 0, expenseCount: 0, refundAmount: 0, refundCount: 0, currentAmountTotal: 0 });

// 请求序列：快速切 Tab / 翻页时只认最后一次返回，防止旧响应覆盖新结果
let requestSequence = 0;

// 接口响应太快时 loading 会一闪而过，看不出在查询；保证至少展示这么久
const MIN_LOADING_MS = 260;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function buildExpenseParams() {
  // 不传 from / to：已去掉时间范围筛选，后端按不限时间查询
  return {
    bizType: activeBizType.value,
    channelCode: activeChannel.value,
    clubId: filter.clubId,
    playerId: filter.playerId,
    orderNo: filter.orderNo,
    thirdOrderNo: filter.thirdOrderNo,
    status: filter.status,
  };
}

async function fetchExpenses() {
  const current = ++requestSequence;
  const startedAt = Date.now();
  loading.value = true;
  listFailed.value = false;
  summaryFailed.value = false;
  const params = buildExpenseParams();

  // 明细与汇总独立请求：任一接口失败只影响对应区块，另一区块照常展示
  const listPromise = financeApi.fundExpenses({ ...params, page: page.value, pageSize: pageSize.value });
  const summaryPromise = financeApi.fundExpensesSummary(params);

  await Promise.allSettled([
    listPromise.then((result) => {
      if (current !== requestSequence) return;
      rows.value = Array.isArray(result?.list) ? result.list : [];
      total.value = Number(result?.total) || 0;
      amountTotal.value = Number(result?.amountTotal) || 0;
    }).catch(() => {
      // 错误提示由 request.js 统一弹出，这里清空并标记失败，避免残留上一次筛选结果
      if (current !== requestSequence) return;
      listFailed.value = true;
      rows.value = [];
      total.value = 0;
      amountTotal.value = 0;
    }),
    summaryPromise.then((result) => {
      if (current !== requestSequence) return;
      summary.value = {
        expenseAmount: Number(result?.expenseAmount) || 0,
        expenseCount: Number(result?.expenseCount) || 0,
        refundAmount: Number(result?.refundAmount) || 0,
        refundCount: Number(result?.refundCount) || 0,
        currentAmountTotal: Number(result?.currentAmountTotal) || 0,
      };
    }).catch(() => {
      // 汇总失败时保留上一次卡片值不清零（避免误读成 0），仅由 request.js 提示错误
      if (current !== requestSequence) return;
      summaryFailed.value = true;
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
  fetchExpenses();
});

const summaryCards = computed(() => [
  { title: '支出合计', value: summary.value.expenseAmount, hint: `共 ${summary.value.expenseCount} 笔`, tone: 'warning' },
  { title: '退款合计', value: summary.value.refundAmount, hint: `共 ${summary.value.refundCount} 笔`, tone: 'danger' },
]);

/** 根据业务类型补充差异列，避免支出、退款所有字段同时堆在列表中。 */
const columns = computed(() => {
  const result = [
    { key: 'bizType', title: '业务类型', width: 90 },
    { key: 'channelName', title: '渠道', width: 90 },
    { key: 'amount', title: '金额(元)', width: 120 },
    { key: 'counterpartyName', title: '交易对象', width: 140 },
  ];

  result.push(
    { key: 'orderNo', title: activeBizType.value === 'REFUND' ? '原订单号' : '关联订单号', width: 170 },
    { key: 'thirdOrderNo', title: '第三方单号', width: 170 },
    { key: 'status', title: '状态', width: 90 },
  );

  if (activeBizType.value === 'EXPENSE') {
    result.push({ key: 'expenseTypeText', title: '支出类型', width: 120 });
  }

  result.push(
    { key: 'reason', title: '事由/原因', width: 180 },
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

/** 接口时间为 ISO 格式（yyyy-MM-ddTHH:mm:ss），展示时换成空格分隔，更符合后台习惯 */
function formatDisplayTime(value) {
  if (!value) return '—';
  return String(value).replace('T', ' ');
}

function resetData() {
  page.value = 1;
}

function switchBizType(value) {
  if (activeBizType.value === value) return;
  activeBizType.value = value;
  resetData();
  fetchExpenses();
}

function switchChannel(value) {
  if (activeChannel.value === value) return;
  activeChannel.value = value;
  resetData();
  fetchExpenses();
}

function handleSearch(values) {
  Object.assign(filter, values);
  resetData();
  fetchExpenses();
}

function handleReset() {
  Object.assign(filter, {
    clubId: '',
    playerId: '',
    orderNo: '',
    thirdOrderNo: '',
    status: '',
  });
  resetData();
  fetchExpenses();
}

function changePage(nextPage) {
  page.value = nextPage;
  fetchExpenses();
}

function changePageSize(size) {
  pageSize.value = size;
  page.value = 1;
  fetchExpenses();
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
        <p>集中核对运营支出与客户退款及其所属渠道；提现请到「提现明细」跟进</p>
      </div>
      <!-- <span class="api-live-badge">数据来源：资金支出接口 · 不含提现</span> -->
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
        <span v-if="channelsLoading" class="tab-hint">渠道加载中…</span>
        <div class="tab-group">
          <button
            v-for="item in channelTabs"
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

    <section
      class="summary-grid"
      aria-label="资金支出汇总"
      v-loading="loading"
      element-loading-text="查询中..."
      element-loading-background="var(--bg-card)"
    >
      <article v-for="card in summaryCards" :key="card.title" class="summary-card" :class="`summary-card--${card.tone}`">
        <div class="summary-card__title">
          {{ card.title }}
          <!-- 汇总接口失败时保留上次数值，防止误读为 0；用角标明确告知数据未刷新 -->
          <span v-if="summaryFailed" class="summary-stale-tag" title="汇总数据加载失败，当前为上次查询结果，请重新查询">未刷新</span>
        </div>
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
          <p>支出看事由与凭证，退款关联原订单；提现不在此展示</p>
        </div>
        <span class="current-filter">{{ BIZ_TYPE_MAP[activeBizType] || '全部类型' }} · {{ channelTabs.find((item) => item.value === activeChannel)?.label }}</span>
      </div>

      <DataTable
        :columns="columns"
        :data="rows"
        :total="total"
        :page="page"
        :page-size="pageSize"
        :loading="loading"
        :empty-text="loadFailed ? '资金支出数据加载失败，请重试' : '当前筛选条件下暂无资金记录'"
        @page-change="changePage"
        @page-size-change="changePageSize"
      >
        <template #cell-bizType="{ row }">
          <span class="biz-badge" :class="`biz-badge--${String(row.bizType || '').toLowerCase()}`">{{ BIZ_TYPE_MAP[row.bizType] || row.bizType || '—' }}</span>
        </template>
        <template #cell-amount="{ row }"><span class="amount-text">{{ money(row.amount) }}</span></template>
        <!-- 渠道名走后端文案；后端返回 MANUAL 这类英文码时兜底成中文并弱化显示 -->
        <template #cell-channelName="{ row }">
          <span :class="isFallbackChannel(row) ? 'channel-fallback' : ''">{{ channelText(row) }}</span>
        </template>
        <template #cell-status="{ row }">
          <span class="status-badge" :class="STATUS_MAP[row.status]?.className">{{ STATUS_MAP[row.status]?.text || row.status || '—' }}</span>
        </template>
        <template #cell-orderNo="{ row }">
          <a v-if="row.orderNo" class="order-link" href="javascript:;" :title="`${row.orderNo}\n点击跳转订单列表`" @click="goOrder(row)">{{ row.orderNo }}</a>
          <span v-else class="muted-text">—</span>
        </template>
        <template #cell-thirdOrderNo="{ row }">
          <a v-if="row.thirdOrderNo" class="order-link" href="javascript:;" :title="`${row.thirdOrderNo}\n点击跳转订单列表`" @click="goOrder(row)">{{ row.thirdOrderNo }}</a>
          <span v-else class="muted-text">—</span>
        </template>
        <template #cell-op="{ row }"><button class="link-button" type="button" @click="openDetail(row)">查看</button></template>
        <template #cell-occurredAt="{ row }">{{ formatDisplayTime(row.occurredAt) }}</template>
        <template #footer-extra>
          <span class="footer-total">当前筛选金额合计：<strong>¥{{ money(amountTotal) }}</strong></span>
        </template>
      </DataTable>
    </section>

    <AppModal v-model="detailVisible" title="资金明细详情" width="520px" :close-on-click-outside="true">
      <div v-if="selectedRow" class="expense-detail">
        <!-- 顶部概览：业务类型 + 渠道 + 金额放一起，一笔账的性质和数额一眼看清 -->
        <div class="expense-detail__hero" :class="selectedRow.bizType === 'REFUND' ? 'is-refund' : 'is-expense'">
          <div class="expense-detail__hero-meta">
            <span class="biz-chip">{{ BIZ_TYPE_MAP[selectedRow.bizType] || selectedRow.bizType || '—' }}</span>
            <span class="expense-detail__hero-channel">{{ channelText(selectedRow) }}</span>
          </div>
          <div class="expense-detail__hero-amount">¥{{ money(selectedRow.amount) }}</div>
        </div>

        <!-- 字段明细：两列排布，标签在上、值在下，避免老版左右顶到两端的松散感 -->
        <div class="expense-detail__grid">
          <div class="detail-item">
            <span class="detail-item__label">交易对象</span>
            <span class="detail-item__value">{{ selectedRow.counterpartyName || '—' }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-item__label">发生时间</span>
            <span class="detail-item__value">{{ formatDisplayTime(selectedRow.occurredAt) }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-item__label">关联订单号</span>
            <span class="detail-item__value mono">{{ selectedRow.orderNo || '—' }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-item__label">第三方单号</span>
            <span class="detail-item__value mono">{{ selectedRow.thirdOrderNo || '—' }}</span>
          </div>
          <div class="detail-item detail-item--full">
            <span class="detail-item__label">事由/原因</span>
            <span class="detail-item__value">{{ selectedRow.reason || '—' }}</span>
          </div>
        </div>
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

.api-live-badge {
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
.tab-hint { color: var(--text-sub); font-size: 12px; }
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

.summary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.summary-card { min-width: 0; padding: 14px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); }
.summary-card__title { color: var(--text-sub); font-size: 13px; }
.summary-stale-tag {
  margin-left: 8px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(245, 158, 11, 0.12);
  color: #b45309;
  font-size: 11px;
}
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
.status-success { color: #0f9f6e; background: rgba(15, 159, 110, 0.08); }
.status-warning { color: #b45309; background: rgba(245, 158, 11, 0.12); }
.status-danger { color: #d92d20; background: rgba(217, 45, 32, 0.08); }
.footer-total { color: var(--text-sub); font-size: 13px; }
.footer-total strong { color: var(--text-main); }
.link-button { padding: 0; border: 0; background: none; color: var(--primary); cursor: pointer; }
/* 单号跳转链接：与钱包明细保持一致的可点击样式，hover 出下划线 */
.order-link { color: #2563eb; cursor: pointer; text-decoration: none; }
.order-link:hover { text-decoration: underline; }
.muted-text { color: #c0c4cc; }
/* 兜底渠道文案（如「手工调整」）：弱化显示，避免被误认成真实销售渠道 */
.channel-fallback { color: var(--text-sub); }
.plain-button { min-width: 88px; height: 36px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card); color: var(--text-main); cursor: pointer; }

/* ---------- 资金明细详情弹窗 ---------- */
.expense-detail { display: flex; flex-direction: column; gap: 16px; }

/* 顶部概览条：左侧业务类型 + 渠道，右侧金额 */
.expense-detail__hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--bg-card);
}
.expense-detail__hero-meta { display: flex; align-items: center; gap: 8px; min-width: 0; }
.biz-chip { flex: 0 0 auto; padding: 2px 10px; border-radius: 999px; border: 1px solid transparent; font-size: 12px; line-height: 20px; }
/* 支出偏橙、退款偏红，靠颜色区分业务性质，不另外加图标 */
.expense-detail__hero.is-expense .biz-chip { color: #d97706; background: rgba(217, 119, 6, 0.12); border-color: rgba(217, 119, 6, 0.32); }
.expense-detail__hero.is-refund .biz-chip { color: #d92d20; background: rgba(217, 45, 32, 0.12); border-color: rgba(217, 45, 32, 0.3); }
.expense-detail__hero-channel { min-width: 0; color: var(--text-sub); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.expense-detail__hero-amount { flex: 0 0 auto; font-size: 22px; font-weight: 700; letter-spacing: 0.2px; font-variant-numeric: tabular-nums; }
.expense-detail__hero.is-expense .expense-detail__hero-amount { color: #d97706; }
.expense-detail__hero.is-refund .expense-detail__hero-amount { color: #d92d20; }

/* 字段两列：标签 12px 浅灰、值 13px 正文色，靠间距分隔，不再画整行分割线 */
.expense-detail__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 24px; }
.detail-item { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.detail-item--full { grid-column: 1 / -1; }
.detail-item__label { color: var(--text-sub); font-size: 12px; }
.detail-item__value { color: var(--text-main); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }
/* 订单号用等宽字体，长号逐位对齐更易核对 */
.detail-item__value.mono { font-family: ui-monospace, 'SFMono-Regular', Consolas, 'Liberation Mono', monospace; letter-spacing: 0.3px; word-break: break-all; font-size: 12.5px; }

@media (max-width: 720px) {
  .summary-grid { grid-template-columns: repeat(1, minmax(0, 1fr)); }
  .page-header,
  .section-heading,
  .filter-tabs__row { align-items: flex-start; flex-direction: column; }
  /* 窄屏下详情弹窗退回单列，避免两列挤压长单号 */
  .expense-detail__grid { grid-template-columns: minmax(0, 1fr); }
  .detail-item--full { grid-column: auto; }
}
</style>
