import { useEffect, useState } from 'react';
import { AuthProvider, useAuth, homeRouteForRole, sectionForRole } from './auth/AuthContext';
import { useLang } from './i18n/LanguageContext';
import { LanguageProvider as BranchLanguageProvider } from './branch/i18n/LanguageContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import Employees from './pages/Employees';
import Jobs from './pages/Jobs';
import Locations from './pages/Locations';
import Fleet from './pages/Fleet';
import { TripsList, TripDetail } from './pages/Trips';
import Shipments from './pages/Shipments';
import Reports from './pages/Reports';
import ParcelTypes from './pages/ParcelTypes';
import Schedules from './pages/Schedules';
import Notifications from './pages/Notifications';
import BranchApp from './branch/App';
import WarehouseApp from './warehouse/App';

function useHashRoute() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || '/');
  useEffect(() => {
    const onChange = () => setRoute(window.location.hash.slice(1) || '/');
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

const ADMIN_ROUTES = [
  '/dashboard', '/users', '/employees', '/jobs', '/locations', '/fleet',
  '/shipments', '/reports', '/trips', '/parcel-types', '/schedules', '/notifications',
];

function AdminShell({ fullRoute }) {
  const { t } = useLang(); // Re-renders active page smoothly when switching AR/EN
  const route = fullRoute.replace(/^\/admin/, '') || '/';

  const tripMatch = route.match(/^\/trips\/(\d+)$/);
  let page = null;
  if (tripMatch) {
    page = <TripDetail tripId={Number(tripMatch[1])} />;
  } else if (ADMIN_ROUTES.includes(route)) {
    page = {
      '/dashboard': <Dashboard />,
      '/users': <Users />,
      '/employees': <Employees />,
      '/jobs': <Jobs />,
      '/locations': <Locations />,
      '/fleet': <Fleet />,
      '/shipments': <Shipments />,
      '/reports': <Reports />,
      '/trips': <TripsList />,
      '/parcel-types': <ParcelTypes />,
      '/schedules': <Schedules />,
      '/notifications': <Notifications />,
    }[route];
  }

  if (!page) {
    return (
      <Layout route={fullRoute}>
        <div className="alert info">
          {t('unavailableRoute')}{' '}
          <a href="#/admin/dashboard" className="fw-bold text-decoration-underline">
            {t('backHome')}
          </a>
        </div>
      </Layout>
    );
  }

  return <Layout route={fullRoute}>{page}</Layout>;
}

// One app, one login page: after sign-in the account's role decides the
// section — admin -> /admin/*, branch_manager/employee -> /branch/*,
// warehouse_keeper -> /warehouse/*. Routes outside the account's own
// section are never rendered; the backend enforces the same rules (and
// the per-employee/job permissions) server-side on every request.
function Shell() {
  const { user } = useAuth();
  const route = useHashRoute();
  const section = user ? sectionForRole(user.role) : null;

  useEffect(() => {
    if (!user) {
      if (route !== '/login') window.location.hash = '#/login';
      return;
    }
    const inSection = section && (route === section || route.startsWith(`${section}/`));
    if (!inSection) window.location.hash = homeRouteForRole(user.role);
  }, [user, route, section]);

  if (!user) return <Login />;
  if (!section || !(route === section || route.startsWith(`${section}/`))) return null;

  if (section === '/admin') return <AdminShell fullRoute={route} />;
  if (section === '/branch') {
    return (
      <BranchLanguageProvider>
        <BranchApp />
      </BranchLanguageProvider>
    );
  }
  return <WarehouseApp />;
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
