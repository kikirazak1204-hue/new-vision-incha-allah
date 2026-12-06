import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

const API_BASE_URL =
  import.meta.env?.VITE_API_URL ||
  process.env.REACT_APP_API_URL ||
  'https://incha-allah-v2.onrender.com';

export default function BadgeVerifyPage() {
  const { kanariId } = useParams();
  const [badge, setBadge] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadBadge() {
      try {
        setLoading(true);
        setError('');
        const res = await fetch(
          `${API_BASE_URL}/api/badge-orders/verify/${encodeURIComponent(kanariId || '')}`
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.valid || !data.badge) {
          throw new Error(data.message || 'Badge introuvable.');
        }
        if (active) setBadge(data.badge);
      } catch (err) {
        if (active) setError(err.message || 'Erreur de vérification.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadBadge();
    return () => {
      active = false;
    };
  }, [kanariId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-bold text-[#071936]">
        Vérification officielle du badge Kanari en cours...
      </div>
    );
  }

  if (error || !badge) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-800">
        {error || 'Badge introuvable.'}
      </div>
    );
  }

  const partnerHref = badge.fournisseurId
    ? `/fournisseur-profil/${badge.fournisseurId}`
    : null;

  return (
    <div className="mx-auto max-w-md rounded-3xl border-4 border-[#d4af37] bg-[#071936] p-6 text-white shadow-xl">
      <div className="mx-auto mb-4 w-36 rounded-xl bg-white p-2">
        <img
          src="/logo-kanari.jpg"
          alt="Logo Kanari Service"
          className="h-auto w-full object-contain"
        />
      </div>

      <div className="text-center">
        <span className="inline-block rounded-full bg-[#d4af37] px-3.5 py-1 text-xs font-black uppercase text-[#071936]">
          {badge.badgeRole || 'Partenaire Certifié'}
        </span>
        <h1 className="mt-3 text-2xl font-black uppercase tracking-wide">
          {badge.fullName}
        </h1>
        <p className="mt-1 text-sm text-slate-300">{badge.category}</p>
      </div>

      <div className="mt-5 space-y-2 rounded-2xl bg-white/10 p-4 text-xs">
        <div className="flex justify-between">
          <span className="text-slate-300">Identifiant officiel :</span>
          <span className="font-mono font-bold text-[#facc15]">{badge.kanariId}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-300">Zone :</span>
          <span className="font-semibold">{badge.ville || 'Niamey'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-300">Statut badge :</span>
          <span className="font-bold text-emerald-300">
            {badge.badgePaid ? 'Vérifié / Officiel' : 'En attente de validation'}
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-2.5">
        {partnerHref && (
          <Link
            to={partnerHref}
            className="block rounded-xl bg-[#d4af37] px-4 py-3 text-center text-sm font-black text-[#071936]"
          >
            Voir la fiche partenaire
          </Link>
        )}
        <Link
          to="/selection"
          className="block rounded-xl border border-white/20 px-4 py-2.5 text-center text-xs font-bold text-slate-200 hover:bg-white/10"
        >
          Demander un service Kanari
        </Link>
      </div>
    </div>
  );
}