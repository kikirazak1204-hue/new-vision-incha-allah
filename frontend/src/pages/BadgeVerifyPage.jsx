import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ShieldCheck,
  AlertTriangle,
  Briefcase,
  Layers,
  MapPin,
  Phone,
  ArrowRight,
  Loader2,
} from 'lucide-react';

const API_BASE_URL = (
  import.meta.env?.VITE_API_URL ||
  process.env.REACT_APP_API_URL ||
  'https://incha-allah-v2.onrender.com'
).replace(/\/+$/, '');

export default function BadgeVerifyPage() {
  const { kanariId } = useParams();
  const [loading, setLoading] = useState(true);
  const [valid, setValid] = useState(false);
  const [badge, setBadge] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    const cleanId = String(kanariId || '').trim().toUpperCase();

    async function fetchBadge() {
      if (!cleanId) {
        if (active) {
          setValid(false);
          setErrorMsg('Identifiant de badge manquant.');
          setLoading(false);
        }
        return;
      }

      try {
        setLoading(true);
        const res = await fetch(
          `${API_BASE_URL}/api/badge-orders/verify/${encodeURIComponent(cleanId)}`
        );
        const data = await res.json().catch(() => ({}));
        if (!active) return;

        if (res.ok && data.valid && data.badge) {
          setValid(true);
          setBadge(data.badge);
          setErrorMsg('');
        } else {
          setValid(false);
          setErrorMsg(
            data.message ||
              'Aucun badge officiel correspondant n’a été trouvé dans le registre Kanari.'
          );
        }
      } catch (err) {
        if (active) {
          setValid(false);
          setErrorMsg(
            'La vérification en ligne est temporairement indisponible.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchBadge();
    return () => {
      active = false;
    };
  }, [kanariId]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="inline-flex items-center gap-3 rounded-2xl bg-[#061A3A] px-6 py-4 text-sm font-bold text-white shadow-lg">
          <Loader2 size={20} className="animate-spin text-[#F2B632]" />
          <span>Vérification officielle du badge en cours...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between gap-4 bg-[#061A3A] px-6 py-5 text-white">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo-kanari.jpg"
              alt="Kanari Service"
              className="h-12 w-12 rounded-xl border border-[#F2B632]/50 bg-white object-contain p-1"
            />
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#F2B632]">
                Registre Public Kanari Service
              </p>
              <h1 className="text-lg font-black sm:text-xl">
                Attestation &amp; Vérification de Badge
              </h1>
            </div>
          </div>

          <span className="font-mono text-xs font-bold text-[#F2B632]">
            {String(kanariId || '').toUpperCase()}
          </span>
        </div>

        <div className="p-6">
          {valid && badge ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck size={22} className="text-emerald-700" />
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                      Identité Référencée Kanari
                    </div>
                    <div className="text-lg font-black text-[#061A3A]">
                      {badge.fullName}
                    </div>
                  </div>
                </div>

                <span className="rounded-full bg-[#061A3A] px-3.5 py-1 text-xs font-extrabold text-[#F2B632]">
                  {badge.badgeRole || 'Membre Vérifié'}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                    <Briefcase size={15} className="text-[#061A3A]" />
                    <span>Service / Métier attribué</span>
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-[#061A3A]">
                    {badge.serviceNom || badge.metier || badge.category || 'Service Kanari'}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                    <Phone size={15} className="text-[#061A3A]" />
                    <span>Numéro de téléphone</span>
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-[#061A3A]">
                    {badge.telephone || badge.phone || 'Non renseigné'}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                    <MapPin size={15} className="text-[#061A3A]" />
                    <span>Zone d&apos;intervention</span>
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-[#061A3A]">
                    {badge.ville || 'Niamey'}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="text-xs font-bold text-slate-500">
                    Statut du badge
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-emerald-700">
                    {badge.badgeStatus || (badge.badgePaid ? 'ACTIF' : 'EN_ATTENTE')}
                  </div>
                </div>
              </div>

              {Array.isArray(badge.activities) && badge.activities.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-600">
                    <Layers size={15} className="text-[#061A3A]" />
                    <span>Activités &amp; Spécialités enregistrées</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {badge.activities.map((act) => (
                      <span
                        key={act}
                        className="rounded-lg bg-[#061A3A] px-3 py-1 text-xs font-bold text-white"
                      >
                        {act}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {badge.partnerProfileUrl && (
                <div className="pt-1">
                  <Link
                    to={badge.partnerProfileUrl}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F2B632] px-5 py-3 text-sm font-black text-[#061A3A] transition hover:bg-[#e5a91f]"
                  >
                    <span>Consulter la fiche professionnelle complète</span>
                    <ArrowRight size={16} />
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
              <div className="flex items-start gap-3">
                <AlertTriangle size={22} className="mt-0.5 shrink-0 text-amber-700" />
                <div>
                  <h2 className="text-base font-black">
                    Badge non vérifié ou identifiant inconnu
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed">
                    {errorMsg}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}