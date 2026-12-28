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

const LIBELLES_METHODES = {
    nita: 'NITA',
    z_cash: 'Z CASH',
    mynita: 'MyNita',
    amanata: 'Amanata',
    airtel_money: 'Airtel Money',
    moov_money: 'Moov Money',
    orange_money: 'Orange Money',
    especes: 'Espèces',
    mobile_money: 'Mobile Money',
    carte_bancaire: 'Carte bancaire',
    virement_bancaire: 'Virement bancaire',
    portefeuille: 'Portefeuille Kanari',
};

const formatFCFA = (n) => `${Number(n || 0).toLocaleString('fr-FR')} FCFA`;

const normaliserMethode = (val) => {
    if (!val || typeof val !== 'string') return '';
    const s = val.trim().toLowerCase().replace(/\s+/g, '_');
    if (s === 'my_nita') return 'mynita';
    if (s === 'zcash') return 'z_cash';
    if (s === 'espèces') return 'especes';
    return s;
};

const formaterMethode = (val) => {
    const code = normaliserMethode(val);
    if (!code) return 'Non renseigné';
    return LIBELLES_METHODES[code] || val.trim();
};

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
            methode: 'mobile_money',
            methodeLibelle: 'Mobile Money / Dépôt Kanari',
            devise: 'FCFA',
            source: 'plateforme',
        };
    }

    if (du?.multiPartenaires) {
        return {
            numero: NUMERO_KANARI_OFFICIEL,
            nom: 'Kanari Service (Commande multi-partenaires)',
            methode: 'mobile_money',
            methodeLibelle: 'Compte central Kanari',
            devise: du?.devise || 'FCFA',
            source: 'multi',
        };
    }

    const candidats = [
        { obj: du?.destinataire, label: 'partenaire' },
        { obj: du?.partenaire, label: 'partenaire' },
        { obj: trancheActive, label: 'tranche' },
        { obj: du, label: 'dossier' },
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
            obj.numeroPaiement ||
            obj.numeroReception ||
            obj.numeroMobileMoney ||
            obj.telephoneMobileMoney ||
            obj.mobileMoney ||
            obj.telephonePaiement ||
            obj.telephone ||
            obj.phone ||
            obj.tel;

        const methodeBrute =
            obj.methodePaiement ||
            obj.modePaiement ||
            du?.destinataire?.methodePaiement ||
            '';
        const methode = normaliserMethode(methodeBrute);
        const devise =
            obj.devisePaiement ||
            obj.devise ||
            du?.devisePaiement ||
            du?.devise ||
            'FCFA';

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
                methode,
                methodeLibelle: obj.modeLibelle || formaterMethode(methode),
                devise: String(devise).trim().toUpperCase() || 'FCFA',
                source: label,
            };
        }
    }

    const methodeFallback = normaliserMethode(du?.destinataire?.methodePaiement || '');
    return {
        numero: NUMERO_KANARI_OFFICIEL,
        nom: 'Kanari Service (Secours — numéro partenaire non renseigné)',
        methode: methodeFallback,
        methodeLibelle: methodeFallback ? formaterMethode(methodeFallback) : 'Non renseigné',
        devise: du?.devisePaiement || du?.devise || 'FCFA',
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

                const methodeDest = normaliserMethode(dossier?.destinataire?.methodePaiement || '');
                if (methodeDest) {
                    setMoyenId(methodeDest);
                }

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
            const modeEffectif = destinataire.methode || moyenId || 'mobile_money';
            const payload = {
                ...cible.body,
                ...(trancheId ? { trancheId } : {}),
                telephone: telephone.trim(),
                nom: (nomPayer || user.nom || 'Client').trim(),
                modePaiement: modeEffectif,
                referenceClient: referenceTx.trim(),
                numeroDestinataire,
                messageClient:
                    reservation?.reservationDetails?.notes ||
                    (estMultiPartenaires
                        ? `Paiement commande multi-partenaires via compte Kanari (${numeroDestinataire})`
                        : destinataire.source === 'fallback'
                          ? `Paiement secours vers compte Kanari (${numeroDestinataire}) — numéro partenaire non renseigné`
                          : `Paiement ${destinataire.methodeLibelle} vers ${destinataire.nom} (${numeroDestinataire})`),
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
                            : destinataire.source === 'fallback'
                              ? `Paiement envoyé vers le compte secours Kanari (${numeroDestinataire}). Le code de remise sera débloqué après validation.`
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

    if (etat === 'erreur') {
        return (
            <div className="min-h-screen bg-[#070b12] text-slate-100 flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-[#0d131f] border border-rose-500/30 rounded-3xl p-8 text-center space-y-5">
                    <div className="text-4xl">⚠️</div>
                    <h1 className="text-xl font-black text-white">Paiement indisponible</h1>
                    <p className="text-sm text-slate-300">{etatMsg}</p>
                    <button
                        type="button"
                        onClick={() => navigate('/panier')}
                        className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-bold text-white cursor-pointer"
                    >
                        Retour au panier
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070b12] text-slate-100 py-8 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto space-y-6">
                <div className="bg-[#0d131f] border border-slate-800/80 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <p className="text-xs uppercase tracking-widest text-amber-400 font-bold">
                            Kanari Service • Règlement sécurisé
                        </p>
                        <h1 className="text-2xl sm:text-3xl font-black text-white mt-1">
                            {cleanDepot
                                ? 'Recharger mon portefeuille'
                                : estMultiPartenaires
                                  ? 'Paiement commande multi-partenaires'
                                  : `Paiement — ${destinataire.nom}`}
                        </h1>
                        {modeLivraisonActif && (
                            <p className="text-xs text-slate-400 mt-1">
                                Mode de livraison : {MODE_LIVRAISON_LABELS[modeLivraisonActif] || modeLivraisonActif}
                            </p>
                        )}
                    </div>
                    <div className="text-left sm:text-right">
                        <p className="text-xs text-slate-400">Montant à régler</p>
                        <p className="text-2xl sm:text-3xl font-black text-amber-400">{totalAffichage}</p>
                    </div>
                </div>

                {errorMsg && (
                    <div className="bg-rose-500/15 border border-rose-500/40 text-rose-200 px-5 py-4 rounded-2xl text-sm font-medium">
                        {errorMsg}
                    </div>
                )}

                {successMsg && (
                    <div className="bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 px-5 py-4 rounded-2xl text-sm font-medium">
                        {successMsg}
                    </div>
                )}

                {etat === 'choix_mode' && (
                    <div className="bg-[#0d131f] border border-slate-800/80 rounded-3xl p-6 sm:p-8 space-y-5">
                        <h2 className="text-lg font-bold text-white">{etatMsg || 'Choisir un mode de règlement'}</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <OptionCard
                                actif={mode === 'mobile_money'}
                                onClick={() => setMode('mobile_money')}
                                icone="📱"
                                titre="Paiement en ligne / Mobile Money"
                                texte="Réglage après validation du bon d’intervention."
                                couleur="bg-indigo-500/20 text-indigo-300"
                            />
                            <OptionCard
                                actif={mode === 'direct_prestataire'}
                                onClick={() => setMode('direct_prestataire')}
                                icone="🤝"
                                titre="Direct au prestataire"
                                texte="Règlement direct à la fin de l’intervention."
                                couleur="bg-amber-500/20 text-amber-300"
                            />
                        </div>
                        <button
                            type="button"
                            disabled={isProcessing}
                            onClick={enregistrerChoix}
                            className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-bold text-white cursor-pointer"
                        >
                            {isProcessing ? 'Enregistrement...' : 'Confirmer ce choix'}
                        </button>
                    </div>
                )}

                {etat === 'frais_a_definir' && (
                    <div className="bg-[#0d131f] border border-amber-500/30 rounded-3xl p-6 sm:p-8 space-y-4">
                        <h2 className="text-lg font-bold text-amber-300">Frais de livraison en attente</h2>
                        <p className="text-sm text-slate-300">{etatMsg}</p>
                        <button
                            type="button"
                            onClick={terminer}
                            className="px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 font-bold text-white cursor-pointer"
                        >
                            Retour au tableau de bord
                        </button>
                    </div>
                )}

                {etat === 'attente' && (
                    <div className="bg-[#0d131f] border border-amber-500/30 rounded-3xl p-6 sm:p-8 space-y-4">
                        <h2 className="text-lg font-bold text-amber-300">Paiement en cours de vérification</h2>
                        <p className="text-sm text-slate-300">
                            Votre référence a été transmise à l’administration Kanari. Le code de remise sera débloqué après validation.
                        </p>
                        <button
                            type="button"
                            onClick={terminer}
                            className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 font-bold text-white cursor-pointer"
                        >
                            Voir mon espace
                        </button>
                    </div>
                )}

                {(etat === 'deja' || paiementValide) && (
                    <div className="bg-[#0d131f] border border-emerald-500/30 rounded-3xl p-6 sm:p-8 space-y-4">
                        <h2 className="text-lg font-bold text-emerald-300">Paiement validé</h2>
                        {codeConfirmation && (
                            <div className="flex items-center justify-between gap-3 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl px-4 py-3">
                                <span className="font-mono text-lg font-black text-white">{codeConfirmation}</span>
                                <button
                                    type="button"
                                    onClick={copierCodeConfirmation}
                                    className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer"
                                >
                                    {copieCodeOk ? 'Copié' : 'Copier'}
                                </button>
                            </div>
                        )}
                        <button
                            type="button"
                            onClick={terminer}
                            className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 font-bold text-white cursor-pointer"
                        >
                            Continuer
                        </button>
                    </div>
                )}

                {etat === 'payer' && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="lg:col-span-2 bg-[#0d131f] border border-slate-800/80 rounded-3xl p-6 sm:p-8 space-y-6">
                            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-5 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <p className="text-xs uppercase tracking-wider text-slate-400">
                                            Destinataire réel du transfert
                                        </p>
                                        <p className="text-base font-bold text-white mt-0.5">{destinataire.nom}</p>
                                    </div>
                                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                        {destinataire.methodeLibelle} • {destinataire.devise}
                                    </span>
                                </div>

                                <div className="flex items-center justify-between gap-3 pt-1">
                                    <span className="font-mono text-lg font-black text-amber-400">
                                        {numeroDestinataire}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={copierNumeroDestinataire}
                                        className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer"
                                    >
                                        {copieOk ? 'Copié !' : 'Copier le numéro'}
                                    </button>
                                </div>

                                {destinataire.source === 'fallback' && (
                                    <p className="text-xs text-amber-300/90">
                                        Numéro partenaire non renseigné en base : transfert dirigé vers le compte secours Kanari.
                                    </p>
                                )}
                                {estMultiPartenaires && (
                                    <p className="text-xs text-indigo-300">
                                        Commande multi-partenaires : règlement centralisé sur le compte Kanari puis ventilé.
                                    </p>
                                )}
                                {estPaiementPartenaire && !destinataire.methode && (
                                    <p className="text-xs text-slate-400">
                                        Méthode partenaire non renseignée : sélectionnez le moyen utilisé ci-dessous.
                                    </p>
                                )}
                            </div>

                            {!destinataire.methode && (
                                <div className="space-y-2">
                                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                                        Moyen de paiement utilisé
                                    </label>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                        {moyensDisponibles.map((m) => (
                                            <button
                                                key={m.id}
                                                type="button"
                                                onClick={() => setMoyenId(m.id)}
                                                className={`p-3 rounded-xl border text-left text-xs font-bold cursor-pointer transition ${
                                                    moyenId === m.id
                                                        ? 'bg-indigo-600/25 border-indigo-500 text-white'
                                                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                                                }`}
                                            >
                                                <span className="mr-1.5">{m.icone}</span>
                                                {m.nom}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 mb-1.5">
                                        Votre numéro d’envoi
                                    </label>
                                    <input
                                        type="tel"
                                        value={telephone}
                                        onChange={(e) => setTelephone(e.target.value)}
                                        placeholder="Ex. +227 90 00 00 00"
                                        className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-400 mb-1.5">
                                        Nom de l’expéditeur
                                    </label>
                                    <input
                                        type="text"
                                        value={nomPayer}
                                        onChange={(e) => setNomPayer(e.target.value)}
                                        placeholder="Votre nom complet"
                                        className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-indigo-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1.5">
                                    Référence SMS / ID de transaction
                                </label>
                                <input
                                    type="text"
                                    value={referenceTx}
                                    onChange={(e) => setReferenceTx(e.target.value)}
                                    placeholder="Ex. TX-123456 ou référence NITA / Z CASH"
                                    className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-indigo-500"
                                />
                            </div>

                            <button
                                type="button"
                                disabled={isProcessing}
                                onClick={payer}
                                className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 disabled:opacity-50 font-black text-slate-950 text-sm cursor-pointer shadow-lg shadow-amber-500/20"
                            >
                                {isProcessing ? 'Envoi en cours...' : `Confirmer le paiement (${totalAffichage})`}
                            </button>
                        </div>

                        <div className="bg-[#0d131f] border border-slate-800/80 rounded-3xl p-6 space-y-4 h-fit">
                            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                                Portefeuille &amp; Récapitulatif
                            </h2>
                            <div className="space-y-2 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-slate-400">Méthode cible</span>
                                    <span className="font-semibold text-white">{destinataire.methodeLibelle}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-400">Devise</span>
                                    <span className="font-semibold text-white">{destinataire.devise}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-400">Opérateurs Kanari</span>
                                    <span className="font-semibold text-slate-200">{OPERATEURS_KANARI.join(', ')}</span>
                                </div>
                            </div>

                            {!cleanDepot && portefeuille && (
                                <div className="pt-3 border-t border-slate-800 space-y-3">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-slate-400">Solde disponible</span>
                                        <span className="font-bold text-emerald-400">
                                            {formatFCFA(portefeuille.disponible)}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={!portefeuilleSuffisant || isProcessing}
                                        onClick={payerAvecPortefeuille}
                                        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                                    >
                                        {portefeuilleSuffisant
                                            ? 'Payer avec mon portefeuille'
                                            : 'Solde portefeuille insuffisant'}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
