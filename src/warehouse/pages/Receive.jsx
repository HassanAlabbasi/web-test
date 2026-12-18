import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { tripsApi } from '../api/endpoints';
import { Empty, ErrorBox, Pagination, SearchBar, Spinner } from '../components/ui';
import { OtpVerifyForm, TripOtpCard, TripShipments, TripSummary, tripBranchName, useBranchNames, useTripList } from '../components/TripFlow';
import { TRIP_STATUSES, fmtDateTime, fmtNum, label, statusBadgeClass } from '../utils/labels';

// Flow 4 (V1): the destination branch receives a trip's shipments from
// the driver. Endpoint used:
//   POST /trips/{trip}/arrive {code}
// Why this one: the backend exposes NO separate receipt endpoint —
// Phase 8 item 2 put the OTP check on arrive itself ("DESTINATION
// RECEIPT: arrival IS the destination-branch receipt — the caller must
// present the trip OTP"). Arriving moves every shipment to
// at_destination_branch and notifies each customer with the
// delivery code. The keeper's confirmation here IS that receipt.
//
// Trip list/detail come from the keeper-scoped GET /warehouse/trips;
// arrive is keeper-accessible for the destination branch.

function TripTable({ items, byId }) {
  if (items.length === 0) return <Empty text="لا توجد رحلات جارية واردة" />;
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
              <td><a className="btn small" href={`#/warehouse/receive/${t.id}`}>تحويل للمخزن</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReceiveList() {
  const [search, setSearch] = useState('');
  const { byId } = useBranchNames();
  const list = useTripList('in_progress');
  const { items, meta } = pageOf(list.data);
  const q = search.trim().toLowerCase();
  const shown = q === '' ? items : items.filter((t) => [
    t.trip_number, t.driver_name,
    tripBranchName(t, 'source', byId), tripBranchName(t, 'destination', byId),
  ].some((v) => (v || '').toLowerCase().includes(q)));

  return (
    <div>
      <h1 className="page-title">استلام شحنات من السائق</h1>
      <div className="page-sub">الرحلات الجارية الواصلة إلى فرعك — اختر رحلة ثم أكّد التحويل للمخزن برمز الرحلة من السائق.</div>
      <div className="toolbar">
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
            <TripTable items={shown} byId={byId} />
            <Pagination meta={meta} onPage={list.setPage} />
          </>
        )}
      </div>
      <TripOtpCard
        title="استلام مباشر برقم الرحلة"
        hint="اختر الرحلة الواصلة وأدخل الرمز الذي يعطيك إياه السائق. هذا هو نفس رمز الرحلة المستخدم عند تسليمها للسائق في فرع المصدر."
        submitLabel="تأكيد الاستلام"
        successTitle="تم استلام الشحنات من السائق بنجاح"
        successBody={(trip) => `وصلت الرحلة ${trip.trip_number || ''} إلى فرع الوجهة — شحناتها الآن «في فرع الوجهة» بانتظار التسليم للمستلم.`}
        againLabel="استلام رحلة أخرى"
        onSubmit={(trip, code) => tripsApi.arrive(trip.id, code)}
      />
    </div>
  );
}

export function ReceiveDetail({ tripId }) {
  const { byId } = useBranchNames();
  const detail = useFetch(() => tripsApi.get(tripId), [tripId]);
  const trip = detail.data?.trip;

  return (
    <div>
      <div style={{ marginBottom: 10 }}><a href="#/warehouse/receive">→ عودة إلى استلام الشحنات</a></div>
      <h1 className="page-title">تفاصيل الرحلة {trip?.trip_number || ''}</h1>
      {detail.loading && <Spinner />}
      <ErrorBox error={detail.error} onRetry={detail.reload} />
      {trip && (
        <>
          <TripSummary trip={trip} byId={byId} />
          {trip.status === 'in_progress' && (
            <div className="btn-row" style={{ marginBottom: 16 }}>
              <a className="btn primary" href={`#/warehouse/receive/${trip.id}/verify`}>تأكيد التحويل</a>
            </div>
          )}
          {trip.status !== 'in_progress' && (
            <div className="alert info">
              لا يمكن استلام هذه الرحلة الآن — الاستلام متاح للرحلات الجارية فقط (حالتها الحالية: {label(TRIP_STATUSES, trip.status)}).
            </div>
          )}
          <TripShipments trip={trip} />
        </>
      )}
    </div>
  );
}

export function ReceiveVerify({ tripId }) {
  const { byId } = useBranchNames();
  const detail = useFetch(() => tripsApi.get(tripId), [tripId]);
  const trip = detail.data?.trip;
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(null);

  const verify = async (code) => {
    if (busy) return;
    setBusy(true);
    try {
      await tripsApi.arrive(tripId, code);
      setSuccess({
        title: 'تم استلام الشحنات من السائق بنجاح',
        body: `وصلت الرحلة ${trip?.trip_number || ''} إلى فرع الوجهة — شحناتها الآن «في فرع الوجهة»، وقد أُرسل لكل عميل إشعار وصول مع رمز التسليم للمستلم.`,
      });
    } catch (err) {
      throw err;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 10 }}><a href={`#/warehouse/receive/${tripId}`}>→ عودة إلى تفاصيل الرحلة</a></div>
      <h1 className="page-title">تأكيد استلام الشحنات من السائق</h1>
      {detail.loading && <Spinner />}
      {trip && <TripSummary trip={trip} byId={byId} />}
      <OtpVerifyForm
        title="التحقق وتأكيد الاستلام"
        hint="خذ رمز التحقق من السائق (نفس رمز الرحلة الذي استُخدم عند تسليمها له في فرع المصدر) وأدخله هنا. رمز خاطئ يظهر خطأً وتبقى في هذه الشاشة."
        onVerify={verify}
        busy={busy}
        success={success}
        backHref={`#/warehouse/receive/${tripId}`}
        backText="عودة إلى تفاصيل الرحلة"
      />
    </div>
  );
}
