import { useEffect, useState } from 'react';
import Layout from './components/Layout';
import { TransferDetail, TransfersList } from './pages/Transfers';
import { HandoverDetail, HandoverList, HandoverVerify } from './pages/Handover';
import { ReceiveDetail, ReceiveList, ReceiveVerify } from './pages/Receive';
import Notifications from './pages/Notifications';
import ChangePassword from './pages/ChangePassword';

function useHashRoute() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || '/');
  useEffect(() => {
    const onChange = () => setRoute(window.location.hash.slice(1) || '/');
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export default function WarehouseApp() {
  const fullRoute = useHashRoute();
  const route = fullRoute.replace(/^\/warehouse/, '') || '/';

  let page = null;
  const transferMatch = route.match(/^\/transfers\/(\d+)$/);
  const handoverMatch = route.match(/^\/handover\/(\d+)$/);
  const handoverVerifyMatch = route.match(/^\/handover\/(\d+)\/verify$/);
  const receiveMatch = route.match(/^\/receive\/(\d+)$/);
  const receiveVerifyMatch = route.match(/^\/receive\/(\d+)\/verify$/);

  if (route === '/transfers') page = <TransfersList />;
  else if (route === '/change-password') page = <ChangePassword />;
  else if (transferMatch) page = <TransferDetail transferId={Number(transferMatch[1])} />;
  else if (route === '/handover') page = <HandoverList />;
  else if (handoverVerifyMatch) page = <HandoverVerify tripId={Number(handoverVerifyMatch[1])} />;
  else if (handoverMatch) page = <HandoverDetail tripId={Number(handoverMatch[1])} />;
  else if (route === '/receive') page = <ReceiveList />;
  else if (receiveVerifyMatch) page = <ReceiveVerify tripId={Number(receiveVerifyMatch[1])} />;
  else if (receiveMatch) page = <ReceiveDetail tripId={Number(receiveMatch[1])} />;
  else if (route === '/notifications') page = <Notifications />;

  if (!page) {
    return (
      <Layout route={fullRoute}>
        <div className="alert info">
          هذه الصفحة غير موجودة في لوحة أمين المخزن. <a href="#/warehouse/transfers">العودة إلى تحويلات المخزن</a>
        </div>
      </Layout>
    );
  }

  return <Layout route={fullRoute}>{page}</Layout>;
}

