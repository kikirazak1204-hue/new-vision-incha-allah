import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Icônes personnalisées
const clientIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-gold.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const providerIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

// Convertit une position {latitude, longitude} (nombres ou chaînes, ex. DECIMAL MySQL) en [lat, lng].
// Accepte aussi 0 comme coordonnée valide (l'ancienne version l'ignorait).
function versCoordonnees(pos) {
  if (!pos) return null;
  const lat = Number(pos.latitude);
  const lng = Number(pos.longitude);
  if (pos.latitude === null || pos.latitude === undefined || pos.latitude === '') return null;
  if (pos.longitude === null || pos.longitude === undefined || pos.longitude === '') return null;
  return Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null;
}

// Cadre la carte sur les deux points.
//  - dépend des valeurs (nombres), pas de tableaux recréés à chaque rendu : plus de recadrage parasite ;
//  - cadre au premier affichage, puis seulement si un point sort de l'écran,
//    pour ne pas annuler le zoom / déplacement de l'utilisateur pendant le suivi en direct ;
//  - "recentrer" (compteur incrémenté par le bouton) force un recadrage.
function FitBounds({ cLat, cLng, pLat, pLng, recentrer }) {
  const map = useMap();
  const dejaCadre = useRef(false);
  const dernierRecentrage = useRef(recentrer);

  useEffect(() => {
    const client = cLat !== null && cLng !== null ? [cLat, cLng] : null;
    const prestataire = pLat !== null && pLng !== null ? [pLat, pLng] : null;
    const forcer = dernierRecentrage.current !== recentrer;
    dernierRecentrage.current = recentrer;

    if (client && prestataire) {
      const visible = map.getBounds();
      const horsChamp = !visible.contains(client) || !visible.contains(prestataire);
      if (!dejaCadre.current || horsChamp || forcer) {
        map.fitBounds(L.latLngBounds([client, prestataire]), { padding: [50, 50], maxZoom: 16 });
        dejaCadre.current = true;
      }
    } else if (client || prestataire) {
      const seul = client || prestataire;
      if (!dejaCadre.current || forcer) {
        map.setView(seul, 14);
        dejaCadre.current = true;
      }
    }
  }, [cLat, cLng, pLat, pLng, recentrer, map]);

  return null;
}

function libelleStatut(missionStatus) {
  if (missionStatus === 'EN_COURS') return 'En approche';
  if (missionStatus === 'ACCEPTEE') return 'Mission confirmée';
  return 'Position enregistrée';
}

export default function KanariGeoMap({
  clientPosition,
  providerPosition,
  providerName,
  missionStatus,
  height = 300,
  clientLabel = "Lieu d'intervention",
}) {
  const [recentrer, setRecentrer] = useState(0);

  // Sécurisation des données entrantes
  const cPos = useMemo(
    () => versCoordonnees(clientPosition),
    [clientPosition?.latitude, clientPosition?.longitude] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const pPos = useMemo(
    () => versCoordonnees(providerPosition),
    [providerPosition?.latitude, providerPosition?.longitude] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Si aucune coordonnée n'est disponible, on affiche un message d'attente
  if (!cPos && !pPos) {
    return (
      <div
        className="flex w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-500"
        style={{ height: `${height}px` }}
      >
        En attente des données GPS...
      </div>
    );
  }

  const defaultCenter = cPos || pPos || [13.5116, 2.1254];
  const enCours = missionStatus === 'EN_COURS';

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-slate-200 shadow-sm" style={{ height: `${height}px` }}>

      {/* Overlay Statut */}
      <div className="absolute top-4 left-4 z-[400] flex items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-md">
        <span className="relative flex h-3 w-3">
          {enCours && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75"></span>}
          <span className={`relative inline-flex h-3 w-3 rounded-full ${enCours ? 'bg-blue-500' : 'bg-amber-500'}`}></span>
        </span>
        <span className="text-xs font-black text-[#061a3a]">{libelleStatut(missionStatus)}</span>
      </div>

      {/* Bouton de recadrage manuel */}
      {cPos && pPos && (
        <button
          type="button"
          onClick={() => setRecentrer((n) => n + 1)}
          className="absolute top-4 right-4 z-[400] rounded-xl bg-white px-3 py-2 text-xs font-black text-[#061a3a] shadow-md hover:bg-amber-50"
        >
          Recentrer
        </button>
      )}

      <MapContainer center={defaultCenter} zoom={13} style={{ height: '100%', width: '100%', zIndex: 0 }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {cPos && (
          <Marker position={cPos} icon={clientIcon}>
            <Popup><b>{clientLabel}</b></Popup>
          </Marker>
        )}

        {pPos && (
          <Marker position={pPos} icon={providerIcon}>
            <Popup><b>{providerName || 'Prestataire'}</b><br />{enCours ? 'En déplacement...' : 'Dernière position connue'}</Popup>
          </Marker>
        )}

        {/* Ligne pointillée reliant les deux points */}
        {cPos && pPos && (
          <Polyline positions={[cPos, pPos]} pathOptions={{ color: '#061a3a', dashArray: '5, 10', weight: 3 }} />
        )}

        <FitBounds
          cLat={cPos ? cPos[0] : null}
          cLng={cPos ? cPos[1] : null}
          pLat={pPos ? pPos[0] : null}
          pLng={pPos ? pPos[1] : null}
          recentrer={recentrer}
        />
      </MapContainer>
    </div>
  );
}