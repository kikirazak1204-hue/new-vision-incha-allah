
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
  Palette,
  Sparkles,
} from 'lucide-react';

const API_BASE_URL = (
  import.meta.env?.VITE_API_URL ||
  process.env.REACT_APP_API_URL ||
  'https://incha-allah-v2.onrender.com'
).replace(/\/+$/, '');

const NUMERO_KANARI = '+227 82012508';

/* =========================================================
   1. FORMATS DE BADGES
========================================================= */

const CARD_SHAPES = [
  {
    id: 'horizontal',
    label: 'Carte horizontale',
    hint: 'Format carte PVC 85,6 × 54 mm',
    icon: CreditCard,
  },
  {
    id: 'vertical',
    label: 'Portrait',
    hint: 'Format badge vertical',
    icon: SquareUserRound,
  },
  {
    id: 'premium',
    label: 'Cadre Prestige',
    hint: 'Finition renforcée et bordure dorée',
    icon: Crown,
  },
];

/* =========================================================
   2. MODÈLES VISUELS
   Le choix du design ne change jamais le rôle utilisateur.
========================================================= */

const BADGE_THEMES = [
  {
    id: 'navy-gold',
    name: 'Bleu & Or Prestige',
    description: 'Identité classique et élégante Kanari',
    preview: 'linear-gradient(135deg,#041126,#0C2E63,#A87916)',
    background: ['#041126', '#0C2E63', '#1A1506'],
    accent: '#F2B632',
    badgeBg: '#F2B632',
    badgeText: '#061A3A',
    border: '#F2B632',
    text: '#FFFFFF',
    muted: '#DCE5F1',
    tagBg: 'rgba(242,182,50,0.14)',
    tagBorder: 'rgba(242,182,50,0.45)',
    tagText: '#FFE5A1',
    surface:
      'bg-gradient-to-br from-[#041126] via-[#0C2E63] to-[#1A1506] border-[#F2B632]',
  },
  {
    id: 'black-silver',
    name: 'Noir & Argent',
    description: 'Design moderne, sobre et professionnel',
    preview: 'linear-gradient(135deg,#090909,#30343B,#A8ADB5)',
    background: ['#090909', '#252A32', '#555B64'],
    accent: '#D6DCE5',
    badgeBg: '#D6DCE5',
    badgeText: '#10151D',
    border: '#C6CDD7',
    text: '#FFFFFF',
    muted: '#D1D5DB',
    tagBg: 'rgba(214,220,229,0.13)',
    tagBorder: 'rgba(214,220,229,0.35)',
    tagText: '#F1F5F9',
    surface:
      'bg-gradient-to-br from-[#090909] via-[#252A32] to-[#555B64] border-[#C6CDD7]',
  },
  {
    id: 'emerald',
    name: 'Émeraude',
    description: 'Une finition verte raffinée',
    preview: 'linear-gradient(135deg,#052E25,#047857,#A7F3D0)',
    background: ['#052E25', '#047857', '#064E3B'],
    accent: '#A7F3D0',
    badgeBg: '#A7F3D0',
    badgeText: '#064E3B',
    border: '#6EE7B7',
    text: '#FFFFFF',
    muted: '#D1FAE5',
    tagBg: 'rgba(167,243,208,0.13)',
    tagBorder: 'rgba(167,243,208,0.4)',
    tagText: '#D1FAE5',
    surface:
      'bg-gradient-to-br from-[#052E25] via-[#047857] to-[#064E3B] border-emerald-300',
  },
  {
    id: 'royal-blue',
    name: 'Bleu Royal',
    description: 'Une identité dynamique et distinguée',
    preview: 'linear-gradient(135deg,#071A49,#174EA6,#60A5FA)',
    background: ['#071A49', '#174EA6', '#0B2F6B'],
    accent: '#93C5FD',
    badgeBg: '#93C5FD',
    badgeText: '#071A49',
    border: '#60A5FA',
    text: '#FFFFFF',
    muted: '#DBEAFE',
    tagBg: 'rgba(147,197,253,0.13)',
    tagBorder: 'rgba(147,197,253,0.4)',
    tagText: '#DBEAFE',
    surface:
      'bg-gradient-to-br from-[#071A49] via-[#174EA6] to-[#0B2F6B] border-blue-300',
  },
  {
    id: 'burgundy',
    name: 'Bordeaux Royal',
    description: 'Un style élégant et haut de gamme',
    preview: 'linear-gradient(135deg,#300817,#781D3A,#D4A0AE)',
    background: ['#300817', '#781D3A', '#4A1028'],
    accent: '#E8B7C5',
    badgeBg: '#E8B7C5',
    badgeText: '#400D20',
    border: '#D99AAD',
    text: '#FFFFFF',
    muted: '#FCE7F3',
    tagBg: 'rgba(232,183,197,0.13)',
    tagBorder: 'rgba(232,183,197,0.4)',
    tagText: '#FCE7F3',
    surface:
      'bg-gradient-to-br from-[#300817] via-[#781D3A] to-[#4A1028] border-pink-300',
  },
];

/* =========================================================
   3. RÔLES OFFICIELS
   Les rôles sont déterminés par le compte, pas par le thème.
========================================================= */

const ROLE_DESIGNS = {
  admin: {
    name: 'Administration Kanari',
    defaultRole: 'Direction & Coordination',
    prefix: 'ADM',
  },
  partenaire: {
    name: 'Partenaire Kanari',
    defaultRole: 'Partenaire',
    prefix: 'PRT',
  },
  agent: {
    name: 'Réseau Kanari',
    defaultRole: 'Agent Opérationnel',
    prefix: 'AGT',
  },
  stagiaire: {
    name: 'Programme Kanari',
    defaultRole: 'Stagiaire',
    prefix: 'STG',
  },
  client: {
    name: 'Membre Kanari',
    defaultRole: 'Membre Kanari',
    prefix: 'MBR',
  },
};

function resolveUserOwnModelKey(user) {
  if (!user) return 'client';

  if (
    user.isAdmin ||
    String(user.role || '').toLowerCase() === 'admin' ||
    Boolean(user.roleAdmin || user.habilitationAdmin)
  ) {
    return 'admin';
  }

  const combined = [
    user.role,
    user.type,
    user.accountType,
    user.badgeRole,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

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
    Boolean(
      user.serviceNom ||
      user.service ||
      user.metier ||
      user.profilFournisseur?.serviceFournisseur?.nom
    )
  ) {
    return 'partenaire';
  }

  return 'client';
}

const GENERIC_ROLE_LABELS = new Set([
  'partenaire',
  'partenaires',
  'partenaire kanari',
  'prestataire',
  'prestataires',
  'fournisseur',
  'fournisseurs',
  'client',
  'clients',
  'admin',
  'administrateur',
  'administratrice',
  'administration',
  'administration kanari',
  'membre',
  'membres',
  'membre kanari',
]);

function normalizeServiceLabel(val) {
  if (typeof val !== 'string') return '';

  const label = val.trim();
  if (!label || GENERIC_ROLE_LABELS.has(label.toLocaleLowerCase('fr'))) {
    return '';
  }

  return label;
}

function extractExactUserService(user) {
  if (!user) return '';

  const candidates = [
    user.servicePrincipal,
    user.service_principal,
    user.profilFournisseur?.serviceFournisseur?.nom,
    user.serviceFournisseur?.nom,
    user.serviceNom,
    user.service,
    user.metier,
    user.category,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeServiceLabel(candidate);
    if (normalized) return normalized;
  }

  return '';
}

function buildKanariId(user, prefix) {
  if (user?.kanariId) {
    return String(user.kanariId).toUpperCase();
  }

  const year = new Date().getFullYear();
  const idPart = user?.id
    ? String(user.id).padStart(4, '0')
    : '0001';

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
  ctx.arcTo(x, y, x + w, y);
  ctx.closePath();
}

function drawTextFit(ctx, text, x, y, maxWidth, fontSize) {
  let size = fontSize;
  ctx.font = `bold ${size}px sans-serif`;

  while (ctx.measureText(text).width > maxWidth && size > 14) {
    size -= 2;
    ctx.font = `bold ${size}px sans-serif`;
  }

  ctx.fillText(text, x, y);
}

/* =========================================================
   4. COMPOSANT PRINCIPAL
========================================================= */

export default function KanariBadgeGenerator({ user, token }) {
  const qrWrapperRef = useRef(null);

  const userModelKey = useMemo(
    () => resolveUserOwnModelKey(user),
    [user]
  );

  const roleModel = ROLE_DESIGNS[userModelKey] || ROLE_DESIGNS.client;

  const [selectedThemeId, setSelectedThemeId] = useState('navy-gold');
  const [cardShape, setCardShape] = useState('horizontal');
  const [flipped, setFlipped] = useState(false);

  const selectedTheme =
    BADGE_THEMES.find((theme) => theme.id === selectedThemeId) ||
    BADGE_THEMES[0];

  const fullName =
    user?.fullName ||
    [user?.prenom, user?.nom].filter(Boolean).join(' ') ||
    user?.nom ||
    'Membre Kanari';

  const lockedRole = useMemo(() => {
    const serverRole = String(user?.badgeRole || '').trim();
    return serverRole || roleModel.defaultRole;
  }, [user?.badgeRole, roleModel.defaultRole]);

  const exactService = useMemo(
    () => extractExactUserService(user),
    [user]
  );

  // Le secours n'apparaît que sur les badges des partenaires sans service renseigné.
  const serviceDisplayLabel =
    exactService || (userModelKey === 'partenaire' ? 'Service non renseigné' : '');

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

    if (
      typeof user?.activities === 'string' &&
      user.activities.trim()
    ) {
      return user.activities
        .split(/[,;/|]+/)
        .map((item) => item.trim())
        .filter(Boolean);
    }

    return exactService ? [exactService] : [];
  }, [user?.activities, exactService]);

  const zoneIntervention = user?.ville || 'Niamey';

  const [kanariId, setKanariId] = useState(() =>
    buildKanariId(user, roleModel.prefix)
  );

  const [promoCode, setPromoCode] = useState('');
  const [foreignRequest, setForeignRequest] = useState(false);
  const [foreignCountry, setForeignCountry] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    setKanariId(buildKanariId(user, roleModel.prefix));

    setPromoCode(
      String(
        user?.promoCode ||
        `KANARI-${roleModel.prefix}-${user?.id || '01'}`
      ).toUpperCase()
    );
  }, [user, roleModel.prefix]);

  const activeToken =
    token ||
    (typeof localStorage !== 'undefined'
      ? localStorage.getItem('token')
      : '') ||
    '';

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://kanarie.vercel.app';

  const verificationUrl =
    `${origin}/badge/${encodeURIComponent(kanariId)}`;

  /* =======================================================
     5. TÉLÉCHARGEMENT PNG
  ======================================================= */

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

      if (!ctx) {
        throw new Error('Canvas indisponible.');
      }

      const gradient = ctx.createLinearGradient(
        0,
        0,
        width,
        height
      );

      gradient.addColorStop(0, selectedTheme.background[0]);
      gradient.addColorStop(0.55, selectedTheme.background[1]);
      gradient.addColorStop(1, selectedTheme.background[2]);

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      // Motif décoratif discret
      ctx.save();
      ctx.globalAlpha = 0.10;
      ctx.strokeStyle = selectedTheme.accent;
      ctx.lineWidth = 2;

      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.arc(
          width - 80,
          100 + i * 42,
          50 + i * 18,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }

      ctx.restore();

      ctx.strokeStyle = selectedTheme.border;
      ctx.lineWidth = cardShape === 'premium' ? 12 : 5;

      drawRoundedRect(
        ctx,
        18,
        18,
        width - 36,
        height - 36,
        32
      );

      ctx.stroke();

      // Deuxième cadre fin
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 2;
      drawRoundedRect(
        ctx,
        31,
        31,
        width - 62,
        height - 62,
        25
      );
      ctx.stroke();
      ctx.globalAlpha = 1;

      const logoImg = await loadImage('/logo-kanari.jpg');

      if (!flipped) {
        // Logo
        drawRoundedRect(ctx, 52, 48, 84, 84, 18);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        if (logoImg) {
          ctx.drawImage(logoImg, 62, 58, 64, 64);
        }

        ctx.fillStyle = selectedTheme.accent;
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText('KANARI SERVICE', 154, 82);

        ctx.fillStyle = selectedTheme.muted;
        ctx.font = '19px sans-serif';
        ctx.fillText(roleModel.name.toUpperCase(), 154, 116);

        // Rôle officiel
        const pillW = Math.min(
          340,
          ctx.measureText(lockedRole).width + 44
        );

        const pillX = width - pillW - 52;

        drawRoundedRect(ctx, pillX, 52, pillW, 44, 22);
        ctx.fillStyle = selectedTheme.badgeBg;
        ctx.fill();

        ctx.fillStyle = selectedTheme.badgeText;
        ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          lockedRole,
          pillX + pillW / 2,
          80
        );
        ctx.textAlign = 'left';

        let cursorY = isVertical ? 205 : 208;

        if (serviceDisplayLabel) {
          ctx.fillStyle = selectedTheme.accent;
          ctx.font = 'bold 21px sans-serif';
          drawTextFit(
            ctx,
            `SERVICE : ${serviceDisplayLabel.toUpperCase()}`,
            52,
            cursorY,
            width - 110,
            21
          );
          cursorY += 52;
        }

        ctx.fillStyle = selectedTheme.text;
        drawTextFit(ctx, fullName, 52, cursorY, width - 110, 42);
        cursorY += 48;

        ctx.fillStyle = selectedTheme.muted;
        ctx.font = 'bold 21px sans-serif';
        ctx.fillText(`Tél : ${phoneNumber}`, 52, cursorY);
        cursorY += 42;

        if (assignedActivities.length > 0) {
          ctx.fillStyle = selectedTheme.muted;
          ctx.font = '19px sans-serif';
          drawTextFit(
            ctx,
            `Activités : ${assignedActivities.slice(0, 4).join(' • ')}`,
            52,
            cursorY,
            width - 110,
            19
          );
        }

        const qrCanvas =
          qrWrapperRef.current?.querySelector('canvas');

        if (qrCanvas) {
          const qrSize = isVertical ? 205 : 180;
          const qrX = isVertical
            ? (width - qrSize) / 2
            : width - qrSize - 56;
          const qrY = isVertical ? 470 : 185;

          drawRoundedRect(
            ctx,
            qrX - 14,
            qrY - 14,
            qrSize + 28,
            qrSize + 28,
            22
          );

          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
        }

        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(52, height - 92);
        ctx.lineTo(width - 52, height - 92);
        ctx.stroke();

        ctx.fillStyle = selectedTheme.accent;
        ctx.font = 'bold 21px monospace';
        ctx.fillText(`ID : ${kanariId}`, 52, height - 50);

        ctx.fillStyle = selectedTheme.muted;
        ctx.font = '19px sans-serif';
        ctx.textAlign = 'right';

        ctx.fillText(
          `${zoneIntervention} • Kanari Service`,
          width - 52,
          height - 50
        );

        ctx.textAlign = 'left';
      } else {
        // VERSO
        ctx.fillStyle = selectedTheme.accent;
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText(
          'VERSO OFFICIEL • KANARI SERVICE',
          52,
          86
        );

        let lineY = 158;

        ctx.fillStyle = selectedTheme.text;
        ctx.font = 'bold 23px sans-serif';

        ctx.fillText(`Titulaire : ${fullName}`, 52, lineY);
        lineY += 46;

        ctx.fillText(`Rôle : ${lockedRole}`, 52, lineY);
        lineY += 46;

        if (serviceDisplayLabel) {
          drawTextFit(
            ctx,
            `Service exercé : ${serviceDisplayLabel}`,
            52,
            lineY,
            width - 104,
            23
          );
          lineY += 46;
        }

        ctx.fillText(`Téléphone : ${phoneNumber}`, 52, lineY);
        lineY += 46;

        ctx.fillText(`Zone : ${zoneIntervention}`, 52, lineY);
        lineY += 48;

        if (assignedActivities.length > 0) {
          ctx.fillStyle = selectedTheme.muted;
          ctx.font = '19px sans-serif';

          drawTextFit(
            ctx,
            `Activités : ${assignedActivities.join(' • ')}`,
            52,
            lineY,
            width - 104,
            19
          );
        }

        drawRoundedRect(
          ctx,
          52,
          height - 180,
          width - 104,
          108,
          18
        );

        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fill();

        ctx.fillStyle = selectedTheme.text;
        ctx.font = '18px sans-serif';

        drawTextFit(
          ctx,
          `Vérification : ${verificationUrl}`,
          76,
          height - 132,
          width - 152,
          18
        );

        ctx.fillStyle = selectedTheme.accent;
        ctx.font = '17px sans-serif';

        ctx.fillText(
          'Document numérique Kanari Service.',
          76,
          height - 96
        );
      }

      const sideLabel = flipped ? 'VERSO' : 'RECTO';

      const link = document.createElement('a');

      link.download =
        `Kanari-${roleModel.prefix}-${selectedTheme.id}-${kanariId}-${sideLabel}.png`;

      link.href = canvas.toDataURL('image/png');

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setFeedback({
        type: 'success',
        text: `Badge ${selectedTheme.name} (${sideLabel}) téléchargé en PNG.`,
      });
    } catch (err) {
      console.error('Erreur téléchargement badge :', err);

      setFeedback({
        type: 'error',
        text: 'Impossible de générer le badge pour le moment.',
      });
    } finally {
      setDownloading(false);
    }
  };

  /* =======================================================
     6. DEMANDE DE BADGE PHYSIQUE
     Route et format de données conservés.
  ======================================================= */

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!activeToken) {
      setFeedback({
        type: 'error',
        text: 'Connectez-vous pour transmettre votre demande.',
      });
      return;
    }

    if (foreignRequest && !foreignCountry.trim()) {
      setFeedback({
        type: 'error',
        text: 'Veuillez préciser votre pays ou ville de résidence.',
      });
      return;
    }

    try {
      setSubmitting(true);

      const response = await fetch(
        `${API_BASE_URL}/api/badge-orders`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify({
            promoCode: (
              promoCode ||
              `KANARI-${roleModel.prefix}-${user?.id || '01'}`
            )
              .trim()
              .toUpperCase(),

            zoneIntervention,

            supportType: foreignRequest
              ? `Demande exceptionnelle (${foreignCountry.trim()})`
              : `Numérique • ${cardShape} • ${selectedTheme.name}`,

            amount: 0,
          }),
        }
      );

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
          ? 'Votre demande exceptionnelle a été transmise à l’administration.'
          : 'Votre demande de badge a été enregistrée. Elle sera examinée par Kanari.',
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

  /* =======================================================
     7. CLASSES ET AFFICHAGE
  ======================================================= */

  const shapeClasses =
    cardShape === 'vertical'
      ? 'mx-auto max-w-[350px] min-h-[500px]'
      : cardShape === 'premium'
        ? 'mx-auto max-w-[560px] min-h-[330px] ring-2 ring-[#F2B632]'
        : 'mx-auto max-w-[560px] min-h-[320px]';

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">

      {/* Impression navigateur */}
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

      {/* ===================================================
          EN-TÊTE
      =================================================== */}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#061A3A] p-5 text-white shadow-md">
        <div className="flex items-center gap-3.5">
          <img
            src="/logo-kanari.jpg"
            alt="Kanari Service"
            className="h-12 w-12 rounded-xl border border-[#F2B632]/50 bg-white object-contain p-1"
          />

          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#F2B632]">
              Kanari Identité Officielle
            </p>

            <h1 className="text-xl font-black sm:text-2xl">
              Mon Badge Kanari
            </h1>

            <p className="mt-1 text-[11px] text-slate-300">
              Personnalisez l'apparence de votre badge.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFlipped((value) => !value)}
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <RotateCw size={15} className="text-[#F2B632]" />
            {flipped ? 'Voir le Recto' : 'Voir le Verso'}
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

            Télécharger PNG
          </button>
        </div>
      </div>

      {/* ===================================================
          CHOIX DU DESIGN
      =================================================== */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Palette size={19} className="text-[#B88619]" />

          <div>
            <h2 className="text-base font-black text-[#061A3A]">
              Choisissez votre modèle de badge
            </h2>

            <p className="text-xs text-slate-500">
              Le design est personnalisable. Votre identité officielle reste inchangée.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {BADGE_THEMES.map((theme) => {
            const active = selectedThemeId === theme.id;

            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => setSelectedThemeId(theme.id)}
                className={`group rounded-xl border p-2 text-left transition-all ${
                  active
                    ? 'border-[#F2B632] bg-amber-50 ring-2 ring-[#F2B632]/40'
                    : 'border-slate-200 bg-white hover:border-slate-400'
                }`}
              >
                <div
                  className="relative h-20 overflow-hidden rounded-lg border border-black/10"
                  style={{
                    background: theme.preview,
                  }}
                >
                  <div className="absolute left-2 top-2 h-6 w-6 rounded-md border border-white/40 bg-white/20" />

                  <div
                    className="absolute right-2 top-3 h-3 w-10 rounded-full"
                    style={{ backgroundColor: theme.accent }}
                  />

                  <div className="absolute bottom-3 left-2 right-2 h-1 rounded-full bg-white/60" />

                  <div className="absolute bottom-1.5 right-2 h-5 w-5 rounded bg-white p-0.5">
                    <div
                      className="h-full w-full"
                      style={{
                        background:
                          'repeating-conic-gradient(#111 0% 25%, #fff 0% 50%) 50% / 5px 5px',
                      }}
                    />
                  </div>

                  {active && (
                    <div className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-emerald-600 shadow">
                      <CheckCircle2 size={16} />
                    </div>
                  )}
                </div>

                <div className="mt-2 flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-[#061A3A]">
                    {theme.name}
                  </span>

                  {active && (
                    <CheckCircle2
                      size={15}
                      className="shrink-0 text-emerald-600"
                    />
                  )}
                </div>

                <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                  {theme.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 p-3">
          <Sparkles size={16} className="shrink-0 text-amber-500" />

          <p className="text-xs text-slate-600">
            Modèle sélectionné :{' '}
            <strong className="text-[#061A3A]">
              {selectedTheme.name}
            </strong>
          </p>
        </div>
      </section>

      {/* ===================================================
          FORMAT DU BADGE
      =================================================== */}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-[#061A3A]">
          Format de votre badge
        </p>

        <div className="grid gap-3 md:grid-cols-3">
          {CARD_SHAPES.map((shape) => {
            const Icon = shape.icon;
            const active = cardShape === shape.id;

            return (
              <button
                key={shape.id}
                type="button"
                onClick={() => setCardShape(shape.id)}
                className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition ${
                  active
                    ? 'border-[#F2B632] bg-[#FFFBEB] text-[#061A3A] ring-1 ring-[#F2B632]'
                    : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    active
                      ? 'bg-[#061A3A] text-[#F2B632]'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200'
                  }`}
                >
                  <Icon size={17} />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold">
                    {shape.label}
                  </div>

                  <div className="text-[11px] text-slate-500">
                    {shape.hint}
                  </div>
                </div>

                {active && (
                  <CheckCircle2
                    size={16}
                    className="shrink-0 text-emerald-600"
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* ===================================================
          APERÇU ET FORMULAIRE
      =================================================== */}

      <div className="grid gap-6 lg:grid-cols-12">

        {/* APERÇU DU BADGE */}

        <div className="space-y-3 lg:col-span-6">
          <div
            id="kanari-printable-badge"
            className="rounded-2xl bg-slate-100 p-3"
          >
            {!flipped ? (
              <div
                className={`${shapeClasses} relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 p-6 text-white shadow-xl ${selectedTheme.surface}`}
              >
                {/* Motif décoratif */}
                <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full border border-white/10" />
                <div className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full border border-white/10" />
                <div className="pointer-events-none absolute -bottom-20 -left-12 h-52 w-52 rounded-full border border-white/10" />

                <div className="relative z-10 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow">
                      <img
                        src="/logo-kanari.jpg"
                        alt="Logo Kanari"
                        className="h-full w-full object-contain"
                      />
                    </div>

                    <div>
                      <div
                        className="text-xs font-black tracking-wider"
                        style={{ color: selectedTheme.accent }}
                      >
                        KANARI SERVICE
                      </div>

                      <div className="text-[11px] text-slate-200">
                        {roleModel.name}
                      </div>
                    </div>
                  </div>

                  <span
                    className="rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide"
                    style={{
                      backgroundColor: selectedTheme.badgeBg,
                      color: selectedTheme.badgeText,
                    }}
                  >
                    {lockedRole}
                  </span>
                </div>

                <div
                  className={`relative z-10 my-4 flex ${
                    cardShape === 'vertical'
                      ? 'flex-col items-center text-center'
                      : 'items-center justify-between gap-4'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {serviceDisplayLabel && (
                      <div
                        className="text-[11px] font-extrabold uppercase tracking-wider"
                        style={{ color: selectedTheme.accent }}
                      >
                        Service : {serviceDisplayLabel}
                      </div>
                    )}

                    <h2 className="mt-1 truncate text-xl font-black tracking-tight sm:text-2xl">
                      {fullName}
                    </h2>

                    <div
                      className={`mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-white/95 ${
                        cardShape === 'vertical' ? 'justify-center' : ''
                      }`}
                    >
                      <Phone
                        size={13}
                        style={{ color: selectedTheme.accent }}
                      />

                      <span>{phoneNumber}</span>
                    </div>

                    {assignedActivities.length > 0 && (
                      <div
                        className={`mt-2.5 flex flex-wrap gap-1.5 ${
                          cardShape === 'vertical' ? 'justify-center' : ''
                        }`}
                      >
                        {assignedActivities.slice(0, 4).map((activity) => (
                          <span
                            key={activity}
                            className="rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                            style={{
                              backgroundColor: selectedTheme.tagBg,
                              borderColor: selectedTheme.tagBorder,
                              color: selectedTheme.tagText,
                            }}
                          >
                            {activity}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    ref={qrWrapperRef}
                    className={`shrink-0 rounded-2xl bg-white p-2 shadow-md ${
                      cardShape === 'vertical' ? 'mt-4' : ''
                    }`}
                  >
                    <QRCodeCanvas
                      value={verificationUrl}
                      size={cardShape === 'vertical' ? 110 : 90}
                      level="M"
                      includeMargin
                    />
                  </div>
                </div>

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/20 pt-3 text-[11px]">
                  <span
                    className="font-mono font-bold tracking-wider"
                    style={{ color: selectedTheme.accent }}
                  >
                    ID : {kanariId}
                  </span>

                  <span className="inline-flex items-center gap-1 text-slate-200">
                    <MapPin
                      size={12}
                      style={{ color: selectedTheme.accent }}
                    />
                    {zoneIntervention}
                  </span>

                  <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                    <ShieldCheck size={13} />
                    Identité Kanari
                  </span>
                </div>
              </div>
            ) : (
              <div
                className={`${shapeClasses} relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 p-6 text-white shadow-xl ${selectedTheme.surface}`}
              >
                <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full border border-white/10" />

                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-3">
                    <span
                      className="text-xs font-black uppercase tracking-wider"
                      style={{ color: selectedTheme.accent }}
                    >
                      Verso officiel • {roleModel.name}
                    </span>

                    <span className="font-mono text-xs text-slate-300">
                      {kanariId}
                    </span>
                  </div>

                  <div className="mt-4 space-y-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <Briefcase
                        size={15}
                        className="mt-0.5 shrink-0"
                        style={{ color: selectedTheme.accent }}
                      />

                      <div>
                        <span className="font-bold text-slate-300">
                          Rôle attribué :{' '}
                        </span>

                        <span className="font-extrabold text-white">
                          {lockedRole}
                        </span>

                        {serviceDisplayLabel && (
                          <span className="text-slate-200">
                            {' '}• Service : <strong>{serviceDisplayLabel}</strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Phone
                        size={15}
                        className="mt-0.5 shrink-0"
                        style={{ color: selectedTheme.accent }}
                      />

                      <div>
                        <span className="font-bold text-slate-300">
                          Téléphone :{' '}
                        </span>

                        <span className="font-extrabold text-white">
                          {phoneNumber}
                        </span>
                      </div>
                    </div>

                    {assignedActivities.length > 0 && (
                      <div className="flex items-start gap-2.5">
                        <Layers
                          size={15}
                          className="mt-0.5 shrink-0"
                          style={{ color: selectedTheme.accent }}
                        />

                        <div>
                          <span className="font-bold text-slate-300">
                            Activités :{' '}
                          </span>

                          <span className="text-white">
                            {assignedActivities.join(' • ')}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-start gap-2.5">
                      <MapPin
                        size={15}
                        className="mt-0.5 shrink-0"
                        style={{ color: selectedTheme.accent }}
                      />

                      <div>
                        <span className="font-bold text-slate-300">
                          Zone :{' '}
                        </span>

                        <span className="text-white">
                          {zoneIntervention}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="relative z-10 mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-[11px] leading-relaxed text-slate-200">
                  Le rôle, les informations officielles et la validation du badge sont gérés par l'administration Kanari Service.

                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px]">
                    <Link
                      to={`/badge/${encodeURIComponent(kanariId)}`}
                      className="underline"
                      style={{ color: selectedTheme.accent }}
                    >
                      Ouvrir la fiche publique
                    </Link>

                    <span className="text-slate-300">
                      Badge numérique
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-emerald-600" />

              <strong className="text-[#061A3A]">
                Votre identité officielle reste protégée.
              </strong>
            </div>

            <p className="mt-1 leading-relaxed">
              Le choix des couleurs et du modèle ne change ni votre rôle,
              ni vos droits, ni votre statut de vérification.
            </p>
          </div>
        </div>

        {/* =================================================
            INFORMATIONS ET DEMANDE
        ================================================= */}

        <form
          onSubmit={handleSubmitRequest}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-black text-[#061A3A]">
              Informations officielles
            </h3>

            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
              <Lock size={12} />
              Attribué par l'administration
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
                Téléphone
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
                Rôle attribué
              </label>

              <input
                type="text"
                value={lockedRole}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm font-bold text-slate-700"
              />
            </div>

            {exactService && (
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Service exercé
                </label>

                <input
                  type="text"
                  value={exactService}
                  readOnly
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-700"
                />
              </div>
            )}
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
              Modèle visuel sélectionné
            </label>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div
                className="h-9 w-12 shrink-0 rounded-lg border border-black/10"
                style={{ background: selectedTheme.preview }}
              />

              <div>
                <p className="text-xs font-extrabold text-[#061A3A]">
                  {selectedTheme.name}
                </p>

                <p className="text-[11px] text-slate-500">
                  {cardShape === 'vertical'
                    ? 'Format portrait'
                    : cardShape === 'premium'
                      ? 'Format cadre prestige'
                      : 'Format horizontal'}
                </p>
              </div>
            </div>
          </div>

          {assignedActivities.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Activités enregistrées
              </label>

              <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                {assignedActivities.map((activity) => (
                  <span
                    key={activity}
                    className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-[#061A3A] ring-1 ring-slate-200"
                  >
                    {activity}
                  </span>
                ))}
              </div>
            </div>
          )}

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
                Demande exceptionnelle de remise physique hors du pays
              </span>
            </label>

            {foreignRequest && (
              <div className="mt-3">
                <input
                  type="text"
                  value={foreignCountry}
                  onChange={(e) => setForeignCountry(e.target.value)}
                  placeholder="Pays / Ville de résidence"
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-[#061A3A] outline-none focus:border-[#061A3A]"
                />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            <strong>À savoir :</strong> le choix du modèle concerne uniquement
            l'apparence du badge. Toute demande de badge physique reste
            soumise à l'examen et à l'autorisation de l'administration Kanari.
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
              <span>Enregistrer / Transmettre ma demande</span>
            )}
          </button>

          <p className="text-center text-[11px] text-slate-500">
            Kanari Service • {NUMERO_KANARI}
          </p>
        </form>
      </div>
    </div>
  );
}
