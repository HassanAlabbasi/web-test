import { ChangePasswordForm } from '../components/PasswordFlows';

// Staff personal data is read-only (Ahmed 2026-12-17); the only
// change a warehouse keeper may make is his own password.
export default function ChangePassword() {
  return (
    <div>
      <h1 className="page-title">تغيير كلمة المرور</h1>
      <div className="page-sub">بياناتك الشخصية للعرض فقط؛ ما تستطيع تغييره هو كلمة المرور فقط.</div>
      <div className="card">
        <ChangePasswordForm />
      </div>
    </div>
  );
}
