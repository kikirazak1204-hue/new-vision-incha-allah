import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ArrowRight, ShieldCheck } from 'lucide-react';

const SERVICES_FIXES = [
  { code: 'ELECTRICITE', nom: 'Électricité', image: '/backgrounds/electricite.png', description: 'Installation, dépannage et maintenance électrique à domicile ou en entreprise.' },
  { code: 'PLOMBERIE', nom: 'Plomberie', image: '/backgrounds/plomberie.png', description: 'Fuites, évacuations bouchées, installation de sanitaires et robinets.' },
  { code: 'MECANIQUE', nom: 'Mécanique', image: '/backgrounds/mecanique.jpg', description: 'Réparation et entretien de véhicules, assistance dépannage.' },
  { code: 'FLEURISTE', nom: 'Fleuriste', image: '/backgrounds/peinture.jpg', description: 'Bouquets, décorations florales pour événements, livraisons.' },
  { code: 'ARTISANAT', nom: 'Artisanat', image: '/backgrounds/couture.jpg', description: 'Créations artisanales, objets décoratifs, cadeaux personnalisés.' },
  { code: 'TRANSPORTS', nom: 'Transports', image: '/backgrounds/transport.png', description: 'Livraisons, déménagements, transport de personnes ou de marchandises.' },
  { code: 'MEDECINE', nom: 'Médecine', image: '/backgrounds/sante.png', description: 'Consultations, téléconsultations, services de santé partenaires.' },
  { code: 'MENAGE', nom: 'Ménage', image: '/backgrounds/transport.png', description: 'Nettoyage à domicile, bureaux, fin de chantier.' },
  { code: 'EDUCTION', nom: 'Éducation', image: '/backgrounds/sante.png', description: 'Cours particuliers, soutien scolaire, formations.' },
  { code: 'SECURITE', nom: 'Sécurité', image: '/backgrounds/transport.png', description: 'Gardiennage, sécurité d’événements, systèmes de surveillance.' },
  { code: 'ALIMENTATION', nom: 'Alimentation', image: '/backgrounds/restauration.png', description: 'Produits alimentaires, épiceries, grossistes.' },
  { code: 'ACCESOIRE', nom: 'Accessoires', image: '/backgrounds/couture.jpg', description: 'Accessoires de mode, téléphones, maison et plus.' },
  { code: 'FOURNISSEUR_PRODUIT', nom: 'Fournisseur de produits', image: '/backgrounds/restauration.png', description: 'Grossistes, distributeurs et vendeurs de produits variés.' },
  { code: 'COUTURE', nom: 'Couture', image: '/backgrounds/couture.jpg', description: 'Couturiers, retouches, créations sur mesure.' },
  { code: 'MISSION', nom: 'Mission / Freelance', image: '/backgrounds/sante.png', description: 'Prestataires pour missions ponctuelles ou projets spécifiques.' },
  { code: 'DIVERTISSEMENT', nom: 'Divertissement', image: '/backgrounds/peinture.jpg', description: 'DJ, animation, événementiel et loisirs.' },
  { code: 'HOTELLERIE', nom: 'Hôtellerie', image: '/backgrounds/transport.png', description: 'Hôtels, maisons d’hôtes, hébergements partenaires.' },
  { code: 'LOCATION', nom: 'Location', image: '/backgrounds/transport.png', description: 'Location de maisons, salles, véhicules, matériels.' },
  { code: 'REPARATION', nom: 'Réparation', image: '/backgrounds/mecanique.jpg', description: 'Réparation d’appareils, téléphones, équipements divers.' },
  { code: 'RENCONTRE', nom: 'Rencontre / Réseau', image: '/backgrounds/sante.png', description: 'Mise en relation, réseautage professionnel ou thématique.' },
  { code: 'ASSSURENCE', nom: 'Assurance', image: '/backgrounds/transport.png', description: 'Assureurs et conseillers pour la protection et les risques.' },
  { code: 'PRISE', nom: 'Prise de rendez-vous', image: '/backgrounds/sante.png', description: 'Rendez-vous pour salons, cabinets, ateliers, etc.' },
  { code: 'AVOCAT', nom: 'Avocat / Juridique', image: '/backgrounds/sante.png', description: 'Conseils juridiques, avocats, assistance légale.' },
  { code: 'COUIFFURE', nom: 'Coiffure / Beauté', image: '/backgrounds/coiffure.jpg', description: 'Coiffure, esthétique, soin du corps et du visage.' },
  { code: 'LIVRAISION', nom: 'Livraison', image: '/backgrounds/transport.png', description: 'Livreurs indépendants et partenaires logistiques.' },
  { code: 'BENEVOLLA', nom: 'Bénévolat', image: '/backgrounds/sante.png', description: 'Actions solidaires, entraide, missions bénévoles.' },
  { code: 'CAISSE', nom: 'Caisse / Paiement', image: '/backgrounds/sante.png', description: 'Solutions de caisse, encaissement et gestion de paiement.' },
  { code: 'SPORT', nom: 'Sport', image: '/backgrounds/transport.png', description: 'Coachs sportifs, activités et clubs partenaires.' },
  { code: 'BATIMENT', nom: 'Bâtiment', image: '/backgrounds/maconnerie.jpg', description: 'Maçons, peintres, électriciens du bâtiment, gros œuvre et finitions.' }
];

const SERVICE_BACKGROUND_IMAGES = {
  electricite: '/backgrounds/electricite.png',
  plomberie: '/backgrounds/plomberie.png',
  transports: '/backgrounds/transport.png',
  transport: '/backgrounds/transport.png',
  mecanique: '/backgrounds/mecanique.jpg',
  coiffure: '/backgrounds/coiffure.jpg',
  couture: '/backgrounds/couture.jpg',
  sante: '/backgrounds/sante.png',
  restauration: '/backgrounds/restauration.png',
  peinture: '/backgrounds/peinture.jpg',
  maconnerie: '/backgrounds/maconnerie.jpg',
  agriculture: '/backgrounds/agriculture.png',
  livraison: '/backgrounds/transport.png',
  location: '/backgrounds/transport.png',
  hotellerie: '/backgrounds/transport.png',
  assurance: '/backgrounds/transport.png',
  avocat: '/backgrounds/sante.png',
  sport: '/backgrounds/transport.png',
  entretien: '/backgrounds/transport.png',
  menage: '/backgrounds/transport.png',
  securite: '/backgrounds/transport.png',
  menuiserie: '/backgrounds/maconnerie.jpg',
  climatisation: '/backgrounds/electricite.png',
  reparation: '/backgrounds/mecanique.jpg',
  beaute: '/backgrounds/coiffure.jpg',
  alimentation: '/backgrounds/restauration.png',
  artisanat: '/backgrounds/couture.jpg',
  fleuriste: '/backgrounds/peinture.jpg',
};

const normalizeKey = (value = '') =>
  String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

const getServiceImage = (service) => {
  if (service?.image) return service.image;
  return (
    SERVICE_BACKGROUND_IMAGES[normalizeKey(service?.code || service?.nom)] ||
    '/backgrounds/transport.png'
  );
};

function mergeCatalogWithDb(dbItems = []) {
  const map = new Map();

  for (const fixed of SERVICES_FIXES) {
    const key = normalizeKey(fixed.code || fixed.nom);
    map.set(key, { ...fixed });
  }

  for (const item of dbItems) {
    if (!item?.nom) continue;
    const key = normalizeKey(item.code || item.nom);
    const existing = map.get(key) || {};
    map.set(key, {
      ...existing,
      ...item,
      code: item.code || existing.code || key.toUpperCase(),
      nom: item.nom || existing.nom,
      description:
        item.description ||
        existing.description ||
        'Service disponible sur Kanari Service.',
      image: item.image || existing.image || getServiceImage(item),
    });
  }

  return Array.from(map.values());
}

export default function ServiceSelectionPage({ setSelectedService, setCurrentView }) {
  const navigate = useNavigate();
  const [recherche, setRecherche] = useState('');
  const [listeServices, setListeServices] = useState(SERVICES_FIXES);

  useEffect(() => {
    let active = true;

    const fetchServicesBd = async () => {
      try {
        const API =
          import.meta.env.VITE_API_URL || 'https://newvision-backend.onrender.com';
        const res = await fetch(`${API}/api/services`);
        if (!res.ok) return;

        const data = await res.json();
        const rawList = Array.isArray(data)
          ? data
          : Array.isArray(data?.services)
          ? data.services
          : Array.isArray(data?.data)
          ? data.data
          : [];

        if (active && rawList.length > 0) {
          setListeServices(mergeCatalogWithDb(rawList));
        }
      } catch {
        // Utilisation du catalogue de secours si l'API est injoignable
      }
    };

    fetchServicesBd();
    return () => {
      active = false;
    };
  }, []);

  const servicesFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return listeServices.filter(
      (s) =>
        !q ||
        `${s.nom} ${s.description || ''} ${s.code || ''}`
          .toLowerCase()
          .includes(q)
    );
  }, [recherche, listeServices]);

  const handleSelectService = (service) => {
    const image = getServiceImage(service);
    const normalizedCode = (service.code || normalizeKey(service.nom)).toUpperCase();
    const servicePayload = {
      id: service.id ?? service.code ?? normalizedCode,
      code: normalizedCode,
      nom: service.nom,
      description: service.description || '',
      image,
    };

    if (typeof setSelectedService === 'function') {
      setSelectedService(servicePayload);
    }

    try {
      localStorage.setItem('selectedService', JSON.stringify(servicePayload));
    } catch {
      // Ignorer les erreurs d'accès au stockage local
    }

    if (typeof setCurrentView === 'function') {
      setCurrentView('reservation');
    }

    navigate('/reservation', {
      state: {
        service: servicePayload,
        serviceId: servicePayload.id,
        serviceCode: servicePayload.code,
        serviceNom: servicePayload.nom,
      },
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-[#061a3a] px-4 md:px-8 pb-12">
      <section className="max-w-7xl mx-auto pt-6 md:pt-8">
        {/* BANNIÈRE D'EN-TÊTE */}
        <div className="bg-[#061a3a] rounded-[2rem] p-6 md:p-9 text-white shadow-xl relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_10%,rgba(245,158,11,.22),transparent_30%)]" />
          <div className="relative z-10">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
              <div>
                <p className="text-amber-400 text-xs font-black uppercase tracking-[.18em] mb-2">
                  Catalogue Kanari Service
                </p>
                <h1 className="text-3xl md:text-4xl font-black">
                  Tous les domaines d'intervention
                </h1>
                <p className="mt-2 text-slate-300 max-w-2xl text-sm md:text-base">
                  Explorez nos services à Niamey et lancez directement votre réservation en toute simplicité.
                </p>
              </div>
              <div className="bg-white/10 border border-white/10 rounded-2xl px-5 py-3 self-start lg:self-auto">
                <div className="text-2xl font-black text-amber-400">
                  {listeServices.length}
                </div>
                <div className="text-xs text-slate-300">services disponibles</div>
              </div>
            </div>

            {/* BARRE DE RECHERCHE */}
            <div className="relative mt-6">
              <Search
                className="absolute left-4 top-4 text-slate-400"
                size={20}
              />
              <input
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Rechercher : plomberie, électricité, transport, mécanique..."
                className="w-full bg-white text-[#061a3a] placeholder:text-slate-400 rounded-2xl pl-12 pr-4 py-3.5 outline-none border border-slate-200 focus:ring-4 focus:ring-blue-600/10 font-medium text-sm"
              />
            </div>
          </div>
        </div>

        {/* TITRE DE SECTION */}
        <div className="mt-8 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl md:text-2xl font-black">
              Choisissez votre domaine
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Cliquez sur un service pour ouvrir la réservation avec le domaine pré-sélectionné.
            </p>
          </div>
          {recherche && (
            <button
              type="button"
              onClick={() => setRecherche('')}
              className="text-xs font-bold text-amber-600 hover:underline"
            >
              Effacer la recherche
            </button>
          )}
        </div>

        {/* GRILLE DES CARTES DE SERVICES */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5">
          {servicesFiltres.map((service, idx) => {
            const image = getServiceImage(service);
            return (
              <div
                key={`${service.code || service.id || service.nom}-${idx}`}
                onClick={() => handleSelectService(service)}
                className="group cursor-pointer bg-white border border-slate-200 hover:border-blue-500 rounded-3xl overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-36 bg-slate-100 overflow-hidden">
                    <img
                      src={image}
                      alt={service.nom}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = '/backgrounds/transport.png';
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                    <span className="absolute left-3 bottom-2 text-[10px] font-black text-white bg-blue-600/80 backdrop-blur-sm rounded-full px-2.5 py-1 uppercase tracking-wider">
                      Kanari Verified
                    </span>
                  </div>

                  <div className="p-4 space-y-2">
                    <h3 className="font-black text-base text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1">
                      {service.nom}
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                      {service.description}
                    </p>
                  </div>
                </div>

                <div className="p-4 pt-0">
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-black text-blue-600 group-hover:text-blue-700">
                    <span className="flex items-center gap-1">
                      <ShieldCheck size={14} className="text-emerald-500" />{' '}
                      Réserver ce service
                    </span>
                    <ArrowRight
                      size={16}
                      className="group-hover:translate-x-1 transition-transform"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* AUCUN RÉSULTAT */}
        {servicesFiltres.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center mt-6">
            <div className="text-4xl mb-2">🔎</div>
            <h3 className="font-black text-slate-800 text-lg">
              Aucun service ne correspond à votre recherche
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Essayez un autre mot-clé comme "Plomberie" ou "Électricité".
            </p>
          </div>
        )}
      </section>
    </div>
  );
}