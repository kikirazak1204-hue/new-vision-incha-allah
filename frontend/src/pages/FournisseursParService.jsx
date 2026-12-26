import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    MapPin,
    Star,
    ShieldCheck,
    ArrowLeft,
    Loader2,
    Info,
    CalendarCheck,
    UserRound,
    BriefcaseBusiness,
    Sparkles,
    Search,
    Award,
    BadgeCheck,
    SlidersHorizontal,
    Clock,
    CheckCircle2,
    X
} from 'lucide-react';
import { getService, getFournisseursParService } from '../util/api';

const DEFAULT_API = 'https://newvision-backend.onrender.com';

const AVATAR_PALETTES = [
    'from-[#102D4D] via-[#1B4974] to-[#0A1A2E] text-amber-300',
    'from-[#1E293B] via-[#334155] to-[#0F172A] text-amber-300',
    'from-[#2A1F0D] via-[#5C4318] to-[#140F06] text-amber-200',
    'from-[#0D2B2A] via-[#17524E] to-[#071817] text-emerald-200',
];

function getSmartInitials(name) {
    const cleaned = String(name || '')
        .replace(/^(ets|ste|entreprise|societe|société|cabinet|atelier|maison|groupe)\s+/i, '')
        .trim();
    if (!cleaned) return 'KS';
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length === 1) {
        return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getPaletteIndex(key) {
    const str = String(key || 'kanari');
    let hash = 0;
    for (let i = 0; i < str.length; i += 1) {
        hash = (hash * 31 + str.charCodeAt(i)) % AVATAR_PALETTES.length;
    }
    return Math.abs(hash) % AVATAR_PALETTES.length;
}

function buildSelfieUrl(selfie, apiBase) {
    if (!selfie || typeof selfie !== 'string') return null;
    const trimmed = selfie.trim();
    if (!trimmed) return null;
    if (/^(https?:\/\/|data:|blob:)/i.test(trimmed)) return trimmed;
    const base = String(apiBase || DEFAULT_API).replace(/\/+$/, '');
    const clean = trimmed.replace(/^\/+/, '');
    return clean.startsWith('uploads/') ? `${base}/${clean}` : `${base}/uploads/${clean}`;
}

export default function FournisseursParService({ serviceId, setCurrentView }) {
    const [service, setService] = useState(null);
    const [fournisseurs, setFournisseurs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [onlyVerified, setOnlyVerified] = useState(false);
    const [sortBy, setSortBy] = useState('recommandes');
    const [brokenImages, setBrokenImages] = useState({});

    const API = import.meta.env?.VITE_API_URL || DEFAULT_API;
    const navigate = useNavigate();

    useEffect(() => {
        let active = true;

        const loadData = async () => {
            if (!serviceId) {
                if (active) setLoading(false);
                return;
            }

            setLoading(true);
            try {
                const [sData, fData] = await Promise.all([
                    getService(serviceId),
                    getFournisseursParService(serviceId)
                ]);

                if (!active) return;
                setService(sData?.data || sData || null);
                const liste = fData?.data ?? fData ?? [];
                setFournisseurs(Array.isArray(liste) ? liste : []);
            } catch (err) {
                console.error('Erreur chargement prestataires :', err);
                if (active) setFournisseurs([]);
            } finally {
                if (active) setLoading(false);
            }
        };

        loadData();
        return () => {
            active = false;
        };
    }, [serviceId]);

    const handleVoirProfil = (fournisseur) => {
        const id = fournisseur?.id || fournisseur?._id;
        if (id) {
            navigate(`/fournisseur-profil/${id}`, { state: { fournisseur, service } });
        } else {
            navigate('/fournisseur-profil', { state: { fournisseur, service } });
        }
    };

    const handleReserver = (fournisseur) => {
        if (service) {
            localStorage.setItem('selectedService', JSON.stringify(service));
            const idService = service.id || service._id;
            if (idService) localStorage.setItem('selectedServiceId', String(idService));
        }
        if (fournisseur) {
            localStorage.setItem('selectedFournisseur', JSON.stringify(fournisseur));
        }
        navigate('/reservation', { state: { service, fournisseur } });
    };

    const verifiedCount = useMemo(
        () => fournisseurs.filter((f) => f?.statut === 'CONFORME').length,
        [fournisseurs]
    );

    const avgRating = useMemo(() => {
        const notes = fournisseurs
            .map((f) => Number(f?.note))
            .filter((n) => Number.isFinite(n) && n > 0);
        if (!notes.length) return null;
        return (notes.reduce((a, b) => a + b, 0) / notes.length).toFixed(1);
    }, [fournisseurs]);

    const fournisseursFiltres = useMemo(() => {
        const q = search.trim().toLowerCase();

        const filtered = fournisseurs.filter((f) => {
            if (onlyVerified && f?.statut !== 'CONFORME') return false;
            if (!q) return true;
            const haystack = [
                f?.nomEntreprise,
                f?.quartier,
                f?.specialite,
                f?.branche,
                f?.ville,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return haystack.includes(q);
        });

        const sorted = [...filtered];
        if (sortBy === 'note') {
            sorted.sort((a, b) => (Number(b?.note) || 0) - (Number(a?.note) || 0));
        } else if (sortBy === 'quartier') {
            sorted.sort((a, b) =>
                String(a?.quartier || 'zzz').localeCompare(String(b?.quartier || 'zzz'), 'fr')
            );
        } else {
            sorted.sort((a, b) => {
                const va = a?.statut === 'CONFORME' ? 1 : 0;
                const vb = b?.statut === 'CONFORME' ? 1 : 0;
                if (vb !== va) return vb - va;
                return (Number(b?.note) || 0) - (Number(a?.note) || 0);
            });
        }
        return sorted;
    }, [fournisseurs, onlyVerified, search, sortBy]);

    if (loading) {
        return (
            <div
                className="min-h-screen flex flex-col items-center justify-center px-6"
                style={{ background: '#071426' }}
            >
                <div
                    className="w-20 h-20 rounded-3xl flex items-center justify-center mb-6 border border-amber-400/25 shadow-2xl"
                    style={{ background: 'linear-gradient(145deg,#102C4B,#0A1C32)' }}
                >
                    <Loader2 className="w-10 h-10 animate-spin text-amber-400" />
                </div>
                <h2 className="text-white font-black text-xl tracking-tight">
                    Sélection des partenaires Kanari
                </h2>
                <p className="text-slate-400 text-sm mt-2">
                    Chargement des profils vérifiés et disponibilités...
                </p>
            </div>
        );
    }

    return (
        <div className="min-h-screen text-slate-900 pb-20" style={{ background: '#F3F6FA' }}>
            {/* Hero Premium */}
            <header
                className="relative overflow-hidden border-b border-white/10"
                style={{
                    background: 'linear-gradient(130deg,#061120 0%,#0F2A47 52%,#183E63 100%)',
                }}
            >
                <div className="pointer-events-none absolute -top-28 -right-20 w-96 h-96 rounded-full bg-amber-400/12 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-32 left-10 w-80 h-80 rounded-full bg-sky-400/10 blur-3xl" />

                <div className="relative max-w-6xl mx-auto px-5 md:px-10 pt-7 pb-12">
                    <button
                        type="button"
                        onClick={() => (setCurrentView ? setCurrentView('accueil') : navigate('/'))}
                        className="inline-flex items-center gap-2 text-slate-300 hover:text-amber-300 transition mb-8 text-sm font-semibold"
                    >
                        <ArrowLeft size={18} />
                        Retour aux services
                    </button>

                    <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-7">
                        <div className="max-w-2xl">
                            <div className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 mb-5 border border-amber-400/35 bg-amber-400/10">
                                <Sparkles size={14} className="text-amber-300" />
                                <span className="text-amber-200 text-[11px] font-extrabold uppercase tracking-[0.18em]">
                                    Réseau Kanari • Niamey
                                </span>
                            </div>

                            <h1 className="text-3xl md:text-5xl font-black text-white leading-[1.1] tracking-tight">
                                {service?.nom || 'Nos partenaires'}
                            </h1>

                            <p className="text-slate-300 mt-4 text-base md:text-lg leading-relaxed">
                                Comparez les professionnels actifs, leurs zones d&apos;intervention et réservez en toute confiance.
                            </p>
                        </div>

                        {/* Mini KPIs */}
                        <div className="grid grid-cols-3 gap-3 sm:gap-4 flex-shrink-0">
                            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-md">
                                <div className="flex items-center gap-2 text-amber-300 mb-1">
                                    <BriefcaseBusiness size={16} />
                                    <span className="text-[10px] font-bold uppercase tracking-wider">Actifs</span>
                                </div>
                                <p className="text-white text-2xl font-black">{fournisseurs.length}</p>
                            </div>

                            <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/10 px-4 py-3.5 backdrop-blur-md">
                                <div className="flex items-center gap-2 text-emerald-300 mb-1">
                                    <ShieldCheck size={16} />
                                    <span className="text-[10px] font-bold uppercase tracking-wider">Vérifiés</span>
                                </div>
                                <p className="text-white text-2xl font-black">{verifiedCount}</p>
                            </div>

                            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5 backdrop-blur-md">
                                <div className="flex items-center gap-2 text-amber-300 mb-1">
                                    <Star size={16} className="fill-amber-300" />
                                    <span className="text-[10px] font-bold uppercase tracking-wider">Moyenne</span>
                                </div>
                                <p className="text-white text-2xl font-black">
                                    {avgRating ? `${avgRating}/5` : '—'}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Barre de recherche + filtres */}
                    <div className="mt-9 flex flex-col md:flex-row items-stretch md:items-center gap-3">
                        <div className="relative flex-1">
                            <Search
                                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                                size={19}
                            />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Rechercher un partenaire, un quartier ou une spécialité..."
                                className="w-full pl-12 pr-10 py-4 rounded-2xl bg-white text-slate-900 placeholder:text-slate-400 outline-none border border-white/20 focus:ring-4 focus:ring-amber-400/25 shadow-xl text-sm font-medium"
                            />
                            {search && (
                                <button
                                    type="button"
                                    aria-label="Effacer la recherche"
                                    onClick={() => setSearch('')}
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => setOnlyVerified((prev) => !prev)}
                                className={`px-4 py-4 rounded-2xl text-xs font-extrabold uppercase tracking-wider border transition flex items-center gap-2 ${
                                    onlyVerified
                                        ? 'bg-emerald-500 text-white border-emerald-400 shadow-lg shadow-emerald-950/30'
                                        : 'bg-white/10 text-slate-200 border-white/15 hover:bg-white/15'
                                }`}
                            >
                                <ShieldCheck size={16} />
                                Vérifiés uniquement
                            </button>

                            <div className="relative flex items-center">
                                <SlidersHorizontal
                                    size={15}
                                    className="text-slate-300 absolute left-3.5 pointer-events-none"
                                />
                                <select
                                    aria-label="Trier les prestataires"
                                    value={sortBy}
                                    onChange={(e) => setSortBy(e.target.value)}
                                    className="pl-10 pr-4 py-4 rounded-2xl bg-white/10 text-white text-xs font-bold border border-white/15 outline-none focus:border-amber-300 cursor-pointer"
                                >
                                    <option value="recommandes" className="text-slate-900">
                                        Tri : Recommandés
                                    </option>
                                    <option value="note" className="text-slate-900">
                                        Tri : Mieux notés
                                    </option>
                                    <option value="quartier" className="text-slate-900">
                                        Tri : Quartier (A–Z)
                                    </option>
                                </select>
                            </div>
                        </div>
                    </div>
                </div>
            </header>

            {/* Contenu principal */}
            <main className="max-w-6xl mx-auto px-5 md:px-10 pt-8">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                    <div>
                        <h2 className="text-xl md:text-2xl font-black text-[#0F243C]">
                            Partenaires disponibles
                        </h2>
                        <p className="text-slate-500 text-sm mt-0.5">
                            {fournisseursFiltres.length} résultat{fournisseursFiltres.length > 1 ? 's' : ''} affiché{fournisseursFiltres.length > 1 ? 's' : ''}
                            {onlyVerified ? ' • conformité validée' : ''}
                        </p>
                    </div>

                    <div className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-600 shadow-sm">
                        <CheckCircle2 size={15} className="text-emerald-600" />
                        Devis & suivi transparents
                    </div>
                </div>

                {fournisseursFiltres.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm px-6 py-16 text-center">
                        <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-5">
                            <Info className="w-8 h-8 text-slate-400" />
                        </div>

                        <h3 className="text-lg font-black text-[#0F243C]">
                            {search || onlyVerified
                                ? 'Aucun partenaire ne correspond à vos filtres'
                                : 'Aucun partenaire disponible'}
                        </h3>

                        <p className="text-slate-500 text-sm mt-2 max-w-md mx-auto">
                            {search || onlyVerified
                                ? 'Essayez de retirer le filtre « Vérifiés » ou de chercher un autre quartier.'
                                : 'Aucun professionnel n’est actuellement affiché pour ce service.'}
                        </p>

                        {(search || onlyVerified) && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearch('');
                                    setOnlyVerified(false);
                                }}
                                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0F2A47] px-5 py-2.5 text-xs font-extrabold text-amber-300 hover:bg-[#173B63] transition"
                            >
                                Réinitialiser les filtres
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {fournisseursFiltres.map((f, idx) => {
                            const id = f?._id ?? f?.id ?? `partner-${idx}`;
                            const nom = f?.nomEntreprise || 'Partenaire Kanari';
                            const initials = getSmartInitials(nom);
                            const paletteClass = AVATAR_PALETTES[getPaletteIndex(id)];
                            const imageUrl = buildSelfieUrl(f?.selfie, API);
                            const showPhoto = Boolean(imageUrl) && !brokenImages[id];
                            const certifie = f?.statut === 'CONFORME';
                            const noteNum = Number(f?.note);
                            const hasNote = Number.isFinite(noteNum) && noteNum > 0;
                            const sousTitre =
                                f?.specialite ||
                                f?.branche ||
                                f?.description ||
                                'Intervention rapide & accompagnement Kanari';

                            return (
                                <article
                                    key={id}
                                    className="group relative bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-sm hover:shadow-2xl hover:border-amber-400/50 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between"
                                >
                                    <div>
                                        {/* Liseré haut */}
                                        <div
                                            className="h-1.5 w-full"
                                            style={{
                                                background: certifie
                                                    ? 'linear-gradient(90deg,#A87828,#E7C87D,#A87828)'
                                                    : 'linear-gradient(90deg,#0F2A47,#3B6B9C)',
                                            }}
                                        />

                                        <div className="p-5 sm:p-6">
                                            <div className="flex items-start gap-4">
                                                {/* Avatar photo ou initiales intelligentes */}
                                                <div className="relative flex-shrink-0">
                                                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-slate-100 shadow-md">
                                                        {showPhoto ? (
                                                            <img
                                                                src={imageUrl}
                                                                alt={nom}
                                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                                onError={() =>
                                                                    setBrokenImages((prev) => ({
                                                                        ...prev,
                                                                        [id]: true,
                                                                    }))
                                                                }
                                                            />
                                                        ) : (
                                                            <div
                                                                className={`w-full h-full bg-gradient-to-br ${paletteClass} flex flex-col items-center justify-center select-none`}
                                                            >
                                                                <span className="text-2xl sm:text-3xl font-black tracking-wider">
                                                                    {initials}
                                                                </span>
                                                                <span className="text-[9px] font-bold uppercase tracking-[0.2em] opacity-75 mt-0.5">
                                                                    Kanari
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>

                                                    {certifie && (
                                                        <div
                                                            title="Profil vérifié par Kanari"
                                                            className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-white shadow-md flex items-center justify-center border border-emerald-100"
                                                        >
                                                            <BadgeCheck className="text-emerald-600" size={19} />
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Infos principales */}
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <h3 className="font-black text-lg sm:text-xl text-[#0F243C] leading-snug break-words">
                                                            {nom}
                                                        </h3>

                                                        {hasNote && (
                                                            <span className="inline-flex items-center gap-1 rounded-xl bg-amber-50 border border-amber-200/80 px-2.5 py-1 text-xs font-black text-amber-700 flex-shrink-0">
                                                                <Star size={13} className="fill-amber-500 text-amber-500" />
                                                                {noteNum.toFixed(1)}
                                                            </span>
                                                        )}
                                                    </div>

                                                    <div className="mt-2 flex flex-wrap items-center gap-2">
                                                        {certifie ? (
                                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-[10px] font-extrabold uppercase tracking-wider">
                                                                <ShieldCheck size={12} />
                                                                Vérifié Kanari
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold">
                                                                <Clock size={12} />
                                                                Vérification en cours
                                                            </span>
                                                        )}

                                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                                                            <MapPin size={13} className="text-[#B88735] flex-shrink-0" />
                                                            <span className="truncate max-w-[170px]">
                                                                {f?.quartier || 'Niamey'}
                                                            </span>
                                                        </span>
                                                    </div>

                                                    <p className="mt-2.5 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                                                        {sousTitre}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Pied de carte */}
                                    <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-2">
                                        <div className="border-t border-slate-100 pt-4 grid grid-cols-2 gap-3">
                                            <button
                                                type="button"
                                                aria-label={`Voir le profil de ${nom}`}
                                                onClick={() => handleVoirProfil(f)}
                                                className="min-h-[46px] px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-[#0F2A47] font-bold text-xs sm:text-sm hover:bg-white hover:border-[#B88735] transition flex items-center justify-center gap-2"
                                            >
                                                <UserRound size={16} />
                                                Profil
                                            </button>

                                            <button
                                                type="button"
                                                aria-label={`Réserver ${nom}`}
                                                onClick={() => handleReserver(f)}
                                                className="min-h-[46px] px-3 py-2.5 rounded-xl text-[#071426] font-black text-xs sm:text-sm shadow-md hover:shadow-lg hover:brightness-105 active:scale-[0.98] transition flex items-center justify-center gap-2"
                                                style={{
                                                    background: 'linear-gradient(135deg,#C8983E,#E7C87D)',
                                                }}
                                            >
                                                <CalendarCheck size={16} />
                                                Réserver
                                            </button>
                                        </div>

                                        {certifie && (
                                            <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                                                <Award size={13} />
                                                Identité & conformité contrôlées
                                            </div>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                {/* Encart confiance */}
                <section
                    className="mt-12 rounded-3xl p-6 flex flex-col sm:flex-row items-start gap-4 border border-[#E6D4AE] shadow-sm"
                    style={{ background: 'linear-gradient(115deg,#FFFDF8,#F8F1E3)' }}
                >
                    <div className="w-12 h-12 flex-shrink-0 rounded-2xl bg-[#B88735]/15 flex items-center justify-center">
                        <ShieldCheck className="text-[#9E7024]" size={24} />
                    </div>
                    <div>
                        <h3 className="font-black text-[#0F2A47] text-base">
                            Sélection sécurisée Kanari
                        </h3>
                        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                            Les partenaires portant le badge <strong>Vérifié Kanari</strong> ont complété leur dossier.
                            Les initiales affichées en l&apos;absence de photo sont générées automatiquement à partir du nom de l&apos;entreprise.
                        </p>
                    </div>
                </section>
            </main>
        </div>
    );
}