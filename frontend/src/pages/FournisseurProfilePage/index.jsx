
import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
    ArrowLeft,
    MapPin,
    Star,
    ShieldCheck,
    CalendarCheck,
    Loader2,
    Info,
    Building2,
    BadgeCheck,
    Sparkles,
    ChevronRight,
    Clock,
    Award,
    Briefcase,
    Phone,
    Mail
} from 'lucide-react';
import { getFournisseurById } from '../../util/api';

export default function FournisseurProfilePage() {
    const { state } = useLocation();
    const { id: paramId } = useParams();
    const navigate = useNavigate();

    const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

    const [fournisseur, setFournisseur] = useState(
        state?.fournisseur || null
    );

    const [service, setService] = useState(state?.service || null);
    const [loading, setLoading] = useState(!state?.fournisseur);
    const [error, setError] = useState(null);
    const [imageError, setImageError] = useState(false);

    useEffect(() => {
        let mounted = true;

        const fetchFournisseur = async () => {
            if (fournisseur) {
                setLoading(false);
                return;
            }

            const targetId = paramId;

            if (!targetId) {
                setLoading(false);
                setError("Identifiant du fournisseur introuvable.");
                return;
            }

            try {
                setLoading(true);
                setError(null);

                const res = await getFournisseurById(targetId);
                const data = res?.data || res;

                if (!data || data.error) {
                    throw new Error("Profil indisponible");
                }

                if (mounted) {
                    setFournisseur(data);
                }
            } catch (err) {
                console.error("Erreur chargement fournisseur :", err);

                if (mounted) {
                    setError(
                        "Impossible de charger les informations de cet expert."
                    );
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };

        fetchFournisseur();

        return () => {
            mounted = false;
        };
    }, [paramId]);

    // CHARGEMENT
    if (loading) {
        return (
            <div className="min-h-screen bg-[#071426] flex flex-col items-center justify-center px-6">
                <div className="relative mb-6">
                    <div className="w-20 h-20 rounded-3xl bg-white/5 border border-[#D5AD60]/30 flex items-center justify-center">
                        <Loader2 className="w-9 h-9 text-[#D5AD60] animate-spin" />
                    </div>
                    <div className="absolute -inset-2 rounded-[28px] border border-[#D5AD60]/10 animate-pulse" />
                </div>

                <h2 className="text-white text-xl font-black tracking-wide">
                    KANARI SERVICE
                </h2>
                <p className="text-slate-400 text-sm mt-2">
                    Préparation de votre profil expert...
                </p>
            </div>
        );
    }

    // ERREUR
    if (error || !fournisseur) {
        return (
            <div className="min-h-screen bg-[#071426] flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-[#10213A] border border-white/10 rounded-[32px] p-9 text-center shadow-2xl">
                    <div className="w-20 h-20 rounded-3xl bg-red-500/10 flex items-center justify-center mx-auto mb-6">
                        <Info className="w-10 h-10 text-red-400" />
                    </div>

                    <h2 className="text-2xl text-white font-black mb-3">
                        Profil indisponible
                    </h2>

                    <p className="text-slate-400 mb-8 leading-relaxed">
                        {error || "Les informations de ce fournisseur ne sont pas disponibles."}
                    </p>

                    <button
                        onClick={() => navigate(-1)}
                        className="w-full bg-[#D5AD60] hover:bg-[#E8C77E] text-[#071426] font-black rounded-2xl py-4 flex items-center justify-center gap-2 transition-all"
                    >
                        <ArrowLeft size={19} />
                        Retour
                    </button>
                </div>
            </div>
        );
    }

    // PHOTO
    const imageUrl = fournisseur.selfie
        ? fournisseur.selfie.startsWith('http')
            ? fournisseur.selfie
            : `${API}/uploads/${fournisseur.selfie.replace(/^\/+/, '')}`
        : null;

    const nom = fournisseur.nomEntreprise || "Expert Kanari";
    const certifie = fournisseur.statut === 'CONFORME';

    const note = Number(fournisseur.note) || 0;

    const nomService =
        service?.nom ||
        fournisseur.typeService ||
        "Expert en services";

    const initiale = nom.charAt(0).toUpperCase();

    return (
        <div className="min-h-screen bg-[#071426] text-white selection:bg-[#D5AD60]/30 overflow-hidden">

            {/* FOND DÉCORATIF */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute -top-48 -right-40 w-[550px] h-[550px] bg-blue-500/[0.07] rounded-full blur-[120px]" />
                <div className="absolute top-[45%] -left-48 w-[450px] h-[450px] bg-[#D5AD60]/[0.045] rounded-full blur-[120px]" />
            </div>

            <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">

                {/* NAVIGATION */}
                <div className="flex items-center justify-between mb-8 md:mb-12">
                    <button
                        onClick={() => navigate(-1)}
                        className="group flex items-center gap-3 text-slate-400 hover:text-white transition-all"
                    >
                        <span className="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center group-hover:bg-[#D5AD60] group-hover:text-[#071426] group-hover:border-[#D5AD60] transition-all">
                            <ArrowLeft size={19} />
                        </span>
                        <span className="font-semibold text-sm">
                            Retour
                        </span>
                    </button>

                    <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E8C77E] to-[#B78B3E] flex items-center justify-center text-[#071426] font-black text-lg shadow-lg">
                            K
                        </div>
                        <div>
                            <p className="text-white text-sm font-black tracking-[0.15em]">
                                KANARI
                            </p>
                            <p className="text-[#D5AD60] text-[9px] tracking-[0.2em] font-bold">
                                SERVICE
                            </p>
                        </div>
                    </div>
                </div>

                {/* EN-TÊTE */}
                <div className="mb-8">
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#D5AD60]/10 border border-[#D5AD60]/20 mb-4">
                        <Sparkles size={14} className="text-[#D5AD60]" />
                        <span className="text-[#E8C77E] text-[10px] font-black uppercase tracking-[0.2em]">
                            Espace fournisseur
                        </span>
                    </div>

                    <h1 className="text-3xl md:text-5xl font-black tracking-tight leading-tight">
                        Découvrez votre
                        <span className="block text-transparent bg-clip-text bg-gradient-to-r from-[#E8C77E] via-[#D5AD60] to-[#B78B3E]">
                            expert de confiance.
                        </span>
                    </h1>

                    <p className="text-slate-400 mt-4 text-sm md:text-base max-w-xl leading-relaxed">
                        Consultez les informations du fournisseur et découvrez son expertise avant de réserver votre prestation.
                    </p>
                </div>

                {/* CARTE PROFIL */}
                <div className="rounded-[30px] md:rounded-[38px] overflow-hidden border border-white/10 bg-[#10213A] shadow-[0_30px_100px_rgba(0,0,0,0.35)]">

                    {/* BANNIÈRE */}
                    <div className="relative h-40 md:h-56 overflow-hidden bg-gradient-to-br from-[#17375C] via-[#102B4B] to-[#08182D]">
                        <div className="absolute inset-0 opacity-20"
                            style={{
                                backgroundImage: 'radial-gradient(#D5AD60 1px, transparent 1px)',
                                backgroundSize: '24px 24px'
                            }}
                        />

                        <div className="absolute -right-10 -top-28 w-80 h-80 border border-[#D5AD60]/10 rounded-full" />
                        <div className="absolute -right-2 -top-20 w-64 h-64 border border-[#D5AD60]/10 rounded-full" />

                        <div className="absolute bottom-6 left-6 md:left-10 flex items-center gap-2 text-white/50 text-[10px] tracking-[0.25em] font-bold uppercase">
                            <ShieldCheck size={15} className="text-[#D5AD60]" />
                            Réseau Kanari
                        </div>

                        <div className="absolute top-6 right-6 md:right-10">
                            <span className="text-[#D5AD60]/70 text-xs font-black tracking-[0.2em]">
                                PROFIL PROFESSIONNEL
                            </span>
                        </div>
                    </div>

                    {/* IDENTITÉ */}
                    <div className="px-6 md:px-10 pb-8">

                        <div className="flex flex-col md:flex-row md:items-end gap-5 -mt-16 relative">

                            {/* PHOTO */}
                            <div className="relative w-32 h-32 md:w-40 md:h-40 shrink-0">
                                {imageUrl && !imageError ? (
                                    <img
                                        src={imageUrl}
                                        alt={nom}
                                        onError={() => setImageError(true)}
                                        className="w-full h-full rounded-[28px] object-cover border-[5px] border-[#10213A] shadow-2xl"
                                    />
                                ) : (
                                    <div className="w-full h-full rounded-[28px] border-[5px] border-[#10213A] bg-gradient-to-br from-[#D5AD60] to-[#9D7537] flex items-center justify-center shadow-2xl">
                                        <span className="text-6xl text-[#071426] font-black">
                                            {initiale}
                                        </span>
                                    </div>
                                )}

                                {certifie && (
                                    <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-[#D5AD60] border-4 border-[#10213A] rounded-full flex items-center justify-center shadow-xl">
                                        <ShieldCheck size={19} className="text-[#071426]" />
                                    </div>
                                )}
                            </div>

                            {/* NOM ET SERVICE */}
                            <div className="flex-1 pt-2 md:pb-2">
                                <div className="flex flex-wrap items-center gap-2 mb-2">
                                    {certifie && (
                                        <span className="inline-flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider">
                                            <BadgeCheck size={13} />
                                            Profil vérifié
                                        </span>
                                    )}

                                    <span className="inline-flex items-center gap-1.5 bg-white/5 border border-white/10 text-slate-400 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                                        <Building2 size={12} />
                                        Fournisseur
                                    </span>
                                </div>

                                <h2 className="text-2xl md:text-4xl font-black text-white tracking-tight break-words">
                                    {nom}
                                </h2>

                                <p className="text-[#D5AD60] font-semibold mt-2 flex items-center gap-2">
                                    <Briefcase size={16} />
                                    {nomService}
                                </p>
                            </div>

                            {/* NOTE */}
                            {note > 0 && (
                                <div className="md:pb-3">
                                    <div className="bg-[#071426]/70 border border-[#D5AD60]/20 rounded-2xl px-5 py-3 flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-[#D5AD60]/10 flex items-center justify-center">
                                            <Star size={20} fill="#D5AD60" className="text-[#D5AD60]" />
                                        </div>
                                        <div>
                                            <p className="text-white text-xl font-black">
                                                {note.toFixed(1)}
                                                <span className="text-slate-500 text-xs font-medium"> / 5</span>
                                            </p>
                                            <p className="text-slate-500 text-[10px] font-bold uppercase">
                                                Note
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* SÉPARATEUR */}
                        <div className="h-px bg-gradient-to-r from-transparent via-white/10 to-transparent my-9" />

                        {/* INFORMATIONS */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-9">

                            <div className="rounded-2xl bg-[#071426]/60 border border-white/[0.06] p-5 flex items-center gap-4">
                                <div className="w-12 h-12 shrink-0 rounded-2xl bg-[#D5AD60]/10 flex items-center justify-center">
                                    <MapPin size={21} className="text-[#D5AD60]" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-slate-500 text-[10px] uppercase font-black tracking-widest mb-1">
                                        Localisation
                                    </p>
                                    <p className="text-white font-bold text-sm truncate">
                                        {fournisseur.quartier || fournisseur.adresse || "Non précisée"}
                                    </p>
                                </div>
                            </div>

                            <div className="rounded-2xl bg-[#071426]/60 border border-white/[0.06] p-5 flex items-center gap-4">
                                <div className="w-12 h-12 shrink-0 rounded-2xl bg-emerald-500/10 flex items-center justify-center">
                                    <ShieldCheck size={21} className="text-emerald-400" />
                                </div>
                                <div>
                                    <p className="text-slate-500 text-[10px] uppercase font-black tracking-widest mb-1">
                                        Statut du profil
                                    </p>
                                    <p className={`font-bold text-sm ${certifie ? 'text-emerald-400' : 'text-slate-300'}`}>
                                        {certifie ? 'Vérifié par Kanari' : 'Non certifié'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* À PROPOS */}
                        <div className="mb-9">
                            <div className="flex items-center gap-3 mb-5">
                                <div className="w-10 h-10 rounded-xl bg-[#D5AD60]/10 flex items-center justify-center">
                                    <Briefcase size={19} className="text-[#D5AD60]" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-black text-white">
                                        À propos du fournisseur
                                    </h3>
                                    <p className="text-slate-500 text-xs">
                                        Présentation et expertise
                                    </p>
                                </div>
                            </div>

                            <div className="rounded-2xl bg-[#071426]/60 border border-white/[0.06] p-6">
                                <p className="text-slate-300 leading-8 text-sm md:text-base whitespace-pre-line">
                                    {fournisseur.description ||
                                        "Ce fournisseur n'a pas encore ajouté de présentation. Vous pouvez effectuer une réservation pour exprimer votre besoin et obtenir un accompagnement."}
                                </p>
                            </div>
                        </div>

                        {/* GARANTIE KANARI */}
                        <div className="rounded-2xl border border-[#D5AD60]/20 bg-gradient-to-r from-[#D5AD60]/[0.08] to-transparent p-5 md:p-6 mb-9 flex gap-4">
                            <div className="w-12 h-12 shrink-0 rounded-2xl bg-[#D5AD60]/15 flex items-center justify-center">
                                <Award size={23} className="text-[#D5AD60]" />
                            </div>
                            <div>
                                <h3 className="text-[#E8C77E] font-black text-sm mb-1">
                                    L'accompagnement Kanari
                                </h3>
                                <p className="text-slate-400 text-xs md:text-sm leading-relaxed">
                                    Kanari organise et assure le suivi de votre demande, de la réservation jusqu'à la validation de la prestation.
                                </p>
                            </div>
                        </div>

                        {/* ACTIONS */}
                        <div className="border-t border-white/10 pt-8">
                            <div className="mb-5">
                                <h3 className="text-xl font-black text-white">
                                    Vous avez un besoin ?
                                </h3>
                                <p className="text-slate-400 text-sm mt-1">
                                    Confiez votre demande à Kanari.
                                </p>
                            </div>

                            <button
                                onClick={() =>
                                    navigate('/reservation', {
                                        state: { service, fournisseur }
                                    })
                                }
                                className="group relative w-full overflow-hidden rounded-2xl bg-gradient-to-r from-[#D5AD60] via-[#E8C77E] to-[#B78B3E] p-[1px] shadow-[0_12px_35px_rgba(213,173,96,0.15)] hover:shadow-[0_15px_45px_rgba(213,173,96,0.25)] transition-all active:scale-[0.99]"
                            >
                                <div className="relative flex items-center justify-between gap-4 bg-gradient-to-r from-[#D5AD60] via-[#E8C77E] to-[#B78B3E] rounded-2xl px-5 md:px-8 py-5">
                                    <div className="flex items-center gap-4 text-left">
                                        <div className="w-12 h-12 rounded-xl bg-[#071426]/10 flex items-center justify-center">
                                            <CalendarCheck size={24} className="text-[#071426]" />
                                        </div>
                                        <div>
                                            <p className="text-[#071426] font-black text-base md:text-lg">
                                                Réserver cet expert
                                            </p>
                                            <p className="text-[#071426]/70 text-xs font-semibold mt-0.5">
                                                Organisez votre prestation avec Kanari
                                            </p>
                                        </div>
                                    </div>

                                    <div className="w-10 h-10 rounded-full bg-[#071426]/10 flex items-center justify-center group-hover:translate-x-1 transition-transform">
                                        <ChevronRight size={22} className="text-[#071426]" />
                                    </div>
                                </div>
                            </button>

                            <p className="text-center text-slate-600 text-[10px] mt-5 tracking-wide">
                                KANARI SERVICE · DES SOLUTIONS RAPIDES, FIABLES ET PROFESSIONNELLES
                            </p>
                        </div>
                    </div>
                </div>

                {/* PIED DE PAGE */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-8 px-2">
                    <p className="text-slate-600 text-xs">
                        © Kanari Service — Niamey, Niger
                    </p>
                    <div className="flex items-center gap-2 text-slate-500 text-xs">
                        <ShieldCheck size={14} className="text-[#D5AD60]" />
                        Coordination et suivi de services
                    </div>
                </div>
            </div>
        </div>
    );
}
