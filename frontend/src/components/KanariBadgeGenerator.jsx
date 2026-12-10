import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  RotateCw,
  Download,
  ShieldCheck,
  Briefcase,
  Layers,
  MapPin,
  CreditCard,
  SquareUserRound,
  Crown,
  Globe,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  X,
} from 'lucide-react';

const API_BASE_URL = (
  import.meta.env?.VITE_API_URL ||
  process.env.REACT_APP_API_URL ||
  'https://incha-allah-v2.onrender.com'
).replace(/\/+$/, '');

const CARD_SHAPES = [
  {
    id: 'horizontal',
    label: 'Carte Corporate (Format Carte)',
    hint: 'Lignes sobres et structurées',
    icon: CreditCard,
  },
  {
    id: 'vertical',
    label: 'Badge Portrait (Format Vertical)',
    hint: 'Mise en valeur photo & identité',
    icon: SquareUserRound,
  },
  {
    id: 'premium',
    label: 'Signature Or (Finition Cadre)',
    hint: 'Bordure or et prestige Kanari',
    icon: Crown,
  },
];

const PROFILE_THEMES = [
  {
    key: 'direction',
    label: 'Direction & Coordination',
    roleTitle: 'Coordinateur Réseau',
    sectorLabel: 'Direction & Supervision',
    accentBg: 'from-[#061A3A] via-[#0B2959] to-[#123D72]',
    badgePill: 'bg-[#F2B632] text-[#061A3A]',
    borderTone: 'border-[#F2B632]/70',
    idPrefix: 'DIR',
  },
  {
    key: 'technique',
    label: 'Expertise Technique & Métiers',
    roleTitle: 'Spécialiste Référencé',
    sectorLabel: 'Intervention & Technique',
    accentBg: 'from-[#061A3A] via-[#0F3566] to-[#17508A]',
    badgePill: 'bg-sky-300 text-[#061A3A]',
    borderTone: 'border-sky-300/60',
    idPrefix: 'TEC',
  },
  {
    key: 'commerce',
    label: 'Commerce & Fournitures',
    roleTitle: 'Maison Référencée',
    sectorLabel: 'Commerce & Approvisionnement',
    accentBg: 'from-[#061A3A] via-[#132C54] to-[#2B2412]',
    badgePill: 'bg-[#F2B632] text-[#061A3A]',
    borderTone: 'border-[#F2B632]/80',
    idPrefix: 'COM',
  },
  {
    key: 'sante',
    label: 'Santé & Accompagnement',
    roleTitle: 'Praticien Référencé',
    sectorLabel: 'Santé & Assistance',
    accentBg: 'from-[#061A3A] via-[#0A3847] to-[#0E5A68]',
    badgePill: 'bg-teal-200 text-[#061A3A]',
    borderTone: 'border-teal-300/60',
    idPrefix: 'SAN',
  },
  {
    key: 'transport',
    label: 'Transport & Logistique',
    roleTitle: 'Opérateur Mobilité',
    sectorLabel: 'Transport & Logistique',
    accentBg: 'from-[#061A3A] via-[#0D2E5E] to-[#1E447A]',
    badgePill: 'bg-amber-200 text-[#061A3A]',
    borderTone: 'border-amber-200/70',
    idPrefix: 'TRN',
  },
  {
    key: 'membre',
    label: 'Client & Membre Officiel',
    roleTitle: 'Membre Vérifié',
    sectorLabel: 'Espace Membre Kanari',
    accentBg: 'from-[#061A3A] via-[#09234D] to-[#123D72]',
    badgePill: 'bg-white text-[#061A3A]',
    borderTone: 'border-white/30',
    idPrefix: 'MBR',
  },
];

function resolveInitialTheme(user) {
  if (!user) return 'membre';
  if (
    user.isAdmin ||
    String(user.role || '').toLowerCase() === 'admin' ||
    Boolean(user.roleAdmin || user.habilitationAdmin)
  ) {
    return 'direction';
  }
  const raw = `${user.role || ''} ${user.type || ''} ${user.category || ''} ${user.metier || ''}`.toLowerCase();
  if (raw.includes('sant') || raw.includes('medic') || raw.includes('infirm')) return 'sante';
  if (raw.includes('transp') || raw.includes('logis') || raw.includes('chauf') || raw.includes('livr')) {
    return 'transport';
  }
  if (raw.includes('comm') || raw.includes('fourn') || raw.includes('bout') || raw.includes('restau')) {
    return 'commerce';
  }
  if (raw.includes('fournisseur') || raw.includes('prestataire') || raw.includes('partenaire') || raw.includes('tech')) {
    return 'technique';
  }
  return 'membre';
}

function buildKanariCode(user, prefix = 'MBR') {
  if (user?.kanariId) return String(user.kanariId).toUpperCase();
  const year = new Date().getFullYear();
  const idPart = user?.id ? String(user.id).padStart(4, '0') : '0001';
  return `KNR-${prefix}-${year}-${idPart}`;
}

export default function KanariBadgeGenerator({ user, token }) {
  const cardRef = useRef(null);

  const initialThemeKey = useMemo(() => resolveInitialTheme(user), [user]);
  const [themeKey, setThemeKey] = useState(initialThemeKey);
  const [cardShape, setCardShape] = useState('horizontal');
  const [flipped, setFlipped] = useState(false);

  const [fullName, setFullName] = useState('');
  const [badgeRole, setBadgeRole] = useState('');
  const [metier, setMetier] = useState('');
  const [zoneIntervention, setZoneIntervention] = useState('Niamey');
  const [activities, setActivities] = useState([]);
  const [activityInput, setActivityInput] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [kanariId, setKanariId] = useState('');

  const [foreignRequest, setForeignRequest] = useState(false);
  const [foreignCountry, setForeignCountry] = useState('');
  const [requestSent, setRequestSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const activeTheme = useMemo(
    () => PROFILE_THEMES.find((t) => t.key === themeKey) || PROFILE_THEMES[5],
    [themeKey]
  );

  useEffect(() => {
    const resolvedName =
      user?.fullName ||
      [user?.prenom, user?.nom].filter(Boolean).join(' ') ||
      user?.nom ||
      '';
    const nextTheme = resolveInitialTheme(user);
    const themeObj =
      PROFILE_THEMES.find((t) => t.key === nextTheme) || PROFILE_THEMES[5];

    setThemeKey(nextTheme);
    setFullName(resolvedName);
    setBadgeRole(user?.badgeRole || themeObj.roleTitle);
    setMetier(
      user?.metier ||
        user?.serviceNom ||
        user?.category ||
        themeObj.sectorLabel
    );
    setZoneIntervention(user?.ville || 'Niamey');
    setPromoCode(
      String(user?.promoCode || `KANARI-${themeObj.idPrefix}-${user?.id || '01'}`).toUpperCase()
    );
    setKanariId(buildKanariCode(user, themeObj.idPrefix));

    const initialActs = Array.isArray(user?.activities)
      ? user.activities.filter(Boolean)
      : typeof user?.activities === 'string'
        ? user.activities.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
    if (initialActs.length > 0) {
      setActivities(initialActs);
    } else if (user?.metier || user?.serviceNom || user?.category) {
      setActivities([user.metier || user.serviceNom || user.category]);
    } else {
      setActivities([themeObj.sectorLabel]);
    }
  }, [user]);

  const handleSelectTheme = (nextKey) => {
    const themeObj =
      PROFILE_THEMES.find((t) => t.key === nextKey) || PROFILE_THEMES[5];
    setThemeKey(nextKey);
    setBadgeRole(themeObj.roleTitle);
    if (!metier.trim() || PROFILE_THEMES.some((t) => t.sectorLabel === metier.trim())) {
      setMetier(themeObj.sectorLabel);
    }
    if (!user?.kanariId) {
      setKanariId(buildKanariCode(user, themeObj.idPrefix));
    }
  };

  const handleAddActivity = () => {
    const parts = activityInput
      .split(/[,;/]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setActivities((prev) => {
      const existing = new Set(prev.map((x) => x.toLowerCase()));
      const merged = [...prev];
      for (const p of parts) {
        if (!existing.has(p.toLowerCase())) {
          existing.add(p.toLowerCase());
          merged.push(p);
        }
      }
      return merged;
    });
    setActivityInput('');
  };

  const handleRemoveActivity = (itemToRemove) => {
    setActivities((prev) => prev.filter((x) => x !== itemToRemove));
  };

  const activeToken = token || localStorage.getItem('token') || '';
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://kanarie.vercel.app';
  const effectiveId = kanariId || buildKanariCode(user, activeTheme.idPrefix);
  const verificationUrl = `${origin}/badge/${encodeURIComponent(effectiveId)}`;

  const canDownloadDigital =
    Boolean(user?.badgePaid) ||
    Boolean(user?.isAdmin) ||
    String(user?.role || '').toLowerCase() === 'admin';

  const handleDownloadDigitalCard = () => {
    if (!canDownloadDigital) {
      setFeedback({
        type: 'error',
        text: 'Le téléchargement numérique est activé après validation du dossier par Kanari.',
      });
      return;
    }

    const canvas = cardRef.current?.querySelector('canvas');
    if (canvas) {
      try {
        const link = document.createElement('a');
        link.download = `Badge-Kanari-${effectiveId}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        setFeedback({
          type: 'success',
          text: `Version numérique du badge ${effectiveId} téléchargée.`,
        });
        return;
      } catch (err) {
        console.warn('Export canvas :', err);
      }
    }

    setFeedback({
      type: 'success',
      text: `Badge numérique ${effectiveId} prêt sur votre espace.`,
    });
  };

  const handleSubmitBadgeDossier = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!fullName.trim() || !promoCode.trim()) {
      setFeedback({
        type: 'error',
        text: 'Veuillez renseigner le nom complet et le code de référence.',
      });
      return;
    }

    const cleanActivities =
      activities.length > 0
        ? activities
        : [metier.trim() || activeTheme.sectorLabel];

    try {
      setSubmitting(true);
      const response = await fetch(`${API_BASE_URL}/api/badge-orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
        },
        body: JSON.stringify({
          kanariId: effectiveId.trim(),
          fullName: fullName.trim(),
          accountType:
            themeKey === 'direction'
              ? 'admin'
              : themeKey === 'membre'
                ? 'client'
                : 'partenaire',
          badgeRole: (badgeRole || activeTheme.roleTitle).trim(),
          metier: (metier || activeTheme.sectorLabel).trim(),
          category: (metier || activeTheme.sectorLabel).trim(),
          activities: cleanActivities,
          zoneIntervention: (zoneIntervention || 'Niamey').trim(),
          promoCode: promoCode.trim().toUpperCase(),
          supportType: foreignRequest
            ? `Demande exceptionnelle (${foreignCountry.trim() || 'Hors pays'})`
            : `Numérique + Forme ${cardShape}`,
          amount: 0,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.message ||
            "La demande n'a pas pu être enregistrée. Vérifiez vos informations."
        );
      }

      if (data.order?.kanariId) {
        setKanariId(data.order.kanariId);
      }
      setRequestSent(true);
      setFeedback({
        type: 'success',
        text: foreignRequest
          ? 'Votre fiche badge et votre demande exceptionnelle hors pays ont été transmises à la coordination.'
          : 'Votre profil de badge professionnel est enregistré et synchronisé avec votre QR code.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err.message ||
          'Connexion interrompue avec le serveur. Veuillez réessayer dans un instant.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const shapeClasses =
    cardShape === 'vertical'
      ? 'mx-auto max-w-[340px] min-h-[480px]'
      : cardShape === 'premium'
        ? 'mx-auto max-w-[540px] min-h-[320px] ring-2 ring-[#F2B632]'
        : 'mx-auto max-w-[540px] min-h-[310px]';

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#061A3A] p-5 text-white shadow-md">
        <div className="flex items-center gap-3.5">
          <img
            src="/logo-kanari.jpg"
            alt="Kanari Service"
            className="h-12 w-12 rounded-xl border border-[#F2B632]/50 bg-white object-contain p-1"
          />
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#F2B632]">
              Kanari Identité Professionnelle
            </p>
            <h1 className="text-xl font-black sm:text-2xl">
              Mon Badge Numérique &amp; Profil
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <RotateCw size={15} className="text-[#F2B632]" />
            <span>{flipped ? 'Voir le Recto' : 'Retourner (Verso)'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadDigitalCard}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F2B632] px-3.5 py-2 text-xs font-extrabold text-[#061A3A] transition hover:bg-[#e5a91f]"
          >
            <Download size={15} />
            <span>Version Numérique</span>
          </button>
        </div>
      </div>

      {/* Choix du profil et de la forme de carte */}
      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:grid-cols-2">
        <div>
          <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-[#061A3A]">
            1. Identité &amp; Catégorie du Badge
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PROFILE_THEMES.map((item) => {
              const selected = item.key === themeKey;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectTheme(item.key)}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                    selected
                      ? 'border-[#061A3A] bg-[#061A3A] text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#061A3A]/40'
                  }`}
                >
                  <div className="text-xs font-extrabold">{item.label}</div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      selected ? 'text-[#F2B632]' : 'text-slate-500'
                    }`}
                  >
                    {item.roleTitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-[#061A3A]">
            2. Forme &amp; Présentation de la Carte
          </p>
          <div className="space-y-2">
            {CARD_SHAPES.map((shape) => {
              const Icon = shape.icon;
              const active = cardShape === shape.id;
              return (
                <button
                  key={shape.id}
                  type="button"
                  onClick={() => setCardShape(shape.id)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                    active
                      ? 'border-[#F2B632] bg-[#FFFBEB] text-[#061A3A] ring-1 ring-[#F2B632]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-[#061A3A] text-[#F2B632]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold">{shape.label}</div>
                    <div className="text-[11px] text-slate-500">{shape.hint}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Aperçu Recto / Verso + Formulaire */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Colonne Aperçu */}
        <div className="space-y-3 lg:col-span-6" ref={cardRef}>
          {!flipped ? (
            /* RECTO */
            <div
              className={`${shapeClasses} relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 ${activeTheme.borderTone} bg-gradient-to-br ${activeTheme.accentBg} p-6 text-white shadow-xl`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow">
                    <img
                      src="/logo-kanari.jpg"
                      alt="Logo Kanari"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div>
                    <div className="text-xs font-black tracking-wider text-[#F2B632]">
                      KANARI SERVICE
                    </div>
                    <div className="text-[11px] text-blue-100/90">
                      {activeTheme.label}
                    </div>
                  </div>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ${activeTheme.badgePill}`}
                >
                  {badgeRole || activeTheme.roleTitle}
                </span>
              </div>

              <div
                className={`my-5 flex ${
                  cardShape === 'vertical'
                    ? 'flex-col items-center text-center'
                    : 'items-center justify-between gap-4'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/90">
                    {metier || activeTheme.sectorLabel}
                  </div>
                  <h2 className="mt-1 truncate text-xl font-black tracking-tight sm:text-2xl">
                    {fullName || 'Nom du Membre'}
                  </h2>

                  {activities.length > 0 && (
                    <div
                      className={`mt-2.5 flex flex-wrap gap-1.5 ${
                        cardShape === 'vertical' ? 'justify-center' : ''
                      }`}
                    >
                      {activities.slice(0, 4).map((act) => (
                        <span
                          key={act}
                          className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white"
                        >
                          {act}
                        </span>
                      ))}
                      {activities.length > 4 && (
                        <span className="rounded-md bg-[#F2B632]/20 px-2 py-0.5 text-[11px] font-bold text-[#F2B632]">
                          +{activities.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div
                  className={`shrink-0 rounded-2xl bg-white p-2 shadow-md ${
                    cardShape === 'vertical' ? 'mt-4' : ''
                  }`}
                >
                  <QRCodeCanvas
                    value={verificationUrl}
                    size={cardShape === 'vertical' ? 92 : 84}
                    level="M"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3 text-[11px]">
                <span className="font-mono font-bold tracking-wider text-[#F2B632]">
                  ID : {effectiveId}
                </span>
                <span className="inline-flex items-center gap-1 text-blue-100">
                  <MapPin size={12} className="text-[#F2B632]" />
                  {zoneIntervention || 'Niamey'}
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                  <ShieldCheck size={13} />
                  Vérifiable en ligne
                </span>
              </div>
            </div>
          ) : (
            /* VERSO */
            <div
              className={`${shapeClasses} flex flex-col justify-between overflow-hidden rounded-3xl border-2 ${activeTheme.borderTone} bg-[#061A3A] p-6 text-white shadow-xl`}
            >
              <div>
                <div className="flex items-center justify-between border-b border-white/15 pb-3">
                  <span className="text-xs font-black uppercase tracking-wider text-[#F2B632]">
                    Verso Officiel • Informations Professionnelles
                  </span>
                  <span className="font-mono text-xs text-slate-300">
                    {effectiveId}
                  </span>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <Briefcase size={15} className="mt-0.5 shrink-0 text-[#F2B632]" />
                    <div>
                      <span className="font-bold text-slate-300">Métier principal : </span>
                      <span className="font-extrabold text-white">
                        {metier || activeTheme.sectorLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <Layers size={15} className="mt-0.5 shrink-0 text-[#F2B632]" />
                    <div>
                      <span className="font-bold text-slate-300">Activités exercées : </span>
                      <span className="text-white">
                        {activities.length > 0
                          ? activities.join(' • ')
                          : activeTheme.sectorLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <MapPin size={15} className="mt-0.5 shrink-0 text-[#F2B632]" />
                    <div>
                      <span className="font-bold text-slate-300">Zone d&apos;activité : </span>
                      <span className="text-white">{zoneIntervention || 'Niamey'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-[11px] leading-relaxed text-slate-200">
                Ce badge identifie le titulaire au sein de <strong>Kanari Service</strong>.
                Seule la vérification via le QR code ou l&apos;identifiant officiel fait foi.
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#F2B632]">
                  <Link to={`/badge/${encodeURIComponent(effectiveId)}`} className="underline">
                    Ouvrir la fiche de vérification
                  </Link>
                  <span>Consultation numérique</span>
                </div>
              </div>
            </div>
          )}

          <p className="text-center text-xs text-slate-500">
            L&apos;impression directe par l&apos;utilisateur est désactivée : utilisez la version numérique ou la demande exceptionnelle ci-contre.
          </p>
        </div>

        {/* Colonne Mise à jour du profil badge */}
        <form
          onSubmit={handleSubmitBadgeDossier}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6"
        >
          <h3 className="text-base font-black text-[#061A3A]">
            Personnaliser &amp; Enregistrer les Informations du Badge
          </h3>

          {feedback && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs font-semibold ${
                feedback.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {feedback.type === 'error' ? (
                <AlertCircle size={17} className="mt-0.5 shrink-0" />
              ) : (
                <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Nom complet
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#061A3A] outline-none focus:border-[#061A3A]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Intitulé de fonction / rôle
              </label>
              <input
                type="text"
                value={badgeRole}
                onChange={(e) => setBadgeRole(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#061A3A] outline-none focus:border-[#061A3A]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Métier principal
              </label>
              <input
                type="text"
                value={metier}
                onChange={(e) => setMetier(e.target.value)}
                placeholder="Ex. Électricien, Commerçant, Membre..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#061A3A] outline-none focus:border-[#061A3A]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Ville / Zone d&apos;intervention
              </label>
              <input
                type="text"
                value={zoneIntervention}
                onChange={(e) => setZoneIntervention(e.target.value)}
                placeholder="Niamey"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#061A3A] outline-none focus:border-[#061A3A]"
              />
            </div>
          </div>

          {/* Activités multiples */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Activités / Spécialités (plusieurs possibles)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={activityInput}
                onChange={(e) => setActivityInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddActivity();
                  }
                }}
                placeholder="Ajouter une activité (ex. Plomberie, Vente)..."
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-[#061A3A] outline-none focus:border-[#061A3A]"
              />
              <button
                type="button"
                onClick={handleAddActivity}
                className="inline-flex items-center gap-1 rounded-xl bg-[#061A3A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#123D72]"
              >
                <Plus size={15} /> Ajouter
              </button>
            </div>

            {activities.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {activities.map((act) => (
                  <span
                    key={act}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-[#061A3A]"
                  >
                    {act}
                    <button
                      type="button"
                      onClick={() => handleRemoveActivity(act)}
                      aria-label={`Retirer ${act}`}
                      className="text-slate-500 hover:text-rose-600"
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Code promo / référence
              </label>
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-[#061A3A] outline-none focus:border-[#061A3A]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Identifiant Kanari
              </label>
              <input
                type="text"
                value={effectiveId}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-bold text-slate-600"
              />
            </div>
          </div>

          {/* Demande exceptionnelle hors pays */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-bold text-[#061A3A]">
              <input
                type="checkbox"
                checked={foreignRequest}
                onChange={(e) => setForeignRequest(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#061A3A]"
              />
              <Globe size={15} className="text-[#123D72]" />
              <span>
                Demande exceptionnelle de remise physique (résidence hors pays)
              </span>
            </label>

            {foreignRequest && (
              <div className="mt-3">
                <input
                  type="text"
                  value={foreignCountry}
                  onChange={(e) => setForeignCountry(e.target.value)}
                  placeholder="Pays / Ville de résidence"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-[#061A3A] outline-none focus:border-[#061A3A]"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F2B632] px-5 py-3 text-sm font-black text-[#061A3A] shadow-sm transition hover:bg-[#e5a91f] disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Enregistrement en cours...</span>
              </>
            ) : (
              <span>
                {requestSent
                  ? 'Mettre à jour mon Badge Kanari'
                  : 'Enregistrer mon Badge Professionnel'}
              </span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}