import { useState } from 'react';
import { Check, CheckCheck, RefreshCw } from 'lucide-react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { notificationsApi } from '../api/endpoints';
import { Empty, ErrorBox, Pagination, Spinner } from '../components/ui';
import { fmtDateTime } from '../utils/labels';

export default function Notifications() {
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const list = useFetch(() => notificationsApi.list(page, 20), [page]);
  const { items, meta } = pageOf(list.data);
  const unread = list.data?.unread_count || 0;

  const markRead = async (n) => {
    if (n.is_read || busyKey) return;
    setBusyKey(`read-${n.id}`);
    try {
      await notificationsApi.markRead(n.id);
      list.reload();
    } catch (err) { setActionError(err); }
    finally { setBusyKey(null); }
  };

  const markAll = async () => {
    if (busyKey) return;
    setBusyKey('all');
    setActionError(null);
    try {
      await notificationsApi.markAllRead();
      setNotice('تم تعليم كل الإشعارات كمقروءة');
      list.reload();
    } catch (err) { setActionError(err); }
    finally { setBusyKey(null); }
  };

  return (
    <div>
      <h1 className="page-title">الإشعارات</h1>
      <div className="page-sub">{unread > 0 ? `لديك ${unread} إشعار غير مقروء` : 'لا توجد إشعارات غير مقروءة'}</div>
      {notice && <div className="alert ok">{notice}</div>}
      <ErrorBox error={actionError} />
      <div className="toolbar">
        <button className="btn teal with-icon" onClick={markAll} disabled={unread === 0 || !!busyKey}>
          <CheckCheck size={16} aria-hidden="true" />
          {busyKey === 'all' ? 'جارٍ التعليم…' : 'تعليم الكل كمقروء'}
        </button>
        <button
          className="btn icon-only" onClick={() => list.reload()}
          title="تحديث" aria-label="تحديث"
        >
          <RefreshCw size={16} aria-hidden="true" />
        </button>
      </div>

      {list.loading && <Spinner />}
      <ErrorBox error={list.error} onRetry={list.reload} />
      {!list.loading && items.length === 0 && <Empty text="لا توجد إشعارات" />}
      {items.map((n) => (
        <div key={n.id} className={`notif-item${n.is_read ? '' : ' unread'}`}>
          <div style={{ flex: 1 }}>
            <div className="n-title">{n.title}</div>
            {n.body && <div className="n-body">{n.body}</div>}
            <div className="n-date">{fmtDateTime(n.created_at)}{(n.shipment_tracking_number || n.tracking_number || n.shipment?.tracking_number) ? ` — شحنة ${n.shipment_tracking_number || n.tracking_number || n.shipment?.tracking_number}` : ''}</div>
          </div>
          {!n.is_read && (
            <button
              className="btn small icon-only" disabled={!!busyKey} onClick={() => markRead(n)}
              title="تعليم كمقروء" aria-label="تعليم كمقروء"
            >
              <Check size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
      <Pagination meta={meta} onPage={setPage} />
    </div>
  );
}
