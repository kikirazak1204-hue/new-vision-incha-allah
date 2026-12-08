// ============================================================
// Fichier : frontend/src/components/PartnerDispatchView.jsx
// ============================================================

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import {
  Search,
  MapPin,
  CheckCircle2,
  Clock,
  Slash,
  Briefcase,
  Package,
  Phone,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import {
  NIAMEY_CENTER,
  resolveLocationContext,
  smartSearchPartners,
} from '../utils/smartDispatch';

function getStatusBadgeStyle(code) {
  if (code === 'AVAILABLE') {
    return {
      bg: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      dot: '#10b981',
      icon: CheckCircle2,
    };
  }
  if (code === 'BUSY') {
    return {
      bg: 'bg-amber-100 text-amber-800 border-amber-200',
      dot: '#f59e0b',
      icon: Clock,
    };
  }
  return {
    bg: 'bg-slate-200 text-slate-700 border-slate-300',
    dot: '#64748b',
    icon: Slash,
  };
}

function enrichPartnerMeta(partner) {
  const baseMeta = partner?._meta || {};
  const loc = resolveLocationContext(partner);
  const hasExplicitCoords =
    Number.isFinite(Number(partner?.latitude ?? partner?.lat)) &&
    Number.isFinite(Number(partner?.longitude ?? partner?.lng));

  return {
    name:
      baseMeta.name ||
      partner?.nom ||
      partner?.nomEntreprise ||
      partner?.userFournisseur?.nom ||
      'Partenaire Kanari',
    serviceName:
      baseMeta.serviceName ||
      partner?.serviceFournisseur?.nom ||
      partner?.serviceNom ||
      partner?.categorie ||
      partner?.specialite ||
      'Service général',
    phone:
      baseMeta.phone ||
      partner?.telephone ||
      partner?.tel ||
      partner?.userFournisseur?.telephone ||
      '',
    location: {
      lat: loc.lat,
      lng: loc.lng,
      zoneLabel: baseMeta.zone || loc.label || 'Niamey',
      sourceLabel: hasExplicitCoords ? 'GPS' : 'Zone / Ville',
    },
    availability: baseMeta.availability || {
      code: 'AVAILABLE',
      label: 'Disponible',
      activeLoad: 0,
      busyMissionsCount: 0,
      busyOrdersCount: 0,
    },
    score: typeof baseMeta.score === 'number' ? baseMeta.score : 0,
    reasons: Array.isArray(baseMeta.reasons) ? baseMeta.reasons : [],
  };
}

export default function PartnerDispatchView({
  partners = [],
  missions = [],
  orders = [],
  services = [],
  onAssignMission,
  onAssignOrder,
}) {
  const [query, setQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('ALL');
  const [selectedPartnerId, setSelectedPartnerId] = useState(null);
  const [selectedContextItem, setSelectedContextItem] = useState(null);

  const safePartners = useMemo(
    () => (Array.isArray(partners) ? partners : []),
    [partners]
  );
  const safeMissions = useMemo(
    () => (Array.isArray(missions) ? missions : []),
    [missions]
  );
  const safeOrders = useMemo(
    () => (Array.isArray(orders) ? orders : []),
    [orders]
  );
  const safeServices = useMemo(
    () => (Array.isArray(services) ? services : []),
    [services]
  );

  // Missions ou commandes actives/en attente pour guider le dispatch
  const actionableItems = useMemo(() => {
    const missionEntries = safeMissions.map((m) => ({
      kind: 'MISSION',
      id: m.id,
      title: m.serviceNom || m.besoin || `Mission #${m.id}`,
      subtitle: m.adresse || m.clientNom || 'Niamey',
      serviceName: m.serviceNom || m.service?.nom || '',
      amount: m.montantTotal,
      raw: m,
    }));

    const orderEntries = safeOrders.map((o) => ({
      kind: 'COMMANDE',
      id: o.id,
      title: `Commande #${o.id}`,
      subtitle: o.adresseLivraison || 'Livraison Niamey',
      serviceName: o.serviceNom || '',
      amount: o.montantTotal,
      raw: o,
    }));

    return [...missionEntries, ...orderEntries].slice(0, 12);
  }, [safeMissions, safeOrders]);

  const targetLocation = useMemo(() => {
    if (!selectedContextItem?.raw) return null;
    return resolveLocationContext(selectedContextItem.raw);
  }, [selectedContextItem]);

  const rankedPartners = useMemo(() => {
    const filtered = smartSearchPartners({
      partners: safePartners,
      query,
      serviceFilter,
      availabilityFilter,
      targetZone: targetLocation?.quartier || '',
      targetCoords: targetLocation
        ? { lat: targetLocation.lat, lng: targetLocation.lng }
        : null,
      activeMissions: safeMissions,
      activeOrders: safeOrders,
    });

    // Repli de sécurité si un filtre trop strict vide la liste alors que des partenaires existent
    const sourceList =
      filtered.length === 0 &&
      safePartners.length > 0 &&
      !query.trim() &&
      !serviceFilter &&
      availabilityFilter === 'ALL'
        ? safePartners
        : filtered;

    return sourceList.map((partner) => ({
      ...partner,
      _meta: enrichPartnerMeta(partner),
    }));
  }, [
    safePartners,
    query,
    serviceFilter,
    availabilityFilter,
    targetLocation,
    safeMissions,
    safeOrders,
  ]);

  const activePartner = useMemo(() => {
    if (!rankedPartners.length) return null;
    return (
      rankedPartners.find((p) => String(p.id) === String(selectedPartnerId)) ||
      rankedPartners[0]
    );
  }, [rankedPartners, selectedPartnerId]);

  const counts = useMemo(() => {
    let available = 0;
    let busy = 0;
    let unavailable = 0;
    rankedPartners.forEach((p) => {
      const code = p._meta.availability.code;
      if (code === 'AVAILABLE') available += 1;
      else if (code === 'BUSY') busy += 1;
      else unavailable += 1;
    });
    return {
      total: rankedPartners.length,
      available,
      busy,
      unavailable,
    };
  }, [rankedPartners]);

  const handleSelectContextItem = (entry) => {
    setSelectedContextItem(entry);
    if (entry.serviceName) {
      setServiceFilter(entry.serviceName);
    }
    setQuery(entry.subtitle && entry.subtitle !== 'Niamey' ? entry.subtitle : '');
  };

  return (
    <div className="space-y-5 rounded-3xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
      {/* En-tête et indicateurs */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-[#071936] p-5 text-white lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#d4af37]/20 px-3 py-1 text-xs font-bold text-[#facc15]">
            <Sparkles size={14} />
            <span>Pilotage &amp; Recherche Intelligente Kanari</span>
          </div>
          <h2 className="mt-2 text-xl font-black tracking-tight sm:text-2xl">
            Partenaires, Disponibilité &amp; Environnement
          </h2>
          <p className="mt-1 text-xs text-slate-300 sm:text-sm">
            Visualisez les partenaires actifs, filtrez par service ou zone et affectez missions et commandes en un clic.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-center sm:grid-cols-4">
          <div className="rounded-xl bg-white/10 px-3 py-2">
            <div className="text-lg font-black text-white">{counts.total}</div>
            <div className="text-[11px] text-slate-300">Affichés</div>
          </div>
          <div className="rounded-xl bg-emerald-500/20 px-3 py-2">
            <div className="text-lg font-black text-emerald-300">{counts.available}</div>
            <div className="text-[11px] text-emerald-100">Disponibles</div>
          </div>
          <div className="rounded-xl bg-amber-500/20 px-3 py-2">
            <div className="text-lg font-black text-amber-300">{counts.busy}</div>
            <div className="text-[11px] text-amber-100">En mission</div>
          </div>
          <div className="rounded-xl bg-slate-500/20 px-3 py-2">
            <div className="text-lg font-black text-slate-300">{counts.unavailable}</div>
            <div className="text-[11px] text-slate-300">Indisponibles</div>
          </div>
        </div>
      </div>

      {/* Barre de recherche intelligente et filtres */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Recherche intelligente : nom, service, quartier, téléphone..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-800 focus:border-[#071936] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:border-[#071936] focus:bg-white focus:outline-none"
          >
            <option value="">Tous les services</option>
            {safeServices.map((srv) => (
              <option key={srv.id || srv.nom} value={srv.nom}>
                {srv.nom}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 md:col-span-4">
          {[
            { id: 'ALL', label: 'Tous' },
            { id: 'AVAILABLE', label: 'Disponibles' },
            { id: 'BUSY', label: 'Occupés' },
            { id: 'UNAVAILABLE', label: 'Indisponibles' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAvailabilityFilter(tab.id)}
              className={`flex-1 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                availabilityFilter === tab.id
                  ? 'bg-[#071936] text-[#d4af37]'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sélecteur rapide de mission ou commande en cours */}
      {actionableItems.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wide text-[#071936]">
              Cibler une mission ou commande récente
            </span>
            {selectedContextItem && (
              <button
                type="button"
                onClick={() => {
                  setSelectedContextItem(null);
                  setServiceFilter('');
                  setQuery('');
                }}
                className="text-xs font-bold text-amber-700 underline"
              >
                Réinitialiser le ciblage
              </button>
            )}
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {actionableItems.map((item) => {
              const isSelected =
                selectedContextItem?.kind === item.kind &&
                String(selectedContextItem?.id) === String(item.id);
              return (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onClick={() => handleSelectContextItem(item)}
                  className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                    isSelected
                      ? 'border-[#071936] bg-[#071936] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#071936]/40'
                  }`}
                >
                  {item.kind === 'MISSION' ? (
                    <Briefcase size={14} className="text-[#d4af37]" />
                  ) : (
                    <Package size={14} className="text-[#d4af37]" />
                  )}
                  <div>
                    <div className="font-bold">{item.title}</div>
                    <div className="text-[11px] opacity-80">{item.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Corps principal : Liste classée à gauche + Carte & Fiche active à droite */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Liste des partenaires */}
        <div className="space-y-3 lg:col-span-6">
          {rankedPartners.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Aucun partenaire ne correspond aux critères sélectionnés.
            </div>
          ) : (
            rankedPartners.map((partner) => {
              const meta = partner._meta;
              const badgeStyle = getStatusBadgeStyle(meta.availability.code);
              const StatusIcon = badgeStyle.icon;
              const isSelected =
                activePartner && String(activePartner.id) === String(partner.id);

              return (
                <div
                  key={partner.id}
                  onClick={() => setSelectedPartnerId(partner.id)}
                  className={`cursor-pointer rounded-2xl border bg-white p-4 transition ${
                    isSelected
                      ? 'border-[#071936] ring-2 ring-[#d4af37]/50'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-black text-[#071936] sm:text-base">
                          {meta.name}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeStyle.bg}`}
                        >
                          <StatusIcon size={12} />
                          {meta.availability.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-[#123D72]">
                        {meta.serviceName}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="inline-block rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-extrabold text-[#071936]">
                        Score {meta.score}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={13} className="text-[#d4af37]" />
                      {meta.location.zoneLabel} ({meta.location.sourceLabel})
                    </span>
                    {meta.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone size={13} className="text-slate-400" />
                        {meta.phone}
                      </span>
                    )}
                    {meta.availability.activeLoad > 0 && (
                      <span className="font-semibold text-amber-700">
                        {meta.availability.busyMissionsCount} mission(s),{' '}
                        {meta.availability.busyOrdersCount} commande(s)
                      </span>
                    )}
                  </div>

                  {meta.reasons.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {meta.reasons.map((reason) => (
                        <span
                          key={reason}
                          className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900"
                        >
                          {reason}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Link
                      to={`/fournisseur-profil/${partner.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#123D72] hover:underline"
                    >
                      <span>Fiche partenaire</span>
                      <ExternalLink size={12} />
                    </Link>

                    <div className="flex items-center gap-2">
                      {selectedContextItem?.kind === 'MISSION' && onAssignMission && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAssignMission(selectedContextItem.raw, partner);
                          }}
                          className="rounded-lg bg-[#071936] px-3 py-1.5 text-xs font-bold text-[#d4af37] hover:opacity-95"
                        >
                          Affecter mission #{selectedContextItem.id}
                        </button>
                      )}

                      {selectedContextItem?.kind === 'COMMANDE' && onAssignOrder && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAssignOrder(selectedContextItem.raw, partner);
                          }}
                          className="rounded-lg bg-[#071936] px-3 py-1.5 text-xs font-bold text-[#d4af37] hover:opacity-95"
                        >
                          Confier commande #{selectedContextItem.id}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Carte & Détail partenaire sélectionné */}
        <div className="space-y-4 lg:col-span-6">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-4 py-3 text-xs font-bold text-[#071936]">
              Carte des partenaires (Niamey) — repères selon disponibilité
            </div>
            <div className="h-72 w-full">
              <MapContainer
                center={[
                  activePartner?._meta?.location?.lat || NIAMEY_CENTER.lat,
                  activePartner?._meta?.location?.lng || NIAMEY_CENTER.lng,
                ]}
                zoom={12}
                className="h-full w-full z-0"
              >
                <TileLayer
                  attribution="&copy; OpenStreetMap"
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {rankedPartners.map((partner) => {
                  const loc = partner._meta.location;
                  const style = getStatusBadgeStyle(partner._meta.availability.code);
                  return (
                    <CircleMarker
                      key={partner.id}
                      center={[loc.lat, loc.lng]}
                      radius={
                        activePartner && String(activePartner.id) === String(partner.id)
                          ? 11
                          : 8
                      }
                      pathOptions={{
                        color: '#071936',
                        weight: 2,
                        fillColor: style.dot,
                        fillOpacity: 0.9,
                      }}
                      eventHandlers={{
                        click: () => setSelectedPartnerId(partner.id),
                      }}
                    >
                      <Popup>
                        <div className="text-xs">
                          <div className="font-bold">{partner._meta.name}</div>
                          <div>{partner._meta.serviceName}</div>
                          <div>{partner._meta.availability.label}</div>
                          <div>{loc.zoneLabel}</div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  );
                })}
              </MapContainer>
            </div>
          </div>

          {activePartner && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black text-[#071936]">
                  Partenaire sélectionné : {activePartner._meta.name}
                </h4>
                <span className="rounded-full bg-[#071936] px-2.5 py-0.5 text-xs font-bold text-[#d4af37]">
                  {activePartner._meta.availability.label}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Service : <strong>{activePartner._meta.serviceName}</strong> • Environnement :{' '}
                <strong>{activePartner._meta.location.zoneLabel}</strong> (
                {activePartner._meta.location.sourceLabel})
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  to={`/fournisseur-profil/${activePartner.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#071936] px-3.5 py-2 text-xs font-bold text-white"
                >
                  <span>Ouvrir la fiche complète</span>
                  <ExternalLink size={13} />
                </Link>
                {activePartner._meta.phone && (
                  <a
                    href={`tel:${activePartner._meta.phone}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                  >
                    <Phone size={13} />
                    <span>Appeler</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}