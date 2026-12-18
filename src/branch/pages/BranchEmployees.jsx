import { useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { authApi, employeesApi } from '../api/endpoints';
import { useMyBranch } from '../hooks/useMyBranch';
import { Empty, ErrorBox, Field, Modal, Select, Spinner } from '../components/ui';
import { DatePicker, ImageUpload, PasswordInput } from '../components/inputs';
import { GENDERS, IDENTITY_TYPES, USER_STATUSES } from '../utils/labels';

// Branch-manager employee management (own branch only).
//
// Creation is ONE merged form like the admin user creation: full name,
// phone, password, gender, identity (type/number/expiry + front/back
// images) and a job dropdown — the backend creates the user account and
// the employee profile in the manager's own branch. The manager never
// sees or types a raw user/job id (Ahmed, 2026-12-17). Delete stays
// admin-only: no delete button here.
export default function BranchEmployees() {
  const { branch, branchName } = useMyBranch();
  const [showForm, setShowForm] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [resetBusy, setResetBusy] = useState(false);

  const list = useFetch(() => employeesApi.list(1, 100));
  const { items } = pageOf(list.data);

  const resetPassword = async (emp) => {
    if (resetBusy) return;
    const phone = emp.user?.phone || emp.phone;
    if (!phone) return;
    setResetBusy(true);
    try {
      await authApi.forgotPassword(phone);
      setNotice('أُرسل رمز إعادة تعيين كلمة المرور برسالة SMS إلى الموظف');
    } catch {
      setNotice('تعذر إرسال رمز إعادة التعيين');
    } finally { setResetBusy(false); }
  };

  return (
    <div>
      <h1 className="page-title">الموظفون</h1>
      <div className="page-sub">
        موظفو فرعك فقط{branch ? <> — فرعك: <strong>{branchName}</strong></> : ''}.
      </div>

      {notice && <div className="alert ok">{notice}</div>}
      <div className="toolbar">
        <button className="btn primary" onClick={() => setShowForm(true)}>+ موظف جديد</button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text="لا يوجد موظفون في فرعك بعد" />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>الاسم</th><th>رقم الهاتف</th><th>الوظيفة</th><th>الفرع</th><th>الرقم الوظيفي</th><th>إجراءات</th></tr></thead>
              <tbody>
                {items.map((emp) => (
                  <tr key={emp.id}>
                    <td>{emp.user?.full_name || emp.full_name || emp.name || '—'}</td>
                    <td dir="ltr">{emp.user?.phone || emp.phone || '—'}</td>
                    <td>{emp.job?.name || emp.job_name || '—'}</td>
                    <td>{emp.branch?.name || branch?.name || '—'}</td>
                    <td>{emp.employee_number || '—'}</td>
                    <td>
                      <button className="btn small" onClick={() => setViewing(emp)}>عرض</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <EmployeeFormModal
          branchName={branchName}
          onClose={() => setShowForm(false)}
          onDone={() => { setShowForm(false); setNotice('تم إنشاء الموظف'); list.reload(); }}
        />
      )}
      {viewing && (
        <Modal title="بيانات الموظف" onClose={() => setViewing(null)}>
          <dl className="detail-list">
            <dt>الاسم</dt><dd>{viewing.user?.full_name || viewing.full_name || viewing.name || '—'}</dd>
            <dt>رقم الهاتف</dt><dd dir="ltr">{viewing.user?.phone || viewing.phone || '—'}</dd>
            <dt>الوظيفة</dt><dd>{viewing.job?.name || viewing.job_name || '—'}</dd>
            <dt>الفرع</dt><dd>{viewing.branch?.name || branchName || '—'}</dd>
            <dt>الرقم الوظيفي</dt><dd>{viewing.employee_number || '—'}</dd>
            <dt>الجنس</dt><dd>{GENDERS[viewing.user?.gender] || '—'}</dd>
            <dt>حالة الحساب</dt><dd>{USER_STATUSES[viewing.user?.status] || '—'}</dd>
            <dt>نوع الهوية</dt><dd>{IDENTITY_TYPES[viewing.user?.identity_type] || '—'}</dd>
            <dt>رقم الهوية</dt><dd dir="ltr">{viewing.user?.identity_number || '—'}</dd>
            <dt>تاريخ انتهاء الهوية</dt><dd dir="ltr">{viewing.user?.identity_expiry_date || '—'}</dd>
          </dl>
          <p className="fy-text-secondary" style={{ fontSize: '0.85rem' }}>
            بيانات الموظف للعرض فقط؛ تعديلها من صلاحيات مدير النظام.
          </p>
          <div className="btn-row" style={{ marginTop: 12 }}>
            <button className="btn" disabled={resetBusy} onClick={() => resetPassword(viewing)}>{resetBusy ? 'جارٍ الإرسال…' : 'إعادة تعيين كلمة المرور'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function EmployeeFormModal({ branchName, onClose, onDone }) {
  const isEdit = false;
  // Two modes in one form (Ahmed, 2026-12-17): pick an existing user
  // account, or enter a new person's data here. Jobs offered exclude
  // «مدير فرع» — a manager adds keeper/driver/courier/branch staff only.
  const [mode, setMode] = useState('new');
  const [existingUserId, setExistingUserId] = useState('');
  const availableFetch = useFetch(() => employeesApi.availableUsers());
  const availableUsers = availableFetch.data?.users || [];
  const user = {};
  const [form, setForm] = useState({
    full_name: user.full_name || user.name || '',
    phone: user.phone || '',
    password: '',
    password_confirmation: '',
    gender: user.gender || 'male',
    identity_type: user.identity_type || 'national_id',
    identity_number: user.identity_number || '',
    identity_expiry_date: (user.identity_expiry_date || '').slice(0, 10),
    job_id: '',
    employee_number: '',
  });
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const jobsFetch = useFetch(() => employeesApi.jobs());
  const jobs = pageOf(jobsFetch.data).items.length
    ? pageOf(jobsFetch.data).items
    : (jobsFetch.data?.jobs || jobsFetch.data?.data || []);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (mode === 'existing') {
      setBusy(true);
      setError(null);
      setErrors(null);
      try {
        await employeesApi.createExisting({
          user_id: Number(existingUserId),
          job_id: Number(form.job_id),
          employee_number: form.employee_number || null,
        });
        onDone();
      } catch (err) {
        setErrors(err.errors || null);
        setError(err.errors ? null : err);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (form.password !== form.password_confirmation) {
      setErrors({ password_confirmation: ['تأكيد كلمة المرور غير متطابق'] });
      return;
    }
    setBusy(true);
    setError(null);
    setErrors(null);
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => {
      if (k === 'password_confirmation') return;
      if (v !== '' && v !== null && v !== undefined) fd.append(k, v);
    });
    if (front) fd.append('identity_front_image', front);
    if (back) fd.append('identity_back_image', back);
    try {
      await employeesApi.create(fd);
      onDone();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={isEdit ? 'تعديل موظف' : 'موظف جديد'} onClose={onClose} wide>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        <ErrorBox error={jobsFetch.error} onRetry={jobsFetch.reload} />
        <div className="btn-row" style={{ marginBottom: 12 }}>
          <button type="button" className={`btn small${mode === 'existing' ? ' primary' : ''}`} onClick={() => setMode('existing')}>
            اختيار حساب مستخدم موجود
          </button>
          <button type="button" className={`btn small${mode === 'new' ? ' primary' : ''}`} onClick={() => setMode('new')}>
            إدخال بيانات مستخدم جديد
          </button>
        </div>
        {mode === 'existing' && (
          <div className="form-grid">
            <Field label="حساب المستخدم" name="user_id" errors={errors}>
              <Select name="user_id" value={existingUserId} onChange={(e) => setExistingUserId(e.target.value)}
                placeholder="اختر الحساب…"
                options={availableUsers.map((u) => ({ value: u.id, label: `${u.full_name} — ${u.phone}` }))} />
            </Field>
            <Field label="الوظيفة" name="job_id" errors={errors}>
              <Select name="job_id" value={form.job_id} onChange={set('job_id')} placeholder="اختر الوظيفة"
                options={jobs.map((j) => ({ value: j.id, label: j.name }))} />
            </Field>
            <Field label="الفرع" name="branch" errors={errors}>
              <input name="branch" value={branchName || 'فرعك'} readOnly />
            </Field>
            <Field label="الرقم الوظيفي (اختياري)" name="employee_number" errors={errors}>
              <input name="employee_number" value={form.employee_number} onChange={set('employee_number')} />
            </Field>
          </div>
        )}
        {mode === 'new' && (
        <div className="form-grid">
          <Field label="الاسم الكامل" name="full_name" errors={errors}>
            <input name="full_name" value={form.full_name} onChange={set('full_name')} required />
          </Field>
          <Field label="رقم الهاتف" name="phone" errors={errors}>
            <input name="phone" value={form.phone} onChange={set('phone')} required />
          </Field>
          <Field label={isEdit ? 'كلمة المرور (اتركها فارغة للإبقاء عليها)' : 'كلمة المرور'} name="password" errors={errors}>
            <PasswordInput name="password" value={form.password} onChange={set('password')} required={!isEdit} autoComplete="new-password" />
          </Field>
          <Field label="تأكيد كلمة المرور" name="password_confirmation" errors={errors}>
            <PasswordInput name="password_confirmation" value={form.password_confirmation} onChange={set('password_confirmation')} required={!isEdit} autoComplete="new-password" />
          </Field>
          <Field label="الجنس" name="gender" errors={errors}>
            <Select name="gender" value={form.gender} onChange={set('gender')}
              options={Object.entries(GENDERS).map(([value, lbl]) => ({ value, label: lbl }))} />
          </Field>
          <Field label="الوظيفة" name="job_id" errors={errors}>
            <Select name="job_id" value={form.job_id} onChange={set('job_id')} placeholder="اختر الوظيفة"
              options={jobs.map((j) => ({ value: j.id, label: j.name }))} />
          </Field>
          <Field label="الفرع" name="branch" errors={errors}>
            <input name="branch" value={branchName || 'فرعك'} readOnly />
          </Field>
          <Field label="الرقم الوظيفي (اختياري)" name="employee_number" errors={errors}>
            <input name="employee_number" value={form.employee_number} onChange={set('employee_number')} />
          </Field>
          <Field label="نوع الهوية" name="identity_type" errors={errors}>
            <Select name="identity_type" value={form.identity_type} onChange={set('identity_type')}
              options={Object.entries(IDENTITY_TYPES).map(([value, lbl]) => ({ value, label: lbl }))} />
          </Field>
          <Field label="رقم الهوية" name="identity_number" errors={errors}>
            <input name="identity_number" value={form.identity_number} onChange={set('identity_number')} required />
          </Field>
          <Field label="تاريخ انتهاء الهوية" name="identity_expiry_date" errors={errors}>
            <DatePicker name="identity_expiry_date" value={form.identity_expiry_date} onChange={set('identity_expiry_date')} required />
          </Field>
          <Field label="صورة الهوية (الوجه الأمامي)" name="identity_front_image" errors={errors}>
            <ImageUpload name="identity_front_image" file={front} onChange={setFront} existingUrl={user.identity_front_image_url || user.identity_front_image} />
          </Field>
          <Field label="صورة الهوية (الوجه الخلفي)" name="identity_back_image" errors={errors}>
            <ImageUpload name="identity_back_image" file={back} onChange={setBack} existingUrl={user.identity_back_image_url || user.identity_back_image} />
          </Field>
        </div>
        )}
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button className="btn primary" disabled={busy || jobsFetch.loading}>
            {busy ? 'جارٍ الحفظ…' : (isEdit ? 'حفظ التعديلات' : 'إنشاء الموظف')}
          </button>
          <button type="button" className="btn" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}
