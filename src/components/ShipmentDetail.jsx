import { useState } from 'react';
import { ErrorBox, Modal } from './ui';
import { adminShipmentsApi } from '../api/endpoints';
import {
  PICKUP_METHODS, PICKUP_SLOTS, SHIPMENT_STATUSES, VERIFICATION_TYPES,
  fmtDateTime, fmtMoney, fmtNum, label, statusBadgeClass,
} from '../utils/labels';

const TERMINAL = ['delivered', 'cancelled', 'returned'];
const RETURNABLE = ['at_destination_branch', 'delivery_failed', 'on_hold'];

// Shipment detail with the admin status actions (cancel / hold /
// resume / return to sender), each shown only in the statuses the
// backend accepts it from. `shipment` may be a full detail payload
// or a list row (admin reports) — missing sections are hidden.
// `onChanged` refreshes the parent list after an action.
export default function ShipmentDetail({ shipment, onClose, actions = null, onChanged }) {
  const [s, setS] = useState(shipment);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!shipment) return null;

  const act = async (fn, okMsg, nextStatus) => {
    setBusy(true); setActionError(null); setNotice(null);
    try {
      const res = await fn();
      const updated = res?.shipment || res?.data || res;
      if (updated?.status) setS((prev) => ({ ...prev, ...updated }));
      else if (nextStatus) setS((prev) => ({ ...prev, status: nextStatus }));
      setNotice(okMsg);
      await onChanged?.();
      // Resume restores a server-side previous status; without it in
      // the response the modal would show a stale badge — close it.
      if (!updated?.status && !nextStatus) onClose();
    } catch (err) {
      setActionError(err);
    } finally { setBusy(false); }
  };

  const confirmAct = (question, fn, okMsg, nextStatus) => () => {
    if (window.confirm(question)) act(fn, okMsg, nextStatus);
  };

  const nonTerminal = !TERMINAL.includes(s.status);
  return (
    <Modal title={`شحنة ${s.tracking_number || ''}`} onClose={onClose} wide>
      <div style={{ marginBottom: 12 }}>
        <span className={`badge ${statusBadgeClass(s.status)}`}>{label(SHIPMENT_STATUSES, s.status)}</span>
        {s.is_favorite && <span className="badge amber" style={{ marginInlineStart: 6 }}>مفضلة ★</span>}
      </div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <dl className="kv">
        <dt>المستلم</dt><dd>{s.recipient_name} — <span dir="ltr">{s.recipient_phone}</span>{s.recipient_alt_phone ? <> — <span dir="ltr">{s.recipient_alt_phone}</span></> : null}</dd>
        <dt>فرع الإرسال</dt><dd>{s.sender_branch?.name || s.pickup_branch_name || '—'}</dd>
        <dt>فرع الاستلام</dt><dd>{s.receiver_branch?.name || '—'}</dd>
        <dt>طريقة الاستلام</dt><dd>{label(PICKUP_METHODS, s.pickup_method)}</dd>
        {s.pickup_person && (<><dt>شخص الاستلام</dt><dd>{s.pickup_person}</dd></>)}
        {s.pickup_address && (<><dt>عنوان الاستلام</dt><dd>{s.pickup_address}</dd></>)}
        {s.pickup_area_name && (<><dt>منطقة الاستلام</dt><dd>{s.pickup_area_name}</dd></>)}
        {s.schedule && (<><dt>موعد الاستلام</dt><dd>{s.schedule.scheduled_date || '—'} — {label(PICKUP_SLOTS, s.schedule.time_slot)}</dd></>)}
        <dt>الوزن الإجمالي</dt><dd>{fmtNum(s.total_weight)} كغ</dd>
        <dt>السعر الإجمالي</dt><dd>{fmtMoney(s.total_price)}</dd>
        {s.delivery_fee != null && (<><dt>رسوم التوصيل للمنزل</dt><dd>{fmtMoney(s.delivery_fee)}</dd></>)}
        {s.notes && (<><dt>ملاحظات</dt><dd>{s.notes}</dd></>)}
        <dt>أُنشئت</dt><dd>{fmtDateTime(s.created_at)}</dd>
        {s.customer && (<><dt>العميل</dt><dd>{s.customer.name || '—'} — <span dir="ltr">{s.customer.phone || ''}</span></dd></>)}
      </dl>

      {Array.isArray(s.parcels) && s.parcels.length > 0 && (
        <>
          <h4>الطرود ({s.parcels.length})</h4>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>النوع</th><th>الوصف</th><th>العدد</th><th>الوزن (كغ)</th><th>قابل للكسر</th><th>مواد كيميائية</th></tr></thead>
              <tbody>
                {s.parcels.map((p) => (
                  <tr key={p.id}>
                    <td>{p.type_code || p.type || '—'}</td>
                    <td>{p.description || '—'}</td>
                    <td>{fmtNum(p.item_count)}</td>
                    <td>{fmtNum(p.weight)}</td>
                    <td>{p.is_fragile ? 'نعم' : 'لا'}</td>
                    <td>{p.has_chemicals ? 'نعم' : 'لا'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {Array.isArray(s.verifications) && s.verifications.length > 0 && (
        <>
          <h4>حالات رموز التحقق (لا تُعرض الرموز نفسها)</h4>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>النوع</th><th>الحالة</th><th>ينتهي</th><th>تم التحقق</th></tr></thead>
              <tbody>
                {s.verifications.map((v, i) => (
                  <tr key={i}>
                    <td>{label(VERIFICATION_TYPES, v.type)}</td>
                    <td>
                      {v.verified
                        ? <span className="badge green">تم التحقق</span>
                        : v.expired
                          ? <span className="badge red">منتهٍ</span>
                          : <span className="badge amber">بانتظار التحقق</span>}
                    </td>
                    <td>{fmtDateTime(v.expires_at)}</td>
                    <td>{fmtDateTime(v.verified_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {Array.isArray(s.tracking_events) && s.tracking_events.length > 0 && (
        <>
          <h4>سجل التتبع</h4>
          <ul className="timeline">
            {s.tracking_events.map((ev) => (
              <li key={ev.id}>
                <div className="t-title">{ev.title || label(SHIPMENT_STATUSES, ev.status)}</div>
                {ev.description && <div style={{ fontSize: 13 }}>{ev.description}</div>}
                <div className="t-meta">{fmtDateTime(ev.occurred_at)}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      {(nonTerminal || RETURNABLE.includes(s.status)) && (
        <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <h4 style={{ marginTop: 0 }}>إجراءات الحالة</h4>
          <div className="btn-row">
            {nonTerminal && s.status !== 'on_hold' && (
              <button className="btn" disabled={busy} onClick={confirmAct(
                'تعليق هذه الشحنة؟ ستتوقف حركتها حتى يلغي مدير النظام التعليق.',
                () => adminShipmentsApi.hold(s.id), 'تم تعليق الشحنة', 'on_hold',
              )}>تعليق الشحنة</button>
            )}
            {s.status === 'on_hold' && (
              <button className="btn teal" disabled={busy} onClick={confirmAct(
                'إلغاء تعليق هذه الشحنة وإعادتها إلى حالتها السابقة؟',
                () => adminShipmentsApi.resume(s.id), 'تم إلغاء التعليق', null,
              )}>إلغاء التعليق</button>
            )}
            {RETURNABLE.includes(s.status) && (
              <button className="btn" disabled={busy} onClick={confirmAct(
                'إرجاع هذه الشحنة إلى المرسل؟ هذه حالة نهائية تُغلق الشحنة.',
                () => adminShipmentsApi.returnToSender(s.id), 'تم إرجاع الشحنة إلى المرسل', 'returned',
              )}>إرجاع إلى المرسل</button>
            )}
            {nonTerminal && (
              <button className="btn danger" disabled={busy} onClick={confirmAct(
                'إلغاء هذه الشحنة نهائياً؟',
                () => adminShipmentsApi.cancel(s.id), 'تم إلغاء الشحنة', 'cancelled',
              )}>إلغاء الشحنة</button>
            )}
          </div>
        </div>
      )}

      {actions}
    </Modal>
  );
}
