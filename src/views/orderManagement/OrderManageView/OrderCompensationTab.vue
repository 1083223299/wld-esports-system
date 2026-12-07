<script setup>
import { onBeforeUnmount, reactive, ref } from 'vue';
import { fileApi } from '../../../api/modules/file';
import { orderApi } from '../../../api/modules/order';
import { useToast } from '../../../composables/useToast';

const props = defineProps({
  row: { type: Object, required: true },
});
const emit = defineEmits(['success']);

const { show } = useToast();
const submitting = ref(false);
const proofs = ref([]);
const form = reactive({ amount: '', reason: '' });
const previewUrls = ref([]);

function syncPreviewUrls() {
  previewUrls.value = proofs.value.map((proof) => proof.preview);
}

function clearProofs() {
  proofs.value.forEach((proof) => URL.revokeObjectURL(proof.preview));
  proofs.value = [];
  previewUrls.value = [];
}

function addProofs(files) {
  const selectedFiles = Array.from(files || []);
  const images = selectedFiles.filter((file) => file.type.startsWith('image/'));
  if (images.length !== selectedFiles.length) show('非图片文件已忽略', 'warning');
  const remaining = Math.max(0, 20 - proofs.value.length);
  if (images.length > remaining) show('补偿凭证最多上传20张，超出部分已忽略', 'warning');
  proofs.value.push(...images.slice(0, remaining).map((file) => ({
    file,
    preview: URL.createObjectURL(file),
  })));
  syncPreviewUrls();
}

function changeProofs(event) {
  addProofs(event.target.files);
  event.target.value = '';
}

function pasteProofs(event) {
  const files = Array.from(event.clipboardData?.items || [])
    .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
    .map((item) => item.getAsFile())
    .filter(Boolean);
  if (!files.length) return;
  event.preventDefault();
  addProofs(files);
}

function dropProofs(event) {
  addProofs(event.dataTransfer?.files);
}

function removeProof(index) {
  const [proof] = proofs.value.splice(index, 1);
  if (proof) URL.revokeObjectURL(proof.preview);
  syncPreviewUrls();
}

async function submit() {
  if (submitting.value) return;
  const amountText = String(form.amount).trim();
  const amount = Number(amountText);
  if (!amountText || !Number.isFinite(amount) || amount <= 0) {
    return show('请输入大于0的补偿金额', 'warning');
  }
  const reason = String(form.reason || '').trim();
  if (!reason) return show('请填写补偿原因', 'warning');
  if (reason.length > 200) return show('补偿原因最多200字', 'warning');

  submitting.value = true;
  try {
    const evidenceUrls = [];
    for (const proof of proofs.value) {
      const result = await fileApi.upload(proof.file);
      if (!result?.url) return show('补偿凭证上传未返回图片地址，请重试', 'error');
      evidenceUrls.push(result.url);
    }
    await orderApi.compensation(props.row.id, {
      amount,
      reason,
      ...(evidenceUrls.length ? { evidenceUrls } : {}),
    });
    show('补偿登记成功（仅记录，不改变订单金额或钱包）', 'success');
    Object.assign(form, { amount: '', reason: '' });
    clearProofs();
    emit('success', props.row.id);
  } catch {
    /* 错误提示由 request.js 统一弹出 */
  } finally {
    submitting.value = false;
  }
}

onBeforeUnmount(clearProofs);
</script>

<template>
  <div class="order-compensation-tab">
    <p class="compensation-note">补偿登记仅作流水记录，不会调整订单金额、打手钱包或渠道退款。</p>
    <div class="compensation-form-row">
      <label class="required" for="compensation-amount">补偿金额（元）</label>
      <input id="compensation-amount" v-model="form.amount" type="number" min="0" step="0.01" placeholder="请输入大于0的金额" :disabled="submitting" />
    </div>
    <div class="compensation-form-row">
      <label class="required" for="compensation-reason">补偿原因</label>
      <textarea id="compensation-reason" v-model="form.reason" rows="3" maxlength="200" placeholder="请输入补偿原因，最多200字" :disabled="submitting"></textarea>
      <div class="compensation-char-count">{{ form.reason.length }}/200</div>
    </div>
    <div class="compensation-form-row">
      <label>图片凭证</label>
      <div
        class="compensation-proof-upload"
        tabindex="0"
        role="group"
        aria-label="补偿图片凭证，可选择、粘贴或拖入图片"
        @paste="pasteProofs"
        @dragover.prevent
        @drop.prevent.stop="dropProofs"
      >
        <div v-if="proofs.length" class="compensation-proof-grid">
          <div v-for="(proof, index) in proofs" :key="proof.preview" class="compensation-proof-item">
            <el-image
              :src="proof.preview"
              :alt="`补偿凭证 ${index + 1}`"
              fit="cover"
              :preview-src-list="previewUrls"
              :initial-index="index"
              preview-teleported
            />
            <button type="button" class="compensation-proof-remove" :aria-label="`删除第 ${index + 1} 张补偿凭证`" title="删除图片" :disabled="submitting" @click="removeProof(index)">×</button>
          </div>
          <label v-if="proofs.length < 20" class="compensation-proof-add">
            <span aria-hidden="true">＋</span>
            <span>添加图片</span>
            <input type="file" accept="image/*" multiple hidden :disabled="submitting" @change="changeProofs" />
          </label>
        </div>
        <label v-else class="compensation-proof-empty">
          <span class="compensation-proof-icon" aria-hidden="true">＋</span>
          <strong>点击选择图片</strong>
          <span>或拖拽图片到此处，也可 Ctrl+V 粘贴</span>
          <input type="file" accept="image/*" multiple hidden :disabled="submitting" @change="changeProofs" />
        </label>
        <div class="compensation-proof-hint">
          <span>支持图片格式，最多20张</span>
          <span>{{ proofs.length }}/20</span>
        </div>
      </div>
    </div>
    <div class="compensation-actions">
      <button class="btn btn-primary" type="button" :disabled="submitting" @click="submit">
        {{ submitting ? '提交中…' : '确定登记' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.order-compensation-tab {
  display: grid;
  gap: 16px;
  padding: 4px 4px 4px 0;
}

.compensation-note {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--primary-soft);
  border-radius: 9px;
  background: var(--bg-hover);
  color: var(--text-sub);
  font-size: 12px;
  line-height: 1.6;
}

.compensation-form-row {
  display: grid;
  gap: 7px;
}

.compensation-form-row > label {
  color: var(--text-sub);
  font-size: 12px;
  font-weight: 600;
}

.compensation-form-row > label.required::before {
  margin-right: 4px;
  color: var(--danger, #d92d20);
  content: '*';
}

.compensation-form-row input:not([type='file']),
.compensation-form-row textarea {
  width: 100%;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--input-border);
  border-radius: 9px;
  outline: 0;
  background: var(--input-bg, var(--bg-card));
  color: var(--text-main);
  font: inherit;
  font-size: 13px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.compensation-form-row input:focus,
.compensation-form-row textarea:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-soft);
}

.compensation-form-row textarea {
  resize: vertical;
}

.compensation-char-count {
  justify-self: end;
  color: var(--text-faint);
  font-size: 11px;
}

.compensation-proof-upload {
  display: grid;
  gap: 10px;
  width: 100%;
  min-width: 0;
  padding: 12px;
  border: 1px dashed var(--input-border);
  border-radius: 12px;
  background: var(--bg-hover);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.compensation-proof-upload:hover,
.compensation-proof-upload:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-soft);
}

.compensation-proof-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(76px, 88px));
  gap: 10px;
}

.compensation-proof-item,
.compensation-proof-add {
  position: relative;
  display: grid;
  width: 88px;
  height: 88px;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--bg-card);
}

.compensation-proof-item .el-image {
  width: 100%;
  height: 100%;
}

.compensation-proof-remove {
  position: absolute;
  top: 4px;
  right: 4px;
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(16, 18, 24, 0.76);
  color: #fff;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}

.compensation-proof-remove:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.compensation-proof-add,
.compensation-proof-empty {
  color: var(--text-sub);
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.compensation-proof-add {
  align-content: center;
  gap: 3px;
  border-style: dashed;
  font-size: 11px;
}

.compensation-proof-add > span:first-child,
.compensation-proof-icon {
  color: var(--primary);
  font-size: 22px;
  line-height: 1;
}

.compensation-proof-add:hover,
.compensation-proof-empty:hover {
  border-color: var(--primary);
  color: var(--primary);
}

.compensation-proof-empty {
  display: flex;
  min-height: 112px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px dashed var(--input-border);
  border-radius: 9px;
  background: var(--bg-card);
  text-align: center;
}

.compensation-proof-empty strong {
  color: var(--text-main);
  font-size: 12px;
}

.compensation-proof-empty > span:last-of-type {
  color: var(--text-faint);
  font-size: 11px;
}

.compensation-proof-hint {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: var(--text-faint);
  font-size: 11px;
}

.compensation-actions {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
}
</style>
