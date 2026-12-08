import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

const API_BASE_URL =
  import.meta.env?.VITE_API_URL ||
  process.env.REACT_APP_API_URL ||
  'https://incha-allah-v2.onrender.com';

function normalizeActivitiesList(rawBadge = {}) {
  const candidates = [
    rawBadge.activities,
    rawBadge.activites,
    rawBadge.services,
    rawBadge.prestations,
    rawBadge.competences,
    rawBadge.specialites,
  ];

  const collected = [];

  for (const field of candidates) {
    if (Array.isArray(field)) {
      for (const entry of field) {
        if (typeof entry === 'string' && entry.trim()) {
          collected.push(entry.trim());
        } else if (entry && typeof entry === 'object') {
          const label = entry.nom || entry.name || entry.titre || entry.label || entry.code;
          if (label) collected.push(String(label).trim());
        }
      }
    } else if (typeof field === 'string' && field.trim()) {
      for (const part of field.split(/[,;/|]+/)) {
        if (part.trim()) collected.push(part.trim());
      }
    }
  }

  const singleFields = [
    rawBadge.category,
    rawBadge.specialite,
    rawBadge.metier,
    rawBadge.domaine,
    rawBadge.serviceNom,
    rawBadge.poste,
  ];

  for (const val of singleFields) {
    if (typeof val === 'string' && val.trim()) {
      const cleaned = val.trim();
      const isGeneric = /^service(s)?(\s+kanari)?$/i.test(cleaned);
      if (!isGeneric) {
        for (const part of cleaned.split(/[,;/|]+/)) {
          if (part.trim()) collected.push(part.trim());
        }
      } else if (collected.length === 0) {
        collected.push(cleaned);
      }
    }
  }

  const seen = new Set();
  return collected.filter((item) => {
    const key = item.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function resolveAccountKind(rawBadge = {}, kanariId = '') {
  const explicitKind = String(
    rawBadge.accountType || rawBadge.role || rawBadge.type || ''
  ).toLowerCase();
  const roleLabel = String(rawBadge.badgeRole || '').toLowerCase();
  const upperId = String(kanariId || rawBadge.kanariId || '').toUpperCase();

  if (
    explicitKind === 'admin' ||
    roleLabel.includes('coordinateur') ||
    roleLabel.includes('admin') ||
    upperId.includes('-ADM-')
  ) {
    return 'admin';
  }

  if (
    explicitKind === 'fournisseur' ||
    explicitKind === 'prestataire' ||
    explicitKind === 'partenaire' ||
    roleLabel.includes('partenaire') ||
    roleLabel.includes('prestataire') ||
    roleLabel.includes('fournisseur') ||
    Boolean(rawBadge.fournisseurId) ||
    upperId.includes('-PRT-')
  ) {
    return 'partenaire';
  }

  return 'client';
}

function resolveBadgeTitle(rawBadge = {}, accountKind = 'client') {
  if (rawBadge.badgeRole && String(rawBadge.badgeRole).trim()) {
    return String(rawBadge.badgeRole).trim();
  }
  if (accountKind === 'admin') return 'Coordinateur Réseau Kanari';
  if (accountKind === 'partenaire') return 'Partenaire Officiel Kanari';
  return 'Client Membre Kanari';
}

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

        const cleanId = decodeURIComponent(kanariId || '').trim();
        if (!cleanId) {
          throw new Error('Identifiant de badge manquant.');
        }

        const res = await fetch(
          `${API_BASE_URL}/api/badge-orders/verify/${encodeURIComponent(cleanId)}`
        );
        const data = await res.json().catch(() => ({}));

        const payload = data.badge || data.order || data.data || null;

        if (res.ok && payload && (data.valid !== false)) {
          if (active) {
            setBadge({
              ...payload,
              kanariId: payload.kanariId || cleanId,
            });
          }
          return;
        }

        // Repli non bloquant si l'identifiant est encodé mais pas encore persisté en base
        const upperId = cleanId.toUpperCase();
        const inferredKind = upperId.includes('-PRT-')
          ? 'partenaire'
          : upperId.includes('-ADM-')
          ? 'admin'
          : 'client';

        if (active) {
          setBadge({
            kanariId: cleanId,
            fullName: `Membre Kanari (${cleanId})`,
            accountType: inferredKind,
            badgeRole:
              inferredKind === 'partenaire'
                ? 'Partenaire Kanari'
                : inferredKind === 'admin'
                ? 'Coordination Kanari'
                : 'Client Membre Kanari',
            activities: [],
            ville: 'Niamey',
            badgePaid: false,
            unverifiedRecord: true,
          });
          setError(
            data.message ||
              'Badge non encore confirmé en base : affichage de la référence scannée.'
          );
        }
      } catch (err) {
        if (active) {
          setError(err.message || 'Erreur lors de la vérification du badge.');
        }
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

  if (!badge) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-800">
        {error || 'Badge introuvable.'}
      </div>
    );
  }

  const accountKind = resolveAccountKind(badge, kanariId);
  const badgeTitle = resolveBadgeTitle(badge, accountKind);
  const activities = normalizeActivitiesList(badge);
  const partnerHref =
    accountKind === 'partenaire' && badge.fournisseurId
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
          {badgeTitle}
        </span>

        <h1 className="mt-3 text-2xl font-black uppercase tracking-wide">
          {badge.fullName || badge.nom || 'Membre Kanari'}
        </h1>

        {activities.length > 0 ? (
          <div className="mt-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#facc15]">
              {activities.length > 1 ? 'Activités & domaines exercés' : 'Poste / Activité principale'}
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {activities.map((act, idx) => (
                <span
                  key={`${act}-${idx}`}
                  className="rounded-full border border-[#d4af37]/50 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-100"
                >
                  {act}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-300">
            {accountKind === 'partenaire'
              ? 'Prestataire / Partenaire du réseau Kanari'
              : accountKind === 'admin'
              ? 'Équipe de coordination Kanari'
              : 'Compte client inscrit sur Kanari'}
          </p>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2 text-center text-xs text-amber-200">
          {error}
        </div>
      )}

      <div className="mt-5 space-y-2 rounded-2xl bg-white/10 p-4 text-xs">
        <div className="flex justify-between gap-2">
          <span className="text-slate-300">Identifiant officiel :</span>
          <span className="font-mono font-bold text-[#facc15]">
            {badge.kanariId}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-300">Type de profil :</span>
          <span className="font-semibold capitalize">{accountKind}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-300">Zone :</span>
          <span className="font-semibold">{badge.ville || 'Niamey'}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-300">Statut badge :</span>
          <span className="font-bold text-emerald-300">
            {badge.badgePaid
              ? 'Vérifié / Officiel'
              : badge.unverifiedRecord
              ? 'Référence scannée'
              : 'En attente de validation'}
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
