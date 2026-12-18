import { useState } from 'react';
import { Check, CheckCheck, RefreshCw } from 'lucide-react';
import { useFetch, pageOf } from '../hooks/useFetch';
import { notificationsApi } from '../api/endpoints';
import { Empty, ErrorBox, Field, Pagination, SearchBar, Select, Spinner, optionsFrom } from '../components/ui';
import { fmtDateTime } from '../utils/labels';

// A warehouse-transfer notification: one per batch, title
// "تحويل شحنات إلى المخزن", body "حوّل الموظف X N شحنة إلى مخزن الفرع…",
// shipment_id = null (the batch has no single shipment). Tapping it marks
// it read and opens the pending-transfers queue — the verification view
// for the batch (D6/D7). Other notifications just mark read.
function isTransferNotification(n) {
  return n.title === 'تحويل شحنات إلى المخزن' || (n.body || '').includes('إلى مخزن الفرع');
}

export default function Notifications() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [readFilter, setReadFilter] = useState('');
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const list = useFetch(
    () => notificationsApi.list(page, 20, {
      q: search.trim() || undefined,
      is_read: readFilter === '' ? undefined : readFilter,
    }),
    [page, search, readFilter],
  );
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

  const open = async (n) => {
    if (busyKey) return;
    if (isTransferNotification(n)) {
      await markRead(n);
      window.location.hash = '#/warehouse/transfers';
      return;
    }
    await markRead(n);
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
        <SearchBar
          value={search} onChange={(v) => { setSearch(v); setPage(1); }}
          count={meta?.total ?? items.length}
          onClear={() => { setSearch(''); setReadFilter(''); setPage(1); }}
          placeholder="عنوان الإشعار أو نصه أو رقم التتبع"
        />
        <Field label="الحالة">
          <Select
            name="is_read" value={readFilter}
            onChange={(e) => { setReadFilter(e.target.value); setPage(1); }}
            placeholder="الكل"
            options={optionsFrom({ 0: 'غير مقروء', 1: 'مقروء' })}
          />
        </Field>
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
      {!list.loading && items.length === 0 && <Empty text={search || readFilter ? 'لا توجد إشعارات مطابقة للبحث' : 'لا توجد إشعارات'} />}
      {items.map((n) => (
        <div
          key={n.id}
          className={`notif-item${n.is_read ? '' : ' unread'}${isTransferNotification(n) ? ' clickable' : ''}`}
          onClick={isTransferNotification(n) ? () => open(n) : undefined}
          title={isTransferNotification(n) ? 'انقر لفتح تحويلات المخزن المعلّقة' : undefined}
        >
          <div style={{ flex: 1 }}>
            <div className="n-title">{n.title}</div>
            {n.body && <div className="n-body">{n.body}</div>}
            <div className="n-date">{fmtDateTime(n.created_at)}{n.shipment_tracking_number ? ` — شحنة ${n.shipment_tracking_number}` : ''}</div>
          </div>
          {!n.is_read && !isTransferNotification(n) && (
            <button
              className="btn small icon-only" disabled={!!busyKey} onClick={(e) => { e.stopPropagation(); markRead(n); }}
              title="تعليم كمقروء" aria-label="تعليم كمقروء"
            >
              <Check size={16} aria-hidden="true" />
            </button>
          )}
          {isTransferNotification(n) && (
            <span className="btn small" style={{ alignSelf: 'center' }}>فتح التحويلات ←</span>
          )}
        </div>
      ))}
      <Pagination meta={meta} onPage={setPage} />
    </div>
  );
}
