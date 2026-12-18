import { useEffect, useState } from 'react';
import { useAuth } from './auth/AuthContext';
import Layout from './components/Layout';
import { TripsList, TripDetail } from './pages/Trips';
import BranchShipments from './pages/BranchShipments';
import PickupQueue from './pages/PickupQueue';
import PickupTracking from './pages/PickupTracking';
import Couriers from './pages/Couriers';
import BranchEmployees from './pages/BranchEmployees';
import Holidays from './pages/Holidays';
import WorkingDays from './pages/WorkingDays';
import BranchProfile from './pages/BranchProfile';
import EmployeeConsole from './pages/EmployeeConsole';
import ReceiveShipment from './pages/ReceiveShipment';
import DriverReceipt from './pages/DriverReceipt';
import BulkTransfer from './pages/BulkTransfer';
import EmployeeCreateShipment from './pages/EmployeeCreateShipment';
import Notifications from './pages/Notifications';

function useHashRoute() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || '/');
  useEffect(() => {
    const onChange = () => setRoute(window.location.hash.slice(1) || '/');
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

// Manager-only pages are never rendered for employees (not merely
// disabled) — and the backend enforces the same rules server-side.
const MANAGER_ROUTES = ['/trips', '/shipments', '/pickup-queue', '/pickup-tracking', '/couriers', '/employees', '/holidays', '/working-days', '/branch', '/notifications'];
const EMPLOYEE_ROUTES = ['/console', '/console/receive', '/console/driver-receipt', '/console/transfer', '/console/create', '/trips', '/notifications'];

export default function BranchApp() {
  const { isBranchManager } = useAuth();
  const fullRoute = useHashRoute();
  const route = fullRoute.replace(/^\/branch/, '') || '/';
  const home = isBranchManager ? '#/branch/trips' : '#/branch/console';

  const tripMatch = route.match(/^\/trips\/(\d+)$/);
  let page = null;
  if (tripMatch) {
    page = <TripDetail tripId={Number(tripMatch[1])} />;
  } else if (isBranchManager && MANAGER_ROUTES.includes(route)) {
    page = {
      '/trips': <TripsList />,
      '/shipments': <BranchShipments />,
      '/pickup-queue': <PickupQueue />,
      '/pickup-tracking': <PickupTracking />,
      '/couriers': <Couriers />,
      '/employees': <BranchEmployees />,
      '/holidays': <Holidays />,
      '/working-days': <WorkingDays />,
      '/branch': <BranchProfile />,
      '/notifications': <Notifications />,
    }[route];
  } else if (!isBranchManager && EMPLOYEE_ROUTES.includes(route)) {
    page = {
      '/console': <EmployeeConsole />,
      '/console/receive': <ReceiveShipment />,
      '/console/driver-receipt': <DriverReceipt />,
      '/console/transfer': <BulkTransfer />,
      '/console/create': <EmployeeCreateShipment />,
      '/trips': <TripsList />,
      '/notifications': <Notifications />,
    }[route];
  }

  if (!page) {
    // Route not allowed for this role (or unknown): send the user home.
    return (
      <Layout route={fullRoute}>
        <div className="alert info">
          هذه الصفحة غير متاحة لحسابك. <a href={home}>العودة إلى الصفحة الرئيسية</a>
        </div>
      </Layout>
    );
  }

  return <Layout route={fullRoute}>{page}</Layout>;
}

