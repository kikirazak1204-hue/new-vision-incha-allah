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
  Phone,
  CreditCard,
  SquareUserRound,
  Crown,
  Globe,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  Sparkles,
} from 'lucide-react';

const API_BASE_URL = (
  import.meta.env?.VITE_API_URL ||
  process.env.REACT_APP_API_URL ||
  'https://incha-allah-v2.onrender.com'
).replace(/\/+$/, '');

const CARD_SHAPES = [
  {
    id: 'horizontal',
    label: 'Format Carte (85,6 × 54 mm)',
    hint: 'Équilibre exécutif recto-verso',
    icon: CreditCard,
  },
  {
    id: 'vertical',
    label: 'Format Badge Portrait',
    hint: 'Lecture verticale soignée',
    icon: SquareUserRound,
  },
  {
    id: 'premium',
    label: 'Édition Cadre Or',
    hint: 'Finition dorée renforcée',
    icon: Crown,
  },
];

const MODEL_DESIGNS = {
  admin: {
    key: 'admin',
    name: 'Administration Kanari',
    subtitle: 'Direction & Gouvernance',
    defaultRole: 'Direction & Coordination',
    defaultService: 'Coordination & Supervision Générale',
    prefix: 'ADM',
    surfaceClass:
      'bg-gradient-to-br from-[#041126] via-[#061A3A] to-[#1A1506] text-white border-[#F2B632]',
    accentText: 'text-[#F2B632]',
    pillClass: 'bg-[#F2B632] text-[#061A3A]',
    tagClass: 'bg-[#F2B632]/15 text-amber-200 border-[#F2B632]/40',
    canvasBgStart: '#041126',
    canvasBgEnd: '#1A1506',
    canvasAccent: '#F2B632',
    canvasBadgeBg: '#F2B632',
    canvasBadgeText: '#061A3A',
  },
  partenaire: {
    key: 'partenaire',
    name: 'Partenaire Référencé',
    subtitle: 'Expertise & Prestation Officielle',
    defaultRole: 'Partenaire Certifié',
    defaultService: 'Prestation & Service Professionnel',
    prefix: 'PRT',
    surfaceClass:
      'bg-gradient-to-br from-[#061A3A] via-[#0C2E63] to-[#134287] text-white border-[#F2B632]/80',
    accentText: 'text-[#F2B632]',
    pillClass: 'bg-[#F2B632] text-[#061A3A]',
    tagClass: 'bg-white/10 text-white border-white/20',
    canvasBgStart: '#061A3A',
    canvasBgEnd: '#134287',
    canvasAccent: '#F2B632',
    canvasBadgeBg: '#F2B632',
    canvasBadgeText: '#061A3A',
  },
  agent: {
    key: 'agent',
    name: 'Agent Opérationnel',
    subtitle: 'Terrain, Suivi & Relais',
    defaultRole: 'Agent Opérationnel',
    defaultService: 'Suivi Terrain & Relais Opérationnel',
    prefix: 'AGT',
    surfaceClass:
      'bg-gradient-to-br from-[#051836] via-[#0A2B5C] to-[#0E3A4D] text-white border-sky-300/80',
    accentText: 'text-sky-300',
    pillClass: 'bg-sky-300 text-[#061A3A]',
    tagClass: 'bg-sky-400/15 text-sky-100 border-sky-300/30',
    canvasBgStart: '#051836',
    canvasBgEnd: '#0E3A4D',
    canvasAccent: '#7DD3FC',
    canvasBadgeBg: '#7DD3FC',
    canvasBadgeText: '#061A3A',
  },
  stagiaire: {
    key: 'stagiaire',
    name: 'Stagiaire Encadré',
    subtitle: 'Parcours & Immersion Kanari',
    defaultRole: 'Stagiaire Officiel',
    defaultService: 'Stage & Immersion Professionnelle',
    prefix: 'STG',
    surfaceClass:
      'bg-gradient-to-br from-[#061A3A] via-[#0A2D45] to-[#0D3B38] text-white border-emerald-300/75',
    accentText: 'text-emerald-300',
    pillClass: 'bg-emerald-300 text-[#061A3A]',
    tagClass: 'bg-emerald-400/15 text-emerald-100 border-emerald-300/30',
    canvasBgStart: '#061A3A',
    canvasBgEnd: '#0D3B38',
    canvasAccent: '#6EE7B7',
    canvasBadgeBg: '#6EE7B7',
    canvasBadgeText: '#061A3A',
  },
  client: {
    key: 'client',
    name: 'Membre & Client',
    subtitle: 'Carte Membre Privilège',
    defaultRole: 'Membre Vérifié',
    defaultService: 'Accompagnement & Services Membres',
    prefix: 'MBR',
    surfaceClass:
      'bg-gradient-to-br from-[#061A3A] via-[#0E2447] to-[#262014] text-white border-amber-200/75',
    accentText: 'text-amber-200',
    pillClass: 'bg-amber-200 text-[#061A3A]',
    tagClass: 'bg-amber-200/15 text-amber-100 border-amber-200/30',
    canvasBgStart: '#061A3A',
    canvasBgEnd: '#262014',
    canvasAccent: '#FDE68A',
    canvasBadgeBg: '#FDE68A',
    canvasBadgeText: '#061A3A',
  },
};

function resolveModelKey(user) {
  if (!user) return 'client';
  if (
    user.isAdmin ||
    String(user.role || '').toLowerCase() === 'admin' ||
    Boolean(user.roleAdmin || user.habilitationAdmin)
  ) {
    return 'admin';
  }
  const combined = `${user.role || ''} ${user.type || ''} ${user.accountType || ''} ${user.badgeRole || ''} ${user.category || ''}`.toLowerCase();
  if (combined.includes('stag')) return 'stagiaire';
  if (
    combined.includes('agent') ||
    combined.includes('terrain') ||
    combined.includes('supervis')
  ) {
    return 'agent';
  }
  if (
    combined.includes('fournisseur') ||
    combined.includes('prestataire') ||
    combined.includes('partenaire') ||
    combined.includes('pro') ||
    Boolean(user.serviceNom || user.metier)
  ) {
    return 'partenaire';
  }
  return 'client';
}

function buildKanariId(user, prefix) {
  if (user?.kanariId) return String(user.kanariId).toUpperCase();
  const year = new Date().getFullYear();
  const idPart = user?.id ? String(user.id).padStart(4, '0') : '0001';
  return `KNR-${prefix}-${year}-${idPart}`;
}

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export default function KanariBadgeGenerator({ user, token }) {
  const qrWrapperRef = useRef(null);

  const initialModelKey = useMemo(() => resolveModelKey(user), [user]);
  const [selectedModelKey, setSelectedModelKey] = useState(initialModelKey);
  const [cardShape, setCardShape] = useState('horizontal');
  const [flipped, setFlipped] = useState(false);

  const activeModel =
    MODEL_DESIGNS[selectedModelKey] || MODEL_DESIGNS.client;

  const fullName =
    user?.fullName ||
    [user?.prenom, user?.nom].filter(Boolean).join(' ') ||
    user?.nom ||
    'Membre Kanari';

  const lockedRole = useMemo(() => {
    const serverRole = String(user?.badgeRole || '').trim();
    if (serverRole) return serverRole;
    return activeModel.defaultRole;
  }, [user?.badgeRole, activeModel.defaultRole]);

  const clearServiceName = useMemo(() => {
    const rawService = String(
      user?.serviceNom || user?.metier || user?.category || ''
    ).trim();
    if (rawService) return rawService;
    return activeModel.defaultService;
  }, [user?.serviceNom, user?.metier, user?.category, activeModel.defaultService]);

  const phoneNumber = useMemo(() => {
    const rawPhone = String(
      user?.telephone ||
        user?.phone ||
        user?.tel ||
        user?.numero ||
        user?.contact ||
        ''
    ).trim();
    return rawPhone || 'Non renseigné';
  }, [user]);

  const assignedActivities = useMemo(() => {
    if (Array.isArray(user?.activities) && user.activities.length > 0) {
      return user.activities.filter(Boolean);
    }
    if (typeof user?.activities === 'string' && user.activities.trim()) {
      return user.activities
        .split(/[,;/|]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return [clearServiceName];
  }, [user?.activities, clearServiceName]);

  const zoneIntervention = user?.ville || 'Niamey';
  const [kanariId, setKanariId] = useState(() =>
    buildKanariId(user, activeModel.prefix)
  );
  const [promoCode, setPromoCode] = useState('');
  const [foreignRequest, setForeignRequest] = useState(false);
  const [foreignCountry, setForeignCountry] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    const resolvedKey = resolveModelKey(user);
    const modelObj = MODEL_DESIGNS[resolvedKey] || MODEL_DESIGNS.client;
    setSelectedModelKey(resolvedKey);
    setKanariId(buildKanariId(user, modelObj.prefix));
    setPromoCode(
      String(
        user?.promoCode || `KANARI-${modelObj.prefix}-${user?.id || '01'}`
      ).toUpperCase()
    );
  }, [user]);

  const activeToken = token || localStorage.getItem('token') || '';
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://kanarie.vercel.app';
  const verificationUrl = `${origin}/badge/${encodeURIComponent(kanariId)}`;

  const handleDownloadDigitalBadge = async () => {
    setFeedback(null);
    setDownloading(true);

    try {
      const isVertical = cardShape === 'vertical';
      const width = isVertical ? 680 : 1040;
      const height = isVertical ? 980 : 640;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, activeModel.canvasBgStart);
      grad.addColorStop(1, activeModel.canvasBgEnd);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = activeModel.canvasAccent;
      ctx.lineWidth = cardShape === 'premium' ? 10 : 5;
      drawRoundedRect(ctx, 18, 18, width - 36, height - 36, 32);
      ctx.stroke();

      const logoImg = await loadImage('/logo-kanari.jpg');

      if (!flipped) {
        drawRoundedRect(ctx, 52, 48, 84, 84, 18);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        if (logoImg) {
          ctx.drawImage(logoImg, 62, 58, 64, 64);
        }

        ctx.fillStyle = activeModel.canvasAccent;
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText('KANARI SERVICE', 154, 82);

        ctx.fillStyle = '#E2E8F0';
        ctx.font = '19px sans-serif';
        ctx.fillText(activeModel.name.toUpperCase(), 154, 116);

        const pillW = Math.min(340, ctx.measureText(lockedRole).width + 44);
        const pillX = width - pillW - 52;
        drawRoundedRect(ctx, pillX, 52, pillW, 44, 22);
        ctx.fillStyle = activeModel.canvasBadgeBg;
        ctx.fill();
        ctx.fillStyle = activeModel.canvasBadgeText;
        ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lockedRole, pillX + pillW / 2, 80);
        ctx.textAlign = 'left';

        ctx.fillStyle = activeModel.canvasAccent;
        ctx.font = 'bold 21px sans-serif';
        ctx.fillText(
          `SERVICE : ${clearServiceName.toUpperCase()}`,
          52,
          isVertical ? 205 : 208
        );

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 42px sans-serif';
        ctx.fillText(fullName, 52, isVertical ? 260 : 262);

        ctx.fillStyle = '#F8FAFC';
        ctx.font = 'bold 21px sans-serif';
        ctx.fillText(
          `Tél : ${phoneNumber}`,
          52,
          isVertical ? 305 : 306
        );

        ctx.fillStyle = '#CBD5E1';
        ctx.font = '19px sans-serif';
        ctx.fillText(
          `Activités : ${assignedActivities.slice(0, 4).join(' • ')}`,
          52,
          isVertical ? 348 : 348
        );

        const qrCanvas = qrWrapperRef.current?.querySelector('canvas');
        if (qrCanvas) {
          const qrSize = isVertical ? 205 : 180;
          const qrX = isVertical ? (width - qrSize) / 2 : width - qrSize - 56;
          const qrY = isVertical ? 395 : 185;
          drawRoundedRect(ctx, qrX - 14, qrY - 14, qrSize + 28, qrSize + 28, 22);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
        }

        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(52, height - 92);
        ctx.lineTo(width - 52, height - 92);
        ctx.stroke();

        ctx.fillStyle = activeModel.canvasAccent;
        ctx.font = 'bold 21px monospace';
        ctx.fillText(`ID : ${kanariId}`, 52, height - 50);

        ctx.fillStyle = '#E2E8F0';
        ctx.font = '19px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${zoneIntervention} • Badge Officiel Kanari`, width - 52, height - 50);
        ctx.textAlign = 'left';
      } else {
        ctx.fillStyle = activeModel.canvasAccent;
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText('VERSO OFFICIEL • ATTESTATION KANARI', 52, 86);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 23px sans-serif';
        ctx.fillText(`Titulaire : ${fullName}`, 52, 155);
        ctx.fillText(`Rôle : ${lockedRole}`, 52, 202);
        ctx.fillText(`Service : ${clearServiceName}`, 52, 249);
        ctx.fillText(`Téléphone : ${phoneNumber}`, 52, 296);
        ctx.fillText(`Zone : ${zoneIntervention}`, 52, 343);

        ctx.fillStyle = '#CBD5E1';
        ctx.font = '19px sans-serif';
        ctx.fillText(
          `Activités : ${assignedActivities.join(' • ')}`,
          52,
          395
        );

        drawRoundedRect(ctx, 52, height - 180, width - 104, 108, 18);
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '18px sans-serif';
        ctx.fillText(
          `Vérification officielle : ${verificationUrl}`,
          76,
          height - 132
        );
        ctx.fillStyle = activeModel.canvasAccent;
        ctx.font = '17px sans-serif';
        ctx.fillText(
          'Document numérique Kanari Service — Attribution contrôlée par l’administration.',
          76,
          height - 96
        );
      }

      const sideLabel = flipped ? 'VERSO' : 'RECTO';
      const link = document.createElement('a');
      link.download = `Kanari-${activeModel.key.toUpperCase()}-${kanariId}-${sideLabel}.png`;
      link.href = canvas.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setFeedback({
        type: 'success',
        text: `Badge numérique (${sideLabel} • ${activeModel.name}) téléchargé au format PNG.`,
      });
    } catch (err) {
      console.error('Erreur téléchargement badge numérique :', err);
      setFeedback({
        type: 'error',
        text: 'Impossible de générer le fichier image pour le moment.',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setFeedback(null);

    try {
      setSubmitting(true);
      const response = await fetch(`${API_BASE_URL}/api/badge-orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
        },
        body: JSON.stringify({
          promoCode: (
            promoCode || `KANARI-${activeModel.prefix}-${user?.id || '01'}`
          )
            .trim()
            .toUpperCase(),
          zoneIntervention,
          supportType: foreignRequest
            ? `Demande exceptionnelle (${foreignCountry.trim() || 'Hors pays'})`
            : `Numérique • Modèle ${activeModel.name} • ${cardShape}`,
          amount: 0,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.message || 'La demande n’a pas pu être enregistrée.'
        );
      }

      if (data.order?.kanariId) {
        setKanariId(data.order.kanariId);
      }

      setFeedback({
        type: 'success',
        text: foreignRequest
          ? 'Demande exceptionnelle transmise à l’administration Kanari.'
          : 'Votre demande de badge est enregistrée. Le rôle, la catégorie et le service restent attribués par l’administration.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err.message ||
          'Service temporairement indisponible. Veuillez réessayer.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const shapeClasses =
    cardShape === 'vertical'
      ? 'mx-auto max-w-[350px] min-h-[500px]'
      : cardShape === 'premium'
        ? 'mx-auto max-w-[560px] min-h-[330px] ring-2 ring-[#F2B632]'
        : 'mx-auto max-w-[560px] min-h-[320px]';

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #kanari-printable-badge,
          #kanari-printable-badge * {
            visibility: visible !important;
          }
          #kanari-printable-badge {
            position: fixed !important;
            left: 50% !important;
            top: 50% !important;
            transform: translate(-50%, -50%) !important;
            margin: 0 !important;
            box-shadow: none !important;
          }
        }
      `}</style>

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
              Kanari Identité &amp; Modèles Officiels
            </p>
            <h1 className="text-xl font-black sm:text-2xl">
              Mon Badge Kanari ({activeModel.name})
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
            onClick={handleDownloadDigitalBadge}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F2B632] px-3.5 py-2 text-xs font-extrabold text-[#061A3A] transition hover:bg-[#e5a91f] disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Download size={15} />
            )}
            <span>Télécharger Numérique (PNG)</span>
          </button>
        </div>
      </div>

      {/* Sélecteur de Modèle Visuel Premium par Profil + Forme */}
      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#061A3A]">
            <Sparkles size={14} className="text-[#F2B632]" />
            <span>Modèle Visuel selon le Profil</span>
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {Object.values(MODEL_DESIGNS).map((model) => {
              const active = model.key === selectedModelKey;
              return (
                <button
                  key={model.key}
                  type="button"
                  onClick={() => setSelectedModelKey(model.key)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-[#061A3A] bg-[#061A3A] text-white shadow-sm ring-2 ring-[#F2B632]'
                      : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-xs font-extrabold">{model.name}</div>
                  <div
                    className={`mt-0.5 text-[11px] ${
                      active ? 'text-[#F2B632]' : 'text-slate-500'
                    }`}
                  >
                    {model.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5">
          <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-[#061A3A]">
            Forme de la Carte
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
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${
                    active
                      ? 'border-[#F2B632] bg-[#FFFBEB] text-[#061A3A] ring-1 ring-[#F2B632]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-[#061A3A] text-[#F2B632]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon size={16} />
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

      {/* Aperçu Recto / Verso + Informations verrouillées */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-6">
          <div id="kanari-printable-badge">
            {!flipped ? (
              <div
                className={`${shapeClasses} relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 p-6 shadow-xl ${activeModel.surfaceClass}`}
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
                      <div className={`text-xs font-black tracking-wider ${activeModel.accentText}`}>
                        KANARI SERVICE
                      </div>
                      <div className="text-[11px] text-slate-200">
                        {activeModel.name}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ${activeModel.pillClass}`}
                  >
                    {lockedRole}
                  </span>
                </div>

                <div
                  className={`my-4 flex ${
                    cardShape === 'vertical'
                      ? 'flex-col items-center text-center'
                      : 'items-center justify-between gap-4'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-[11px] font-extrabold uppercase tracking-wider ${activeModel.accentText}`}
                    >
                      Service : {clearServiceName}
                    </div>
                    <h2 className="mt-1 truncate text-xl font-black tracking-tight sm:text-2xl">
                      {fullName}
                    </h2>

                    <div
                      className={`mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-white/95 ${
                        cardShape === 'vertical' ? 'justify-center' : ''
                      }`}
                    >
                      <Phone size={13} className={activeModel.accentText} />
                      <span>{phoneNumber}</span>
                    </div>

                    <div
                      className={`mt-2.5 flex flex-wrap gap-1.5 ${
                        cardShape === 'vertical' ? 'justify-center' : ''
                      }`}
                    >
                      {assignedActivities.slice(0, 4).map((act) => (
                        <span
                          key={act}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${activeModel.tagClass}`}
                        >
                          {act}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div
                    ref={qrWrapperRef}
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
                  <span className={`font-mono font-bold tracking-wider ${activeModel.accentText}`}>
                    ID : {kanariId}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-200">
                    <MapPin size={12} className={activeModel.accentText} />
                    {zoneIntervention}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                    <ShieldCheck size={13} />
                    Registre Officiel
                  </span>
                </div>
              </div>
            ) : (
              <div
                className={`${shapeClasses} flex flex-col justify-between overflow-hidden rounded-3xl border-2 bg-[#061A3A] p-6 text-white shadow-xl ${activeModel.surfaceClass}`}
              >
                <div>
                  <div className="flex items-center justify-between border-b border-white/15 pb-3">
                    <span
                      className={`text-xs font-black uppercase tracking-wider ${activeModel.accentText}`}
                    >
                      Verso Officiel • {activeModel.name}
                    </span>
                    <span className="font-mono text-xs text-slate-300">
                      {kanariId}
                    </span>
                  </div>

                  <div className="mt-4 space-y-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <Briefcase
                        size={15}
                        className={`mt-0.5 shrink-0 ${activeModel.accentText}`}
                      />
                      <div>
                        <span className="font-bold text-slate-300">
                          Service &amp; Rôle attribués :{' '}
                        </span>
                        <span className="font-extrabold text-white">
                          {clearServiceName} ({lockedRole})
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Phone
                        size={15}
                        className={`mt-0.5 shrink-0 ${activeModel.accentText}`}
                      />
                      <div>
                        <span className="font-bold text-slate-300">
                          Numéro de contact :{' '}
                        </span>
                        <span className="font-extrabold text-white">
                          {phoneNumber}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Layers
                        size={15}
                        className={`mt-0.5 shrink-0 ${activeModel.accentText}`}
                      />
                      <div>
                        <span className="font-bold text-slate-300">
                          Activités enregistrées :{' '}
                        </span>
                        <span className="text-white">
                          {assignedActivities.join(' • ')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <MapPin
                        size={15}
                        className={`mt-0.5 shrink-0 ${activeModel.accentText}`}
                      />
                      <div>
                        <span className="font-bold text-slate-300">
                          Zone :{' '}
                        </span>
                        <span className="text-white">{zoneIntervention}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-[11px] leading-relaxed text-slate-200">
                  Le rôle, la catégorie et le service sont fixés par l&apos;administration{' '}
                  <strong>Kanari Service</strong>.
                  <div className="mt-1.5 flex items-center justify-between text-[10px]">
                    <Link
                      to={`/badge/${encodeURIComponent(kanariId)}`}
                      className={`underline ${activeModel.accentText}`}
                    >
                      Ouvrir la fiche publique
                    </Link>
                    <span className="text-slate-300">Format numérique PNG</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Formulaire / Consultation verrouillée */}
        <form
          onSubmit={handleSubmitRequest}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-black text-[#061A3A]">
              Attribution Officielle Kanari
            </h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
              <Lock size={12} /> Rôle verrouillé
            </span>
          </div>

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
                Titulaire
              </label>
              <input
                type="text"
                value={fullName}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-700"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Numéro de téléphone
              </label>
              <input
                type="text"
                value={phoneNumber}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-700"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Rôle attribué (non modifiable)
              </label>
              <input
                type="text"
                value={lockedRole}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm font-bold text-slate-700"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Service officiel
              </label>
              <input
                type="text"
                value={clearServiceName}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-700"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Identifiant Kanari
            </label>
            <input
              type="text"
              value={kanariId}
              readOnly
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-bold text-slate-700"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Activités enregistrées
            </label>
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {assignedActivities.map((act) => (
                <span
                  key={act}
                  className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-[#061A3A] ring-1 ring-slate-200"
                >
                  {act}
                </span>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Code de référence / parrainage
            </label>
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              required
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-[#061A3A] outline-none focus:border-[#061A3A]"
            />
          </div>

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
                <span>Transmission en cours...</span>
              </>
            ) : (
              <span>Enregistrer / Transmettre ma Demande</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}