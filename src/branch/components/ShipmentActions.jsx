import { useState } from 'react';
import { courierAssignmentApi, employeeApi } from '../api/endpoints';
import { ErrorBox, Field } from './ui';
import { CourierSelect } from './roster';
import { SHIPMENT_STATUSES, WAREHOUSE_STATES, label } from '../utils/labels';

// Shared branch-employee actions for one shipment, with the owner's
// guard applied in the UI: shipment actions are only available while the
// shipment is physically in this branch. The backend enforces the same
// rules server-side (status + branch scoping) — the disabled states here
// are only the UI layer.
//
// - «استلام الشحنة»: verify-branch-handover with the code taken from the
//   courier — the customer's pickup code, one code end-to-end.
//   Enabled while the shipment is with the pickup courier.
// - «تسليم الشحنة»: assign the delivery courier. Enabled only while the
//   shipment is in this branch as destination (at_destination_branch);
//   DISABLED/grey otherwise.
// - «إسناد موصّل استلام»: assign the pickup courier, only while
//   awaiting_pickup (still with the sender).
// - «تحويل إلى المخزن»: step 1 of 2 — creates a PENDING transfer; the
//   shipment stays at_source_branch until the keeper confirms it.
export default function ShipmentActions({ shipment, onChanged }) {
  const [code, setCode] = useState('');
  const [codeErrors, setCodeErrors] = useState(null);
  const [courierId, setCourierId] = useState('');
  const [courierErrors, setCourierErrors] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [received, setReceived] = useState(false);

  const s = shipment;
  const inBranchAsDestination = s.status === 'at_destination_branch';
  const canReceive = s.status === 'to_source_branch';
  const canAssignPickup = s.status === 'awaiting_pickup';
  const canTransfer = s.status === 'at_source_branch';

  const run = async (fn, okMsg, after) => {
    if (busy) return;
    setBusy(true); setActionError(null); setNotice(null);
    try {
      const res = await fn();
      if (okMsg) setNotice(okMsg);
      if (after) after(res);
      await onChanged?.();
      return res;
    } catch (err) {
      setActionError(err);
      return null;
    } finally { setBusy(false); }
  };

  const verify = (e) => {
    e.preventDefault();
    setCodeErrors(null);
    run(
      () => employeeApi.verifyBranchHandover(s.id, code),
      null,
      () => { setCode(''); setReceived(true); },
    );
  };

  const assign = (kind) => async (e) => {
    e.preventDefault();
    setCourierErrors(null);
    const fn = kind === 'pickup'
      ? () => courierAssignmentApi.assignPickup(s.id, Number(courierId))
      : () => courierAssignmentApi.assignDelivery(s.id, Number(courierId));
    const res = await run(fn, kind === 'pickup' ? 'تم إسناد موصّل الاستلام' : 'تم إسناد موصّل التوصيل — الشحنة جاهزة للتسليم');
    if (res) setCourierId('');
  };

  if (received) {
    return (
      <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
        <div className="alert ok" style={{ marginBottom: 0 }}>
          ✓ تم استلام الشحنة من الموصّل بنجاح — الشحنة الآن في الفرع
          ({label({ at_source_branch: 'في فرع الإرسال' }, 'at_source_branch')}).
        </div>
      </div>
    );
  }

  return (
    <div style={{ marginTop: 18, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />

      <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--muted)' }}>
        حالة المخزن: <strong>{label(WAREHOUSE_STATES, s.warehouse_state)}</strong>
        {s.warehouse_state === 'not_transferred' && s.status === 'at_source_branch' && ' — لم يُطلب تحويلها للمخزن بعد'}
      </div>

      {/* Receive from the courier */}
      <form onSubmit={verify} style={{ marginBottom: 16 }}>
        <Field
          label="استلام الشحنة — رمز التحقق من الموصّل"
          name="code"
          errors={codeErrors}
          hint={canReceive
            ? 'أدخل الرمز الذي يعطيك إياه الموصّل — وهو رمز الاستلام نفسه الذي حصل عليه العميل المرسل عند إنشاء الشحنة (رمز واحد من العميل حتى الفرع).'
            : 'الاستلام متاح فقط عندما تكون الشحنة عند موصّل الاستلام (بانتظار وصولها إلى الفرع).'}
        >
          <input
            name="code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••••" dir="ltr" style={{ maxWidth: 260, textAlign: 'center', letterSpacing: 6, fontSize: 18 }}
            maxLength={6} disabled={!canReceive || busy} required={canReceive}
          />
        </Field>
        <button className="btn primary" disabled={!canReceive || busy || code.length !== 6}>
          {busy ? 'جارٍ التحقق…' : 'استلام الشحنة'}
        </button>
      </form>

      {/* Hand over to the delivery courier — enabled only while the
          shipment is physically in this branch as destination. */}
      {inBranchAsDestination ? (
        <form onSubmit={assign('delivery')} style={{ marginBottom: 16 }}>
          <CourierSelect
            label="تسليم الشحنة — إسناد موصّل توصيل" name="delivery_courier_id"
            value={courierId} onChange={(e) => setCourierId(e.target.value)}
            errors={courierErrors}
            hint="بعد الإسناد يستلم الموصّل الشحنة من الفرع ويوصّلها للمستلم"
          />
          <button className="btn teal" disabled={busy || !courierId}>تسليم الشحنة</button>
        </form>
      ) : (
        <div style={{ marginBottom: 16 }}>
          <button className="btn teal" disabled title="الشحنة ليست في الفرع حالياً — التسليم متاح فقط عندما تكون في فرع الوجهة">
            تسليم الشحنة
          </button>
          <p style={{ color: 'var(--muted)', fontSize: 12.5, marginTop: 6, marginBottom: 0 }}>
            زر «تسليم الشحنة» معطّل لأن الشحنة ليست في الفرع حالياً (حالتها: {label(SHIPMENT_STATUSES, s.status)}).
          </p>
        </div>
      )}

      {canTransfer && (
        <div style={{ marginBottom: 16 }}>
          <button
            className="btn"
            disabled={busy}
            onClick={() => run(
              () => employeeApi.transferToWarehouse(s.id),
              'تم إنشاء طلب تحويل للمخزن — الشحنة تبقى «في فرع الإرسال» حتى يؤكد أمين المخزن الاستلام.',
            )}
          >
            تحويل إلى المخزن
          </button>
        </div>
      )}

      {/* Courier assignment: pickup (sender side) */}
      {canAssignPickup && (
        <form onSubmit={assign('pickup')} style={{ marginBottom: 14 }}>
          <CourierSelect
            label="إسناد موصّل استلام (الشحنة عند المرسل)" name="pickup_courier_id"
            value={courierId} onChange={(e) => setCourierId(e.target.value)}
            errors={courierErrors}
          />
          <button className="btn" disabled={busy || !courierId}>إسناد موصّل الاستلام</button>
        </form>
      )}
    </div>
  );
}
