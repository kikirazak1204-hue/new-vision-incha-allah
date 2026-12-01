
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    Search,
    MapPin,
    ShieldCheck,
    ArrowLeft,
    Briefcase,
    Calendar,
    Package,
    ArrowRight,
    Star,
    Sparkles,
    Building2,
    BadgeCheck,
    ChevronRight,
    Users,
    SlidersHorizontal,
    Info,
    Loader2,
    ShoppingBag,
    X,
    RefreshCw
} from 'lucide-react';

import {
    getService,
    getFournisseursParService
} from '../../util/api';

export default function ServiceDetailPage({
    setCurrentView = () => {},
    setSelectedFournisseur = () => {}
}) {
    const { id: urlId } = useParams();
    const navigate = useNavigate();

    const activeServiceId =
        urlId || localStorage.getItem('selectedServiceId');

    const [service, setService] = useState(() => {
        try {
            return JSON.parse(
                localStorage.getItem('selectedService')
            ) || null;
        } catch {
            return null;
        }
    });

    const [fournisseurs, setFournisseurs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [recherche, setRecherche] = useState('');
    const [error, setError] = useState('');

    // ==========================================
    // CHARGEMENT DES DONNÉES
    // ==========================================

    useEffect(() => {
        let mounted = true;

        const fetchAll = async () => {
            if (!activeServiceId) {
                setError("Aucun service sélectionné.");
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError('');

                const [serviceData, fournisseursData] =
                    await Promise.all([
                        getService(activeServiceId),
                        getFournisseursParService(activeServiceId)
                    ]);

                const fetchedService =
                    serviceData?.data || serviceData;

                const fetchedFournisseurs =
                    fournisseursData?.data ||
                    (Array.isArray(fournisseursData)
                        ? fournisseursData
                        : []);

                if (!mounted) return;

                if (fetchedService && !fetchedService.error) {
                    setService(fetchedService);

                    localStorage.setItem(
                        'selectedService',
                        JSON.stringify(fetchedService)
                    );
                }

                setFournisseurs(
                    Array.isArray(fetchedFournisseurs)
                        ? fetchedFournisseurs
                        : []
                );

            } catch (err) {
                console.error(
                    'Erreur chargement service :',
                    err
                );

                if (mounted) {
                    setError(
                        "Impossible de charger les experts pour le moment."
                    );
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };

        fetchAll();

        return () => {
            mounted = false;
        };
    }, [activeServiceId]);

    // ==========================================
    // ACTIONS FOURNISSEURS
    // ==========================================

    const handleAction = (type, fournisseur) => {
        const fId = fournisseur.id || fournisseur._id;

        localStorage.setItem(
            'selectedFournisseur',
            JSON.stringify(fournisseur)
        );

        setSelectedFournisseur(fournisseur);

        if (type === 'commander') {
            navigate(`/produits/${fId}`, {
                state: {
                    service,
                    fournisseur
                }
            });
        }

        if (type === 'reserver') {
            navigate('/reservation', {
                state: {
                    service,
                    fournisseur
                }
            });
        }
    };

    // ==========================================
    // TOUS LES PRODUITS DU SERVICE
    // ==========================================

    const handleVoirTousLesProduitsDuService = () => {
        navigate(
            `/produits/service/${activeServiceId}`,
            {
                state: {
                    service,
                    vueGlobale: true
                }
            }
        );
    };

    // ==========================================
    // RECHERCHE
    // ==========================================

    const fournisseursFiltres = fournisseurs.filter((f) => {
        const nom = (f.nomEntreprise || '').toLowerCase();
        const adresse = (f.adresse || '').toLowerCase();
        const quartier = (f.quartier || '').toLowerCase();

        const terme = recherche.toLowerCase().trim();

        return (
            nom.includes(terme) ||
            adresse.includes(terme) ||
            quartier.includes(terme)
        );
    });

    const nomService = service?.nom || "Service spécialisé";

    // ==========================================
    // CHARGEMENT
    // ==========================================

    if (loading) {
        return (
            <div className="min-h-screen bg-[#071426] flex flex-col items-center justify-center px-6">
                <div className="relative mb-7">
                    <div className="w-20 h-20 rounded-[26px] bg-white/5 border border-[#D5AD60]/30 flex items-center justify-center">
                        <Loader2 className="w-9 h-9 text-[#D5AD60] animate-spin" />
                    </div>
                    <div className="absolute -inset-3 rounded-[32px] border border-[#D5AD60]/10 animate-pulse" />
                </div>

                <h2 className="text-white text-xl font-black tracking-[0.2em]">
                    KANARI SERVICE
                </h2>

                <p className="text-slate-400 text-sm mt-3">
                    Recherche des experts disponibles...
                </p>
            </div>
        );
    }

    // ==========================================
    // ERREUR
    // ==========================================

    if (error && !service && fournisseurs.length === 0) {
        return (
            <div className="min-h-screen bg-[#071426] flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-[#10213A] border border-white/10 rounded-[32px] p-9 text-center">
                    <div className="w-20 h-20 rounded-3xl bg-red-500/10 flex items-center justify-center mx-auto mb-6">
                        <Info size={38} className="text-red-400" />
                    </div>

                    <h2 className="text-2xl text-white font-black mb-3">
                        Chargement impossible
                    </h2>

                    <p className="text-slate-400 text-sm mb-8">
                        {error}
                    </p>

                    <button
                        onClick={() => navigate('/')}
                        className="w-full bg-[#D5AD60] text-[#071426] font-black rounded-2xl py-4 flex items-center justify-center gap-2"
                    >
                        <ArrowLeft size={18} />
                        Retour au catalogue
                    </button>
                </div>
            </div>
        );
    }

    // ==========================================
    // INTERFACE PRINCIPALE
    // ==========================================

    return (
        <div className="min-h-screen bg-[#071426] text-white overflow-hidden selection:bg-[#D5AD60]/30">

            {/* FOND DÉCORATIF */}

            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute -top-48 -right-40 w-[550px] h-[550px] bg-blue-500/[0.07] rounded-full blur-[120px]" />

                <div className="absolute top-[50%] -left-48 w-[450px] h-[450px] bg-[#D5AD60]/[0.04] rounded-full blur-[120px]" />
            </div>

            <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-6 md:py-10">

                {/* =================================
                    NAVIGATION
                ================================= */}

                <div className="flex items-center justify-between mb-9 md:mb-14">

                    <button
                        onClick={() => navigate('/')}
                        className="group flex items-center gap-3 text-slate-400 hover:text-white transition"
                    >
                        <span className="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center group-hover:bg-[#D5AD60] group-hover:text-[#071426] transition">
                            <ArrowLeft size={19} />
                        </span>

                        <span className="text-sm font-semibold">
                            Retour au catalogue
                        </span>
                    </button>

                    <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#E8C77E] to-[#B78B3E] flex items-center justify-center text-[#071426] font-black text-xl shadow-lg">
                            K
                        </div>

                        <div>
                            <p className="text-sm font-black tracking-[0.16em]">
                                KANARI
                            </p>
                            <p className="text-[#D5AD60] text-[9px] font-bold tracking-[0.25em]">
                                SERVICE
                            </p>
                        </div>
                    </div>
                </div>

                {/* =================================
                    HERO SERVICE
                ================================= */}

                <section className="relative overflow-hidden rounded-[30px] md:rounded-[38px] border border-white/10 bg-gradient-to-br from-[#142E4D] via-[#10213A] to-[#09172B] p-6 md:p-11 mb-10 md:mb-14">

                    {/* Décoration */}

                    <div className="absolute -right-20 -top-32 w-96 h-96 rounded-full border border-[#D5AD60]/10" />

                    <div className="absolute -right-8 -top-20 w-72 h-72 rounded-full border border-[#D5AD60]/10" />

                    <div
                        className="absolute inset-0 opacity-[0.12]"
                        style={{
                            backgroundImage: 'radial-gradient(#D5AD60 1px, transparent 1px)',
                            backgroundSize: '25px 25px'
                        }}
                    />

                    <div className="relative z-10">

                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#D5AD60]/10 border border-[#D5AD60]/20 mb-6">
                            <Sparkles size={14} className="text-[#D5AD60]" />

                            <span className="text-[#E8C77E] text-[10px] font-black uppercase tracking-[0.2em]">
                                Service spécialisé
                            </span>
                        </div>

                        <div className="max-w-3xl">
                            <h1 className="text-3xl md:text-5xl lg:text-6xl font-black leading-tight tracking-tight mb-5">
                                {nomService}
                                <span className="block text-transparent bg-clip-text bg-gradient-to-r from-[#E8C77E] to-[#B78B3E]">
                                    Trouvez votre expert.
                                </span>
                            </h1>

                            <p className="text-slate-300 text-sm md:text-base leading-relaxed max-w-2xl">
                                Découvrez les fournisseurs disponibles pour ce service. Comparez leurs profils, choisissez votre expert et confiez votre demande à Kanari.
                            </p>
                        </div>

                        {/* STATISTIQUES */}

                        <div className="flex flex-wrap gap-3 mt-8">

                            <div className="flex items-center gap-3 bg-white/[0.05] border border-white/10 rounded-2xl px-4 py-3">
                                <Users size={19} className="text-[#D5AD60]" />

                                <div>
                                    <p className="text-white font-black text-lg leading-none">
                                        {fournisseurs.length}
                                    </p>
                                    <p className="text-slate-400 text-[10px] mt-1">
                                        Fournisseurs
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-3 bg-white/[0.05] border border-white/10 rounded-2xl px-4 py-3">
                                <ShieldCheck size={19} className="text-emerald-400" />

                                <div>
                                    <p className="text-white font-black text-lg leading-none">
                                        {fournisseurs.filter(f => f.statut === 'CONFORME').length}
                                    </p>
                                    <p className="text-slate-400 text-[10px] mt-1">
                                        Profils vérifiés
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* BOUTON PRODUITS */}

                        <button
                            onClick={handleVoirTousLesProduitsDuService}
                            className="group mt-8 inline-flex w-full sm:w-auto items-center justify-between gap-5 rounded-2xl bg-gradient-to-r from-[#D5AD60] to-[#E8C77E] text-[#071426] px-5 md:px-7 py-4 font-black shadow-[0_12px_35px_rgba(213,173,96,0.15)] hover:shadow-[0_15px_40px_rgba(213,173,96,0.25)] hover:-translate-y-1 transition-all"
                        >
                            <span className="flex items-center gap-3">
                                <ShoppingBag size={21} />

                                <span className="text-left">
                                    <span className="block text-sm">
                                        Explorer les produits
                                    </span>
                                    <span className="block text-[10px] font-semibold opacity-70 mt-0.5">
                                        Tous les produits de ce service
                                    </span>
                                </span>
                            </span>

                            <ArrowRight
                                size={20}
                                className="group-hover:translate-x-1 transition-transform"
                            />
                        </button>
                    </div>
                </section>

                {/* =================================
                    TITRE ET RECHERCHE
                ================================= */}

                <section className="mb-8">

                    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">

                        <div>
                            <div className="flex items-center gap-2 mb-3">
                                <div className="w-8 h-1 rounded-full bg-[#D5AD60]" />
                                <span className="text-[#D5AD60] text-[10px] font-black tracking-[0.2em] uppercase">
                                    Notre réseau
                                </span>
                            </div>

                            <h2 className="text-2xl md:text-3xl font-black">
                                Experts disponibles
                            </h2>

                            <p className="text-slate-400 text-sm mt-2">
                                Sélectionnez le fournisseur qui répond à votre besoin.
                            </p>
                        </div>

                        {/* RECHERCHE */}

                        <div className="relative w-full lg:w-[380px]">
                            <Search
                                size={19}
                                className="absolute left-5 top-1/2 -translate-y-1/2 text-[#D5AD60]"
                            />

                            <input
                                type="text"
                                value={recherche}
                                onChange={(e) => setRecherche(e.target.value)}
                                placeholder="Rechercher un fournisseur..."
                                className="w-full bg-[#10213A] border border-white/10 rounded-2xl py-4 pl-14 pr-12 text-white text-sm outline-none placeholder:text-slate-500 focus:border-[#D5AD60]/60 focus:ring-2 focus:ring-[#D5AD60]/10 transition-all"
                            />

                            {recherche && (
                                <button
                                    onClick={() => setRecherche('')}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
                                >
                                    <X size={17} />
                                </button>
                            )}
                        </div>
                    </div>
                </section>

                {/* =================================
                    LISTE DES FOURNISSEURS
                ================================= */}

                <div className="flex items-center justify-between mb-6">

                    <div className="flex items-center gap-2 text-slate-400 text-sm">
                        <Building2 size={17} className="text-[#D5AD60]" />

                        <span>
                            {fournisseursFiltres.length} résultat(s)
                        </span>
                    </div>

                    <span className="text-[10px] text-slate-500 uppercase tracking-wider font-bold">
                        {nomService}
                    </span>
                </div>

                {error && (
                    <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm">
                        {error}
                    </div>
                )}

                {/* AUCUN RÉSULTAT */}

                {fournisseursFiltres.length === 0 ? (

                    <div className="rounded-[30px] border border-white/10 bg-[#10213A]/70 py-20 px-6 text-center">

                        <div className="w-20 h-20 rounded-3xl bg-[#D5AD60]/10 border border-[#D5AD60]/20 flex items-center justify-center mx-auto mb-6">
                            <Search size={32} className="text-[#D5AD60]" />
                        </div>

                        <h3 className="text-xl md:text-2xl font-black text-white mb-3">
                            {recherche
                                ? "Aucun résultat trouvé"
                                : "Aucun fournisseur disponible"}
                        </h3>

                        <p className="text-slate-400 text-sm max-w-md mx-auto leading-relaxed">
                            {recherche
                                ? "Essayez avec un autre nom ou un autre quartier."
                                : "Aucun fournisseur n'est actuellement affiché pour ce service. Vous pouvez revenir plus tard."}
                        </p>

                        {recherche && (
                            <button
                                onClick={() => setRecherche('')}
                                className="mt-6 px-6 py-3 rounded-xl bg-[#D5AD60] text-[#071426] font-black text-sm"
                            >
                                Effacer la recherche
                            </button>
                        )}
                    </div>

                ) : (

                    /* CARTES */

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 md:gap-6">

                        {fournisseursFiltres.map((f) => {

                            const fId = f.id || f._id;
                            const certifie = f.statut === 'CONFORME';
                            const nom = f.nomEntreprise || "Prestataire";
                            const note = Number(f.note) || 0;

                            return (
                                <article
                                    key={fId}
                                    className="group relative flex flex-col overflow-hidden rounded-[28px] bg-[#10213A] border border-white/[0.07] hover:border-[#D5AD60]/40 shadow-xl hover:shadow-[0_20px_55px_rgba(0,0,0,0.3)] transition-all duration-300 hover:-translate-y-1"
                                >

                                    {/* BANDE SUPÉRIEURE */}

                                    <div className="relative h-24 bg-gradient-to-br from-[#1A3A60] to-[#10213A] overflow-hidden">

                                        <div className="absolute -right-8 -top-16 w-44 h-44 rounded-full border border-[#D5AD60]/10" />

                                        <div className="absolute right-6 top-5 text-[#D5AD60]/40">
                                            <Sparkles size={20} />
                                        </div>

                                        <div className="absolute left-6 top-5">
                                            <span className="text-[9px] font-black tracking-[0.2em] uppercase text-[#E8C77E]/80">
                                                Réseau Kanari
                                            </span>
                                        </div>
                                    </div>

                                    <div className="px-6 pb-6 flex flex-col flex-1">

                                        {/* IDENTITÉ */}

                                        <div className="flex justify-between items-end -mt-11 mb-5 relative">

                                            <div className="w-[88px] h-[88px] rounded-[25px] bg-gradient-to-br from-[#E8C77E] to-[#A97B32] border-[5px] border-[#10213A] shadow-xl flex items-center justify-center">
                                                <span className="text-[#071426] text-4xl font-black">
                                                    {nom.charAt(0).toUpperCase()}
                                                </span>
                                            </div>

                                            {certifie && (
                                                <span className="mb-2 inline-flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-3 py-2 rounded-full text-[9px] font-black uppercase tracking-wider">
                                                    <BadgeCheck size={13} />
                                                    Vérifié
                                                </span>
                                            )}
                                        </div>

                                        {/* NOM */}

                                        <h3 className="text-xl font-black text-white mb-2 group-hover:text-[#E8C77E] transition-colors break-words">
                                            {nom}
                                        </h3>

                                        {/* LOCALISATION */}

                                        <div className="flex items-start gap-2 text-slate-400 text-xs mb-5">
                                            <MapPin
                                                size={15}
                                                className="text-[#D5AD60] shrink-0 mt-0.5"
                                            />

                                            <span className="line-clamp-2">
                                                {f.quartier || f.adresse || "Adresse non précisée"}
                                            </span>
                                        </div>

                                        {/* INFORMATIONS */}

                                        <div className="grid grid-cols-2 gap-3 mb-6">

                                            <div className="bg-[#071426]/70 border border-white/[0.05] rounded-2xl p-3">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <ShieldCheck
                                                        size={15}
                                                        className={certifie ? "text-emerald-400" : "text-slate-500"}
                                                    />

                                                    <span className="text-slate-500 text-[9px] font-bold uppercase">
                                                        Statut
                                                    </span>
                                                </div>

                                                <p className="text-white text-xs font-bold">
                                                    {certifie ? "Certifié" : "Non certifié"}
                                                </p>
                                            </div>

                                            <div className="bg-[#071426]/70 border border-white/[0.05] rounded-2xl p-3">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <Star
                                                        size={15}
                                                        className="text-[#D5AD60]"
                                                        fill={note > 0 ? "currentColor" : "none"}
                                                    />

                                                    <span className="text-slate-500 text-[9px] font-bold uppercase">
                                                        Évaluation
                                                    </span>
                                                </div>

                                                <p className="text-white text-xs font-bold">
                                                    {note > 0 ? `${note.toFixed(1)} / 5` : "Non noté"}
                                                </p>
                                            </div>
                                        </div>

                                        {/* ACTIONS */}

                                        <div className="mt-auto pt-5 border-t border-white/[0.08] flex flex-col gap-3">

                                            <button
                                                onClick={() => handleAction('reserver', f)}
                                                className="w-full flex items-center justify-between gap-3 bg-gradient-to-r from-[#D5AD60] to-[#E8C77E] text-[#071426] rounded-xl px-4 py-3.5 font-black text-sm hover:brightness-110 active:scale-[0.98] transition-all"
                                            >
                                                <span className="flex items-center gap-2">
                                                    <Calendar size={17} />
                                                    Réserver
                                                </span>

                                                <ChevronRight size={18} />
                                            </button>

                                            <button
                                                onClick={() => handleAction('commander', f)}
                                                className="w-full flex items-center justify-center gap-2 bg-white/[0.04] border border-white/10 hover:bg-white/[0.08] hover:border-[#D5AD60]/30 text-white rounded-xl px-4 py-3.5 font-bold text-sm transition-all active:scale-[0.98]"
                                            >
                                                <Package
                                                    size={17}
                                                    className="text-[#D5AD60]"
                                                />

                                                Voir ses produits
                                                <ArrowRight size={15} className="ml-auto text-slate-500" />
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                {/* =================================
                    BLOC ACCOMPAGNEMENT
                ================================= */}

                <section className="mt-14 md:mt-20 rounded-[28px] border border-[#D5AD60]/20 bg-gradient-to-r from-[#142E4D] to-[#10213A] p-6 md:p-9 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">

                    <div className="flex items-start gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-[#D5AD60]/10 border border-[#D5AD60]/20 flex items-center justify-center shrink-0">
                            <ShieldCheck size={27} className="text-[#D5AD60]" />
                        </div>

                        <div>
                            <h3 className="text-white text-lg font-black mb-2">
                                Votre demande, notre organisation.
                            </h3>

                            <p className="text-slate-400 text-sm leading-relaxed max-w-xl">
                                Kanari centralise vos besoins, organise les prestations et assure leur suivi jusqu'à votre validation.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 text-[#E8C77E] text-xs font-black uppercase tracking-wider shrink-0">
                        <Sparkles size={16} />
                        L'engagement Kanari
                    </div>
                </section>

                {/* =================================
                    FOOTER
                ================================= */}

                <footer className="mt-10 pb-5 flex flex-col sm:flex-row items-center justify-between gap-4">

                    <div>
                        <p className="text-white text-xs font-black tracking-[0.2em]">
                            KANARI SERVICE
                        </p>
                        <p className="text-slate-600 text-[10px] mt-1">
                            Des solutions rapides, fiables et professionnelles.
                        </p>
                    </div>

                    <p className="text-slate-600 text-xs">
                        © 2026 · Niamey, Niger
                    </p>
                </footer>

            </main>
        </div>
    );
}
