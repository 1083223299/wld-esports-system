<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { useToast } from '../../../composables/useToast';
import { voucherAuditReviewApi } from '../../../api/modules/voucherAuditReview';

const props = defineProps({
  auditId: { type: [String, Number], required: true },
});
const emit = defineEmits(['close', 'saved']);
const { show } = useToast();
const detail = ref(null);
const loading = ref(false);
const saving = ref(false);
const errorMessage = ref('');
const form = reactive({ reasonCode: '', note: '' });
let sequence = 0;

const item = computed(() => detail.value?.item);
const images = computed(() => {
  const data = detail.value;
  if (!data) return [];
  return [
    { label: '首图', url: data.coverUrl },
    { label: '尾图', url: data.endUrl },
    ...(Array.isArray(data.progressUrls) ? data.progressUrls.map((url, index) => ({ label: `进程图 ${index + 1}`, url })) : []),
  ].filter((image) => image.url);
});
const imageUrls = computed(() => images.value.map((image) => image.url));
const humanLabel = (value) => ({ PASSED: '已通过', REJECTED: '已驳回' }[value] || value || '—');
const aiLabel = (value) => ({ PASS: '通过', REJECT: '驳回', UNSURE: '存疑' }[value] || value || '—');
const confidence = (value) => value === null || value === undefined || value === '' || !Number.isFinite(Number(value))
  ? '—' : `${(Number(value) * 100).toFixed(1)}%`;

defineExpose({ item, saving, submitFeedback });

async function loadDetail() {
  const current = ++sequence;
  const auditId = String(props.auditId);
  loading.value = true;
  errorMessage.value = '';
  detail.value = null;
  try {
    const result = await voucherAuditReviewApi.detail(auditId);
    if (current !== sequence) return;
    if (!result?.item || !Array.isArray(result.reasonCodes)) throw new Error('校准详情返回的数据格式不正确');
    detail.value = result;
    form.reasonCode = result.item.feedbackReasonCode || '';
    form.note = result.item.feedbackNote || '';
  } catch (error) {
    if (current !== sequence) return;
    errorMessage.value = error?.status === 404 ? '记录不存在' : error?.status === 403 ? '无权限查看该记录' : (error?.message || '校准详情加载失败');
  } finally {
    if (current === sequence) loading.value = false;
  }
}

async function submitFeedback() {
  if (saving.value || !item.value) return;
  if (!form.reasonCode) return show('请选择分歧原因', 'warning');
  const note = form.note.trim();
  if (form.reasonCode === 'OTHER' && !note) return show('选择其他时请填写补充说明', 'warning');
  const current = sequence;
  const auditId = String(props.auditId);
  saving.value = true;
  try {
    const updated = await voucherAuditReviewApi.feedback(auditId, { reasonCode: form.reasonCode, note });
    if (current !== sequence) return;
    if (!updated || typeof updated !== 'object' || Array.isArray(updated)) throw new Error('反馈保存成功，但未返回更新后的记录，请刷新详情');
    detail.value.item = updated;
    form.reasonCode = updated.feedbackReasonCode || form.reasonCode;
    form.note = updated.feedbackNote ?? note;
    emit('saved', updated);
    show('分歧反馈已保存', 'success');
    emit('close');
  } catch (error) {
    if (!error?.requestNotified) show(error?.message || '分歧反馈保存失败', 'error');
  } finally {
    saving.value = false;
  }
}

watch(() => props.auditId, loadDetail, { immediate: true });
</script>

<template>
  <div class="review-detail">
    <div class="review-heading">
      <div><h2>订单 {{ item?.orderNo || '—' }}</h2><p v-if="item?.thirdOrderNo">三方单号：{{ item.thirdOrderNo }}</p></div>
      <span v-if="item" class="feedback-status" :class="{ done: item.feedbackStatus === 'DONE' }">{{ item.feedbackStatus === 'DONE' ? '已填写' : '待填写' }}</span>
    </div>
    <p v-if="loading" class="muted">正在加载详情…</p>
    <p v-else-if="errorMessage" class="review-error" role="alert">
      {{ errorMessage }}
      <button type="button" class="btn btn-link" @click="loadDetail">重试</button>
    </p>
    <template v-else-if="item">
      <section class="review-card">
        <h3>凭证图</h3>
        <div v-if="images.length" class="image-grid">
          <div v-for="(image, index) in images" :key="`${image.url}-${index}`" class="image-item">
            <el-image :src="image.url" :alt="image.label" fit="cover" :preview-src-list="imageUrls" :initial-index="index" preview-teleported />
            <span>{{ image.label }}</span>
          </div>
        </div>
        <p v-else class="muted">暂无凭证图片</p>
      </section>
      <div class="comparison">
        <section class="review-card">
          <h3>人工审核</h3>
          <dl><dt>结论</dt><dd>{{ humanLabel(item.humanOutcome) }}</dd><dt>驳回原因</dt><dd>{{ item.humanRejectReason || '—' }}</dd><dt>打手备注</dt><dd>{{ item.humanSubmitRemark || '—' }}</dd></dl>
        </section>
        <section class="review-card">
          <h3>AI 审核</h3>
          <dl><dt>结论</dt><dd>{{ aiLabel(item.aiVerdict) }}</dd><dt>置信度</dt><dd>{{ confidence(item.aiConfidence) }}</dd><dt>判断原因</dt><dd>{{ item.aiReason || '—' }}</dd><dt>识别角色</dt><dd>{{ item.aiSeenRole || '—' }}</dd><dt>模型</dt><dd>{{ item.model || '—' }}</dd></dl>
        </section>
      </div>
      <section class="review-card">
        <h3>分歧反馈</h3>
        <p class="muted">仅记录校准反馈，不会修改订单状态或人工审核结果。</p>
        <p v-if="item.feedbackStatus === 'DONE'" class="previous-feedback">已填写：{{ item.feedbackReasonLabel || item.feedbackReasonCode || '—' }}<template v-if="item.feedbackNote"> · {{ item.feedbackNote }}</template></p>
        <div class="form-row">
          <label for="feedback-reason">分歧原因</label>
          <el-select id="feedback-reason" v-model="form.reasonCode" placeholder="请选择分歧原因" :disabled="saving">
            <el-option v-for="reason in detail.reasonCodes" :key="reason.code" :label="reason.label" :value="reason.code" />
          </el-select>
        </div>
        <div class="form-row">
          <label for="feedback-note">补充说明{{ form.reasonCode === 'OTHER' ? '（必填）' : '' }}</label>
          <textarea id="feedback-note" v-model="form.note" rows="4" placeholder="请输入补充说明" :disabled="saving"></textarea>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.review-detail { display: grid; align-content: start; gap: 16px; max-height: min(72vh, 760px); overflow: auto; padding: 2px 6px 2px 2px; }
.review-heading { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
.review-heading h2 { margin: 0; font-size: 19px; color: var(--text-main); }
.review-heading p { margin: 6px 0 0; color: var(--text-sub); font-size: 13px; }
.feedback-status { flex: 0 0 auto; padding: 5px 10px; border-radius: 999px; background: var(--bg-hover); color: var(--warning, #d97706); font-size: 12px; font-weight: 600; }
.feedback-status.done { background: var(--success-soft, rgba(34, 160, 107, .12)); color: var(--success, #168a5b); }
.review-card { display: grid; align-content: start; gap: 14px; padding: 18px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-card); }
.review-card h3 { margin: 0; font-size: 15px; color: var(--text-main); }
.comparison { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
dl { display: grid; grid-template-columns: 90px minmax(0, 1fr); gap: 12px; margin: 0; font-size: 13px; }
dt, .muted { color: var(--text-sub); }
dd { margin: 0; color: var(--text-main); white-space: pre-wrap; overflow-wrap: anywhere; }
.muted, .previous-feedback { margin: 0; font-size: 13px; }
.previous-feedback { color: var(--text-main); white-space: pre-wrap; overflow-wrap: anywhere; }
.image-grid { display: flex; flex-wrap: wrap; gap: 12px; }
.image-item { display: grid; gap: 5px; font-size: 12px; color: var(--text-sub); }
.image-item .el-image { width: 120px; height: 100px; border-radius: 8px; border: 1px solid var(--border); }
.form-row { display: grid; gap: 6px; max-width: 700px; color: var(--text-main); font-size: 13px; }
.form-row textarea { width: 100%; padding: 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg-card); color: var(--text-main); resize: vertical; }
.review-error { color: var(--danger, #d92d20); }
</style>
