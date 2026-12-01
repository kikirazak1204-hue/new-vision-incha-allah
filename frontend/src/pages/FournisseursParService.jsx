
import React, { useEffect, useState } from 'react';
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
    ChevronRight,
    BriefcaseBusiness,
    Sparkles,
    Search,
    Award,
    BadgeCheck
} from 'lucide-react';
import { getService, getFournisseursParService } from '../util/api';

export default function FournisseursParService({ serviceId, setCurrentView }) {
    const [service, setService] = useState(null);
    const [fournisseurs, setFournisseurs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');

    const API = import.meta.env.VITE_API_URL;
    const navigate = useNavigate();

    useEffect(() => {
        const loadData = async () => {
            if (!serviceId) {
                setLoading(false);
                return;
            }

            setLoading(true);

            try {
                const [sData, fData] = await Promise.all([
                    getService(serviceId),
                    getFournisseursParService(serviceId)
                ]);

                setService(sData?.data || sData);
                const liste = fData?.data || fData || [];
                setFournisseurs(Array.isArray(liste) ? liste : []);
            } catch (err) {
                console.error('Erreur chargement :', err);
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, [serviceId]);

    const handleVoirProfil = (fournisseur) => {
        const id = fournisseur?.id || fournisseur?._id;

        if (id) {
            navigate(`/fournisseur-profil/${id}`, {
                state: { fournisseur, service }
            });
        } else {
            navigate('/fournisseur-profil', {
                state: { fournisseur, service }
            });
        }
    };

    const handleReserver = (fournisseur) => {
        if (service) {
            localStorage.setItem('selectedService', JSON.stringify(service));

            const idService = service.id || service._id;
            if (idService) {
                localStorage.setItem('selectedServiceId', String(idService));
            }
        }

        if (fournisseur) {
            localStorage.setItem('selectedFournisseur', JSON.stringify(fournisseur));
        }

        navigate('/reservation', {
            state: { service, fournisseur }
        });
    };

    const fournisseursFiltres = fournisseurs.filter((f) =>
        (f.nomEntreprise || '').toLowerCase().includes(search.toLowerCase()) ||
        (f.quartier || '').toLowerCase().includes(search.toLowerCase())
    );

    if (loading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center px-6"
                style={{ background: '#071426' }}>
                <div className="w-20 h-20 rounded-3xl flex items-center justify-center mb-6 border border-amber-400/20"
                    style={{ background: 'linear-gradient(145deg,#102C4B,#0A1C32)' }}>
                    <Loader2 className="w-10 h-10 animate-spin text-amber-400" />
                </div>
                <h2 className="text-white font-black text-xl">Recherche des prestataires</h2>
                <p className="text-slate-400 text-sm mt-2">Nous préparons votre sélection...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen text-slate-900 pb-16"
            style={{ background: '#F4F7FB' }}>

            {/* Bandeau supérieur */}
            <div className="relative overflow-hidden"
                style={{
                    background: 'linear-gradient(125deg,#071426 0%,#102D4D 55%,#173C60 100%)'
                }}>

                <div className="absolute -top-28 -right-20 w-80 h-80 rounded-full bg-amber-400/10 blur-3xl" />
                <div className="absolute -bottom-32 left-10 w-72 h-72 rounded-full bg-blue-400/10 blur-3xl" />

                <div className="relative max-w-6xl mx-auto px-5 md:px-10 pt-7 pb-12">

                    <button
                        onClick={() => setCurrentView ? setCurrentView('accueil') : navigate('/')}
                        className="inline-flex items-center gap-2 text-slate-300 hover:text-white transition mb-9 text-sm font-semibold"
                    >
                        <ArrowLeft size={18} />
                        Retour aux services
                    </button>

                    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-7">

                        <div className="max-w-2xl">
                            <div className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 mb-5 border border-amber-400/30 bg-amber-400/10">
                                <Sparkles size={14} className="text-amber-400" />
                                <span className="text-amber-300 text-[11px] font-extrabold uppercase tracking-[0.16em]">
                                    Réseau Kanari
                                </span>
                            </div>

                            <h1 className="text-3xl md:text-5xl font-black text-white leading-tight">
                                {service?.nom || 'Nos prestataires'}
                            </h1>

                            <p className="text-slate-300 mt-4 text-base md:text-lg leading-relaxed">
                                Découvrez les professionnels disponibles et choisissez
                                celui qui correspond à vos besoins.
                            </p>
                        </div>

                        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-5 py-4 backdrop-blur-md">
                            <div className="w-11 h-11 rounded-xl bg-amber-400/15 flex items-center justify-center">
                                <BriefcaseBusiness className="text-amber-400" size={22} />
                            </div>
                            <div>
                                <p className="text-white text-2xl font-black">
                                    {fournisseurs.length}
                                </p>
                                <p className="text-slate-400 text-xs font-semibold">
                                    Prestataire(s)
                                </p>
                            </div>
                        </div>

                    </div>

                    {/* Recherche */}
                    <div className="mt-9 max-w-xl relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher par nom ou quartier..."
                            className="w-full pl-12 pr-5 py-4 rounded-2xl bg-white text-slate-800 placeholder:text-slate-400 outline-none border border-white/20 focus:ring-4 focus:ring-amber-400/20 shadow-xl"
                        />
                    </div>
                </div>
            </div>

            {/* Contenu */}
            <main className="max-w-6xl mx-auto px-5 md:px-10 -mt-1">

                <div className="flex items-center justify-between gap-3 py-7">
                    <div>
                        <h2 className="text-xl md:text-2xl font-black text-[#10243B]">
                            Professionnels disponibles
                        </h2>
                        <p className="text-slate-500 text-sm mt-1">
                            Consultez les profils avant de réserver.
                        </p>
                    </div>

                    <div className="hidden sm:flex items-center gap-2 text-xs font-bold text-slate-500">
                        <ShieldCheck size={16} className="text-emerald-600" />
                        Profils vérifiés identifiés
                    </div>
                </div>

                {fournisseursFiltres.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm px-6 py-16 text-center">
                        <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-5">
                            <Info className="w-8 h-8 text-slate-400" />
                        </div>

                        <h3 className="text-lg font-black text-[#10243B]">
                            {search ? 'Aucun résultat trouvé' : 'Aucun prestataire disponible'}
                        </h3>

                        <p className="text-slate-500 text-sm mt-2 max-w-md mx-auto">
                            {search
                                ? 'Essayez avec un autre nom ou un autre quartier.'
                                : 'Aucun professionnel n’est actuellement affiché pour ce service. Revenez prochainement.'}
                        </p>

                        {search && (
                            <button
                                onClick={() => setSearch('')}
                                className="mt-5 text-sm font-bold text-[#B88735] hover:underline"
                            >
                                Effacer la recherche
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

                        {fournisseursFiltres.map((f) => {
                            const id = f._id || f.id;

                            const imageUrl = f.selfie
                                ? (f.selfie.startsWith('http')
                                    ? f.selfie
                                    : `${API}/uploads/${f.selfie}`)
                                : null;

                            const certifie = f.statut === 'CONFORME';

                            return (
                                <article
                                    key={id}
                                    className="group bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
                                >
                                    {/* Barre décorative */}
                                    <div className="h-1.5 w-full"
                                        style={{
                                            background: certifie
                                                ? 'linear-gradient(90deg,#B88735,#E8C77C,#B88735)'
                                                : 'linear-gradient(90deg,#163B60,#37658E)'
                                        }}
                                    />

                                    <div className="p-5 md:p-6">

                                        <div className="flex gap-4 items-start">

                                            {/* Photo de profil */}
                                            <div className="relative flex-shrink-0">
                                                <div className="w-24 h-24 md:w-28 md:h-28 rounded-2xl overflow-hidden bg-[#102D4D] border-4 border-slate-100 shadow-md">
                                                    {imageUrl ? (
                                                        <img
                                                            src={imageUrl}
                                                            alt={f.nomEntreprise || 'Prestataire Kanari'}
                                                            className="w-full h-full object-cover"
                                                            onError={(e) => {
                                                                e.currentTarget.style.display = 'none';
                                                                const fallback = e.currentTarget.nextElementSibling;
                                                                if (fallback) fallback.style.display = 'flex';
                                                            }}
                                                        />
                                                    ) : null}

                                                    <div
                                                        style={{ display: imageUrl ? 'none' : 'flex' }}
                                                        className="w-full h-full items-center justify-center text-3xl font-black text-amber-400"
                                                    >
                                                        {f.nomEntreprise?.charAt(0)?.toUpperCase() || 'K'}
                                                    </div>
                                                </div>

                                                {certifie && (
                                                    <div className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-white shadow-md flex items-center justify-center">
                                                        <BadgeCheck className="text-emerald-600" size={23} />
                                                    </div>
                                                )}
                                            </div>

                                            {/* Informations */}
                                            <div className="flex-1 min-w-0 pt-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h3 className="font-black text-lg md:text-xl text-[#10243B] leading-tight break-words">
                                                        {f.nomEntreprise || 'Prestataire'}
                                                    </h3>
                                                </div>

                                                {certifie ? (
                                                    <span className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-700 text-[10px] font-extrabold uppercase tracking-wide">
                                                        <ShieldCheck size={12} />
                                                        Profil vérifié
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-100 text-amber-700 text-[10px] font-bold">
                                                        <Info size={12} />
                                                        Vérification en cours
                                                    </span>
                                                )}

                                                <div className="mt-3 flex flex-col gap-2 text-sm text-slate-500">
                                                    <span className="flex items-center gap-2">
                                                        <MapPin size={15} className="text-[#B88735] flex-shrink-0" />
                                                        <span className="truncate">
                                                            {f.quartier || 'Quartier non précisé'}
                                                        </span>
                                                    </span>

                                                    {Number(f.note) > 0 && (
                                                        <span className="flex items-center gap-2 text-amber-600 font-bold">
                                                            <Star size={15} fill="currentColor" />
                                                            {Number(f.note).toFixed(1)}
                                                            <span className="text-slate-400 font-normal">/ 5</span>
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Séparateur */}
                                        <div className="border-t border-slate-100 my-5" />

                                        {/* Actions */}
                                        <div className="grid grid-cols-2 gap-3">
                                            <button
                                                aria-label={`Voir le profil de ${f.nomEntreprise || 'ce prestataire'}`}
                                                onClick={() => handleVoirProfil(f)}
                                                className="min-h-[48px] px-3 py-3 rounded-xl border border-[#D7E0E9] text-[#173B5D] font-bold text-sm hover:bg-slate-50 hover:border-[#B88735] transition flex items-center justify-center gap-2"
                                            >
                                                <UserRound size={17} />
                                                Voir le profil
                                            </button>

                                            <button
                                                aria-label={`Réserver ${f.nomEntreprise || 'ce prestataire'}`}
                                                onClick={() => handleReserver(f)}
                                                className="min-h-[48px] px-3 py-3 rounded-xl text-white font-extrabold text-sm shadow-md hover:shadow-lg active:scale-[0.98] transition flex items-center justify-center gap-2"
                                                style={{
                                                    background: 'linear-gradient(135deg,#B88735,#D7AE60)'
                                                }}
                                            >
                                                <CalendarCheck size={17} />
                                                Réserver
                                            </button>
                                        </div>

                                        {certifie && (
                                            <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-emerald-700 font-semibold">
                                                <Award size={14} />
                                                Professionnel vérifié par Kanari
                                            </div>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                {/* Note de confiance */}
                <div className="mt-10 rounded-2xl p-5 md:p-6 flex items-start gap-4 border border-[#E8D9B9]"
                    style={{ background: 'linear-gradient(110deg,#FFFDF8,#F9F3E7)' }}>
                    <div className="w-11 h-11 flex-shrink-0 rounded-xl bg-[#B88735]/15 flex items-center justify-center">
                        <ShieldCheck className="text-[#A4772F]" size={23} />
                    </div>
                    <div>
                        <h3 className="font-black text-[#173B5D]">
                            Votre confiance est importante
                        </h3>
                        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                            Consultez les informations disponibles sur chaque professionnel.
                            Le badge « Profil vérifié » distingue les profils dont la conformité
                            a été confirmée par Kanari.
                        </p>
                    </div>
                </div>

            </main>
        </div>
    );
}
