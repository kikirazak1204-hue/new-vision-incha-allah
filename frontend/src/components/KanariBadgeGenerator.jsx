import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';

const API_BASE_URL =
  import.meta.env?.VITE_API_URL ||
  process.env.REACT_APP_API_URL ||
  'https://incha-allah-v2.onrender.com';

const SUPPORT_PRICES = {
  'Carte PVC Rigide (85,6 × 54 mm)': 2500,
  'Badge Plastifié + Cordon Tour de Cou': 1500,
  'Impression Papier Photo / A4': 1000,
};

function isAdminAccount(user) {
  if (!user) return false;
  return (
    user.isAdmin === true ||
    String(user.role || '').toLowerCase() === 'admin' ||
    Boolean(user.roleAdmin) ||
    Boolean(user.habilitationAdmin)
  );
}

function resolveDefaultBadgeRole(user) {
  if (!user) return 'Membre Kanari';
  if (user.badgeRole) return user.badgeRole;

  if (isAdminAccount(user)) {
    return 'Coordinateur Réseau';
  }

  const rawRole = String(user.role || user.type || '').toLowerCase();
  if (rawRole === 'fournisseur' || rawRole === 'prestataire' || rawRole === 'partenaire') {
    return 'Partenaire Certifié';
  }

  return 'Client Vérifié';
}

function resolveDefaultCategory(user) {
  if (!user) return 'Espace Kanari';
  if (user.category || user.serviceNom) {
    return user.category || user.serviceNom;
  }

  const rawRole = String(user.role || user.type || '').toLowerCase();
  if (isAdminAccount(user)) return 'Coordination & Supervision';
  if (rawRole === 'fournisseur' || rawRole === 'prestataire' || rawRole === 'partenaire') {
    return 'Prestataire / Partenaire Kanari';
  }
  return 'Client Kanari • Niamey';
}

function buildFallbackBadgeId(user) {
  if (user?.kanariId) return String(user.kanariId);
  const rawRole = String(user?.role || user?.type || 'CLI').toUpperCase();
  const prefix = isAdminAccount(user)
    ? 'ADM'
    : rawRole.startsWith('FOUR') || rawRole.startsWith('PREST') || rawRole.startsWith('PART')
    ? 'PRT'
    : 'CLI';
  const suffix = user?.id ? String(user.id) : 'MEMBRE';
  return `KNR-${prefix}-${suffix}`;
}

export default function KanariBadgeGenerator({ user, token }) {
  const isAdmin = isAdminAccount(user);
  const rawAccountRole = String(user?.role || user?.type || 'client').toLowerCase();
  const isPartnerAccount =
    rawAccountRole === 'fournisseur' ||
    rawAccountRole === 'prestataire' ||
    rawAccountRole === 'partenaire';

  const [fullName, setFullName] = useState(
    user?.fullName ||
      [user?.prenom, user?.nom].filter(Boolean).join(' ') ||
      user?.nom ||
      ''
  );
  const [role, setRole] = useState(() => resolveDefaultBadgeRole(user));
  const [category, setCategory] = useState(() => resolveDefaultCategory(user));
  const [promoCode, setPromoCode] = useState(
    user?.promoCode ||
      `KANARI-${isPartnerAccount ? 'PRO' : 'CLI'}-${user?.id || '01'}`
  );
  const [kanariId, setKanariId] = useState(() => buildFallbackBadgeId(user));
  const [supportType, setSupportType] = useState('Carte PVC Rigide (85,6 × 54 mm)');
  const [orderSent, setOrderSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    const resolvedName =
      user.fullName ||
      [user.prenom, user.nom].filter(Boolean).join(' ') ||
      user.nom ||
      '';
    if (resolvedName) setFullName(resolvedName);
    setRole(resolveDefaultBadgeRole(user));
    setCategory(resolveDefaultCategory(user));
    if (user.promoCode) {
      setPromoCode(user.promoCode);
    }
    setKanariId(buildFallbackBadgeId(user));
  }, [user]);

  const canPrintDirectly = isAdmin || user?.badgePaid === true;
  const activeAuthToken = token || localStorage.getItem('token') || '';

  const baseOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://kanarie.vercel.app';

  const effectiveBadgeId = kanariId || buildFallbackBadgeId(user);
  const verificationUrl = `${baseOrigin}/badge/${encodeURIComponent(effectiveBadgeId)}`;
  const selectedAmount = SUPPORT_PRICES[supportType] ?? 1500;

  const handleDirectPrint = () => {
    if (!canPrintDirectly || !effectiveBadgeId) return;
    window.print();
  };

  const handleOrderBadge = async () => {
    try {
      setSubmitting(true);
      setErrorMsg('');

      if (!fullName.trim() || !category.trim() || !promoCode.trim()) {
        throw new Error(
          'Les informations du compte (nom, domaine/service et code) sont requises.'
        );
      }

      const response = await fetch(`${API_BASE_URL}/api/badge-orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeAuthToken ? { Authorization: `Bearer ${activeAuthToken}` } : {}),
        },
        body: JSON.stringify({
          kanariId: effectiveBadgeId.trim(),
          fullName: fullName.trim(),
          accountType: isAdmin
            ? 'admin'
            : isPartnerAccount
            ? 'partenaire'
            : 'client',
          badgeRole: role,
          category: category.trim(),
          promoCode: promoCode.trim().toUpperCase(),
          supportType,
          amount: selectedAmount,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Impossible d'enregistrer la commande.");
      }

      if (data.order?.kanariId) {
        setKanariId(data.order.kanariId);
      }
      setOrderSent(true);
    } catch (err) {
      setErrorMsg(err.message || 'Erreur réseau lors de la commande.');
    } finally {
      setSubmitting(false);
    }
  };

  const downloadBadgePNG = () => {
    if (!canPrintDirectly || !effectiveBadgeId) return;

    const canvas = document.createElement('canvas');
    const width = 650;
    const height = 1000;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#071936');
    gradient.addColorStop(1, '#0d2b5c');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, width - 36, height - 36);

    const logoImg = new Image();
    logoImg.crossOrigin = 'anonymous';
    logoImg.src = '/logo-kanari.jpg';

    logoImg.onload = () => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(175, 55, 300, 190, 20);
      ctx.fill();

      ctx.drawImage(logoImg, 195, 65, 260, 170);

      ctx.fillStyle = '#d4af37';
      ctx.beginPath();
      ctx.roundRect(145, 275, 360, 44, 22);
      ctx.fill();

      ctx.fillStyle = '#071936';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(role.toUpperCase(), width / 2, 304);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 38px Arial, sans-serif';
      ctx.fillText(fullName.toUpperCase(), width / 2, 385);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '22px Arial, sans-serif';
      ctx.fillText(category, width / 2, 425);

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(185, 465, 280, 280, 20);
      ctx.fill();

      const qrCanvas = document.getElementById('kanari-qr-hidden');
      if (qrCanvas) {
        ctx.drawImage(qrCanvas, 205, 485, 240, 240);
      }

      ctx.fillStyle = 'rgba(212, 175, 55, 0.15)';
      ctx.beginPath();
      ctx.roundRect(115, 780, 420, 75, 14);
      ctx.fill();
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.font = '15px Arial, sans-serif';
      ctx.fillText('CODE AVANTAGE & PARRAINAGE', width / 2, 808);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px monospace';
      ctx.fillText(promoCode, width / 2, 842);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '18px Arial, sans-serif';
      ctx.fillText(
        `ID OFFICIEL : ${effectiveBadgeId}  •  kanarie.vercel.app`,
        width / 2,
        925
      );

      const link = document.createElement('a');
      link.download = `Badge-Kanari-${
        fullName.replace(/\s+/g, '_') || effectiveBadgeId
      }.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
  };

  return (
    <div className="kanari-badge-wrapper">
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .kanari-printable-badge,
          .kanari-printable-badge * {
            visibility: visible;
          }
          .kanari-printable-badge {
            position: fixed;
            left: 50%;
            top: 50%;
            transform: translate(-50%, -50%);
            box-shadow: none !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          @page {
            margin: 10mm;
          }
        }
      `}</style>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '2rem',
          padding: '1.5rem',
          justifyContent: 'center',
        }}
      >
        {/* Formulaire verrouillé et commande */}
        <div
          style={{
            flex: '1 1 320px',
            maxWidth: '420px',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
        >
          <h2 style={{ color: '#071936', margin: 0 }}>Badge Officiel Kanari</h2>
          <p style={{ margin: 0, fontSize: '13px', color: '#475569' }}>
            Le QR code renvoie vers la fiche officielle de vérification du badge (
            <code>{verificationUrl}</code>).
          </p>

          <label>
            <strong>Nom &amp; Prénom :</strong>
            <input
              type="text"
              value={fullName}
              onChange={(e) => isAdmin && setFullName(e.target.value)}
              disabled={!isAdmin}
              style={{
                width: '100%',
                padding: '10px',
                marginTop: '4px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: isAdmin ? '#ffffff' : '#f1f5f9',
              }}
            />
          </label>

          <label>
            <strong>Rôle / Statut Valorisant :</strong>
            <select
              value={role}
              onChange={(e) => isAdmin && setRole(e.target.value)}
              disabled={!isAdmin}
              style={{
                width: '100%',
                padding: '10px',
                marginTop: '4px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: isAdmin ? '#ffffff' : '#f1f5f9',
              }}
            >
              <option value="Client Vérifié">Client Vérifié</option>
              <option value="Membre VIP">Membre VIP</option>
              <option value="Ambassadeur Kanari">Ambassadeur Kanari</option>
              <option value="Partenaire Certifié">Partenaire Certifié</option>
              <option value="Prestataire Vérifié">Prestataire Vérifié</option>
              <option value="Fournisseur Officiel">Fournisseur Officiel</option>
              <option value="Coordinateur Réseau">Coordinateur Réseau</option>
            </select>
          </label>

          <label>
            <strong>Domaine / Profil officiel :</strong>
            <input
              type="text"
              value={category}
              onChange={(e) => isAdmin && setCategory(e.target.value)}
              disabled={!isAdmin}
              style={{
                width: '100%',
                padding: '10px',
                marginTop: '4px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: isAdmin ? '#ffffff' : '#f1f5f9',
              }}
            />
          </label>

          <label>
            <strong>Code Valorisant (Parrainage / Commission) :</strong>
            <input
              type="text"
              value={promoCode}
              onChange={(e) => isAdmin && setPromoCode(e.target.value.toUpperCase())}
              disabled={!isAdmin}
              style={{
                width: '100%',
                padding: '10px',
                marginTop: '4px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontWeight: 'bold',
                backgroundColor: isAdmin ? '#ffffff' : '#f1f5f9',
              }}
            />
          </label>

          <label>
            <strong>Type de support ({selectedAmount} FCFA) :</strong>
            <select
              value={supportType}
              onChange={(e) => setSupportType(e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                marginTop: '4px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
              }}
            >
              <option value="Carte PVC Rigide (85,6 × 54 mm)">
                Carte PVC Rigide (85,6 × 54 mm) — 2 500 FCFA
              </option>
              <option value="Badge Plastifié + Cordon Tour de Cou">
                Badge Plastifié + Cordon Tour de Cou — 1 500 FCFA
              </option>
              <option value="Impression Papier Photo / A4">
                Impression Papier Photo / A4 — 1 000 FCFA
              </option>
            </select>
          </label>

          {errorMsg && (
            <div
              style={{
                padding: '10px',
                borderRadius: '8px',
                backgroundColor: '#fee2e2',
                color: '#991b1b',
                fontSize: '13px',
              }}
            >
              {errorMsg}
            </div>
          )}

          {canPrintDirectly ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                marginTop: '8px',
              }}
            >
              <button
                type="button"
                disabled={!effectiveBadgeId}
                onClick={handleDirectPrint}
                style={{
                  padding: '14px',
                  backgroundColor: effectiveBadgeId ? '#d4af37' : '#cbd5e1',
                  color: '#071936',
                  fontWeight: 'bold',
                  border: 'none',
                  borderRadius: '10px',
                  cursor: effectiveBadgeId ? 'pointer' : 'not-allowed',
                  fontSize: '16px',
                }}
              >
                Imprimer le badge officiel
              </button>

              <button
                type="button"
                disabled={!effectiveBadgeId}
                onClick={downloadBadgePNG}
                style={{
                  padding: '12px',
                  backgroundColor: '#071936',
                  color: '#ffffff',
                  fontWeight: 'bold',
                  border: '2px solid #071936',
                  borderRadius: '10px',
                  cursor: effectiveBadgeId ? 'pointer' : 'not-allowed',
                  fontSize: '14px',
                }}
              >
                Télécharger PNG HD
              </button>
            </div>
          ) : (
            <div
              style={{
                marginTop: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <button
                type="button"
                disabled={submitting}
                onClick={handleOrderBadge}
                style={{
                  padding: '14px',
                  backgroundColor: '#071936',
                  color: '#facc15',
                  fontWeight: 'bold',
                  border: '2px solid #d4af37',
                  borderRadius: '10px',
                  cursor: submitting ? 'wait' : 'pointer',
                  fontSize: '16px',
                }}
              >
                {submitting
                  ? 'Enregistrement...'
                  : `Commander mon badge (${selectedAmount} FCFA)`}
              </button>

              {orderSent && (
                <div
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    backgroundColor: '#fef9c3',
                    color: '#071936',
                    border: '1px solid #d4af37',
                    fontSize: '13px',
                  }}
                >
                  <strong>Demande enregistrée :</strong> Référence{' '}
                  <code>{effectiveBadgeId}</code> ({supportType} — {selectedAmount}{' '}
                  FCFA). L&apos;impression officielle est effectuée après validation du
                  paiement par l&apos;administration Kanari.
                </div>
              )}
            </div>
          )}

          {effectiveBadgeId && (
            <Link
              to={`/badge/${encodeURIComponent(effectiveBadgeId)}`}
              style={{
                fontSize: '13px',
                fontWeight: 'bold',
                color: '#071936',
                textDecoration: 'underline',
              }}
            >
              Voir la fiche publique du badge ({effectiveBadgeId})
            </Link>
          )}
        </div>

        {/* Aperçu / Badge imprimable */}
        <div
          className="kanari-printable-badge"
          style={{
            width: '330px',
            background: 'linear-gradient(180deg, #071936 0%, #0d2b5c 100%)',
            borderRadius: '20px',
            border: '4px solid #d4af37',
            padding: '22px',
            color: '#ffffff',
            textAlign: 'center',
            boxShadow: '0 15px 35px rgba(7, 25, 54, 0.35)',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '12px',
              padding: '10px',
              width: '160px',
              margin: '0 auto 14px',
            }}
          >
            <img
              src="/logo-kanari.jpg"
              alt="Logo Kanari Service"
              style={{
                width: '100%',
                height: 'auto',
                display: 'block',
                objectFit: 'contain',
              }}
            />
          </div>

          <div
            style={{
              display: 'inline-block',
              backgroundColor: '#d4af37',
              color: '#071936',
              fontWeight: 'bold',
              fontSize: '12px',
              padding: '5px 16px',
              borderRadius: '20px',
              letterSpacing: '1px',
              marginBottom: '12px',
            }}
          >
            {(role || 'Membre Kanari').toUpperCase()}
          </div>

          <h3
            style={{
              margin: '6px 0 4px',
              fontSize: '21px',
              letterSpacing: '0.5px',
            }}
          >
            {(fullName || 'MEMBRE KANARI').toUpperCase()}
          </h3>
          <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#cbd5e1' }}>
            {category}
          </p>

          <div
            style={{
              background: '#ffffff',
              padding: '12px',
              borderRadius: '14px',
              display: 'inline-block',
              marginBottom: '16px',
            }}
          >
            <QRCodeCanvas
              id="kanari-qr-hidden"
              value={verificationUrl}
              size={145}
              level="H"
            />
          </div>

          <div
            style={{
              background: 'rgba(212, 175, 55, 0.15)',
              border: '1px dashed #d4af37',
              borderRadius: '10px',
              padding: '10px',
              marginBottom: '12px',
            }}
          >
            <div style={{ fontSize: '10px', color: '#facc15', letterSpacing: '1px' }}>
              CODE VALORISANT &amp; PARRAINAGE
            </div>
            <div
              style={{
                fontSize: '18px',
                fontWeight: 'bold',
                fontFamily: 'monospace',
                marginTop: '2px',
              }}
            >
              {promoCode}
            </div>
          </div>

          <div style={{ fontSize: '11px', color: '#94a3b8' }}>
            ID: {effectiveBadgeId} • kanarie.vercel.app
          </div>
        </div>
      </div>
    </div>
  );
}