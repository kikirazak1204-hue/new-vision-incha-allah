import React, { useState, useEffect } from 'react';
import { Search, SlidersHorizontal, Sparkles, ArrowRight, ShieldCheck, Clock } from 'lucide-react';

const ServiceSkeleton = () => (
  <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm animate-pulse">
    <div className="h-36 w-full bg-slate-200/60" />
    <div className="space-y-3 p-4">
      <div className="h-4 w-3/4 rounded-md bg-slate-200/70" />
      <div className="h-3 w-full rounded-md bg-slate-200/50" />
      <div className="flex items-center justify-between border-t border-slate-100 pt-2">
        <div className="h-4 w-1/3 rounded-md bg-slate-200/70" />
        <div className="h-3 w-1/4 rounded-md bg-slate-200/40" />
      </div>
    </div>
  </div>
);

const SERVICE_BACKGROUND_IMAGES = {
  electricite: '/backgrounds/electricite.png',
  plomberie: '/backgrounds/plomberie.png',
  mecanique: '/backgrounds/mecanique.jpg',
  coiffure: '/backgrounds/coiffure.jpg',
  couture: '/backgrounds/couture.jpg',
  restauration: '/backgrounds/restauration.png',
  transport: '/backgrounds/transport.png',
  transports: '/backgrounds/transport.png',
  alimentation: '/backgrounds/alimentation.jpg',
  agriculture: '/backgrounds/agriculture.jpg',
  sante: '/backgrounds/sante.jpg',
  divertissement: '/backgrounds/divertissement.jpg',
  informatique: '/backgrounds/informatique.jpg',
  nettoyage: '/backgrounds/nettoyage.jpg',
  securite: '/backgrounds/securite.jpg',
  peinture: '/backgrounds/peinture.jpg',
};

const HERO_IMAGES = Array.from(new Set(Object.values(SERVICE_BACKGROUND_IMAGES)));

const AccueilPage = ({ services = [], loading, setSelectedService, navigateTo }) => {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('Tous');
  const [sortBy, setSortBy] = useState('recommande');
  const [showAllServices, setShowAllServices] = useState(false);
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0);

  const normalizeKey = (value = '') =>
    String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');

  useEffect(() => {
    document.title = 'Kanari Service — Plateforme Multi-Services & Réservation en Ligne';
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      metaDescription.setAttribute(
        'content',
        'Kanari Service à Niamey : Réservez facilement vos prestations professionnelles (électricité, plomberie, mécanique, coiffure, restauration) et achetez en ligne en toute sécurité.'
      );
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentHeroIndex(prev => (prev + 1) % HERO_IMAGES.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const getServiceImage = service => {
    if (!service) return '/backgrounds/transport.png';
    if (service.image) return service.image;
    const key = normalizeKey(service.code || service.nom || 'transport');
    return SERVICE_BACKGROUND_IMAGES[key] || '/backgrounds/transport.png';
  };

  const categoryOf = s => s?.categorie || s?.category || s?.type || 'Services';

  const processedServices = services
    .filter(s => {
      const text = [s?.nom, s?.description, s?.categorie].filter(Boolean).join(' ').toLowerCase();
      return (
        (!search.trim() || text.includes(search.trim().toLowerCase())) &&
        (activeCategory === 'Tous' || categoryOf(s) === activeCategory)
      );
    })
    .sort((a, b) =>
      sortBy === 'prix-asc'
        ? (a.prix || 0) - (b.prix || 0)
        : sortBy === 'prix-desc'
        ? (b.prix || 0) - (a.prix || 0)
        : 0
    );

  const visibleServices = showAllServices ? processedServices : processedServices.slice(0, 12);
  const categories = ['Tous', ...Array.from(new Set(services.map(categoryOf).filter(Boolean))).slice(0, 8)];

  return (
    <div className="min-h-screen bg-[#F4F6F9] pb-16 font-sans text-[#061A3A] antialiased">
      {/* 1. HERO PLEINE LARGEUR SANS DOUBLE NAVBAR */}
      <section className="relative h-[52vh] min-h-[400px] max-h-[540px] w-full overflow-hidden rounded-b-[2rem] bg-[#061A3A] shadow-xl sm:rounded-b-[2.5rem]">
        {HERO_IMAGES.map((src, index) => (
          <div
            key={src}
            className={`absolute inset-0 transition-all duration-1000 ease-in-out ${
              index === currentHeroIndex ? 'scale-105 opacity-100' : 'scale-100 opacity-0'
            }`}
          >
            <img
              src={src}
              alt=""
              className="h-full w-full object-cover"
              onError={e => {
                e.currentTarget.src = '/backgrounds/transport.png';
              }}
            />
          </div>
        ))}
        <div className="absolute inset-0 bg-gradient-to-r from-[#061A3A]/95 via-[#061A3A]/75 to-[#061A3A]/35" />

        <div className="relative z-10 mx-auto flex h-full max-w-7xl flex-col justify-end px-4 pb-10 sm:px-6 sm:pb-14 lg:px-8">
          <div className="max-w-2xl">
            <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#F2B632]/40 bg-[#061A3A]/70 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-[#F2B632] backdrop-blur-md">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#F2B632]" />
              Niamey • Disponible 24h/24 &amp; 7j/7
            </span>

            <h1 className="mb-3 text-3xl font-black leading-[1.08] tracking-tight text-white sm:text-5xl">
              Votre quotidien,{' '}
              <span className="bg-gradient-to-r from-[#FFE08A] to-[#F2B632] bg-clip-text text-transparent">
                simplifié et garanti.
              </span>
            </h1>

            <p className="mb-6 max-w-xl text-sm font-medium leading-relaxed text-slate-200 sm:text-base">
              Réservez des prestataires vérifiés à domicile ou commandez directement dans notre boutique locale.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigateTo && navigateTo('/selection')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F2B632] px-5 py-3 text-xs font-black text-[#061A3A] shadow-lg shadow-amber-500/20 transition hover:bg-[#e5a91f] sm:text-sm"
              >
                Commander un service <ArrowRight size={16} />
              </button>
              <button
                type="button"
                onClick={() => navigateTo && navigateTo('/produits')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-xs font-bold text-white backdrop-blur-md transition hover:bg-white/20 sm:text-sm"
              >
                Explorer la boutique
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-5 text-xs font-semibold text-blue-100/90">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={15} className="text-[#F2B632]" /> Prestataires contrôlés
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock size={15} className="text-[#F2B632]" /> Intervention rapide
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CATALOGUE DES PRESTATIONS */}
      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#123D72]">Catalogue</p>
            <h2 className="mt-0.5 text-2xl font-black tracking-tight text-[#061A3A] sm:text-3xl">
              Nos Prestations
            </h2>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center lg:w-auto">
            <div className="relative w-full sm:w-72">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher un service..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-xs font-medium text-[#061A3A] shadow-sm outline-none transition focus:border-[#123D72] focus:ring-2 focus:ring-[#123D72]/10 sm:text-sm"
              />
            </div>

            <div className="relative w-full sm:w-auto">
              <SlidersHorizontal size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
                className="w-full cursor-pointer rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-8 text-xs font-bold text-slate-700 shadow-sm outline-none transition focus:border-[#123D72] sm:text-sm"
              >
                <option value="recommande">Recommandés</option>
                <option value="prix-asc">Prix croissant</option>
                <option value="prix-desc">Prix décroissant</option>
              </select>
            </div>
          </div>
        </div>

        {/* Filtres Catégories */}
        {categories.length > 1 && (
          <div className="mb-6 flex gap-2 overflow-x-auto pb-2 scrollbar-none">
            {categories.map(category => (
              <button
                key={category}
                type="button"
                onClick={() => {
                  setActiveCategory(category);
                  setShowAllServices(false);
                }}
                className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition-all ${
                  activeCategory === category
                    ? 'border-[#061A3A] bg-[#061A3A] text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-[#123D72]/40 hover:text-[#061A3A]'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        )}

        {/* Grille */}
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <ServiceSkeleton key={idx} />
            ))}
          </div>
        ) : processedServices.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
            <Sparkles size={28} className="mx-auto mb-2 text-[#F2B632]" />
            <h3 className="text-base font-extrabold text-[#061A3A]">Aucune prestation trouvée</h3>
            <p className="mt-1 text-xs text-slate-500">Essayez un autre mot-clé ou réinitialisez les filtres.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {visibleServices.map(service => (
                <button
                  key={service.id || service._id}
                  type="button"
                  onClick={() => setSelectedService(service)}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#F2B632] hover:shadow-lg"
                >
                  <div className="relative h-32 w-full overflow-hidden bg-slate-100">
                    <img
                      src={getServiceImage(service)}
                      alt={service.nom}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/50 to-transparent" />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <h3 className="line-clamp-1 text-xs font-extrabold text-[#061A3A] sm:text-sm">
                        {service.nom}
                      </h3>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                        {service.categorie || 'Service professionnel'}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2">
                      <span className="text-xs font-black text-[#123D72]">
                        {service.prix ? `${Number(service.prix).toLocaleString('fr-FR')} F` : 'Sur devis'}
                      </span>
                      <span className="text-[11px] font-bold text-amber-600 transition-transform group-hover:translate-x-0.5">
                        Réserver →
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {processedServices.length > 12 && (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllServices(v => !v)}
                  className="rounded-xl border border-slate-300 bg-white px-6 py-2.5 text-xs font-extrabold text-[#061A3A] shadow-sm transition hover:border-[#123D72] hover:bg-slate-50"
                >
                  {showAllServices ? 'Afficher moins' : `Voir toutes les prestations (${processedServices.length})`}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};

export default AccueilPage;