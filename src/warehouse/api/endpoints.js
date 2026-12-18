import { api, qs } from './client';

// ---------- auth ----------
// Login is POST /login (phone + password). This console accepts the
// warehouse_keeper role only — see AuthContext.
export const authApi = {
  login: (phone, password) => api('/login', { method: 'POST', body: { phone, password }, auth: false }),
  logout: () => api('/logout', { method: 'POST' }),
  me: () => api('/user'),
  forgotPassword: (phone) => api('/auth/forgot-password', { method: 'POST', body: { phone }, auth: false }),
  // Backend contract: reset requires new_password(+confirmation);
  // changing own password is POST /me/password (there is no
  // /auth/change-password route).
  resetPassword: (phone, code, new_password, new_password_confirmation) =>
    api('/auth/reset-password', { method: 'POST', body: { phone, code, new_password, new_password_confirmation }, auth: false }),
  changePassword: (current_password, new_password, new_password_confirmation) =>
    api('/me/password', { method: 'POST', body: { current_password, new_password, new_password_confirmation } }),
};

// ---------- warehouse keeper: pending transfers ----------
// GET /warehouse/transfers returns the keeper's PENDING transfers only
// (server-side: status = pending, scoped to the keeper's branch). Each
// transfer carries one shipment (embedded ShipmentResource) and the
// initiating employee's name (initiated_by_name) — the UI shows names,
// never raw ids.
// There is no endpoint for confirmed transfers and no bulk-confirm
// endpoint: confirming is one POST per transfer.
export const warehouseApi = {
  listTransfers: (page = 1, perPage = 25) => api(`/warehouse/transfers${qs({ page, per_page: perPage })}`),
  confirmTransfer: (id) => api(`/warehouse/transfers/${id}/confirm`, { method: 'POST' }),
};

// ---------- trips (keeper handover / receipt) ----------
// Uses the dedicated warehouse-keeper trip endpoints wired in the backend
// (`GET /warehouse/trips`, `GET /warehouse/trips/{trip}` — scoped to the
// keeper's own branch) alongside the two keeper-accessible OTP endpoints:
//   - POST /trips/{id}/verify-driver-handover {code}
//   - POST /trips/{id}/arrive {code}
export const tripsApi = {
  list: (params = {}) => api(`/warehouse/trips${qs({ per_page: 25, ...params })}`),
  get: (id) => api(`/warehouse/trips/${id}`),
  verifyDriverHandover: (id, code) =>
    api(`/trips/${id}/verify-driver-handover`, { method: 'POST', body: { code } }),
  arrive: (id, code) =>
    api(`/trips/${id}/arrive`, { method: 'POST', body: { code } }),
};

// ---------- shared notifications ----------
// GET /notifications is shared by every authenticated user. Transfer
// notifications carry shipment_id = null (one notification per batch),
// title "تحويل شحنات إلى المخزن", body "حوّل الموظف X N شحنة إلى مخزن
// الفرع. بانتظار تأكيد الاستلام." — the batch count and the employee name
// live in the body text only, so tapping one opens the pending-transfers
// queue rather than a single transfer.
export const notificationsApi = {
  list: (page = 1, perPage = 20, params = {}) => api(`/notifications${qs({ page, per_page: perPage, ...params })}`),
  markRead: (id) => api(`/notifications/${id}/read`, { method: 'POST' }),
  markAllRead: () => api('/notifications/read-all', { method: 'POST' }),
};

// ---------- public reference data (branch names for trip display) ----------
export const referenceApi = {
  branches: () => api('/customer/reference/branches', { auth: false }),
};
