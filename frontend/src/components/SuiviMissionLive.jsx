// frontend/src/components/SuiviMissionLive.jsx
// Suivi en direct d'une mission. Réutilise votre KanariGeoMap sans la modifier.
//   role="fournisseur" : le prestataire partage sa position (bouton explicite) et voit la destination.
//   role="client"      : le client voit le prestataire se déplacer (lecture toutes les 5 s).
import React, { useEffect, useRef, useState } from 'react';
import KanariGeoMap from './KanariGeoMap';

const API = import.meta.env.VITE_API_URL;
const STATUTS_SUIVI = ['ACCEPTEE', 'EN_COURS'];
const INTERVALLE_LECTURE = 5000;     // client : rafraîchissement de la carte
const INTERVALLE_ENVOI_MIN = 8000;   // prestataire : au plus un envoi toutes les 8 s
const INTERVALLE_ENVOI_MAX = 30000;  // ... et au moins un toutes les 30 s
const VITESSE_URBAINE_KMH = 25;      // pour l'estimation du temps d'arrivée

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

function distanceKm(a, b) {
    if (!a || !b) return null;
    const rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b.latitude - a.latitude);
    const dLng = rad(b.longitude - a.longitude);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.asin(Math.sqrt(h));
}

function agePhrase(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return `il y a ${s} s`;
    const m = Math.round(s / 60);
    return m < 60 ? `il y a ${m} min` : `il y a ${Math.round(m / 60)} h`;
}

function Suivi({ role, mission, height }) {
    const estPrestataire = role === 'fournisseur';
    const [ouvert, setOuvert] = useState(false);
    const [data, setData] = useState(null);
    const [erreur, setErreur] = useState('');
    const [partage, setPartage] = useState(false);
    const [maPosition, setMaPosition] = useState(null);
    const [erreurGps, setErreurGps] = useState('');
    const [maintenant, setMaintenant] = useState(Date.now());
    const dernierEnvoi = useRef({ t: 0, pos: null });
    const token = localStorage.getItem('token');
    const headers = { Authorization: `Bearer ${token}` };

    // ── Lecture périodique de l'état du suivi (positions + destination) ──
    useEffect(() => {
        if (!ouvert && !partage) return undefined;
        let actif = true;
        const lire = async () => {
            if (document.hidden) return;
            try {
                const r = await fetch(`${API}/api/missions/${mission.id}/suivi`, { headers });
                const d = await r.json();
                if (!actif) return;
                if (d.success) { setData(d.data); setErreur(''); }
                else setErreur(d.message || 'Suivi indisponible.');
            } catch {
                if (actif) setErreur('Connexion instable : nouvelle tentative…');
            }
        };
        lire();
        const t = setInterval(lire, estPrestataire ? INTERVALLE_LECTURE * 2 : INTERVALLE_LECTURE);
        const tick = setInterval(() => setMaintenant(Date.now()), 5000);
        return () => { actif = false; clearInterval(t); clearInterval(tick); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ouvert, partage, mission.id]);

    // ── Prestataire : envoi de la position GPS tant que le partage est actif ──
    useEffect(() => {
        if (!estPrestataire || !partage) return undefined;
        if (!navigator.geolocation) {
            setErreurGps("La géolocalisation n'est pas disponible sur cet appareil.");
            setPartage(false);
            return undefined;
        }
        setErreurGps('');
        const id = navigator.geolocation.watchPosition(
            async (pos) => {
                const courante = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
                setMaPosition(courante);
                const { t, pos: precedente } = dernierEnvoi.current;
                const ecoule = Date.now() - t;
                const deplace = (distanceKm(precedente, courante) ?? 1) >= 0.01; // ≥ 10 m
                if (ecoule < INTERVALLE_ENVOI_MIN || (!deplace && ecoule < INTERVALLE_ENVOI_MAX)) return;
                dernierEnvoi.current = { t: Date.now(), pos: courante };
                try {
                    await fetch(`${API}/api/missions/${mission.id}/position`, {
                        method: 'PUT',
                        headers: { ...headers, 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            latitude: courante.latitude,
                            longitude: courante.longitude,
                            precision: pos.coords.accuracy,
                            vitesse: pos.coords.speed
                        })
                    });
                } catch { /* le prochain envoi réessaiera */ }
            },
            (err) => {
                setErreurGps(err.code === 1
                    ? "Autorisez la localisation dans votre navigateur pour partager votre position."
                    : 'Position introuvable pour le moment. Vérifiez votre GPS.');
                if (err.code === 1) setPartage(false);
            },
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
        );
        return () => navigator.geolocation.clearWatch(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [partage, mission.id]);

    const destination = data?.client ? { latitude: num(data.client.latitude), longitude: num(data.client.longitude) } : null;
    const prestataireServeur = data?.prestataire ? { latitude: num(data.prestataire.latitude), longitude: num(data.prestataire.longitude) } : null;
    const positionPrestataire = estPrestataire ? (maPosition || prestataireServeur) : prestataireServeur;

    const distance = distanceKm(positionPrestataire, destination);
    const ageMs = data?.prestataire?.updatedAt ? maintenant - new Date(data.prestataire.updatedAt).getTime() : null;
    const perime = !estPrestataire && ageMs !== null && ageMs > 90000;
    const minutes = distance !== null ? Math.max(1, Math.round((distance / VITESSE_URBAINE_KMH) * 60)) : null;

    return (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                        {(partage || (!estPrestataire && data?.prestataire && !perime)) && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
                        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${(partage || (data?.prestataire && !perime)) ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                    </span>
                    <p className="text-xs font-black text-[#061a3a]">Suivi en direct</p>
                </div>
                <div className="flex items-center gap-2">
                    {estPrestataire && (
                        <button onClick={() => { setPartage(p => !p); setOuvert(true); }}
                            className={`px-3.5 py-2 rounded-xl text-xs font-black transition ${partage ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-[#061a3a] text-white hover:bg-[#0b2a57]'}`}>
                            {partage ? 'Arrêter le partage' : 'Partager ma position'}
                        </button>
                    )}
                    <button onClick={() => setOuvert(o => !o)} className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-[#061a3a] hover:bg-slate-50">
                        {ouvert ? 'Masquer la carte' : estPrestataire ? 'Voir la carte' : 'Suivre sur la carte'}
                    </button>
                </div>
            </div>

            {estPrestataire && partage && (
                <p className="px-4 pb-3 text-[11px] text-slate-500">Votre position est envoyée au client pendant cette mission uniquement. Gardez cette page ouverte et l'écran allumé.</p>
            )}
            {erreurGps && <p className="mx-4 mb-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">{erreurGps}</p>}

            {ouvert && (
                <div className="px-4 pb-4 space-y-3">
                    <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                        {distance !== null && (
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-[#061a3a]">
                                {distance < 0.1 ? 'Sur place' : `${distance.toFixed(distance < 10 ? 1 : 0)} km`}
                            </span>
                        )}
                        {minutes !== null && distance >= 0.1 && (
                            <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-amber-800">≈ {minutes} min (estimation)</span>
                        )}
                        {ageMs !== null && <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">Mis à jour {agePhrase(ageMs)}</span>}
                    </div>

                    {perime && <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-800">La position du prestataire n'a pas été actualisée depuis un moment (connexion ou téléphone en veille).</p>}
                    {!estPrestataire && data && !data.prestataire && <p className="text-xs text-slate-500">Le prestataire n'a pas encore partagé sa position. Elle apparaîtra ici dès qu'il sera en route.</p>}
                    {data && !data.client && <p className="text-xs text-slate-500">Aucune position GPS n'a été indiquée pour le lieu d'intervention.</p>}
                    {erreur && <p className="text-xs font-semibold text-slate-500">{erreur}</p>}

                    <KanariGeoMap
                        clientPosition={destination}
                        providerPosition={positionPrestataire}
                        providerName={estPrestataire ? 'Ma position' : (mission.prestataire?.nomEntreprise || 'Prestataire')}
                        missionStatus={mission.statut}
                        height={height}
                    />
                </div>
            )}
        </div>
    );
}

export default function SuiviMissionLive({ role, mission, height = 280 }) {
    // Rien n'est affiché (et rien n'est envoyé) hors des statuts de suivi
    if (!mission || !STATUTS_SUIVI.includes(mission.statut)) return null;
    return <Suivi role={role} mission={mission} height={height} />;
}