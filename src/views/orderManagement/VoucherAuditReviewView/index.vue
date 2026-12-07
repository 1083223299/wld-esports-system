<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import AppModal from '../../../components/AppModal.vue';
import DataTable from '../../../components/DataTable.vue';
import SearchComponent from '../../../components/SearchComponent/index.vue';
import { gameApi } from '../../../api/modules/game';
import { voucherAuditReviewApi } from '../../../api/modules/voucherAuditReview';
import ReviewDetail from './detail.vue';

const filter = reactive({ mismatchType: '', feedbackStatus: '', gameId: '', keyword: '' });
const games = ref([]);
const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const items = ref([]);
const loading = ref(false);
const listError = ref('');
const detailVisible = ref(false);
const selectedAuditId = ref(null);
const reviewDetailRef = ref(null);
let sequence = 0;

const fields = computed(() => [
  { prop: 'mismatchType', label: '分歧类型', type: 'select', placeholder: '全部', options: [
    { label: '人拒/机过', value: 'HUMAN_REJECT_AI_PASS' },
    { label: '人过/机拒', value: 'HUMAN_PASS_AI_REJECT' },
    { label: 'AI 未决', value: 'AI_UNSURE' },
  ] },
  { prop: 'feedbackStatus', label: '反馈状态', type: 'select', placeholder: '全部', options: [
    { label: '待填写', value: 'PENDING' }, { label: '已填写', value: 'DONE' },
  ] },
  { prop: 'gameId', label: '游戏', type: 'select', placeholder: '全部游戏', options: games.value },
  { prop: 'keyword', label: '关键词', type: 'input', placeholder: '订单号 / 三方单号 / 规格 / 角色' },
]);

const columns = [
  { key: 'order', title: '订单号', width: 200, wrap: true },
  { key: 'game', title: '游戏 / 规格', width: 180, wrap: true },
  { key: 'roleName', title: '角色' },
  { key: 'mismatch', title: '分歧' },
  { key: 'human', title: '人工' },
  { key: 'ai', title: 'AI' },
  { key: 'aiReason', title: 'AI 原因', width: 220, wrap: true },
  { key: 'humanRejectReason', title: '人工驳回原因', width: 180, wrap: true },
  { key: 'feedback', title: '反馈' },
  { key: 'op', title: '操作', width: 80 },
];

const humanLabel = (value) => ({ PASSED: '已通过', REJECTED: '已驳回' }[value] || value || '—');
const aiLabel = (value) => ({ PASS: '通过', REJECT: '驳回', UNSURE: '存疑' }[value] || value || '—');
const confidence = (value) => value === null || value === undefined || value === '' || !Number.isFinite(Number(value))
  ? '—' : `${(Number(value) * 100).toFixed(1)}%`;

async function loadList() {
  const current = ++sequence;
  loading.value = true;
  listError.value = '';
  try {
    const result = await voucherAuditReviewApi.list({ ...filter, page: page.value, pageSize: pageSize.value });
    if (current !== sequence) return;
    if (!Array.isArray(result?.items) || !Number.isFinite(Number(result?.total))) {
      throw new Error('校准列表返回的数据格式不正确');
    }
    items.value = result.items;
    total.value = Number(result.total);
  } catch (error) {
    if (current !== sequence) return;
    listError.value = error?.message || '校准列表加载失败';
  } finally {
    if (current === sequence) loading.value = false;
  }
}

async function loadGames() {
  try {
    const result = await gameApi.list({ page: 1, pageSize: 100 });
    games.value = result.list.map((game) => ({ label: game.name, value: game.id }));
  } catch {
    // 请求错误由 request.js 提示。
  }
}

function search(values) {
  Object.assign(filter, values);
  page.value = 1;
  loadList();
}

function reset() {
  Object.assign(filter, { mismatchType: '', feedbackStatus: '', gameId: '', keyword: '' });
  page.value = 1;
  loadList();
}

function openDetail(row) {
  if (row.auditId == null) return;
  selectedAuditId.value = row.auditId;
  detailVisible.value = true;
}

function updateFeedback(updated) {
  const index = items.value.findIndex((entry) => String(entry.auditId) === String(updated.auditId));
  if (index >= 0) Object.assign(items.value[index], updated);
}

onMounted(() => { loadList(); loadGames(); });
</script>

<template>
  <div class="list-page">
    <SearchComponent :fields="fields" :initial-values="filter" :row-columns="4" @search="search" @reset="reset" />
    <p v-if="listError" class="review-error" role="alert">{{ listError }} <button type="button" class="btn btn-link" @click="loadList">重试</button></p>
    <DataTable :columns="columns" :data="items" :loading="loading" :total="total" :page="page" :page-size="pageSize"
      :empty-text="listError ? '列表加载失败，请重试。' : '暂无分歧单。需先跑影子审核，且仅展示 AI 与人工不一致的单。'"
      @page-change="(value) => { page = value; loadList(); }"
      @page-size-change="(value) => { pageSize = value; page = 1; loadList(); }">
      <template #cell-order="{ row }">
        <div>{{ row.orderNo || '—' }}</div><small v-if="row.thirdOrderNo">{{ row.thirdOrderNo }}</small>
      </template>
      <template #cell-game="{ row }"><div>{{ row.gameName || '—' }}</div><small>{{ row.itemName || '—' }}</small></template>
      <template #cell-mismatch="{ row }"><span class="mismatch" :class="row.mismatchType">{{ row.mismatchLabel || row.mismatchType || '—' }}</span></template>
      <template #cell-human="{ row }">{{ humanLabel(row.humanOutcome) }}</template>
      <template #cell-ai="{ row }">{{ aiLabel(row.aiVerdict) }} · {{ confidence(row.aiConfidence) }}</template>
      <template #cell-aiReason="{ row }"><span class="reason" :title="row.aiReason || ''">{{ row.aiReason || '—' }}</span></template>
      <template #cell-humanRejectReason="{ row }"><span :title="row.humanRejectReason || ''">{{ row.humanRejectReason || '—' }}</span></template>
      <template #cell-feedback="{ row }">{{ ({ PENDING: '待填写', DONE: '已填写' })[row.feedbackStatus] || row.feedbackStatus || '—' }}</template>
      <template #cell-op="{ row }"><button v-if="row.auditId != null" class="btn btn-link review-action" type="button" @click="openDetail(row)">处理</button><span v-else>—</span></template>
    </DataTable>
    <AppModal
      v-model="detailVisible"
      title="凭证审核校准详情"
      width="760px"
      :close-on-click-outside="true"
    >
      <ReviewDetail ref="reviewDetailRef" v-if="detailVisible" :audit-id="selectedAuditId" @close="detailVisible = false" @saved="updateFeedback" />
      <template #footer>
        <div class="review-modal-actions">
          <button
            v-if="reviewDetailRef?.item"
            class="btn btn-primary"
            type="button"
            :disabled="reviewDetailRef.saving"
            @click="reviewDetailRef.submitFeedback()"
          >
            {{ reviewDetailRef.saving ? '保存中…' : '保存反馈' }}
          </button>
          <button class="btn btn-plain" type="button" @click="detailVisible = false">关闭</button>
        </div>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
small { display: block; color: var(--text-sub); margin-top: 4px; }
.review-error { color: var(--danger, #d92d20); }
.review-action { padding: 5px 10px; border-radius: 7px; font-size: 12px; font-weight: 600; white-space: nowrap; }
.review-action:hover { background: var(--primary-faint); filter: none; }
.review-action:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.review-modal-actions { display: flex; justify-content: flex-end; gap: 10px; width: 100%; }
.mismatch { display: inline-block; padding: 3px 8px; border-radius: 6px; background: var(--bg-hover); color: var(--text-sub); white-space: nowrap; }
.mismatch.HUMAN_REJECT_AI_PASS { color: var(--danger, #d92d20); }
.mismatch.HUMAN_PASS_AI_REJECT { color: var(--warning, #d97706); }
.reason { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
</style>
