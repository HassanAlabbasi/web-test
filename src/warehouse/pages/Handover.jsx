import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { tripsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Pagination, SearchBar, Select, Spinner, optionsFrom } from '../components/ui';
import { OtpVerifyForm, TripOtpCard, TripShipments, TripSummary, tripBranchName, useBranchNames, useTripList } from '../components/TripFlow';
import { TRIP_STATUSES, fmtDateTime, fmtNum, label, statusBadgeClass } from '../utils/labels';

// Flow 3 (V5): the keeper hands a departed trip's shipments to the driver.
// Trip OTP: one code per trip, generated at depart, shown to the driver;
// the keeper enters the code the driver shows. Endpoint:
//   POST /trips/{trip}/verify-driver-handover {code}
// (role employee,warehouse_keeper — keeper IS allowed here; trip must be
// in_progress; a second handover is a 422.)
//
// Trip list/detail come from the keeper-scoped GET /warehouse/trips.

function TripTable({ items, byId, actionLabel, actionHref }) {
  if (items.length === 0) return <Empty text="لا توجد رحلات مطابقة" />;
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead><tr><th>رقم الرحلة</th><th>من</th><th>إلى</th><th>السائق</th><th>الحالة</th><th>الشحنات</th><th>الوزن (كغ)</th><th>المغادرة</th><th></th></tr></thead>
        <tbody>
          {items.map((t) => (
            <tr key={t.id}>
              <td>{t.trip_number || '—'}</td>
              <td>{tripBranchName(t, 'source', byId)}</td>
              <td>{tripBranchName(t, 'destination', byId)}</td>
              <td>{t.driver_name || '—'}</td>
              <td><span className={`badge ${statusBadgeClass(t.status)}`}>{label(TRIP_STATUSES, t.status)}</span></td>
              <td>{fmtNum(t.shipments_count)}</td>
              <td>{fmtNum(t.total_weight)}</td>
              <td>{fmtDateTime(t.departed_at)}</td>
              <td><a className="btn small" href={`${actionHref}/${t.id}`}>{actionLabel}</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HandoverList() {
  const [status, setStatus] = useState('in_progress');
  const [search, setSearch] = useState('');
  const { byId } = useBranchNames();
  const list = useTripList(status);
  const { items, meta } = pageOf(list.data);
  const q = search.trim().toLowerCase();
  const shown = q === '' ? items : items.filter((t) => [
    t.trip_number, t.driver_name,
    tripBranchName(t, 'source', byId), tripBranchName(t, 'destination', byId),
  ].some((v) => (v || '').toLowerCase().includes(q)));

  return (
    <div>
      <h1 className="page-title">تسليم شحنات للسائق</h1>
      <div className="page-sub">اختر رحلة غادرت فرعك، ثم أكّد التحويل برمز الرحلة الذي يعطيك إياه السائق.</div>
      <div className="toolbar">
        <Field label="حالة الرحلة">
          <Select
            name="status" value={status}
            onChange={(e) => { setStatus(e.target.value); list.setPage(1); }}
            options={optionsFrom({ scheduled: 'مجدولة', in_progress: 'جارية' })}
          />
        </Field>
        <SearchBar
          value={search} onChange={setSearch} count={shown.length}
          onClear={() => setSearch('')} placeholder="رقم الرحلة أو السائق أو الفرع"
        />
        <button className="btn" onClick={() => list.reload()}>تحديث</button>
      </div>
      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && !list.error && (
          <>
            <TripTable items={shown} byId={byId} actionLabel="تحويل للسائق" actionHref="#/warehouse/handover" />
            <Pagination meta={meta} onPage={list.setPage} />
          </>
        )}
      </div>
      <TripOtpCard
        title="تحقق مباشر برقم الرحلة"
        hint="اختر الرحلة الجارية وأدخل الرمز الذي يعطيك إياه السائق مباشرة."
        submitLabel="تأكيد التسليم للسائق"
        successTitle="تم تسليم الشحنات للسائق بنجاح"
        successBody={(trip) => `أكّدتَ تسليم شحنات الرحلة ${trip.trip_number || ''} للسائق برمز الرحلة.`}
        againLabel="تسليم رحلة أخرى"
        onSubmit={(trip, code) => tripsApi.verifyDriverHandover(trip.id, code)}
      />
    </div>
  );
}

export function HandoverDetail({ tripId }) {
  const { byId } = useBranchNames();
  const detail = useFetch(() => tripsApi.get(tripId), [tripId]);
  const trip = detail.data?.trip;

  return (
    <div>
      <div style={{ marginBottom: 10 }}><a href="#/warehouse/handover">→ عودة إلى تسليم الشحنات</a></div>
      <h1 className="page-title">تفاصيل الرحلة {trip?.trip_number || ''}</h1>
      {detail.loading && <Spinner />}
      <ErrorBox error={detail.error} onRetry={detail.reload} />
      {trip && (
        <>
          <TripSummary trip={trip} byId={byId} />
          {trip.status === 'scheduled' && (
            <div className="alert info">
              هذه الرحلة مجدولة ولم تبدأ بعد، فلا يمكن تأكيد التسليم للسائق قبل المغادرة.
            </div>
          )}
          {trip.status === 'in_progress' && (
            <div className="btn-row" style={{ marginBottom: 16 }}>
              <a className="btn primary" href={`#/warehouse/handover/${trip.id}/verify`}>تأكيد التحويل</a>
            </div>
          )}
          <TripShipments trip={trip} />
        </>
      )}
    </div>
  );
}

export function HandoverVerify({ tripId }) {
  const { byId } = useBranchNames();
  const detail = useFetch(() => tripsApi.get(tripId), [tripId]);
  const trip = detail.data?.trip;
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(null);

  const verify = async (code) => {
    if (busy) return;
    setBusy(true);
    try {
      await tripsApi.verifyDriverHandover(tripId, code);
      setSuccess({
        title: 'تم تسليم الشحنات للسائق بنجاح',
        body: `أكّدتَ تسليم شحنات الرحلة ${trip?.trip_number || ''} للسائق برمز الرحلة — نفس الرمز سيُستخدم عند استلام فرع الوجهة.`,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 10 }}><a href={`#/warehouse/handover/${tripId}`}>→ عودة إلى تفاصيل الرحلة</a></div>
      <h1 className="page-title">تأكيد تسليم الشحنات للسائق</h1>
      {detail.loading && <Spinner />}
      {trip && <TripSummary trip={trip} byId={byId} />}
      <OtpVerifyForm
        title="التحقق وتأكيد التسليم"
        hint="خذ رمز التحقق من السائق (الرمز الذي وصله عند بدء الرحلة) وأدخله هنا. رمز خاطئ يظهر خطأً وتبقى في هذه الشاشة."
        onVerify={verify}
        busy={busy}
        success={success}
        backHref={`#/warehouse/handover/${tripId}`}
        backText="عودة إلى تفاصيل الرحلة"
      />
    </div>
  );
}
