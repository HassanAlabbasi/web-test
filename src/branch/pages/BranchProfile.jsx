import { useFetch } from '../hooks/useFetch';
import { employeesApi, schedulesApi } from '../api/endpoints';
import { useAuth } from '../auth/AuthContext';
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
export default function BranchProfile() {
  const { isBranchManager } = useAuth();
  const { branch, branchId, loading: branchLoading, branchName } = useMyBranch();
  // Human labels only — never raw ids (owner's rule). City/district
  // names resolve from the reference data; the manager's name/phone
  // from the own-branch employees list (manager role only).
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

  return (
    <div>
      <h1 className="page-title">ملف الفرع</h1>
      <div className="page-sub">بيانات فرعك — قراءة فقط؛ التعديل من صلاحيات مدير النظام.</div>

      {branchLoading && <Spinner />}
      {!branchLoading && !branch && <Empty text="تعذّر تحديد فرعك" />}
      {branch && (
        <div className="card" style={{ marginBottom: 16 }}>
          <dl className="kv">
            <dt>اسم الفرع</dt><dd><strong>{branchName}</strong></dd>
            <dt>الحالة</dt><dd>{label(BRANCH_STATUSES, branch.status)}</dd>
            <dt>سعر التوصيل (الاستلام)</dt><dd>{fmtMoney(live?.delivery_price ?? branch.delivery_price)}</dd>
            <dt>العنوان</dt><dd>{branch.address_details || '—'}</dd>
            <dt>المدينة</dt><dd>{live?.city_name || branch.city?.name_ar || branch.city?.name || branch.city_name || cityName(branch.city_id) || 'غير محددة'}</dd>
            <dt>المديرية</dt><dd>{live?.district_name || branch.district?.name_ar || branch.district?.name || branch.district_name || districtName(branch.district_id) || 'غير محددة'}</dd>
            <dt>الإحداثيات</dt><dd>{branch.latitude != null && branch.longitude != null ? `${branch.latitude}, ${branch.longitude}` : '—'}</dd>
            <dt>مدير الفرع</dt><dd>{managerLabel ? <>{managerLabel}{managerPhone && <> — <span dir="ltr">{managerPhone}</span></>}</> : 'غير محدد'}</dd>
          </dl>
          <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 0 }}>
            «سعر التوصيل» هو رسوم الاستلام من المرسل إلى الفرع (وليس سعر الشحن بين
            المحافظات) — ويظهر في حساب سعر الشحنة للعميل.
          </p>
        </div>
      )}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>التواريخ المتاحة للاستلام (14 يوماً قادمة)</h3>
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>
          محسوبة من أيام عمل فرعك وعطله — الأيام المغلقة والعطل مستبعدة.
        </p>
        {dates.loading && <Spinner />}
        <ErrorBox error={dates.error} onRetry={dates.reload} />
        {dates.data?.dates && dates.data.dates.length > 0 && (
          <div className="chips">
            {dates.data.dates.map((d) => (
              <span key={d.date} className="badge teal" style={{ fontSize: 13, padding: '6px 12px' }}>
                {fmtDate(d.date)}{d.open_time ? ` — ${d.open_time} إلى ${d.close_time}` : ''}
              </span>
            ))}
          </div>
        )}
        {dates.data?.dates && dates.data.dates.length === 0 && <Empty text="لا توجد تواريخ متاحة في الفترة القادمة" />}
      </div>
      <div className="card">
        <h2 className="page-title" style={{ fontSize: '1.05rem' }}>تغيير كلمة المرور</h2>
        <p className="fy-text-secondary" style={{ fontSize: '0.85rem' }}>
          بياناتك الشخصية للعرض فقط؛ ما تستطيع تغييره هو كلمة المرور فقط.
        </p>
        <ChangePasswordForm />
      </div>
    </div>
  );
}
