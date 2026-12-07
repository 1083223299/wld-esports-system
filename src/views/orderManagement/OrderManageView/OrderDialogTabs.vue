<script setup>
defineProps({
  modelValue: { type: String, required: true },
  tabs: { type: Array, required: true },
});

defineEmits(['update:modelValue']);
</script>

<template>
  <div class="order-dialog-tabs" role="tablist" aria-label="订单信息分类">
    <button
      v-for="tab in tabs"
      :key="tab.key"
      type="button"
      role="tab"
      :aria-selected="modelValue === tab.key"
      :class="{ active: modelValue === tab.key }"
      @click="$emit('update:modelValue', tab.key)"
    >
      {{ tab.label }}
    </button>
  </div>
</template>

<style scoped>
.order-dialog-tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 14px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 11px;
  background: var(--bg-hover);
}

.order-dialog-tabs button {
  position: relative;
  min-width: 76px;
  padding: 8px 14px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-sub);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}

.order-dialog-tabs button:hover {
  color: var(--text-main);
}

.order-dialog-tabs button.active {
  background: var(--bg-card);
  color: var(--primary);
  font-weight: 650;
  box-shadow: 0 1px 3px rgba(16, 24, 40, 0.12);
}
</style>
