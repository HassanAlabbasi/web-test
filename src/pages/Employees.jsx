import { useMemo, useState } from 'react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { employeesApi, jobsApi, locationsApi, usersApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Modal, Select, Spinner, optionsFromList } from '../components/ui';
import { useLang } from '../i18n/LanguageContext';

export default function Employees() {
  const { lang, tr } = useLang();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  const list = useFetch(() => employeesApi.list(1, 100));
  const users = useFetch(() => usersApi.list(1, 100));
  const branches = useFetch(() => locationsApi.branches(1, 100));
  const jobs = useFetch(() => jobsApi.list(1, 100));

  const { items } = pageOf(list.data);
  const jobItems = pageOf(jobs.data).items;
  const userById = useMemo(() => {
    const m = new Map();
    pageOf(users.data).items.forEach((u) => m.set(u.id, u));
    return m;
  }, [users.data]);
  const branchById = useMemo(() => {
    const m = new Map();
    pageOf(branches.data).items.forEach((b) => m.set(b.id, b));
    return m;
  }, [branches.data]);

  const alignStart = lang === 'ar' ? 'right' : 'left';

  const remove = async (emp) => {
    const empLabel = userById.get(emp.user_id)?.full_name || emp.id;
    if (!window.confirm(tr(`حذف ملف الموظف ${empLabel}؟`, `Delete employee profile "${empLabel}"?`))) return;
    setActionError(null);
    try {
      await employeesApi.remove(emp.id);
      setNotice(tr('تم حذف ملف الموظف', 'Employee profile deleted'));
      list.reload();
    } catch (err) { setActionError(err); }
  };

  return (
    <div>
      <h1 className="page-title">{tr('الموظفون', 'Employees')}</h1>
      <div className="page-sub">
        {tr('ملفات موظفي الفروع المرتبطة بحسابات المستخدمين (حساب واحد لكل موظف)', 'Branch employee profiles linked 1:1 with user accounts')}
      </div>

      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar">
        <button className="btn primary" onClick={() => { setEditing(null); setShowForm(true); }}>
          {tr('+ موظف جديد', '+ New Employee')}
        </button>
      </div>

      <div className="card">
        {list.loading && <Spinner />}
        <ErrorBox error={list.error} onRetry={list.reload} />
        {!list.loading && items.length === 0 && <Empty text={tr('لا يوجد موظفون بعد', 'No employees yet')} />}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{tr('الموظف', 'Employee')}</th>
                  <th>{tr('الهاتف', 'Phone')}</th>
                  <th>{tr('الفرع', 'Branch')}</th>
                  <th>{tr('الوظيفة', 'Job Title')}</th>
                  <th>{tr('الرقم الوظيفي', 'Employee #')}</th>
                  <th>{tr('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((emp) => {
                  const u = userById.get(emp.user_id);
                  return (
                    <tr key={emp.id}>
                      <td>{u?.full_name || tr('مستخدم غير معروف', 'Unknown User')}</td>
                      <td dir="ltr" style={{ textAlign: alignStart }}>{u?.phone || '—'}</td>
                      <td>{branchById.get(emp.branch_id)?.name || (emp.branch_id ? tr('فرع غير معروف', 'Unknown Branch') : '—')}</td>
                      <td>{emp.job?.name || '—'}</td>
                      <td>{emp.employee_number || '—'}</td>
                      <td>
                        <div className="btn-row">
                          <button className="btn small" onClick={() => { setEditing(emp); setShowForm(true); }}>
                            {tr('تعديل', 'Edit')}
                          </button>
                          <button className="btn small danger" onClick={() => remove(emp)}>
                            {tr('حذف', 'Delete')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="page-sub" style={{ marginTop: 18 }}>
        {tr('تُدار المسميات الوظيفية من ', 'Job titles are managed on the ')}
        <a href="#/jobs">{tr('صفحة الوظائف', 'Jobs page')}</a>
        {tr(' — وتظهر هنا في نموذج الموظف.', ' — and appear in the employee form.')}
      </div>

      {showForm && (
        <EmployeeFormModal
          employee={editing}
          users={pageOf(users.data).items}
          branches={pageOf(branches.data).items}
          jobs={jobItems}
          onClose={() => setShowForm(false)}
          onDone={() => {
            setShowForm(false);
            setNotice(editing ? tr('تم تحديث الموظف', 'Employee updated') : tr('تم إنشاء ملف الموظف', 'Employee profile created'));
            list.reload();
          }}
        />
      )}
    </div>
  );
}

function EmployeeFormModal({ employee, users, branches, jobs, onClose, onDone }) {
  const { tr } = useLang();
  const isEdit = !!employee;
  const [form, setForm] = useState({
    user_id: employee?.user_id || '',
    branch_id: employee?.branch_id || '',
    job_id: employee?.job_id || '',
    employee_number: employee?.employee_number || '',
  });
  const [errors, setErrors] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors(null);
    try {
      if (isEdit) {
        await employeesApi.update(employee.id, {
          branch_id: Number(form.branch_id),
          job_id: Number(form.job_id),
          employee_number: form.employee_number || null,
        });
      } else {
        await employeesApi.create({
          user_id: Number(form.user_id),
          branch_id: Number(form.branch_id),
          job_id: Number(form.job_id),
          employee_number: form.employee_number || null,
        });
      }
      onDone();
    } catch (err) {
      setErrors(err.errors || null);
      setError(err.errors ? null : err);
    } finally {
      setBusy(false);
    }
  };

  const employeeUsers = users.filter((u) => u.role === 'employee' || u.role === 'branch_manager');

  return (
    <Modal title={isEdit ? tr('تعديل موظف', 'Edit Employee') : tr('موظف جديد', 'New Employee')} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox error={error} />
        {!isEdit && (
          <Field
            label={tr('حساب المستخدم (بدور موظف أو مدير فرع)', 'User Account (Employee or Branch Manager)')}
            name="user_id"
            errors={errors}
            hint={
              employeeUsers.length === 0
                ? tr('لا توجد حسابات بدور «موظف» أو «مدير فرع» بعد — أنشئ الحساب أولاً من صفحة المستخدمين', 'No employee or branch manager accounts yet — create one first on the Users page')
                : undefined
            }
          >
            <Select
              name="user_id"
              value={form.user_id}
              onChange={set('user_id')}
              placeholder={tr('اختر الحساب…', 'Select account…')}
              options={optionsFromList(employeeUsers, 'id', (u) => `${u.full_name} — ${u.phone}`)}
            />
          </Field>
        )}
        <Field label={tr('الفرع', 'Branch')} name="branch_id" errors={errors}>
          <Select
            name="branch_id"
            value={form.branch_id}
            onChange={set('branch_id')}
            placeholder={tr('اختر الفرع…', 'Select branch…')}
            options={optionsFromList(branches, 'id', (b) => b.name)}
          />
        </Field>
        <Field
          label={tr('الوظيفة', 'Job Title')}
          name="job_id"
          errors={errors}
          hint={
            jobs.length === 0
              ? tr('لا توجد وظائف بعد — أضف وظيفة أولاً من صفحة الوظائف', 'No job titles yet — add one first on the Jobs page')
              : undefined
          }
        >
          <Select
            name="job_id"
            value={form.job_id}
            onChange={set('job_id')}
            placeholder={tr('اختر الوظيفة…', 'Select job title…')}
            options={optionsFromList(jobs, 'id', (j) => j.name)}
          />
        </Field>
        <Field label={tr('الرقم الوظيفي (اختياري)', 'Employee Number (Optional)')} name="employee_number" errors={errors}>
          <input name="employee_number" value={form.employee_number} onChange={set('employee_number')} />
        </Field>
        <div className="btn-row">
          <button className="btn primary" disabled={busy}>
            {busy ? tr('جارٍ الحفظ…', 'Saving…') : tr('حفظ', 'Save')}
          </button>
          <button type="button" className="btn" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}
