export const NIAMEY_CENTER = { lat: 13.5116, lng: 2.1254 };

function normalizeText(value = '') {
  return String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function haversineKm(lat1, lon1, lat2, lon2) {
  if (
    [lat1, lon1, lat2, lon2].some(
      (n) => typeof n !== 'number' || Number.isNaN(n)
    )
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function resolveLocationContext(item = {}) {
  const rawLat = Number(
    item?.latitude ??
      item?.lat ??
      item?.coords?.lat ??
      item?.location?.lat ??
      NIAMEY_CENTER.lat
  );
  const rawLng = Number(
    item?.longitude ??
      item?.lng ??
      item?.lon ??
      item?.coords?.lng ??
      item?.location?.lng ??
      NIAMEY_CENTER.lng
  );

  const lat = Number.isFinite(rawLat) ? rawLat : NIAMEY_CENTER.lat;
  const lng = Number.isFinite(rawLng) ? rawLng : NIAMEY_CENTER.lng;

  const quartier =
    item?.quartier ||
    item?.secteur ||
    item?.adresse ||
    item?.zone ||
    item?.ville ||
    item?.userFournisseur?.ville ||
    'Niamey';

  const ville = item?.ville || item?.userFournisseur?.ville || 'Niamey';

  return {
    lat,
    lng,
    quartier,
    ville,
    label: quartier && quartier !== ville ? `${quartier}, ${ville}` : ville,
  };
}

/**
 * Calcule la disponibilité réelle d'un partenaire à partir de son statut
 * et de ses missions/commandes actives.
 */
export function computePartnerAvailability(
  partner,
  activeMissions = [],
  activeOrders = []
) {
  const partnerId = partner?.id;
  const linkedUserId = partner?.userId;

  const busyMissions = activeMissions.filter((m) => {
    const sameProvider =
      (partnerId != null && String(m.fournisseurId) === String(partnerId)) ||
      (linkedUserId != null &&
        String(m.fournisseurPrevuId) === String(linkedUserId));
    const status = normalizeText(m.statut || '');
    const isActiveStatus = [
      'en_cours',
      'en cours',
      'assigne',
      'assignée',
      'accepte',
      'acceptée',
      'en_route',
      'demarre',
      'démarré',
    ].some((s) => status.includes(s));
    return sameProvider && isActiveStatus;
  });

  const busyOrders = activeOrders.filter((o) => {
    const sameProvider =
      (partnerId != null && String(o.fournisseurId) === String(partnerId)) ||
      (linkedUserId != null && String(o.fournisseurId) === String(linkedUserId));
    const status = normalizeText(o.statut || o.statutLivraison || '');
    const isDone = [
      'livre',
      'livré',
      'annule',
      'annulé',
      'termine',
      'terminé',
    ].some((s) => status.includes(s));
    return sameProvider && !isDone;
  });

  const rawAvail = normalizeText(
    partner?.disponibilite ||
      partner?.statutDisponibilite ||
      partner?.statut ||
      ''
  );

  const explicitlyOffline = [
    'hors_ligne',
    'hors ligne',
    'indisponible',
    'suspendu',
    'inactif',
  ].some((k) => rawAvail.includes(k));

  const activeLoad = busyMissions.length + busyOrders.length;

  if (explicitlyOffline) {
    return {
      code: 'UNAVAILABLE',
      label: 'Indisponible',
      activeLoad,
      busyMissionsCount: busyMissions.length,
      busyOrdersCount: busyOrders.length,
    };
  }

  if (
    activeLoad > 0 ||
    rawAvail.includes('occupe') ||
    rawAvail.includes('occupé')
  ) {
    return {
      code: 'BUSY',
      label: 'En mission / Occupé',
      activeLoad,
      busyMissionsCount: busyMissions.length,
      busyOrdersCount: busyOrders.length,
    };
  }

  return {
    code: 'AVAILABLE',
    label: 'Disponible',
    activeLoad: 0,
    busyMissionsCount: 0,
    busyOrdersCount: 0,
  };
}

/**
 * Recherche intelligente : classe les partenaires selon le texte saisi,
 * le service/besoin ciblé et la zone/coordonnées de la mission ou commande.
 */
export function smartSearchPartners({
  partners = [],
  query = '',
  serviceFilter = '',
  availabilityFilter = 'ALL', // 'ALL' | 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE'
  targetZone = '',
  targetCoords = null, // { lat, lng }
  activeMissions = [],
  activeOrders = [],
} = {}) {
  const cleanQuery = normalizeText(query);
  const tokens = cleanQuery.split(/\s+/).filter(Boolean);
  const cleanService = normalizeText(serviceFilter);
  const cleanTargetZone = normalizeText(targetZone);

  return (Array.isArray(partners) ? partners : [])
    .map((partner) => {
      const availability = computePartnerAvailability(
        partner,
        activeMissions,
        activeOrders
      );

      const name =
        partner.nom ||
        partner.nomEntreprise ||
        partner.userFournisseur?.nom ||
        'Partenaire Kanari';
      const serviceName =
        partner.serviceFournisseur?.nom ||
        partner.serviceNom ||
        partner.categorie ||
        partner.specialite ||
        'Service général';
      const zone =
        partner.quartier ||
        partner.zone ||
        partner.adresse ||
        partner.ville ||
        partner.userFournisseur?.ville ||
        'Niamey';

      const lat = Number(partner.latitude ?? partner.lat);
      const lng = Number(partner.longitude ?? partner.lng);
      const distanceKm =
        targetCoords &&
        typeof targetCoords.lat === 'number' &&
        typeof targetCoords.lng === 'number' &&
        !Number.isNaN(lat) &&
        !Number.isNaN(lng)
          ? haversineKm(targetCoords.lat, targetCoords.lng, lat, lng)
          : null;

      const haystack = normalizeText(
        `${name} ${serviceName} ${zone} ${partner.description || ''} ${partner.telephone || ''}`
      );

      let score = 0;
      const reasons = [];

      // 1. Filtre & score service
      const normServiceName = normalizeText(serviceName);
      if (cleanService && cleanService !== 'all') {
        if (
          normServiceName.includes(cleanService) ||
          cleanService.includes(normServiceName)
        ) {
          score += 45;
          reasons.push(`Service ${serviceName}`);
        } else {
          score -= 30;
        }
      }

      // 2. Correspondance mots-clés de la recherche intelligente
      if (tokens.length > 0) {
        let matchedTokens = 0;
        for (const token of tokens) {
          if (haystack.includes(token)) {
            matchedTokens += 1;
            if (normServiceName.includes(token)) {
              score += 25;
            } else if (normalizeText(zone).includes(token)) {
              score += 20;
            } else {
              score += 12;
            }
          }
        }
        if (matchedTokens === 0) {
          score -= 40;
        } else if (matchedTokens === tokens.length) {
          score += 15;
          reasons.push('Tous les mots-clés trouvés');
        }
      }

      // 3. Disponibilité & charge
      if (availability.code === 'AVAILABLE') {
        score += 35;
        reasons.push('Disponible immédiatement');
      } else if (availability.code === 'BUSY') {
        score += 5;
        reasons.push(`${availability.activeLoad} tâche(s) en cours`);
      } else {
        score -= 50;
      }

      // 4. Environnement / proximité (GPS ou zone/quartier)
      if (typeof distanceKm === 'number') {
        const proximityScore = Math.max(0, Math.round(30 - distanceKm * 3));
        score += proximityScore;
        reasons.push(`~${distanceKm.toFixed(1)} km`);
      } else if (cleanTargetZone && normalizeText(zone).includes(cleanTargetZone)) {
        score += 22;
        reasons.push(`Zone ${zone}`);
      }

      return {
        ...partner,
        _meta: {
          name,
          serviceName,
          zone,
          lat: Number.isNaN(lat) ? null : lat,
          lng: Number.isNaN(lng) ? null : lng,
          distanceKm,
          availability,
          score,
          reasons,
        },
      };
    })
    .filter((item) => {
      if (
        availabilityFilter !== 'ALL' &&
        item._meta.availability.code !== availabilityFilter
      ) {
        return false;
      }
      if (cleanQuery && item._meta.score < -25) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b._meta.score - a._meta.score);
}

export default {
  NIAMEY_CENTER,
  resolveLocationContext,
  computePartnerAvailability,
  smartSearchPartners,
};