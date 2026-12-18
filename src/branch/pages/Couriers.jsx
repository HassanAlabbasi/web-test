import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { courierAssignmentApi, employeeApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { ErrorBox, Field, Select, Spinner } from '../components/ui';
import { CourierSelect, personLabel, useCouriers } from '../components/roster';
import { SHIPMENT_STATUSES, label } from '../utils/labels';

// Manager courier console.
//
// Shipments and couriers are picked by name/tracking number from human
// dropdowns — raw ids are never shown or typed (owner's rule). The
// shipment list is filtered to the state eligible for the chosen
// assignment kind: pickup → awaiting_pickup, delivery →
// at_destination_branch.
//
// There is NO unassign endpoint in the backend; reassignment while the
// shipment is still in the eligible state replaces the previous courier.
const KIND_STATUS = { pickup: 'awaiting_pickup', delivery: 'at_destination_branch' };

export default function Couriers() {
  const { branch, branchName } = useMyBranch();
  const { couriers } = useCouriers();
  const [form, setForm] = useState({ shipment_id: '', kind: 'pickup', courier_user_id: '' });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lastShipment, setLastShipment] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const shipmentsQ = useFetch(
    () => employeeApi.searchShipments({ status: KIND_STATUS[form.kind], per_page: 100 }),
    [form.kind],
  );
  const { items: shipments } = pageOf(shipmentsQ.data);
  const selectedShipment = useMemo(
    () => shipments.find((s) => String(s.id) === String(form.shipment_id)),
    [shipments, form.shipment_id],
  );

  const changeKind = (e) => setForm((f) => ({ ...f, kind: e.target.value, shipment_id: '' }));

  const courierName = (id) => {
    const c = couriers.find((x) => String(x.id) === String(id));
    return c ? personLabel(c) : '—';
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setErrors(null); setNotice(null); setLastShipment(null);
    try {
      const fn = form.kind === 'pickup' ? courierAssignmentApi.assignPickup : courierAssignmentApi.assignDelivery;
      const res = await fn(Number(form.shipment_id), Number(form.courier_user_id));
      setLastShipment(res.shipment || null);
      setNotice(
        `تم إسناد الموصّل (${form.kind === 'pickup' ? 'استلام' : 'توصيل'}) للشحنة ${selectedShipment?.tracking_number || res.shipment?.tracking_number || ''}`,
      );
      setForm((f) => ({ ...f, shipment_id: '', courier_user_id: '' }));
      shipmentsQ.reload().catch(() => {});
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally { setBusy(false); }
  };

  return (
    <div>
      <h1 className="page-title">الموصلون</h1>
      <div className="page-sub">
        إسناد موصّل لشحنة من شحنات فرعك{branch ? <> — فرعك: <strong>{branchName}</strong></> : ''}.
        الإسناد متاح فقط للشحنات التي فرعك طرف فيها، وبحسب حالة الشحنة.
      </div>
      {notice && <div className="alert ok">{notice}</div>}

      <div className="alert info">
        إعادة الإسناد لموصّل آخر أثناء بقاء الشحنة في الحالة المؤهلة تستبدل
        الموصّل السابق.
      </div>

      <form className="card" onSubmit={submit}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label="نوع الإسناد" name="kind" errors={errors}>
            <Select
              name="kind" value={form.kind} onChange={changeKind}
              options={[
                { value: 'pickup', label: 'موصّل استلام — بانتظار مندوب استلام الشحنة' },
                { value: 'delivery', label: 'موصّل توصيل — الشحنة في فرع الوجهة' },
              ]}
            />
          </Field>
          <Field label="الشحنة" name="shipment_id" errors={errors}>
            {shipmentsQ.loading && <Spinner />}
            <ErrorBox error={shipmentsQ.error} onRetry={shipmentsQ.reload} />
            {!shipmentsQ.loading && !shipmentsQ.error && shipments.length === 0 && (
              <div className="alert info" style={{ marginBottom: 0 }}>
                {form.kind === 'pickup'
                  ? 'لا توجد شحنات بانتظار مندوب استلام الآن.'
                  : 'لا توجد شحنات في فرع الوجهة بانتظار موصّل توصيل الآن.'}
              </div>
            )}
            {!shipmentsQ.loading && !shipmentsQ.error && shipments.length > 0 && (
              <Select
                name="shipment_id" value={form.shipment_id} onChange={set('shipment_id')}
                placeholder="اختر الشحنة…"
                options={shipments.map((s) => ({
                  value: s.id,
                  label: `${s.tracking_number || 'شحنة'} — ${label(SHIPMENT_STATUSES, s.status)}`,
                }))}
              />
            )}
          </Field>
          <CourierSelect
            name="user_id" value={form.courier_user_id}
            onChange={set('courier_user_id')} errors={errors}
          />
        </div>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || !form.shipment_id || !form.courier_user_id}>
            {busy ? 'جارٍ الإسناد…' : 'إسناد الموصّل'}
          </button>
        </div>
      </form>

      {lastShipment && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>آخر شحنة أُسندت</h3>
          <dl className="kv">
            <dt>رقم التتبع</dt><dd dir="ltr" style={{ textAlign: 'right' }}>{lastShipment.tracking_number}</dd>
            <dt>الحالة</dt><dd>{label(SHIPMENT_STATUSES, lastShipment.status)}</dd>
            <dt>موصّل الاستلام</dt><dd>{lastShipment.pickup_courier_id ? courierName(lastShipment.pickup_courier_id) : '—'}</dd>
            <dt>موصّل التوصيل</dt><dd>{lastShipment.delivery_courier_id ? courierName(lastShipment.delivery_courier_id) : '—'}</dd>
          </dl>
        </div>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>قواعد الإسناد</h3>
        <ul style={{ margin: 0, paddingInlineStart: 20, fontSize: 14 }}>
          <li>موصّل الاستلام: الشحنة بحالة «بانتظار مندوب استلام الشحنة» فقط.</li>
          <li>موصّل التوصيل: الشحنة بحالة «في فرع الوجهة» فقط.</li>
          <li>إعادة الإسناد مسموحة ما دامت الشحنة في الحالة المؤهلة.</li>
        </ul>
        <p style={{ color: 'var(--muted)', fontSize: 12.5, marginBottom: 0 }}>
          مهام الموصّل تظهر في تطبيق التوصيل الخاص به، ويمكن متابعة تقدمه من صفحة «متابعة التوصيل».
        </p>
      </div>
    </div>
  );
}
