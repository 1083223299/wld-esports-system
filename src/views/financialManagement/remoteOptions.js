import { ref } from 'vue';

/**
 * 财务页面通用的远程下拉数据源（俱乐部 / 打手 / 游戏规格共用）
 *
 * 行为：
 * 1. 展开且未加载过时，自动拉取第一页（空关键字 = 全量第一页）
 * 2. 输入关键字 300 毫秒防抖后重新检索，只认最后一次请求结果
 * 3. 滚动触底按页追加，已选项去重
 * 4. 重新检索时保留当前已选项，否则下拉里没有它，选中项会退化成显示 ID
 * 5. 请求失败保持已有选项、不弹提示，避免筛选区每次展开都报错
 *
 * @param {object} config
 * @param {(params: {keyword: string, page: number, pageSize: number}) => Promise<{list: Array}>} config.fetch 请求方法
 * @param {(item: any) => {value: any, label: string}} config.toOption 列表项转选项
 * @param {() => any} config.getSelectedValue 返回当前选中值，用于检索后保留已选项
 * @param {number} [config.pageSize] 每页条数，默认 20
 */
export function createRemoteOptions({ fetch, toOption, getSelectedValue, pageSize = 20 }) {
  const options = ref([]);
  const loading = ref(false);
  const loaded = ref(false);
  const page = ref(1);
  const hasMore = ref(true);
  let keyword = '';
  let timer = null;
  let sequence = 0;

  async function load(nextPage, append) {
    // 追加期间防重入，避免重复拉同一页；重新检索可以打断旧请求
    if (append && loading.value) return;
    loading.value = true;
    const seq = ++sequence;
    try {
      const res = await fetch({ keyword, page: nextPage, pageSize });
      if (seq !== sequence) return;
      const list = (res && res.list) || [];
      const existValues = new Set();
      const merged = [];
      if (append) {
        options.value.forEach((item) => {
          existValues.add(item.value);
          merged.push(item);
        });
      } else {
        const selectedValue = getSelectedValue();
        const hit = options.value.find((item) => item.value === selectedValue);
        if (hit) {
          existValues.add(hit.value);
          merged.push(hit);
        }
      }
      list.forEach((item) => {
        const option = toOption(item);
        if (option.value === undefined || option.value === null || option.value === '') return;
        if (existValues.has(option.value)) return;
        existValues.add(option.value);
        merged.push(option);
      });
      options.value = merged;
      // 是否还有下一页：优先 total；后端未返回 total 时按本页条数是否达页大小判断
      const total = res && typeof res.total === 'number' ? res.total : null;
      hasMore.value = total !== null ? merged.length < total : list.length >= pageSize;
      page.value = nextPage;
      loaded.value = true;
    } catch {
      if (seq === sequence) hasMore.value = false;
    } finally {
      if (seq === sequence) loading.value = false;
    }
  }

  /** 输入检索：防抖后重置到第一页 */
  function search(query = '') {
    keyword = String(query || '').trim();
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => load(1, false), 300);
  }

  /** 下拉展开：首次展开兜底加载第一页 */
  function onVisibleChange(visible) {
    if (visible && !loaded.value) load(1, false);
  }

  /** 滚动触底：加载下一页并追加 */
  function onEndReached() {
    if (!hasMore.value || loading.value) return;
    load(page.value + 1, true);
  }

  return { options, loading, search, onVisibleChange, onEndReached };
}
