import { useFetch } from '../hooks/useFetch';
import { employeesApi, schedulesApi } from '../api/endpoints';
import { usePlaceNames } from '../hooks/usePlaceNames';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Spinner } from '../components/ui';
import { BRANCH_STATUSES, fmtDate, fmtMoney, label } from '../utils/labels';
import { ChangePasswordForm } from '../components/PasswordFlows';

// Branch profile — READ-ONLY for the branch manager.
// BranchController (create/update/delete) is admin-only, so there is no
// manager edit form: the delivery price and all other fields are shown
// as the backend stores them. The data comes from the public reference
// endpoint (the admin branch endpoint is not callable by this role).
//
// Human labels only: coordinates are never printed as raw numbers —
// when the branch has a saved location it is offered as a map link.
function Fact({ name, children, missing }) {
  return (
    <div className="ui-fact">
      <span className="ui-fact-label">{name}</span>
      {missing
        ? <span className="ui-fact-missing">لم يُسجَّل بعد — يعدّله مدير النظام</span>
        : <span className="ui-fact-value">{children}</span>}
    </div>
  );
}

function weekdayName(dateStr) {
  const d = new Date(`${String(dateStr).slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ar-YE', { weekday: 'long' });
}

function isToday(dateStr) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return String(dateStr).slice(0, 10) === `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export default function BranchProfile() {
  const { branch, branchId, loading: branchLoading, branchName } = useMyBranch();
  // City/district names resolve from the reference data; the manager's
  // name/phone from the own-branch employees list (manager role only).
  const { cityName, districtName } = usePlaceNames();
  // Single source of truth, read live from the backend: delivery
  // price (district, else city) and manager (employee record) come
  // from the branch-profile endpoint, never from cached copies.
  const profile = useFetch(() => employeesApi.branchProfile(), []);
  const live = profile.data?.branch || null;
  const managerLabel = live?.manager?.full_name || null;
  const managerPhone = live?.manager?.phone || null;
  const dates = useFetch(
    () => (branchId ? schedulesApi.availableDates(branchId, 14) : Promise.resolve(null)),
    [branchId],
  );

  const city = live?.city_name || branch?.city?.name_ar || branch?.city?.name || branch?.city_name || cityName(branch?.city_id);
  const district = live?.district_name || branch?.district?.name_ar || branch?.district?.name || branch?.district_name || districtName(branch?.district_id);
  const deliveryPrice = live?.delivery_price ?? branch?.delivery_price;
  const hasLocation = branch?.latitude != null && branch?.longitude != null;

  return (
    <div>
      <h1 className="page-title">ملف الفرع</h1>
      <div className="page-sub">بيانات فرعك — قراءة فقط؛ التعديل من صلاحيات مدير النظام.</div>

      {branchLoading && <Spinner />}
      {!branchLoading && !branch && <Empty text="تعذّر تحديد فرعك" />}
      <ErrorBox error={profile.error} onRetry={profile.reload} />
      {branch && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="ui-card-head-row">
            <h2 className="ui-card-heading">بيانات الفرع — {branchName}</h2>
            <span className={`badge ${branch.status === 'active' ? 'green' : 'gray'}`}>
              {label(BRANCH_STATUSES, branch.status)}
            </span>
          </div>
          <div className="ui-fact-grid">
            <Fact name="اسم الفرع">{branchName}</Fact>
            <Fact name="المدينة / المديرية" missing={!city && !district}>
              {[city, district].filter(Boolean).join(' — ')}
            </Fact>
            <Fact name="مدير الفرع" missing={!managerLabel}>
              {managerLabel}
              {managerPhone && (
                <> — <a href={`tel:${managerPhone}`} dir="ltr">{managerPhone}</a></>
              )}
            </Fact>
            <Fact name="سعر التوصيل (الاستلام)" missing={deliveryPrice == null}>
              {Number(deliveryPrice) === 0 ? 'بدون رسوم استلام' : fmtMoney(deliveryPrice)}
            </Fact>
            <Fact name="العنوان" missing={!branch.address_details}>{branch.address_details}</Fact>
            <Fact name="موقع الفرع" missing={!hasLocation}>
              {hasLocation && (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${branch.latitude}&mlon=${branch.longitude}#map=16/${branch.latitude}/${branch.longitude}`}
                  target="_blank" rel="noreferrer"
                >
                  عرض الموقع على الخريطة
                </a>
              )}
            </Fact>
          </div>
          <p className="hint" style={{ marginBottom: 0 }}>
            «سعر التوصيل» هو رسوم الاستلام من المرسل إلى الفرع (وليس سعر الشحن بين
            المحافظات) — ويظهر في حساب سعر الشحنة للعميل.
          </p>
        </div>
      )}

      <div className="ui-two-col">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>التواريخ المتاحة للاستلام (14 يوماً قادمة)</h3>
          <p className="hint">
            محسوبة من أيام عمل فرعك وعطله — الأيام المغلقة والعطل مستبعدة.
          </p>
          {dates.loading && <Spinner />}
          <ErrorBox error={dates.error} onRetry={dates.reload} />
          {dates.data?.dates && dates.data.dates.length > 0 && (
            <div className="ui-date-grid">
              {dates.data.dates.map((d) => (
                <div key={d.date} className={`ui-date-card${isToday(d.date) ? ' today' : ''}`}>
                  <span className="ui-date-weekday">
                    {weekdayName(d.date)}{isToday(d.date) ? ' — اليوم' : ''}
                  </span>
                  <strong>{fmtDate(d.date)}</strong>
                  {d.open_time && (
                    <span className="ui-date-hours" dir="ltr">{d.open_time} – {d.close_time}</span>
                  )}
                </div>
              ))}
            </div>
          )}
          {dates.data?.dates && dates.data.dates.length === 0 && <Empty text="لا توجد تواريخ متاحة في الفترة القادمة" />}
        </div>

        <div className="card">
          <h2 className="ui-card-heading">تغيير كلمة المرور</h2>
          <p className="hint">
            بياناتك الشخصية للعرض فقط؛ ما تستطيع تغييره هو كلمة المرور فقط.
          </p>
          <ChangePasswordForm />
        </div>
      </div>
    </div>
  );
}
