<script setup>
import { hasDeductLedgerData } from './orderLedger';

const props = defineProps({
  row: { type: Object, required: true },
});
const entries = (row) => (Array.isArray(row.deductEntries) ? row.deductEntries : []);
const money = (value) => (Number(value) || 0).toFixed(2);
</script>

<template>
  <section v-if="hasDeductLedgerData(row)" class="ledger-section">
    <h4>扣款挂账</h4>
    <div class="ledger-summary">
      <div><span>当前挂账余额</span><strong>{{ money(row.deductLedgerBalance) }}元</strong></div>
      <div><span>累计从打手扣入</span><strong>{{ money(row.deductTotalIn) }}元</strong></div>
      <div><span>累计补偿登记</span><strong>{{ money(row.compensationTotal) }}元</strong></div>
    </div>
    <div v-if="entries(row).length" class="ledger-table-wrap">
      <table class="ledger-table">
        <thead>
          <tr>
            <th>类型</th>
            <th>金额</th>
            <th>原因</th>
            <th>时间</th>
            <th>凭证</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(entry, index) in entries(row)" :key="`${entry.entryType}-${entry.createdAt}-${index}`">
            <td>{{ entry.entryTypeLabel || entry.entryType || '—' }}</td>
            <td>{{ money(entry.amount) }}元</td>
            <td class="ledger-reason">{{ entry.reason || '—' }}</td>
            <td>{{ entry.createdAt || '—' }}</td>
            <td>
              <div v-if="entry.evidenceUrls?.length" class="ledger-evidence">
                <el-image
                  v-for="(url, imageIndex) in entry.evidenceUrls"
                  :key="`${url}-${imageIndex}`"
                  :src="url"
                  :alt="`流水凭证 ${imageIndex + 1}`"
                  fit="cover"
                  :preview-src-list="entry.evidenceUrls"
                  :initial-index="imageIndex"
                  preview-teleported
                />
              </div>
              <span v-else>—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="ledger-empty">暂无流水明细</p>
    <p class="ledger-note">挂账和补偿登记仅作记录，不会自动调整订单金额、钱包或渠道退款。</p>
  </section>
</template>

<style scoped>
.ledger-section {
  display: grid;
  gap: 12px;
  min-width: 0;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--bg-card);
}

.ledger-section h4 {
  margin: 0;
  padding-left: 8px;
  border-left: 3px solid var(--primary);
  color: var(--text-main);
  font-size: 14px;
  font-weight: 700;
  line-height: 1.2;
}

.ledger-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}

.ledger-summary > div {
  display: grid;
  gap: 4px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--bg-hover);
}

.ledger-summary span,
.ledger-empty,
.ledger-note {
  color: var(--text-sub);
  font-size: 12px;
}

.ledger-summary strong {
  color: var(--text-main);
  font-size: 14px;
}

.ledger-table-wrap {
  overflow-x: auto;
}

.ledger-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  text-align: left;
}

.ledger-table th,
.ledger-table td {
  padding: 8px;
  border-bottom: 1px solid var(--border);
  color: var(--text-main);
  vertical-align: top;
}

.ledger-table th {
  color: var(--text-sub);
  font-weight: 600;
  white-space: nowrap;
}

.ledger-reason {
  min-width: 140px;
  white-space: pre-wrap;
  word-break: break-word;
}

.ledger-evidence {
  display: flex;
  gap: 6px;
}

.ledger-evidence .el-image {
  width: 42px;
  height: 42px;
  flex: 0 0 auto;
  border: 1px solid var(--border);
  border-radius: 5px;
}

.ledger-empty,
.ledger-note {
  margin: 0;
}

.ledger-note {
  color: var(--text-faint);
}
</style>
