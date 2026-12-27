// ============================================================
// 🔧 UTILITAIRE REQUEST (Gère JSON, FormData, 204 et pannes réseau)
// ============================================================

const BASE_URL = import.meta.env.VITE_API_URL || '';

const request = async (endpoint, options = {}) => {
  const url = `${BASE_URL}${endpoint}`;
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  const config = {
    ...options,
    headers,
  };

  console.log(`🌐 Appel API : ${config.method || 'GET'} ${url}`);

  let res;
  try {
    res = await fetch(url, config);
  } catch (networkError) {
    console.warn(`⚠️ Serveur injoignable (Cold Start ou coupure réseau) sur : ${url}`);
    const error = new Error(
      'Le serveur est en train de démarrer ou est inaccessible. Nouvelle tentative en cours...'
    );
    error.status = 503;
    error.isNetworkError = true;
    throw error;
  }

  if (res.status === 204) {
    return null;
  }

  let data;
  const contentType = res.headers.get('content-type') || '';
  try {
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      data = await res.text();
    }
  } catch (parseError) {
    data = null;
  }

  if (!res.ok) {
    console.error(`❌ Erreur API (${res.status}) :`, data);
    const message =
      (data && typeof data === 'object' && (data.message || data.error)) ||
      (typeof data === 'string' && data) ||
      `HTTP ${res.status} ${res.statusText}`;

    const error = new Error(message);
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return data;
};

// ============================================================
// 🔐 HEADERS AUTH (Sécurisé contre les crashs localStorage)
// ============================================================
export const authHeaders = () => {
  try {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch (e) {
    console.warn("⚠️ Impossible d'accéder au localStorage (Navigation privée ?)");
    return {};
  }
};

// ============================================================
// 👤 AUTH
// ============================================================
export const loginUser = async ({ email, password }) =>
  request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

export const registerUser = (payload) =>
  request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

// ============================================================
// 🧑‍💼 FOURNISSEURS (AJOUT ET SÉCURISATION)
// ============================================================
export const registerFournisseur = async (formData) =>
  request('/api/fournisseurs', {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  });

export const getFournisseurs = (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return request(`/api/fournisseurs${query ? `?${query}` : ''}`, {
    headers: authHeaders(),
  });
};

// ============================================================
// 📊 DASHBOARDS
// ============================================================
export const getDashboardClient = () =>
  request('/api/dashboard/client', { headers: authHeaders() });

export const getDashboardFournisseur = () =>
  request('/api/dashboard/fournisseur', { headers: authHeaders() });

// ============================================================
// 🛠️ SERVICES
// ============================================================
export const getServices = () => request('/api/services');

export const getService = (id) => {
  if (!id) throw new Error('ID de service manquant');
  return request(`/api/services/${id}`);
};

export const getFournisseursParService = (id) => {
  if (!id) throw new Error('ID de service manquant');
  return request(`/api/services/${id}/fournisseurs`);
};

export const getFournisseurById = (id) => {
  if (!id) throw new Error('ID de fournisseur manquant');
  return request(`/api/fournisseurs/${id}`);
};

// ============================================================
// 📦 PRODUITS
// ============================================================
export const getProduits = (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return request(`/api/produits${query ? `?${query}` : ''}`);
};

export const getProduitsFournisseur = () =>
  request('/api/produits/fournisseur', { headers: authHeaders() });

export const addProduit = (formData) =>
  request('/api/produits', {
    method: 'POST',
    headers: authHeaders(),
    body: formData,
  });

export const deleteProduit = (id) =>
  request(`/api/produits/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });

// ============================================================
// 💳 COMMANDES / PAIEMENTS
// ============================================================
export const creerCommande = (commande) =>
  request('/api/commandes', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(commande),
  });

export const soumettrePaiementMobileMoney = (payload) =>
  request('/api/paiements/mobile-money', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

export const getHistoriquePaiements = () =>
  request('/api/paiements/historique', { headers: authHeaders() });

// ============================================================
// 🛡️ ADMIN GENERAL, COMMANDES & PAIEMENTS ADMIN
// ============================================================
export const getAdminStats = () =>
  request('/api/admin/stats', { headers: authHeaders() });

export const getAdminFournisseurs = (statut = '') => {
  const query = statut ? `?statut=${encodeURIComponent(statut)}` : '';
  return request(`/api/admin/fournisseurs${query}`, { headers: authHeaders() });
};

export const updateStatutFournisseur = (id, statut) =>
  request(`/api/admin/fournisseurs/${id}/statut`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ statut }),
  });

export const getAdminCommandes = (params = {}) => {
  const query = new URLSearchParams(
    Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    )
  ).toString();
  return request(`/api/admin/commandes${query ? `?${query}` : ''}`, {
    headers: authHeaders(),
  });
};

export const getAdminCommande = (id) =>
  request(`/api/admin/commandes/${id}`, { headers: authHeaders() });

export const adminFixerFraisLivraison = (id, fraisLivraison) =>
  request(`/api/admin/commandes/${id}/frais-livraison`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ fraisLivraison: Number(fraisLivraison) }),
  });

export const adminChangerStatutCommande = (id, statut) =>
  request(`/api/admin/commandes/${id}/statut`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ statut }),
  });

export const deleteAdminCommande = (id) =>
  request(`/api/admin/commandes/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });

export const getAdminPaiements = () =>
  request('/api/admin/paiements', { headers: authHeaders() });

export const validerPaiement = (id) =>
  request(`/api/admin/paiements/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ statut: 'valide' }),
  });

export const rejeterPaiement = (id, motif = '') =>
  request(`/api/admin/paiements/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ statut: 'rejete', motif }),
  });

export const getAdminUtilisateurs = () =>
  request('/api/admin/utilisateurs', { headers: authHeaders() });

export const deleteUtilisateur = (id) =>
  request(`/api/admin/utilisateurs/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });

export const getAdminProduits = () =>
  request('/api/admin/produits', { headers: authHeaders() });

export const deleteAdminProduit = (id) =>
  request(`/api/admin/produits/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });

// ============================================================
// 📅 RÉSERVATIONS ADMIN
// ============================================================
export const getAdminReservations = () =>
  request('/api/admin/reservations', { headers: authHeaders() });

const normalizeReservationStatut = (statut) =>
  String(statut || '')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_');

export const updateReservationStatut = (id, statut) =>
  request(`/api/admin/reservations/${id}/statut`, {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify({ statut: normalizeReservationStatut(statut) }),
  });

export const deleteReservation = (id) =>
  request(`/api/admin/reservations/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });

export const assignerFournisseur = (id, fournisseurId, accordTelephone = false) =>
  request(`/api/admin/reservations/${id}/assigner`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ fournisseurId, accordTelephone }),
  });

export const autoriserDemarrage = (id) =>
  request(`/api/admin/reservations/${id}/autoriser`, {
    method: 'PUT',
    headers: authHeaders(),
  });

export const adminCreerReservation = (payload) =>
  request('/api/admin/reservations/admin-creer', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

export const refuserReservation = (id, motif = '') =>
  request(`/api/admin/reservations/${id}/refuser`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ motif }),
  });

// ============================================================
// 🚀 MISSIONS (FOURNISSEUR & CLIENT)
// ============================================================
export const getMissionsFournisseur = () =>
  request('/api/missions', { headers: authHeaders() });

export const accepterMission = (id) =>
  request(`/api/missions/${id}/accepter`, {
    method: 'PUT',
    headers: authHeaders(),
  });

export const refuserMission = (id, motifRefus) =>
  request(`/api/missions/${id}/refuser`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ motifRefus }),
  });

export const demarrerMission = (id) =>
  request(`/api/missions/${id}/demarrer`, {
    method: 'PUT',
    headers: authHeaders(),
  });

export const terminerMission = (id) =>
  request(`/api/missions/${id}/terminer`, {
    method: 'PUT',
    headers: authHeaders(),
  });

export const signalerManqueMateriel = (id, descriptionMateriel) =>
  request(`/api/missions/${id}/materiel`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ descriptionMateriel }),
  });

// ============================================================
// 📝 BONS D'INTERVENTION
// ============================================================
export const creerBonIntervention = (payload) =>
  request('/api/bons-intervention', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

export const getBonInterventionParReservation = (reservationId) =>
  request(`/api/bons-intervention/reservation/${reservationId}`, {
    headers: authHeaders(),
  });

export const validerBonIntervention = (bonId, { note, commentaire }) =>
  request(`/api/bons-intervention/${bonId}/valider`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ note, commentaire }),
  });

// ============================================================
// 📨 DEVIS (CÔTÉ CLIENT)
// ============================================================
export const getDevisReservation = (reservationId) =>
  request(`/api/devis/reservation/${reservationId}`, {
    headers: authHeaders(),
  });

export const accepterDevis = (devisId) =>
  request(`/api/devis/${devisId}/accepter`, {
    method: 'PUT',
    headers: authHeaders(),
  });

// ============================================================
// 👤 PROFIL UTILISATEUR
// ============================================================
export const updateUser = (userId, payload) =>
  request(`/api/users/${userId}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

// ============================================================
// ⚙️ PARAMÈTRES (ADMIN)
// ============================================================
export const getSettings = () =>
  request('/api/settings', { headers: authHeaders() });

export const updateSetting = (cle, { valeur, motif }) =>
  request(`/api/settings/${cle}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ valeur, motif }),
  });

export const getHistoriqueSetting = (cle) =>
  request(`/api/settings/${cle}/historique`, { headers: authHeaders() });

// ============================================================
// 🔁 ABONNEMENTS — CLIENT
// ============================================================
export const demanderAbonnement = (payload) =>
  request('/api/abonnements', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

export const getMesAbonnements = () =>
  request('/api/abonnements/mes', { headers: authHeaders() });

const actionAbonnement = (id, action) =>
  request(`/api/abonnements/${id}/${action}`, {
    method: 'PUT',
    headers: authHeaders(),
  });

export const accepterAbonnement = (id) => actionAbonnement(id, 'accepter');
export const refuserAbonnement = (id) => actionAbonnement(id, 'refuser');
export const pauseAbonnement = (id) => actionAbonnement(id, 'pause');
export const reprendreAbonnement = (id) => actionAbonnement(id, 'reprendre');
export const resilierAbonnement = (id) => actionAbonnement(id, 'resilier');

// ============================================================
// 🔁 ABONNEMENTS — ADMIN
// ============================================================
export const getAdminAbonnements = (statut = '') =>
  request(`/api/abonnements/admin/liste${statut ? `?statut=${encodeURIComponent(statut)}` : ''}`, {
    headers: authHeaders(),
  });

export const getAdminAbonnement = (id) =>
  request(`/api/abonnements/admin/${id}`, { headers: authHeaders() });

export const adminCreerAbonnement = (payload) =>
  request('/api/abonnements/admin/creer', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

export const adminModifierAbonnement = (id, payload) =>
  request(`/api/abonnements/admin/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

export const adminAjouterPrestataireAbonnement = (id, fournisseurId) =>
  request(`/api/abonnements/admin/${id}/prestataires`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ fournisseurId }),
  });

export const adminRetirerPrestataireAbonnement = (id, fournisseurId) =>
  request(`/api/abonnements/admin/${id}/prestataires/${fournisseurId}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });

export const adminEnregistrerVersement = (id, payload) =>
  request(`/api/abonnements/admin/${id}/versements`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

export const adminMarquerAbsence = (reservationId, payload) =>
  request(`/api/abonnements/admin/visites/${reservationId}/absence`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

export const adminCalculerReglement = (id, debut, fin, brut = '') =>
  request(
    `/api/abonnements/admin/${id}/reglement?debut=${encodeURIComponent(debut)}&fin=${encodeURIComponent(fin)}${brut !== '' ? `&brut=${encodeURIComponent(brut)}` : ''}`,
    { headers: authHeaders() }
  );

export const adminEnregistrerReglement = (id, payload) =>
  request(`/api/abonnements/admin/${id}/reglement`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });

export const adminPayerReglement = (reglementId, modePaiement, note = '') =>
  request(`/api/abonnements/admin/reglements/${reglementId}/payer`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ modePaiement, note }),
  });

// ============================================================
// ✅ VALIDATION D'UN BON PAR L'ADMIN (client sans smartphone)
// ============================================================
export const validerBonInterventionAdmin = (bonId, { note, commentaire } = {}) =>
  request(`/api/bons-intervention/${bonId}/valider-admin`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ note, commentaire }),
  });

// ============================================================
// 🌿 BRANCHES & SERVICES (ADMIN & PUBLIC)
// ============================================================
export const getBranches = (serviceId = '') =>
  request(`/api/branches${serviceId ? `?serviceId=${encodeURIComponent(serviceId)}` : ''}`);

export const setMesBranches = (brancheIds) =>
  request('/api/branches/mes', {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify({ brancheIds }),
  });

export const getAdminBranches = () =>
  request('/api/branches/admin/tout', { headers: authHeaders() });

export const adminCreerService = (p) =>
  request('/api/branches/admin/service', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(p),
  });

export const adminModifierService = (id, p) =>
  request(`/api/branches/admin/service/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(p),
  });

export const adminCreerBranche = (p) =>
  request('/api/branches/admin/branche', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(p),
  });

export const adminModifierBranche = (id, p) =>
  request(`/api/branches/admin/branche/${id}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(p),
  });