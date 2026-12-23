// ============================================================
// Fichier : frontend/src/App.jsx — Kanari Service Premium
// ============================================================

import React, { useState, useEffect } from 'react';
import {
  Routes,
  Route,
  Navigate,
  NavLink,
  Link,
  useNavigate,
  useLocation,
  useParams,
} from 'react-router-dom';
import {
  Home,
  Briefcase,
  ShoppingBag,
  ShoppingCart,
  User,
  LogIn,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  IdCard,
  MapPin,
} from 'lucide-react';

// Providers & Contexts
import { AuthProvider, useAuth } from './context/AuthContext';
import { PanierProvider, usePanier } from './context/PanierContext';
import { NavigationProvider } from './context/NavigationContext';

// Composants de protection & utilitaires globaux
import ProtectedRoute from './components/ProtectedRoute';
import GlobalLocationBar from './components/GlobalLocationBar';
import AutoTranslator from './components/AutoTranslator';
import NotificationsInit from './components/NotificationsInit';
import OrderTracking from './components/OrderTracking';

// Composants Badges & Pilotage Kanari
import KanariBadgeGenerator from './components/KanariBadgeGenerator';
import AdminBadgeOrders from './components/AdminBadgeOrders';
import AdminLiveDispatch from './pages/AdminLiveDispatch';

// Pages Publiques & Institutionnelles
import Accueil from './pages/Accueil';
import AProposPage from './pages/AProposPage';
import ServiceSelectionPage from './pages/ServiceSelectionPage';
import ServiceDetailPage from './pages/ServiceDetailPage';
import PanierPage from './pages/PanierPage';
import ReservationPage from './pages/ReservationPage';
import PaiementPage from './pages/PaiementPage';
import BadgeVerifyPage from './pages/BadgeVerifyPage';

// Pages Catalogue & Prestataires
import VoirProduits from './pages/VoirProduitsPage';
import ProduitsParFournisseur from './pages/Produitsparfournisseur';
import ProduitsParService from './pages/ProduitsParService';
import FournisseurProfilePage from './pages/FournisseurProfilePage';

// Pages Authentification
import Login from './pages/Login';
import Register from './pages/Register';
import RegisterUtilisateur from './pages/RegisterUtilisateur';
import RegisterPrestataire from './pages/RegisterPrestataire';

// Dashboards & Espaces Sécurisés
import DashboardClient from './pages/DashboardClient';
import DashboardFournisseur from './pages/DashboardFournisseur';
import DashboardAdmin from './pages/AdminDashboard';
import HistoriquePaiements from './pages/HistoriquePaiements';
import FicheUtilisateur360 from './components/admin/FicheUtilisateur360';

const API_BASE_URL = (
  import.meta.env?.VITE_API_URL ||
  process.env.REACT_APP_API_URL ||
  'https://newvision-backend.onrender.com'
).replace(/\/+$/, '');

function hasAdminPrivileges(user) {
  if (!user) return false;
  if (String(user.role || '').toLowerCase() === 'admin') return true;
  return Boolean(user.roleAdmin || user.habilitationAdmin);
}

function resolveDashboardPath(user) {
  if (hasAdminPrivileges(user)) return '/admin';

  const role = String(user?.role || user?.type || '').toLowerCase();
  if (role === 'fournisseur' || role === 'prestataire') {
    return '/dashboard-fournisseur';
  }
  return '/dashboard-client';
}

function useSessionState() {
  const auth = useAuth() || {};
  const location = useLocation();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const refresh = () => setTick((t) => t + 1);
    window.addEventListener('storage', refresh);
    window.addEventListener('auth-change', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('auth-change', refresh);
    };
  }, [location.pathname, tick]);

  const storedUser = (() => {
    try {
      const raw =
        localStorage.getItem('user') || localStorage.getItem('utilisateur');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const storedToken = localStorage.getItem('token');
  const token = auth.token || storedToken || '';
  const currentUser =
    auth.user || auth.utilisateur || auth.currentUser || storedUser;
  const isAuthenticated = Boolean(currentUser || token);
  const isAdmin = hasAdminPrivileges(currentUser);
  const dashboardPath = resolveDashboardPath(currentUser);

  return { auth, currentUser, token, isAuthenticated, isAdmin, dashboardPath };
}

function performLogout(auth, navigate) {
  try {
    if (typeof auth.logout === 'function') auth.logout();
    if (typeof auth.deconnexion === 'function') auth.deconnexion();
    if (typeof auth.setUser === 'function') auth.setUser(null);
  } catch (err) {
    console.error('Erreur lors de la déconnexion :', err);
  }

  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('utilisateur');
  window.dispatchEvent(new Event('auth-change'));

  navigate('/login', { replace: true });
}

function AdminRouteGuard({ children }) {
  const { currentUser, isAuthenticated, isAdmin } = useSessionState();
  const auth = useAuth() || {};

  if (auth.loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4">
        <div className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold text-[#061A3A] shadow-sm">
          <span className="h-2.5 w-2.5 animate-ping rounded-full bg-[#F2B632]" />
          Vérification des habilitations...
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" replace />;
  }

  if (!isAdmin) {
    return <Navigate to={resolveDashboardPath(currentUser)} replace />;
  }

  return (
    <ProtectedRoute role="admin" isAdmin={true}>
      {children}
    </ProtectedRoute>
  );
}

/**
 * Redirection propre pour tout lien "Message au partenaire" (/message-partenaire/:id
 * ou /messages/:id) afin de guider directement vers le profil du bon partenaire.
 */
function PartnerMessageRedirect() {
  const { id } = useParams();
  if (id) {
    return <Navigate to={`/fournisseur-profil/${id}`} replace />;
  }
  return <Navigate to="/produits" replace />;
}

/**
 * Pastille de géolocalisation intégrée proprement dans la navbar (desktop & mobile).
 */
function NavbarGeoPill({ compact = false }) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-100 transition hover:border-[#F2B632]/50 hover:bg-white/10 ${
        compact ? 'w-full justify-start' : 'max-w-[180px]'
      } [&_a]:text-[#F2B632] [&_button]:rounded-lg [&_button]:border-0 [&_button]:bg-white/10 [&_button]:px-2 [&_button]:py-0.5 [&_button]:text-[10px] [&_button]:font-bold [&_button]:text-white [&_button:hover]:bg-[#F2B632] [&_button:hover]:text-[#061A3A] [&_div]:!bg-transparent [&_div]:!border-0 [&_div]:!p-0 [&_div]:!text-slate-100 [&_span]:!text-amber-100/90 [&_[class*='bg-pink']]:!bg-transparent [&_[class*='bg-rose']]:!bg-transparent [&_[class*='text-pink']]:!text-[#F2B632] [&_[class*='text-rose']]:!text-[#F2B632]`}
      title="Votre position actuelle"
    >
      <MapPin size={13} className="shrink-0 text-[#F2B632]" />
      <div className="min-w-0 truncate">
        <GlobalLocationBar />
      </div>
    </div>
  );
}

function BadgeGeneratorRoute() {
  const { currentUser, token, isAuthenticated } = useSessionState();
  const auth = useAuth() || {};
  const [enrichedUser, setEnrichedUser] = useState(null);

  useEffect(() => {
    let active = true;
    if (!currentUser?.id || !token) {
      setEnrichedUser(null);
      return;
    }

    const roleStr = String(
      currentUser.role || currentUser.type || ''
    ).toLowerCase();
    const shouldFetchFournisseur =
      roleStr.includes('fournisseur') ||
      roleStr.includes('prestataire') ||
      roleStr.includes('partenaire') ||
      Boolean(currentUser.fournisseurId);

    if (!shouldFetchFournisseur) {
      setEnrichedUser(null);
      return;
    }

    fetch(`${API_BASE_URL}/api/fournisseurs/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const profil = data.data || data.fournisseur || data;
        if (!profil || typeof profil !== 'object') return;

        const serviceName =
          profil.serviceFournisseur?.nom ||
          profil.service?.nom ||
          profil.serviceNom ||
          profil.metier ||
          profil.secteur ||
          profil.nomEntreprise ||
          '';

        setEnrichedUser({
          ...currentUser,
          fournisseurId: profil.id || currentUser.fournisseurId,
          profilFournisseur: profil,
          serviceNom: serviceName || currentUser.serviceNom || '',
          metier: serviceName || currentUser.metier || '',
          telephone:
            profil.telephone ||
            profil.userFournisseur?.telephone ||
            currentUser.telephone ||
            currentUser.phone ||
            '',
          ville:
            profil.quartier || profil.ville || currentUser.ville || 'Niamey',
        });
      })
      .catch(() => {
        if (active) setEnrichedUser(null);
      });

    return () => {
      active = false;
    };
  }, [currentUser, token]);

  if (auth.loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm font-bold text-[#061A3A]">
        Chargement de votre badge...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const baseUser = enrichedUser || currentUser;
  const normalizedUser = baseUser
    ? {
        ...baseUser,
        fullName:
          baseUser.fullName ||
          [baseUser.prenom, baseUser.nom].filter(Boolean).join(' ') ||
          baseUser.nom,
      }
    : null;

  return <KanariBadgeGenerator user={normalizedUser} token={token} />;
}

function AdminBadgeOrdersRoute() {
  const { token } = useSessionState();
  return <AdminBadgeOrders token={token} />;
}

function AdminLiveDispatchRoute() {
  return <AdminLiveDispatch />;
}

function PremiumNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { auth, currentUser, isAuthenticated, isAdmin, dashboardPath } =
    useSessionState();
  const { panier } = usePanier() || {};

  const nbArticles = Array.isArray(panier)
    ? panier.reduce((acc, item) => acc + (Number(item.quantite) || 1), 0)
    : 0;

  const handleLogout = () => {
    setMobileMenuOpen(false);
    performLogout(auth, navigate);
  };

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all duration-150 ${
      isActive
        ? 'bg-[#F2B632] text-[#061A3A] font-extrabold shadow-sm shadow-amber-500/20'
        : 'text-slate-200 hover:bg-white/10 hover:text-white'
    }`;

  const displayName = currentUser?.nom
    ? currentUser.nom.split(' ')[0]
    : currentUser?.prenom
      ? currentUser.prenom
      : 'Mon Espace';

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#061A3A]/95 text-white shadow-lg shadow-[#061A3A]/15 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Marque officielle Kanari */}
        <Link to="/" className="group flex shrink-0 items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-[#F2B632]/40 bg-white p-1 shadow-sm transition-transform duration-150 group-hover:scale-105">
            <img
              src="/logo-kanari.jpg"
              alt="Logo Kanari Service"
              className="h-full w-full object-contain"
            />
          </span>
          <div className="leading-tight">
            <span className="block text-sm font-black tracking-wide text-white sm:text-base">
              KANARI <span className="text-[#F2B632]">SERVICE</span>
            </span>
            <span className="hidden text-[11px] font-medium text-amber-100/80 sm:block">
              Niamey • Services &amp; Boutique
            </span>
          </div>
        </Link>

        {/* Navigation principale (Desktop) */}
        <nav
          className="hidden items-center gap-1 lg:flex"
          aria-label="Navigation principale"
        >
          <NavLink to="/" end className={navLinkClass}>
            <Home size={16} /> Accueil
          </NavLink>
          <NavLink to="/selection" className={navLinkClass}>
            <Briefcase size={16} /> Services
          </NavLink>
          <NavLink to="/produits" className={navLinkClass}>
            <ShoppingBag size={16} /> Boutique
          </NavLink>
          {isAuthenticated && (
            <NavLink to="/mon-badge" className={navLinkClass}>
              <IdCard size={16} /> Badge
            </NavLink>
          )}
          {isAdmin && (
            <>
              <NavLink to="/admin/badges" className={navLinkClass}>
                <ShieldCheck size={16} /> Badges Admin
              </NavLink>
              <NavLink to="/admin/partenaires" className={navLinkClass}>
                <MapPin size={16} /> Partenaires
              </NavLink>
            </>
          )}
          <NavLink to="/a-propos" className={navLinkClass}>
            À propos
          </NavLink>
        </nav>

        {/* Actions à droite */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Géolocalisation intégrée proprement dans la navbar (Desktop) */}
          <div className="hidden xl:flex xl:items-center">
            <NavbarGeoPill />
          </div>

          <Link
            to="/panier"
            className="relative inline-flex h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-white transition hover:border-[#F2B632]/60 hover:bg-white/10 sm:text-sm"
            aria-label="Voir le panier"
          >
            <ShoppingCart size={17} className="text-[#F2B632]" />
            <span className="hidden md:inline">Panier</span>
            {nbArticles > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#F2B632] px-1.5 text-[11px] font-black text-[#061A3A]">
                {nbArticles}
              </span>
            )}
          </Link>

          {isAuthenticated ? (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to={dashboardPath}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#123D72] px-3.5 text-xs font-extrabold text-white ring-1 ring-white/15 transition hover:bg-[#194f91] sm:text-sm"
              >
                {isAdmin ? (
                  <ShieldCheck size={16} className="text-[#F2B632]" />
                ) : (
                  <User size={16} className="text-[#F2B632]" />
                )}
                <span>{isAdmin ? `Admin • ${displayName}` : displayName}</span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                title="Se déconnecter"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-200 transition hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-200"
              >
                <LogOut size={15} />
                <span className="hidden xl:inline">Déconnexion</span>
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="hidden h-10 items-center gap-2 rounded-xl bg-[#F2B632] px-4 text-xs font-extrabold text-[#061A3A] shadow-sm transition hover:bg-[#e5a91f] sm:inline-flex sm:text-sm"
            >
              <LogIn size={16} />
              <span>Connexion</span>
            </Link>
          )}

          <div className="hidden xl:flex xl:items-center">
            <AutoTranslator />
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white transition hover:bg-white/10 lg:hidden"
            aria-label="Ouvrir le menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Menu Mobile / Tablette */}
      {mobileMenuOpen && (
        <div className="border-t border-white/10 bg-[#061A3A] px-4 py-4 shadow-xl lg:hidden">
          <div className="mx-auto flex max-w-3xl flex-col gap-1.5">
            {/* Géolocalisation dans le menu mobile */}
            <div className="mb-1">
              <NavbarGeoPill compact />
            </div>

            <NavLink
              to="/"
              end
              className={navLinkClass}
              onClick={() => setMobileMenuOpen(false)}
            >
              <Home size={17} /> Accueil
            </NavLink>
            <NavLink
              to="/selection"
              className={navLinkClass}
              onClick={() => setMobileMenuOpen(false)}
            >
              <Briefcase size={17} /> Services
            </NavLink>
            <NavLink
              to="/produits"
              className={navLinkClass}
              onClick={() => setMobileMenuOpen(false)}
            >
              <ShoppingBag size={17} /> Boutique
            </NavLink>
            {isAuthenticated && (
              <NavLink
                to="/mon-badge"
                className={navLinkClass}
                onClick={() => setMobileMenuOpen(false)}
              >
                <IdCard size={17} /> Mon Badge
              </NavLink>
            )}
            {isAdmin && (
              <>
                <NavLink
                  to="/admin/badges"
                  className={navLinkClass}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <ShieldCheck size={17} /> Badges Admin
                </NavLink>
                <NavLink
                  to="/admin/partenaires"
                  className={navLinkClass}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <MapPin size={17} /> Partenaires &amp; Carte
                </NavLink>
              </>
            )}
            <NavLink
              to="/a-propos"
              className={navLinkClass}
              onClick={() => setMobileMenuOpen(false)}
            >
              À propos
            </NavLink>

            <div className="my-2 flex flex-col gap-2 border-t border-white/10 pt-3">
              {isAuthenticated ? (
                <>
                  <Link
                    to={dashboardPath}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#123D72] px-4 py-2.5 text-sm font-extrabold text-white ring-1 ring-white/15"
                  >
                    <User size={17} className="text-[#F2B632]" />
                    {isAdmin
                      ? `Espace Admin • ${displayName}`
                      : `Mon Espace • ${displayName}`}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/15 px-4 py-2.5 text-sm font-bold text-rose-200 transition hover:bg-rose-500/25"
                  >
                    <LogOut size={17} />
                    Se déconnecter
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F2B632] px-4 py-2.5 text-sm font-black text-[#061A3A]"
                >
                  <LogIn size={17} />
                  Se connecter
                </Link>
              )}
            </div>

            <div className="pt-1">
              <AutoTranslator />
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function MobileBottomNav() {
  const { isAuthenticated, dashboardPath } = useSessionState();
  const { panier } = usePanier() || {};

  const nbArticles = Array.isArray(panier)
    ? panier.reduce((acc, item) => acc + (Number(item.quantite) || 1), 0)
    : 0;

  const itemClass = ({ isActive }) =>
    `flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-bold transition ${
      isActive ? 'text-[#061A3A]' : 'text-slate-500 hover:text-[#061A3A]'
    }`;

  return (
    <nav
      aria-label="Navigation rapide mobile"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-4">
        <NavLink to="/" end className={itemClass}>
          <Home size={18} />
          <span>Accueil</span>
        </NavLink>
        <NavLink to="/selection" className={itemClass}>
          <Briefcase size={18} />
          <span>Services</span>
        </NavLink>
        <NavLink to="/produits" className={itemClass}>
          <div className="relative">
            <ShoppingBag size={18} />
            {nbArticles > 0 && (
              <span className="absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F2B632] px-1 text-[10px] font-black text-[#061A3A]">
                {nbArticles}
              </span>
            )}
          </div>
          <span>Boutique</span>
        </NavLink>
        <NavLink
          to={isAuthenticated ? dashboardPath : '/login'}
          className={itemClass}
        >
          <User size={18} />
          <span>{isAuthenticated ? 'Espace' : 'Compte'}</span>
        </NavLink>
      </div>
    </nav>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <PanierProvider>
        <NavigationProvider>
          <div className="min-h-screen bg-[#F4F6F9] pb-16 font-sans text-slate-900 antialiased selection:bg-[#F2B632]/30 selection:text-[#061A3A] lg:pb-0">
            <PremiumNavbar />
            <NotificationsInit />

            <main className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
              <Routes>
                <Route path="/" element={<Accueil />} />
                <Route path="/a-propos" element={<AProposPage />} />

                <Route path="/selection" element={<ServiceSelectionPage />} />
                <Route path="/service/:id" element={<ServiceDetailPage />} />
                <Route path="/produits" element={<VoirProduits />} />
                <Route
                  path="/produits/:fournisseurId"
                  element={<ProduitsParFournisseur />}
                />
                <Route
                  path="/produits/service/:serviceId"
                  element={<ProduitsParService />}
                />
                <Route
                  path="/fournisseur-profil/:id?"
                  element={<FournisseurProfilePage />}
                />

                {/* Routes de redirection pour "Message au partenaire" */}
                <Route
                  path="/message-partenaire/:id?"
                  element={<PartnerMessageRedirect />}
                />
                <Route
                  path="/messages/:id?"
                  element={<PartnerMessageRedirect />}
                />

                <Route path="/panier" element={<PanierPage />} />
                <Route path="/reservation" element={<ReservationPage />} />
                <Route path="/paiement" element={<PaiementPage />} />
                <Route
                  path="/suivi-commande/:missionId"
                  element={<OrderTracking />}
                />

                <Route path="/mon-badge" element={<BadgeGeneratorRoute />} />
                <Route path="/badge/:kanariId" element={<BadgeVerifyPage />} />

                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route
                  path="/register-utilisateur"
                  element={<RegisterUtilisateur />}
                />
                <Route
                  path="/register-prestataire"
                  element={<RegisterPrestataire />}
                />

                <Route
                  path="/dashboard-client"
                  element={
                    <ProtectedRoute role="client">
                      <DashboardClient />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/historique-paiements"
                  element={
                    <ProtectedRoute role="client">
                      <HistoriquePaiements />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/client"
                  element={<Navigate to="/dashboard-client" replace />}
                />

                <Route
                  path="/dashboard-fournisseur"
                  element={
                    <ProtectedRoute role="fournisseur">
                      <DashboardFournisseur />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/fournisseur"
                  element={
                    <Navigate to="/dashboard-fournisseur" replace />
                  }
                />

                <Route
                  path="/admin"
                  element={
                    <AdminRouteGuard>
                      <DashboardAdmin />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/badges"
                  element={
                    <AdminRouteGuard>
                      <AdminBadgeOrdersRoute />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/partenaires"
                  element={
                    <AdminRouteGuard>
                      <AdminLiveDispatchRoute />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/utilisateurs/:id/360"
                  element={
                    <AdminRouteGuard>
                      <FicheUtilisateur360 />
                    </AdminRouteGuard>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>

            <MobileBottomNav />
          </div>
        </NavigationProvider>
      </PanierProvider>
    </AuthProvider>
  );
}
