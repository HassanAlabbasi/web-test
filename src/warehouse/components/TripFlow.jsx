import { useEffect, useMemo, useState } from 'react';
import { useFetch } from '../hooks/useFetch';
import { referenceApi, tripsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Select, Spinner } from './ui';
import { SHIPMENT_STATUSES, TRIP_STATUSES, VEHICLE_TYPES, fmtDateTime, fmtNum, label, statusBadgeClass } from '../utils/labels';
import { pageOf } from '../hooks/useFetch';

// Branch id -> name, from the public reference endpoint (no auth needed).
export function useBranchNames() {
  const ref = useFetch(() => referenceApi.branches());
  const byId = useMemo(() => new Map((ref.data?.data || []).map((b) => [b.id, b.name])), [ref.data]);
  return { byId };
}

// Branch display name: the payload's own name first, the public
// reference list as fallback, never a raw id.
export function tripBranchName(trip, side, byId) {
  return trip[`${side}_branch_name`] || byId?.get(trip[`${side}_branch_id`]) || '—';
}

export function tripVehicleLabel(trip) {
  const parts = [trip.vehicle_plate, trip.vehicle_model,
    trip.vehicle_type_name || (trip.vehicle_type ? label(VEHICLE_TYPES, trip.vehicle_type) : null)].filter(Boolean);
  return parts.length > 0 ? parts.join(' — ') : '—';
}

// One-line human label for trip dropdowns: number, route, driver.
export function tripOptionLabel(trip, byId) {
  const route = `${tripBranchName(trip, 'source', byId)} ← ${tripBranchName(trip, 'destination', byId)}`;
  return [trip.trip_number || 'رحلة', route, trip.driver_name].filter(Boolean).join(' — ');
}

export function TripSummary({ trip, byId }) {
  if (!trip) return null;
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <dl className="kv">
        <dt>رقم الرحلة</dt><dd dir="ltr" style={{ textAlign: 'right' }}>{trip.trip_number || '—'}</dd>
        <dt>الحالة</dt><dd><span className={`badge ${statusBadgeClass(trip.status)}`}>{label(TRIP_STATUSES, trip.status)}</span></dd>
        <dt>من فرع</dt><dd>{tripBranchName(trip, 'source', byId)}</dd>
        <dt>إلى فرع</dt><dd>{tripBranchName(trip, 'destination', byId)}</dd>
        <dt>السائق</dt><dd>{trip.driver_name || '—'}</dd>
        <dt>المركبة</dt><dd>{tripVehicleLabel(trip)}</dd>
        <dt>عدد الشحنات</dt><dd>{fmtNum(trip.shipments_count)}</dd>
        <dt>الوزن الإجمالي</dt><dd>{fmtNum(trip.total_weight)} كغ</dd>
        <dt>المغادرة</dt><dd>{fmtDateTime(trip.departed_at)}</dd>
        <dt>الوصول</dt><dd>{fmtDateTime(trip.arrived_at)}</dd>
        {trip.notes && (<><dt>ملاحظات</dt><dd>{trip.notes}</dd></>)}
      </dl>
    </div>
  );
}

// Shipments of a trip. The backend's TripResource carries only
// {id, tracking_number, status, total_weight} per shipment.
export function TripShipments({ trip }) {
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>شحنات الرحلة</h3>
      {(!trip.shipments || trip.shipments.length === 0) && <Empty text="لا توجد شحنات في هذه الرحلة" />}
      {trip.shipments && trip.shipments.length > 0 && (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>رقم التتبع</th><th>الحالة</th><th>الوزن (كغ)</th></tr></thead>
            <tbody>
              {trip.shipments.map((s) => (
                <tr key={s.id}>
                  <td dir="ltr" style={{ textAlign: 'right' }}>{s.tracking_number}</td>
                  <td><span className={`badge ${statusBadgeClass(s.status)}`}>{label(SHIPMENT_STATUSES, s.status)}</span></td>
                  <td>{fmtNum(s.total_weight)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// One shared OTP verification form for both trip flows.
// onVerify(code) posts to the flow's endpoint; a wrong code is a 422 with
// a `code` field error — shown inline, and the user stays on the screen.
export function OtpVerifyForm({ title, hint, onVerify, busy, success, backHref, backText }) {
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setErrors(null);
    setError(null);
    try {
      await onVerify(code.trim());
    } catch (err) {
      // 422 field errors (incl. wrong code) stay inline on this screen.
      setErrors(err.errors || null);
      if (!err.errors) setError(err);
    }
  };

  if (success) {
    return (
      <div className="card success-hero">
        <div className="success-mark">✓</div>
        <h2 style={{ margin: '6px 0' }}>{success.title}</h2>
        <p style={{ color: 'var(--muted)', margin: '0 0 16px' }}>{success.body}</p>
        <div className="btn-row" style={{ justifyContent: 'center' }}>
          {backHref && <a className="btn primary" href={backHref}>{backText || 'عودة'}</a>}
          <a className="btn" href="#/warehouse/transfers">تحويلات المخزن</a>
        </div>
      </div>
    );
  }

  return (
    <div className="card" style={{ maxWidth: 480 }}>
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      {hint && <p style={{ color: 'var(--muted)', fontSize: 13.5 }}>{hint}</p>}
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <Field label="رمز التحقق — 6 أرقام" name="code" errors={errors} hint="الرمز الذي يعطيك إياه السائق — وهو نفس الرمز طوال الرحلة.">
          <input
            className="otp-input"
            name="code" value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
            placeholder="••••••" dir="ltr" inputMode="numeric" autoComplete="one-time-code" required
          />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy || code.length !== 6}>
            {busy ? 'جارٍ التحقق…' : 'تأكيد'}
          </button>
          {backHref && <a className="btn" href={backHref}>{backText || 'رجوع'}</a>}
        </div>
      </form>
    </div>
  );
}

// Small hook shared by the two trip lists: loads the keeper's own-branch
// trips (GET /warehouse/trips) by status.
export function useTripList(status) {
  const [page, setPage] = useState(1);
  const list = useFetch(
    () => tripsApi.list({ status: status || undefined, page }),
    [status, page],
  );
  return { ...list, page, setPage };
}

// Direct OTP verification card shared by handover/receive: the keeper
// picks the trip from a dropdown of their own in-progress trips (trip
// number + route + driver name) — never types a raw trip id — then
// enters the driver's code. onSubmit(trip, code) posts to the flow's
// endpoint.
export function TripOtpCard({ title, hint, submitLabel, successTitle, successBody, againLabel, onSubmit }) {
  const { byId } = useBranchNames();
  const list = useFetch(() => tripsApi.list({ status: 'in_progress', per_page: 100 }), []);
  const { items } = pageOf(list.data);
  const [tripId, setTripId] = useState('');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const trip = items.find((t) => String(t.id) === String(tripId));
    setBusy(true); setErrors(null); setError(null); setDone(null);
    try {
      await onSubmit(trip, code.trim());
      setDone(trip);
      list.reload().catch(() => {});
    } catch (err) {
      setErrors(err.errors || null);
      if (!err.errors) setError(err);
    } finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="card success-hero" style={{ marginTop: 16 }}>
        <div className="success-mark">✓</div>
        <h2 style={{ margin: '6px 0' }}>{successTitle}</h2>
        <p style={{ color: 'var(--muted)', margin: '0 0 16px' }}>{successBody(done)}</p>
        <button className="btn primary" onClick={() => { setDone(null); setTripId(''); setCode(''); }}>{againLabel}</button>
      </div>
    );
  }

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      <p style={{ color: 'var(--muted)', fontSize: 13.5 }}>{hint}</p>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <ErrorBox error={list.error} onRetry={list.reload} />
        <div className="form-grid">
          <Field label="الرحلة" name="trip_id" errors={errors}>
            <Select
              name="trip_id" value={tripId}
              onChange={(e) => setTripId(e.target.value)}
              placeholder={list.loading ? 'جارٍ تحميل الرحلات…' : 'اختر الرحلة'}
              options={items.map((t) => ({ value: t.id, label: tripOptionLabel(t, byId) }))}
            />
          </Field>
          <Field label="رمز التحقق — 6 أرقام" name="code" errors={errors}>
            <input
              className="otp-input" name="code" value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              placeholder="••••••" dir="ltr" inputMode="numeric" required
            />
          </Field>
        </div>
        {!list.loading && !list.error && items.length === 0 && (
          <Empty text="لا توجد رحلات جارية لفرعك الآن" />
        )}
        <button className="btn primary" disabled={busy || code.length !== 6 || !tripId}>
          {busy ? 'جارٍ التحقق…' : submitLabel}
        </button>
      </form>
    </div>
  );
}
