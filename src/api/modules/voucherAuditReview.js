import { request } from '../request';

const BASE = '/api/admin/orders/voucher-audit-reviews';

export const voucherAuditReviewApi = {
  list(params) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) query.set(key, String(value));
    });
    return request.get(`${BASE}?${query}`);
  },
  detail: (auditId) => request.get(`${BASE}/${encodeURIComponent(auditId)}`),
  feedback: (auditId, data) => request.post(`${BASE}/${encodeURIComponent(auditId)}/feedback`, data),
};
