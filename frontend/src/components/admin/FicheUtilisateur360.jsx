// ============================================================
// Fichier : frontend/src/components/admin/FicheUtilisateur360.jsx
// Vue complète 360° d'un utilisateur (Identité, Missions, Paiements, Statut)
// ============================================================

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft, User, Phone, Mail, MapPin, ShieldCheck, Calendar,
  Briefcase, CreditCard, CheckCircle2, Clock, XCircle, AlertTriangle,
  RefreshCw, Ban, UserCheck, FileText
} from 'lucide-react';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_BACKEND_URL ||
  'https://newvision-backend.onrender.com'
).replace(/\/+$/, '');

function getAuthHeaders() {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatMontant(val) {
  const num = Number(val);
  if (Number.isNaN(num)) return '0 FCFA';
  return `${num.toLocaleString('fr-FR')} FCFA`;
}

export default function FicheUtilisateur360() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('missions');

  const [utilisateur, setUtilisateur] = useState(null);
  const [missions, setMissions] = useState([]);
  const [paiements, setPaiements] = useState([]);

  const chargerDonnees360 = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const headers = getAuthHeaders();

      // 1. Tentative sur une route dédiée /api/admin/utilisateurs/:id/360 ou /api/users/:id
      const endpointsUser = [
        `${API_BASE_URL}/api/admin/utilisateurs/${id}/360`,
        `${API_BASE_URL}/api/admin/utilisateurs/${id}`,
        `${API_BASE_URL}/api/users/${id}`,
        `${API_BASE_URL}/api/utilisateurs/${id}`,
      ];

      let userData = null;
      let missionsData = null;
      let paiementsData = null;

      for (const url of endpointsUser) {
        try {
          const res = await fetch(url, { headers });
          if (res.ok) {
            const json = await res.json();
            if (json.utilisateur || json.user) {
              userData = json.utilisateur || json.user;
              if (Array.isArray(json.missions)) missionsData = json.missions;
              if (Array.isArray(json.reservations)) missionsData = json.reservations;
              if (Array.isArray(json.paiements)) paiementsData = json.paiements;
            } else if (json.id || json._id || json.nom || json.telephone) {
              userData = json;
            }
            if (userData) break;
          }
        } catch {
          // Essayer l'endpoint suivant
        }
      }

      if (!userData) {
        throw new Error(
          `Impossible de récupérer l'utilisateur #${id}. Vérifiez que la route backend existe et que vous êtes connecté en administrateur.`
        );
      }

      setUtilisateur(userData);

      // 2. Charger les réservations / missions liées si non fournies par la route 360
      if (!missionsData) {
        const endpointsMissions = [
          `${API_BASE_URL}/api/admin/reservations`,
          `${API_BASE_URL}/api/reservations`,
          `${API_BASE_URL}/api/missions`,
        ];
        for (const url of endpointsMissions) {
          try {
            const res = await fetch(url, { headers });
            if (res.ok) {
              const json = await res.json();
              const liste = Array.isArray(json)
                ? json
                : json.reservations || json.missions || json.data || [];
              missionsData = liste.filter(
                m =>
                  String(m.clientId) === String(id) ||
                  String(m.utilisateurId) === String(id) ||
                  String(m.userId) === String(id) ||
                  String(m.prestataireId) === String(id) ||
                  String(m.fournisseurId) === String(id)
              );
              break;
            }
          } catch {
            // Continuer
          }
        }
      }

      // 3. Charger les paiements liés si non fournis
      if (!paiementsData) {
        const endpointsPaiements = [
          `${API_BASE_URL}/api/admin/paiements`,
          `${API_BASE_URL}/api/paiements`,
        ];
        for (const url of endpointsPaiements) {
          try {
            const res = await fetch(url, { headers });
            if (res.ok) {
              const json = await res.json();
              const liste = Array.isArray(json)
                ? json
                : json.paiements || json.data || [];
              paiementsData = liste.filter(
                p =>
                  String(p.utilisateurId) === String(id) ||
                  String(p.userId) === String(id) ||
                  String(p.clientId) === String(id)
              );
              break;
            }
          } catch {
            // Continuer
          }
        }
      }

      setMissions(Array.isArray(missionsData) ? missionsData : []);
      setPaiements(Array.isArray(paiementsData) ? paiementsData : []);
    } catch (err) {
      setError(err.message || 'Erreur lors du chargement de la fiche 360.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    chargerDonnees360();
  }, [chargerDonnees360]);

  const handleToggleStatut = async () => {
    if (!utilisateur) return;
    const actuelActif = utilisateur.actif !== false && utilisateur.statut !== 'SUSPENDU';
    const nouveauStatut = actuelActif ? 'SUSPENDU' : 'ACTIF';

    setActionLoading(true);
    try {
      const headers = getAuthHeaders();
      const endpointsUpdate = [
        `${API_BASE_URL}/api/admin/utilisateurs/${id}/statut`,
        `${API_BASE_URL}/api/admin/utilisateurs/${id}`,
        `${API_BASE_URL}/api/users/${id}`,
      ];

      let misAJour = false;
      for (const url of endpointsUpdate) {
        try {
          const res = await fetch(url, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
              actif: !actuelActif,
              statut: nouveauStatut,
              valide: !actuelActif,
            }),
          });
          if (res.ok) {
            misAJour = true;
            break;
          }
        } catch {
          // Essayer suivant
        }
      }

      if (misAJour) {
        setUtilisateur(prev => ({
          ...prev,
          actif: !actuelActif,
          statut: nouveauStatut,
        }));
      } else {
        alert("Aucune route PATCH de mise à jour de statut n'a répondu sur le backend.");
      }
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3">
        <RefreshCw className="h-8 w-8 animate-spin text-[#061A3A]" />
        <p className="text-sm font-bold text-slate-600">
          Chargement du profil 360° de l&apos;utilisateur #{id}...
        </p>
      </div>
    );
  }

  if (error || !utilisateur) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3 text-rose-700">
          <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0" />
          <div>
            <h2 className="text-base font-black">Erreur de chargement Fiche 360°</h2>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#061A3A] px-4 py-2 text-xs font-bold text-white"
              >
                <ArrowLeft size={14} /> Retour Admin
              </button>
              <button
                type="button"
                onClick={chargerDonnees360}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                <RefreshCw size={14} /> Réessayer
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const nomComplet =
    [utilisateur.prenom, utilisateur.nom].filter(Boolean).join(' ') ||
    utilisateur.name ||
    `Utilisateur #${id}`;
  const roleLabel = String(utilisateur.role || utilisateur.type || 'client').toUpperCase();
  const estActif = utilisateur.actif !== false && utilisateur.statut !== 'SUSPENDU';

  const totalFinancier = paiements.reduce(
    (acc, p) => acc + (Number(p.montant || p.amount || p.total) || 0),
    0
  );
  const missionsTerminees = missions.filter(m =>
    ['TERMINEE', 'VALIDEE', 'TERMINE', 'VALIDE'].includes(String(m.statut || '').toUpperCase())
  ).length;

  return (
    <div className="space-y-6">
      {/* Barre supérieure */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/admin"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <ArrowLeft size={15} /> Retour Administration
          </Link>
          <span className="rounded-lg bg-[#061A3A] px-2.5 py-1 text-xs font-black text-[#F2B632]">
            VUE 360° • ID #{id}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={chargerDonnees360}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw size={14} /> Actualiser
          </button>

          <button
            type="button"
            disabled={actionLoading}
            onClick={handleToggleStatut}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition ${
              estActif
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {estActif ? <Ban size={14} /> : <UserCheck size={14} />}
            {estActif ? 'Suspendre le compte' : 'Activer / Valider le compte'}
          </button>
        </div>
      </div>

      {/* Carte d'identité principale */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#061A3A] text-xl font-black text-[#F2B632]">
              {nomComplet.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black text-[#061A3A]">{nomComplet}</h1>
                <span className="rounded-full bg-blue-50 px-3 py-0.5 text-xs font-extrabold text-[#123D72]">
                  {roleLabel}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-extrabold ${
                    estActif
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {estActif ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                  {estActif ? 'Compte Actif' : 'Suspendu / En attente'}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Phone size={14} className="text-[#061A3A]" />
                  {utilisateur.telephone || utilisateur.phone || 'Non renseigné'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Mail size={14} className="text-[#061A3A]" />
                  {utilisateur.email || 'Aucun email'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={14} className="text-[#061A3A]" />
                  {utilisateur.quartier || utilisateur.ville || utilisateur.adresse || 'Niamey'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={14} className="text-[#061A3A]" />
                  Inscrit le {formatDate(utilisateur.createdAt || utilisateur.dateInscription)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Informations métier / recrutement si prestataire */}
        {(utilisateur.specialite || utilisateur.metier || utilisateur.description || utilisateur.experience) && (
          <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-700">
            <p className="font-extrabold text-[#061A3A]">Dossier Professionnel / Recrutement :</p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
              <div>
                <span className="text-slate-500">Spécialité : </span>
                <span className="font-bold">{utilisateur.specialite || utilisateur.metier || '—'}</span>
              </div>
              <div>
                <span className="text-slate-500">Expérience : </span>
                <span className="font-bold">{utilisateur.experience || '—'}</span>
              </div>
              <div>
                <span className="text-slate-500">Zone : </span>
                <span className="font-bold">{utilisateur.zone || utilisateur.quartier || 'Niamey'}</span>
              </div>
            </div>
            {utilisateur.description && (
              <p className="mt-2 text-slate-600">{utilisateur.description}</p>
            )}
          </div>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase">Missions / Réservations</span>
            <Briefcase size={18} className="text-[#061A3A]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#061A3A]">{missions.length}</p>
          <p className="mt-1 text-xs text-slate-500">Dont {missionsTerminees} terminée(s)</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase">Volume Financier</span>
            <CreditCard size={18} className="text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-700">{formatMontant(totalFinancier)}</p>
          <p className="mt-1 text-xs text-slate-500">{paiements.length} transaction(s)</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase">Habilitation &amp; Sécurité</span>
            <ShieldCheck size={18} className="text-[#F2B632]" />
          </div>
          <p className="mt-2 text-2xl font-black text-[#061A3A]">{roleLabel}</p>
          <p className="mt-1 text-xs text-slate-500">
            {estActif ? 'Accès autorisé sur la plateforme' : 'Accès restreint'}
          </p>
        </div>
      </div>

      {/* Onglets détaillés */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex border-b border-slate-200 px-4 pt-3">
          <button
            type="button"
            onClick={() => setActiveTab('missions')}
            className={`border-b-2 px-4 py-2.5 text-xs font-extrabold transition ${
              activeTab === 'missions'
                ? 'border-[#061A3A] text-[#061A3A]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Missions &amp; Réservations ({missions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('paiements')}
            className={`border-b-2 px-4 py-2.5 text-xs font-extrabold transition ${
              activeTab === 'paiements'
                ? 'border-[#061A3A] text-[#061A3A]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Paiements ({paiements.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('brut')}
            className={`border-b-2 px-4 py-2.5 text-xs font-extrabold transition ${
              activeTab === 'brut'
                ? 'border-[#061A3A] text-[#061A3A]'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Données Brutes (JSON)
          </button>
        </div>

        <div className="p-5">
          {activeTab === 'missions' && (
            missions.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Aucune mission ou réservation enregistrée pour cet utilisateur.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4">ID</th>
                      <th className="py-2.5 pr-4">Service / Objet</th>
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Montant</th>
                      <th className="py-2.5">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {missions.map((m, idx) => (
                      <tr key={m.id || idx}>
                        <td className="py-3 pr-4 font-bold text-[#061A3A]">#{m.id || idx + 1}</td>
                        <td className="py-3 pr-4 font-semibold text-slate-800">
                          {m.serviceNom || m.titre || m.description || 'Intervention'}
                        </td>
                        <td className="py-3 pr-4 text-slate-500">
                          {formatDate(m.dateIntervention || m.createdAt)}
                        </td>
                        <td className="py-3 pr-4 font-bold text-slate-700">
                          {formatMontant(m.montant || m.prix || 0)}
                        </td>
                        <td className="py-3">
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-slate-700">
                            <Clock size={11} />
                            {m.statut || 'EN_ATTENTE'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'paiements' && (
            paiements.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                Aucun paiement enregistré pour cet utilisateur.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-4">Réf</th>
                      <th className="py-2.5 pr-4">Méthode</th>
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Montant</th>
                      <th className="py-2.5">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paiements.map((p, idx) => (
                      <tr key={p.id || idx}>
                        <td className="py-3 pr-4 font-bold text-[#061A3A]">
                          {p.reference || `#${p.id || idx + 1}`}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">{p.methode || p.moyen || '—'}</td>
                        <td className="py-3 pr-4 text-slate-500">{formatDate(p.createdAt || p.date)}</td>
                        <td className="py-3 pr-4 font-bold text-emerald-700">
                          {formatMontant(p.montant || p.amount || 0)}
                        </td>
                        <td className="py-3 font-bold text-slate-700">{p.statut || 'PAYE'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'brut' && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                <FileText size={14} /> Champs exacts renvoyés par la base de données :
              </div>
              <pre className="max-h-96 overflow-auto rounded-xl bg-slate-900 p-4 text-xs text-emerald-300">
                {JSON.stringify(utilisateur, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}