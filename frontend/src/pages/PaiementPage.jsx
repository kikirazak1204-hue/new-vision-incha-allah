import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { MOYENS_PAIEMENT } from '../config/moyensPaiement';

const API_BASE_URL =
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) ||
    process.env.REACT_APP_API_URL ||
    'http://localhost:5000';

const NUMERO_KANARI_OFFICIEL = '+227 82012508';
const OPERATEURS_KANARI = ['MyNita', 'Amanata', 'WEV', 'Orange Money'];

const MODE_LIVRAISON_LABELS = {
    retrait: 'Retrait sur place',
    livreur_client: 'Livreur du client',
    kanari: 'Livraison Kanari',
};

const formatFCFA = (n) => `${Number(n || 0).toLocaleString('fr-FR')} FCFA`;

const lireToken = () =>
    localStorage.getItem('token') ||
    localStorage.getItem('authToken') ||
    sessionStorage.getItem('token') ||
    '';

const lireUser = () => {
    try {
        return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
        return {};
    }
};

const lireCodeCommandeValide = (commandeId) => {
    if (!commandeId) return '';
    try {
        const map = JSON.parse(localStorage.getItem('kanari_codes_commandes_valides') || '{}');
        return map[String(commandeId)] || '';
    } catch {
        return '';
    }
};

const sauvegarderCodeCommandeValide = (commandeId, code) => {
    if (!commandeId || !code) return;
    try {
        const map = JSON.parse(localStorage.getItem('kanari_codes_commandes_valides') || '{}');
        map[String(commandeId)] = String(code);
        localStorage.setItem('kanari_codes_commandes_valides', JSON.stringify(map));
    } catch {
        // Ignorer si stockage indisponible
    }
};

const extraireDestinataire = ({ isDepot, du, trancheActive, reservation }) => {
    if (isDepot) {
        return {
            numero: NUMERO_KANARI_OFFICIEL,
            nom: 'Kanari Service (Compte officiel)',
            source: 'plateforme',
        };
    }

    if (du?.multiPartenaires) {
        return {
            numero: NUMERO_KANARI_OFFICIEL,
            nom: 'Kanari Service (Commande multi-partenaires)',
            source: 'multi',
        };
    }

    const candidats = [
        { obj: trancheActive, label: 'tranche' },
        { obj: du, label: 'dossier' },
        { obj: du?.partenaire, label: 'partenaire' },
        { obj: du?.prestataire, label: 'prestataire' },
        { obj: du?.fournisseur, label: 'fournisseur' },
        { obj: du?.vendeur, label: 'vendeur' },
        { obj: du?.details?.partenaire, label: 'partenaire' },
        { obj: du?.details?.prestataire, label: 'prestataire' },
        { obj: reservation?.partenaire, label: 'partenaire' },
        { obj: reservation?.prestataire, label: 'prestataire' },
        { obj: reservation?.fournisseur, label: 'fournisseur' },
        { obj: reservation?.vendeur, label: 'vendeur' },
    ];

    for (const { obj, label } of candidats) {
        if (!obj || typeof obj !== 'object') continue;
        const numero =
            obj.numeroReception ||
            obj.numeroMobileMoney ||
            obj.telephoneMobileMoney ||
            obj.mobileMoney ||
            obj.telephonePaiement ||
            obj.telephone ||
            obj.phone ||
            obj.tel;

        if (numero && String(numero).trim()) {
            const nom =
                obj.nomPartenaire ||
                obj.nomPrestataire ||
                obj.nomEntreprise ||
                obj.raisonSociale ||
                obj.nom ||
                du?.partenaireNom ||
                du?.prestataireNom ||
                reservation?.partenaireNom ||
                'Partenaire';
            return {
                numero: String(numero).trim(),
                nom: String(nom).trim(),
                source: label,
            };
        }
    }

    return {
        numero: NUMERO_KANARI_OFFICIEL,
        nom: 'Kanari Service (Secours)',
        source: 'fallback',
    };
};

function OptionCard({ actif, onClick, icone, titre, texte, pleine, couleur }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`w-full text-left p-5 rounded-2xl border cursor-pointer transition-all flex items-start gap-4 ${
                pleine ? 'sm:col-span-2' : ''
            } ${
                actif
                    ? 'bg-gradient-to-r from-indigo-600/20 to-blue-600/10 border-indigo-500 ring-1 ring-indigo-500 shadow-xl shadow-indigo-950/60'
                    : 'bg-[#0d131f] border-slate-800/80 hover:border-slate-700 hover:bg-[#121a29]'
            }`}
        >
            <div className={`w-12 h-12 ${couleur} rounded-xl flex items-center justify-center text-xl font-black flex-shrink-0 shadow-md`}>
                {icone}
            </div>
            <div className="min-w-0">
                <h3 className="font-bold text-white text-base tracking-tight">{titre}</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed break-words">{texte}</p>
            </div>
        </button>
    );
}

function extraireCible(state, search) {
    const st = state || {};
    const params = new URLSearchParams(search);

    const cmdId =
        params.get('commandeId') ||
        st.commandeId ||
        st.commande?.id ||
        st.reservation?.commandeId ||
        null;
    const resId = params.get('reservationId') || st.reservationId || null;
    const depotSt = Math.round(Number(st.depot)) || null;

    let payload = depotSt
        ? { depot: depotSt }
        : st.reservation || st.commande || (cmdId || resId ? {} : null);

    if (!payload) {
        try {
            payload = JSON.parse(localStorage.getItem('reservationPayload') || 'null');
        } catch {
            payload = null;
        }
    }
    if (!payload) return null;

    const complet = { ...payload };
    if (depotSt) {
        complet.depot = depotSt;
        delete complet.commandeId;
        delete complet.reservationId;
    } else if (cmdId) {
        complet.commandeId = cmdId;
        delete complet.reservationId;
    } else if (resId) {
        complet.reservationId = resId;
    }

    if (st.modeLivraison) complet.modeLivraison = st.modeLivraison;
    if (st.statutFraisLivraison) complet.statutFraisLivraison = st.statutFraisLivraison;
    delete complet.codeConfirmation;

    return complet;
}

export default function PaiementPage() {
    const navigate = useNavigate();
    const location = useLocation();

    const moyensDisponibles = useMemo(
        () =>
            Array.isArray(MOYENS_PAIEMENT) && MOYENS_PAIEMENT.length > 0
                ? MOYENS_PAIEMENT
                : [
                      {
                          id: 'mobile_money',
                          nom: 'Mobile Money',
                          icone: '📱',
                          couleur: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
                          description: 'Transfert mobile',
                      },
                  ],
        []
    );

    const [mode, setMode] = useState('mobile_money');
    const [moyenId, setMoyenId] = useState(moyensDisponibles[0].id);
    const [telephone, setTelephone] = useState('');
    const [nomPayer, setNomPayer] = useState('');
    const [referenceTx, setReferenceTx] = useState('');
    const [copieOk, setCopieOk] = useState(false);
    const [copieCodeOk, setCopieCodeOk] = useState(false);

    const [du, setDu] = useState(null);
    const [trancheId, setTrancheId] = useState(null);
    const [etat, setEtat] = useState('chargement');
    const [etatMsg, setEtatMsg] = useState('');
    const [codeConfirmation, setCodeConfirmation] = useState('');
    const [paiementValide, setPaiementValide] = useState(false);

    const [reservation, setReservation] = useState(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [portefeuille, setPortefeuille] = useState(null);

    const token = lireToken();
    const api = useMemo(
        () =>
            axios.create({
                baseURL: API_BASE_URL,
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            }),
        [token]
    );

    useEffect(() => {
        const complet = extraireCible(location.state, location.search);
        if (!complet) {
            setEtat('erreur');
            setEtatMsg("Aucun dossier à payer n'a été transmis. Retournez à votre panier et réessayez.");
            return;
        }
        setReservation(complet);
        setPaiementValide(false);
        setCodeConfirmation('');
        localStorage.setItem('reservationPayload', JSON.stringify(complet));

        if (complet.reservationDetails?.nom) setNomPayer(complet.reservationDetails.nom);
        if (complet.reservationDetails?.telephone) setTelephone(complet.reservationDetails.telephone);
    }, [location.state, location.search]);

    const cible = useMemo(() => {
        const depot = Math.round(Number(reservation?.depot));
        if (depot > 0) return { type: 'depot', depot, params: { depot }, body: { depot } };

        const rawCmd = reservation?.commandeId;
        if (rawCmd !== undefined && rawCmd !== null && String(rawCmd).trim() !== '') {
            return {
                type: 'commande',
                commandeId: rawCmd,
                params: { commandeId: rawCmd },
                body: { commandeId: rawCmd },
            };
        }

        const rawRes = reservation?.reservationId ?? reservation?.id;
        if (rawRes !== undefined && rawRes !== null && String(rawRes).trim() !== '') {
            return {
                type: 'reservation',
                reservationId: rawRes,
                params: { reservationId: rawRes },
                body: { reservationId: rawRes },
            };
        }
        return null;
    }, [reservation]);

    const cleanDepot = cible?.type === 'depot' ? cible.depot : null;
    const cleanCommandeId = cible?.type === 'commande' ? cible.commandeId : null;
    const cleanReservationId = cible?.type === 'reservation' ? cible.reservationId : null;

    useEffect(() => {
        if (!reservation) return;
        if (!token) {
            setEtat('erreur');
            setEtatMsg('Connectez-vous pour effectuer un paiement.');
            return;
        }
        if (!cible) {
            setEtat('erreur');
            setEtatMsg('Dossier introuvable.');
            return;
        }

        let annule = false;
        (async () => {
            setEtat('chargement');
            setErrorMsg('');
            try {
                const { data } = await api.get('/api/paiements/a-payer', { params: cible.params });
                if (annule) return;
                const dossier = data?.data || null;
                setDu(dossier);

                const tranches = dossier?.tranches || dossier?.echeances || [];
                const prochaine = tranches.find(
                    (t) => !['payee', 'valide', 'payée'].includes(String(t.statut || '').toLowerCase())
                );
                setTrancheId(prochaine?.id ?? null);
                setEtat('payer');

                if (!cleanDepot) {
                    api.get('/api/soldes/portefeuille')
                        .then((r) => {
                            if (!annule) setPortefeuille(r.data?.data ?? null);
                        })
                        .catch(() => {
                            if (!annule) setPortefeuille(null);
                        });
                }
            } catch (err) {
                if (annule) return;
                const code = err.response?.data?.code;
                setEtatMsg(err.response?.data?.message || 'Impossible de charger le montant à payer.');
                if (code === 'BON_NON_VALIDE') {
                    setMode('mobile_money');
                    setEtat('choix_mode');
                } else if (code === 'FRAIS_A_DEFINIR') {
                    setEtat('frais_a_definir');
                } else if (code === 'REGLEMENT_DIRECT') {
                    setEtat('direct');
                } else if (code === 'DEJA_REGLE') {
                    setEtat('deja');
                    setPaiementValide(true);
                    if (cleanCommandeId) {
                        const saved = lireCodeCommandeValide(cleanCommandeId);
                        if (saved) setCodeConfirmation(saved);
                    }
                } else if (code === 'EN_ATTENTE') {
                    setEtat('attente');
                } else {
                    setEtat('erreur');
                }
            }
        })();
        return () => {
            annule = true;
        };
    }, [reservation, token, cible, cleanDepot, cleanCommandeId, api]);

    const tranches = du?.tranches || du?.echeances || [];
    const trancheActive = tranches.find((t) => t.id === trancheId) || null;
    const montantCible = trancheActive?.montant ?? du?.montant;
    const totalAffichage =
        montantCible !== undefined && montantCible !== null ? formatFCFA(montantCible) : '—';
    const portefeuilleSuffisant = Boolean(
        !cleanDepot &&
            portefeuille &&
            montantCible !== undefined &&
            Number(portefeuille.disponible) >= Number(montantCible)
    );

    const destinataire = useMemo(
        () =>
            extraireDestinataire({
                isDepot: Boolean(cleanDepot),
                du,
                trancheActive,
                reservation,
            }),
        [cleanDepot, du, trancheActive, reservation]
    );

    const numeroDestinataire = destinataire.numero;
    const estMultiPartenaires = !cleanDepot && destinataire.source === 'multi';
    const estPaiementPartenaire =
        !cleanDepot && !estMultiPartenaires && destinataire.source !== 'fallback';

    const modeLivraisonActif =
        du?.details?.modeLivraison || reservation?.modeLivraison || null;

    const terminer = useCallback(() => {
        localStorage.removeItem('selectedServices');
        localStorage.removeItem('reservationPayload');
        const { role } = lireUser();
        navigate(role === 'fournisseur' ? '/dashboard-fournisseur' : '/dashboard-client');
    }, [navigate]);

    const copierNumeroDestinataire = async () => {
        try {
            await navigator.clipboard.writeText(numeroDestinataire);
            setCopieOk(true);
            setTimeout(() => setCopieOk(false), 2500);
        } catch {
            setCopieOk(false);
        }
    };

    const copierCodeConfirmation = async () => {
        if (!codeConfirmation) return;
        try {
            await navigator.clipboard.writeText(codeConfirmation);
            setCopieCodeOk(true);
            setTimeout(() => setCopieCodeOk(false), 2500);
        } catch {
            setCopieCodeOk(false);
        }
    };

    const enregistrerChoix = async () => {
        if (!cleanReservationId) {
            setErrorMsg('Réservation introuvable pour enregistrer ce choix.');
            return;
        }
        setErrorMsg('');
        setIsProcessing(true);
        try {
            await api.post('/api/paiements/mode-reservation', {
                reservationId: cleanReservationId,
                modePaiement: mode,
            });
            setSuccessMsg(
                mode === 'direct_prestataire'
                    ? 'Noté : vous réglerez directement le prestataire à la fin de l’intervention.'
                    : 'Noté : vous pourrez payer en ligne dès que le bon d’intervention sera validé.'
            );
            setTimeout(terminer, 1100);
        } catch (err) {
            setErrorMsg(
                err.response?.data?.message ||
                    err.message ||
                    "Impossible d'enregistrer le mode de règlement."
            );
        } finally {
            setIsProcessing(false);
        }
    };

    const payerAvecPortefeuille = async () => {
        if (!cible || cleanDepot) return;
        setErrorMsg('');
        setIsProcessing(true);
        try {
            const { data } = await api.post('/api/paiements/payer-portefeuille', {
                ...cible.body,
                ...(trancheId ? { trancheId } : {}),
            });
            if (data?.success) {
                setPaiementValide(true);
                setEtat('deja');
                const codeRecu = data?.codeConfirmation || data?.data?.codeConfirmation || '';
                if (codeRecu && cleanCommandeId) {
                    setCodeConfirmation(String(codeRecu));
                    sauvegarderCodeCommandeValide(cleanCommandeId, codeRecu);
                }
                setSuccessMsg('Paiement effectué avec votre portefeuille.');
                setTimeout(terminer, 2200);
            } else {
                setErrorMsg(data?.message || 'Le paiement avec le portefeuille a échoué.');
            }
        } catch (err) {
            const code = err.response?.data?.code;
            if (code === 'FRAIS_A_DEFINIR') setEtat('frais_a_definir');
            setErrorMsg(
                err.response?.data?.message ||
                    err.message ||
                    'Le paiement avec le portefeuille a échoué.'
            );
        } finally {
            setIsProcessing(false);
        }
    };

    const payer = async () => {
        setErrorMsg('');
        if (!token) return setErrorMsg('Session expirée. Veuillez vous reconnecter.');
        if (!cible) {
            return setErrorMsg(
                'Aucun identifiant valide (commande, réservation ou dépôt) trouvé pour cet envoi.'
            );
        }
        if (!telephone.trim()) {
            return setErrorMsg('Veuillez saisir votre numéro de téléphone utilisé pour le paiement.');
        }
        if (!referenceTx.trim()) {
            return setErrorMsg('Veuillez saisir la référence reçue par SMS ou sur le reçu.');
        }

        setIsProcessing(true);
        try {
            const user = lireUser();
            const payload = {
                ...cible.body,
                ...(trancheId ? { trancheId } : {}),
                telephone: telephone.trim(),
                nom: (nomPayer || user.nom || 'Client').trim(),
                modePaiement: moyenId || 'mobile_money',
                referenceClient: referenceTx.trim(),
                numeroDestinataire,
                messageClient:
                    reservation?.reservationDetails?.notes ||
                    (estMultiPartenaires
                        ? `Paiement commande multi-partenaires via compte Kanari (${numeroDestinataire})`
                        : `Paiement direct vers ${destinataire.nom} (${numeroDestinataire})`),
            };

            const { data } = await api.post('/api/paiements/mobile-money', payload);
            if (data?.success) {
                setEtat('attente');
                setPaiementValide(false);
                setSuccessMsg(
                    cleanDepot
                        ? 'Dépôt enregistré ! Il sera ajouté à votre portefeuille après vérification par Kanari.'
                        : estMultiPartenaires
                            ? `Paiement multi-partenaires envoyé vers le compte Kanari (${numeroDestinataire}). Le code de remise sera débloqué après validation.`
                            : `Paiement envoyé vers ${destinataire.nom} (${numeroDestinataire}). Le code de remise sera débloqué après validation.`
                );
                setTimeout(terminer, 1800);
            } else {
                setErrorMsg(data?.message || 'Une erreur est survenue lors de l’envoi du paiement.');
            }
        } catch (err) {
            const code = err.response?.data?.code;
            if (code === 'FRAIS_A_DEFINIR') setEtat('frais_a_definir');
            const serverMsg = err.response?.data?.message;
            const status = err.response?.status;
            setErrorMsg(
                serverMsg ||
                    (status
                        ? `Erreur serveur (${status}) lors de l’envoi du paiement.`
                        : `Erreur réseau : ${err.message}`)
            );
        } finally {
            setIsProcessing(false);
        }
    };

    if (etat === 'chargement' || (!reservation && etat !== 'erreur')) {
        return (
            <div className="min-h-screen bg-[#070b12] flex flex-col items-center justify-center gap-4 text-slate-200">
                <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                <p className="animate-pulse text-indigo-300 font-medium text-sm tracking-wider">
                    Chargement sécurisé du module de paiement...
                </p>
            </div>
        );
    }

    const services = reservation?.services || [];
    const reservationDetails = reservation?.reservationDetails || {};

    return (
        <div className="min-h-screen bg-[#070b12] text-slate-100 font-sans p-4 md:p-8 pb-32">
            <div className="max-w-5xl mx-auto">
                <div className="mb-8">
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        className="text-xs font-bold text-slate-400 hover:text-white transition mb-3 inline-block"
                    >
                        ← Retour
                    </button>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-3xl md:text-4xl font-black tracking-tight text-white">
                            Finalisation & Paiement
                        </h1>
                        <span
                            className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                                cleanDepot
                                    ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                                    : estMultiPartenaires
                                        ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                        : estPaiementPartenaire
                                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                            : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            }`}
                        >
                            {cleanDepot
                                ? 'Dépôt portefeuille'
                                : estMultiPartenaires
                                    ? 'Commande multi-partenaires'
                                    : estPaiementPartenaire
                                        ? 'Paiement direct partenaire'
                                        : 'Compte de secours'}
                        </span>
                    </div>
                    <p className="text-slate-400 mt-1 text-sm">
                        {etat === 'choix_mode'
                            ? 'Choisissez comment vous réglerez cette mission.'
                            : etat === 'frais_a_definir'
                                ? 'Les frais de livraison Kanari sont en cours de définition avant le règlement final.'
                                : cleanDepot
                                    ? 'Déposez le montant sur le compte officiel Kanari puis renseignez votre référence.'
                                    : estMultiPartenaires
                                        ? `Cette commande regroupe plusieurs partenaires : réglez via le compte officiel Kanari (${numeroDestinataire}), qui répartira les parts.`
                                        : `Envoyez le règlement directement à ${destinataire.nom} (${numeroDestinataire}), puis confirmez avec votre référence.`}
                    </p>
                </div>

                {cleanCommandeId && paiementValide && codeConfirmation && (
                    <div className="mb-6 rounded-2xl border border-amber-400/50 bg-amber-500/10 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <p className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                                Commande #{cleanCommandeId} — Paiement validé • Code de remise à 6 chiffres
                            </p>
                            <p className="text-2xl font-mono font-black tracking-[0.3em] text-yellow-300 mt-1">
                                {codeConfirmation}
                            </p>
                            <p className="text-xs text-slate-300 mt-1">
                                Ne communiquez ce code qu&apos;au moment de la réception de vos articles.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={copierCodeConfirmation}
                            className="px-4 py-2 rounded-xl bg-amber-400 text-[#070b12] text-xs font-black hover:bg-amber-300 transition"
                        >
                            {copieCodeOk ? 'Code copié ✓' : 'Copier le code'}
                        </button>
                    </div>
                )}

                {successMsg && (
                    <div className="mb-6 rounded-2xl border border-emerald-500/40 bg-emerald-950/50 px-5 py-4 text-sm font-semibold text-emerald-200">
                        {successMsg}
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 bg-[#0f1523] border border-slate-800/80 p-6 md:p-8 rounded-3xl shadow-xl">
                        {['deja', 'attente', 'direct', 'erreur', 'frais_a_definir'].includes(etat) ? (
                            <div className="py-10 text-center space-y-5">
                                <p className="text-base font-bold text-white">
                                    {etat === 'deja' && 'Ce dossier est déjà réglé avec succès.'}
                                    {etat === 'attente' &&
                                        'Votre paiement est en cours de vérification. Le code de remise à 6 chiffres sera disponible dès validation.'}
                                    {etat === 'direct' && 'Règlement direct avec le prestataire sélectionné.'}
                                    {etat === 'frais_a_definir' &&
                                        (etatMsg ||
                                            'Les frais de livraison Kanari ne sont pas encore définis pour cette commande.')}
                                    {etat === 'erreur' && (etatMsg || 'Une erreur est survenue.')}
                                </p>
                                <div className="flex flex-wrap items-center justify-center gap-3">
                                    {etat === 'frais_a_definir' && (
                                        <button
                                            type="button"
                                            onClick={() => navigate('/boutique')}
                                            className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-[#070b12] rounded-xl text-xs font-black transition"
                                        >
                                            Retour à la boutique
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={terminer}
                                        className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black transition"
                                    >
                                        Retour au tableau de bord
                                    </button>
                                </div>
                            </div>
                        ) : etat === 'choix_mode' ? (
                            <div>
                                <h2 className="text-xl font-bold mb-2 text-white">Mode de règlement de la mission</h2>
                                <p className="text-xs text-slate-400 mb-6 leading-relaxed">
                                    Le montant final sera fixé après validation du bon d’intervention.
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <OptionCard
                                        actif={mode === 'mobile_money'}
                                        onClick={() => setMode('mobile_money')}
                                        icone="📱"
                                        couleur="bg-amber-500/15 text-amber-400 border border-amber-500/30"
                                        titre="Paiement Mobile Money"
                                        texte="Transfert direct après validation du bon"
                                    />
                                    <OptionCard
                                        actif={mode === 'direct_prestataire'}
                                        onClick={() => setMode('direct_prestataire')}
                                        icone="🤝"
                                        couleur="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                        titre="Paiement sur place / Espèces"
                                        texte="Règlement direct auprès du prestataire"
                                    />
                                </div>
                                {errorMsg && (
                                    <div className="mt-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold">
                                        {errorMsg}
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={enregistrerChoix}
                                    disabled={isProcessing}
                                    className="w-full mt-8 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white py-4 rounded-2xl font-black text-base transition-all disabled:opacity-50"
                                >
                                    {isProcessing ? 'Enregistrement...' : 'Confirmer mon choix'}
                                </button>
                            </div>
                        ) : (
                            <>
                                {tranches.length > 0 && (
                                    <div className="mb-6 rounded-2xl border border-indigo-500/30 bg-indigo-950/30 p-4">
                                        <p className="text-xs font-bold uppercase tracking-wider text-indigo-300 mb-3">
                                            Paiement par tranche
                                        </p>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                            {tranches.map((tr, idx) => {
                                                const payee = ['payee', 'valide', 'payée'].includes(
                                                    String(tr.statut || '').toLowerCase()
                                                );
                                                const active = tr.id === trancheId;
                                                return (
                                                    <button
                                                        key={tr.id ?? idx}
                                                        type="button"
                                                        disabled={payee}
                                                        onClick={() => setTrancheId(tr.id)}
                                                        className={`p-3 rounded-xl border text-left transition ${
                                                            payee
                                                                ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-300 opacity-75 cursor-not-allowed'
                                                                : active
                                                                    ? 'border-indigo-400 bg-indigo-600/25 text-white'
                                                                    : 'border-slate-700 bg-[#070b12] text-slate-300 hover:border-slate-500'
                                                        }`}
                                                    >
                                                        <div className="flex items-center justify-between text-xs font-bold">
                                                            <span>{tr.label || `Tranche ${idx + 1}`}</span>
                                                            <span>{payee ? 'Payée' : formatFCFA(tr.montant)}</span>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {portefeuilleSuffisant && (
                                    <div className="mb-6 p-4 rounded-2xl bg-indigo-950/50 border border-indigo-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                        <div>
                                            <p className="text-xs font-bold text-indigo-300 uppercase tracking-wider mb-1">
                                                Votre portefeuille Kanari
                                            </p>
                                            <p className="text-sm text-slate-200">
                                                Disponible :{' '}
                                                <span className="font-black text-yellow-400">
                                                    {formatFCFA(portefeuille.disponible)}
                                                </span>{' '}
                                                — paiement immédiat.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={payerAvecPortefeuille}
                                            disabled={isProcessing}
                                            className="px-5 py-3 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 text-white rounded-xl text-xs font-black shadow-md transition"
                                        >
                                            Payer avec mon portefeuille
                                        </button>
                                    </div>
                                )}

                                <div className="mb-6 p-5 rounded-2xl bg-amber-500/10 border border-amber-400/40 space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                                            {cleanDepot
                                                ? 'Numéro de dépôt Kanari'
                                                : estMultiPartenaires
                                                    ? 'Compte central Kanari (multi-partenaires)'
                                                    : `Numéro de réception — ${destinataire.nom}`}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={copierNumeroDestinataire}
                                            className="px-3 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 text-xs font-bold transition"
                                        >
                                            {copieOk ? 'Numéro copié' : 'Copier le numéro'}
                                        </button>
                                    </div>
                                    <p className="text-2xl font-black text-yellow-300 tracking-wide">
                                        {numeroDestinataire}
                                    </p>
                                    <p className="text-xs text-slate-300">
                                        Réseaux compatibles : <strong>{OPERATEURS_KANARI.join(' • ')}</strong>. Envoyez le montant exact à ce numéro avant de valider.
                                    </p>
                                </div>

                                <h2 className="text-xl font-bold mb-2 text-white">
                                    {cleanDepot
                                        ? 'Déposer de l’argent sur mon portefeuille'
                                        : 'Choisissez votre moyen de paiement'}
                                </h2>
                                <p className="text-xs text-slate-400 mb-6 leading-relaxed">
                                    Effectuez le transfert vers <strong>{numeroDestinataire}</strong>, puis saisissez votre numéro et la référence de transaction.
                                </p>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {moyensDisponibles.map((m) => (
                                        <OptionCard
                                            key={m.id}
                                            actif={moyenId === m.id}
                                            onClick={() => setMoyenId(m.id)}
                                            icone={m.icone}
                                            couleur={m.couleur}
                                            titre={m.nom}
                                            texte={`${m.description ? `${m.description} — ` : ''}Destinataire : ${numeroDestinataire}`}
                                        />
                                    ))}
                                </div>

                                <div className="mt-6 space-y-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                                            Nom de l’expéditeur
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Ex: Moussa Ibrahim"
                                            value={nomPayer}
                                            onChange={(e) => setNomPayer(e.target.value)}
                                            className="w-full bg-[#070b12] border border-slate-700/80 rounded-xl px-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition text-sm"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                                            Votre numéro de téléphone (expéditeur) *
                                        </label>
                                        <input
                                            type="tel"
                                            placeholder="Ex: +227 90 00 00 00"
                                            value={telephone}
                                            onChange={(e) => setTelephone(e.target.value)}
                                            className="w-full bg-[#070b12] border border-slate-700/80 rounded-xl px-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition text-sm"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
                                            Référence de la transaction (SMS ou reçu) *
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Ex: MP261212.1234.A12345"
                                            value={referenceTx}
                                            onChange={(e) => setReferenceTx(e.target.value)}
                                            className="w-full bg-[#070b12] border border-slate-700/80 rounded-xl px-4 py-3.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition text-sm"
                                        />
                                        <p className="text-[11px] text-slate-500 mt-1.5">
                                            Obligatoire : la référence sert à vérifier le transfert vers {destinataire.nom} ({numeroDestinataire}).
                                        </p>
                                    </div>
                                </div>

                                {errorMsg && (
                                    <div className="mt-5 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold">
                                        {errorMsg}
                                    </div>
                                )}

                                <button
                                    type="button"
                                    onClick={payer}
                                    disabled={isProcessing}
                                    className="w-full mt-6 bg-gradient-to-r from-indigo-600 via-blue-600 to-indigo-700 hover:from-indigo-500 hover:to-blue-500 text-white py-4 rounded-2xl font-black text-base md:text-lg transition-all shadow-xl shadow-indigo-950/80 disabled:opacity-50 active:scale-95 flex items-center justify-center gap-2"
                                >
                                    {isProcessing ? (
                                        <>
                                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            <span>Envoi en cours...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>Valider et Payer ({totalAffichage})</span>
                                            <span>→</span>
                                        </>
                                    )}
                                </button>
                            </>
                        )}
                    </div>

                    <div className="lg:col-span-1 space-y-6">
                        <div className="bg-[#0f1523] border border-slate-800/80 p-6 rounded-3xl shadow-xl sticky top-8 space-y-6">
                            <div className="bg-gradient-to-br from-indigo-600/15 via-blue-600/10 to-indigo-900/20 border border-indigo-500/30 p-5 rounded-2xl text-center shadow-lg">
                                <span className="text-xs text-indigo-300 font-bold uppercase tracking-widest block mb-1">
                                    Total à régler
                                </span>
                                <span className="text-3xl font-black text-yellow-400 tracking-tight block drop-shadow">
                                    {totalAffichage}
                                </span>
                                <span className="text-[11px] text-slate-300 mt-1 block font-medium">
                                    {destinataire.nom} • {numeroDestinataire}
                                </span>
                                {modeLivraisonActif && (
                                    <span className="mt-2 inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-indigo-200">
                                        {MODE_LIVRAISON_LABELS[modeLivraisonActif] || modeLivraisonActif}
                                    </span>
                                )}
                            </div>

                            {du?.details?.articles?.length > 0 && (
                                <div>
                                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">
                                        {cleanCommandeId ? 'Votre commande' : 'Détail à régler'}
                                    </h3>
                                    <div className="space-y-2">
                                        {du.details.articles.map((a, i) => (
                                            <div
                                                key={i}
                                                className="bg-[#070b12] p-3 rounded-xl border border-slate-800/80 flex justify-between items-center gap-3"
                                            >
                                                <p className="font-bold text-sm text-white">
                                                    {a.nom}
                                                    {a.quantite > 1 ? ` ×${a.quantite}` : ''}
                                                </p>
                                                <span className="text-xs text-indigo-400 font-black whitespace-nowrap">
                                                    {formatFCFA(a.sousTotal)}
                                                </span>
                                            </div>
                                        ))}
                                        {du.details.fraisLivraison > 0 && (
                                            <div className="bg-[#070b12] p-3 rounded-xl border border-slate-800/80 flex justify-between items-center gap-3">
                                                <p className="font-bold text-sm text-white">Livraison</p>
                                                <span className="text-xs text-indigo-400 font-black">
                                                    {formatFCFA(du.details.fraisLivraison)}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {services.length > 0 && (
                                <div>
                                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">
                                        Services sélectionnés ({services.length})
                                    </h3>
                                    <div className="space-y-3">
                                        {services.map((s, idx) => (
                                            <div
                                                key={idx}
                                                className="bg-[#070b12] p-3 rounded-xl border border-slate-800/80 flex justify-between items-center"
                                            >
                                                <p className="font-bold text-sm text-white">{s.nom || s.titre}</p>
                                                {s.prix && (
                                                    <span className="text-xs text-indigo-400 font-black">
                                                        {s.prix} FCFA
                                                    </span>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {reservationDetails?.adresse && (
                                <div className="text-xs text-slate-400 border-t border-slate-800 pt-4">
                                    <span className="font-bold text-slate-300">Adresse : </span>
                                    {reservationDetails.adresse}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}