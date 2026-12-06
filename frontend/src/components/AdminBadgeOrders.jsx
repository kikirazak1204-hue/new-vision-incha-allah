import React, { useEffect, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';

const API_BASE_URL =
  import.meta.env?.VITE_API_URL ||
  process.env.REACT_APP_API_URL ||
  'https://incha-allah-v2.onrender.com';

export default function AdminBadgeOrders({ token }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL'); // ALL | UNPAID | PAID
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  const effectiveToken = token || localStorage.getItem('token') || '';

  const authHeaders = {
    'Content-Type': 'application/json',
    ...(effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {}),
  };

  const fetchOrders = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await fetch(`${API_BASE_URL}/api/badge-orders`, {
        headers: authHeaders,
      });
      const data = await response.json().catch(() => []);
      if (!response.ok) {
        throw new Error(
          data.message ||
            `Impossible de charger les commandes de badges (HTTP ${response.status}).`
        );
      }
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.orders)
          ? data.orders
          : [];
      setOrders(list);
    } catch (err) {
      setError(err.message || 'Erreur réseau.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [effectiveToken]);

  const handleMarkPaid = async (orderId) => {
    try {
      setUpdatingId(orderId);
      const response = await fetch(
        `${API_BASE_URL}/api/badge-orders/${orderId}/mark-paid`,
        {
          method: 'PATCH',
          headers: authHeaders,
        }
      );

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || 'Échec de la validation du paiement.');
      }

      const updatedOrder = data.order || data;

      setOrders((prev) =>
        prev.map((item) => (item.id === orderId ? updatedOrder : item))
      );

      if (selectedOrder?.id === orderId) {
        setSelectedOrder(updatedOrder);
      }
    } catch (err) {
      alert(err.message || 'Erreur lors de la mise à jour.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handlePrintSelected = (order) => {
    setSelectedOrder(order);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const filteredOrders = orders.filter((order) => {
    if (filter === 'PAID') return order.badgePaid === true;
    if (filter === 'UNPAID') return order.badgePaid === false;
    return true;
  });

  const baseOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://kanarie.vercel.app';

  const verificationUrl = selectedOrder
    ? `${baseOrigin}/badge/${encodeURIComponent(selectedOrder.kanariId)}`
    : '';

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1200px', margin: '0 auto' }}>
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .admin-printable-badge,
          .admin-printable-badge * {
            visibility: visible;
          }
          .admin-printable-badge {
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
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div>
          <h2 style={{ margin: 0, color: '#071936' }}>
            Administration — Commandes de Badges Kanari
          </h2>
          <p style={{ margin: '4px 0 0', color: '#475569', fontSize: '14px' }}>
            Valide les paiements reçus et imprime les badges officiels prêts au retrait.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { key: 'ALL', label: `Toutes (${orders.length})` },
            {
              key: 'UNPAID',
              label: `Non payées (${orders.filter((o) => !o.badgePaid).length})`,
            },
            {
              key: 'PAID',
              label: `Payées (${orders.filter((o) => o.badgePaid).length})`,
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid #071936',
                backgroundColor: filter === tab.key ? '#071936' : '#ffffff',
                color: filter === tab.key ? '#facc15' : '#071936',
                fontWeight: 'bold',
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}

          <button
            type="button"
            onClick={fetchOrders}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              cursor: 'pointer',
            }}
          >
            Actualiser
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            padding: '12px',
            backgroundColor: '#fee2e2',
            color: '#991b1b',
            borderRadius: '8px',
            marginBottom: '1rem',
          }}
        >
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem', alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 650px', overflowX: 'auto' }}>
          {loading ? (
            <p>Chargement des commandes...</p>
          ) : filteredOrders.length === 0 ? (
            <p style={{ color: '#64748b' }}>Aucune commande dans cette catégorie.</p>
          ) : (
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                backgroundColor: '#ffffff',
                borderRadius: '10px',
                overflow: 'hidden',
                boxShadow: '0 2px 10px rgba(0,0,0,0.06)',
              }}
            >
              <thead>
                <tr style={{ backgroundColor: '#071936', color: '#ffffff', textAlign: 'left' }}>
                  <th style={{ padding: '12px' }}>ID Kanari</th>
                  <th style={{ padding: '12px' }}>Titulaire &amp; Rôle</th>
                  <th style={{ padding: '12px' }}>Support</th>
                  <th style={{ padding: '12px' }}>Paiement</th>
                  <th style={{ padding: '12px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => setSelectedOrder(order)}
                    style={{
                      borderBottom: '1px solid #e2e8f0',
                      backgroundColor:
                        selectedOrder?.id === order.id ? '#fefce8' : '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <td style={{ padding: '12px', fontFamily: 'monospace', fontWeight: 'bold' }}>
                      {order.kanariId}
                      <div style={{ fontSize: '11px', color: '#64748b' }}>
                        Code : {order.promoCode}
                      </div>
                    </td>

                    <td style={{ padding: '12px' }}>
                      <strong>{order.fullName}</strong>
                      <div style={{ fontSize: '12px', color: '#475569' }}>
                        {order.badgeRole || 'Partenaire Certifié'} — {order.category}
                      </div>
                    </td>

                    <td style={{ padding: '12px', fontSize: '13px' }}>
                      {order.supportType}
                      {order.amount > 0 && (
                        <div style={{ fontWeight: 'bold', color: '#071936' }}>
                          {order.amount} FCFA
                        </div>
                      )}
                    </td>

                    <td style={{ padding: '12px' }}>
                      {order.badgePaid ? (
                        <span
                          style={{
                            padding: '4px 10px',
                            borderRadius: '999px',
                            backgroundColor: '#dcfce7',
                            color: '#166534',
                            fontSize: '12px',
                            fontWeight: 'bold',
                          }}
                        >
                          Payé
                        </span>
                      ) : (
                        <span
                          style={{
                            padding: '4px 10px',
                            borderRadius: '999px',
                            backgroundColor: '#fef3c7',
                            color: '#92400e',
                            fontSize: '12px',
                            fontWeight: 'bold',
                          }}
                        >
                          En attente
                        </span>
                      )}
                    </td>

                    <td
                      style={{ padding: '12px' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {!order.badgePaid && (
                          <button
                            type="button"
                            disabled={updatingId === order.id}
                            onClick={() => handleMarkPaid(order.id)}
                            style={{
                              padding: '7px 12px',
                              borderRadius: '6px',
                              border: 'none',
                              backgroundColor: '#16a34a',
                              color: '#ffffff',
                              fontWeight: 'bold',
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            {updatingId === order.id
                              ? 'Validation...'
                              : 'Valider paiement'}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={!order.badgePaid}
                          onClick={() => handlePrintSelected(order)}
                          style={{
                            padding: '7px 12px',
                            borderRadius: '6px',
                            border: 'none',
                            backgroundColor: order.badgePaid ? '#d4af37' : '#cbd5e1',
                            color: order.badgePaid ? '#071936' : '#64748b',
                            fontWeight: 'bold',
                            fontSize: '12px',
                            cursor: order.badgePaid ? 'pointer' : 'not-allowed',
                          }}
                        >
                          Imprimer
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div style={{ flex: '0 0 340px' }}>
          <h3 style={{ marginTop: 0, color: '#071936' }}>Aperçu d&apos;impression</h3>

          {!selectedOrder ? (
            <div
              style={{
                padding: '2rem',
                border: '2px dashed #cbd5e1',
                borderRadius: '16px',
                textAlign: 'center',
                color: '#64748b',
              }}
            >
              Clique sur une ligne du tableau pour prévisualiser ou imprimer le badge.
            </div>
          ) : (
            <>
              <div
                className="admin-printable-badge"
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
                    style={{ width: '100%', height: 'auto', display: 'block', objectFit: 'contain' }}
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
                  {(selectedOrder.badgeRole || 'Partenaire Certifié').toUpperCase()}
                </div>

                <h3 style={{ margin: '6px 0 4px', fontSize: '21px', letterSpacing: '0.5px' }}>
                  {(selectedOrder.fullName || '').toUpperCase()}
                </h3>
                <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#cbd5e1' }}>
                  {selectedOrder.category}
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
                  <QRCodeCanvas value={verificationUrl} size={145} level="H" />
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
                    {selectedOrder.promoCode}
                  </div>
                </div>

                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  ID: {selectedOrder.kanariId} • kanarie.vercel.app
                </div>
              </div>

              <button
                type="button"
                disabled={!selectedOrder.badgePaid}
                onClick={() => handlePrintSelected(selectedOrder)}
                style={{
                  width: '330px',
                  marginTop: '14px',
                  padding: '14px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: selectedOrder.badgePaid ? '#d4af37' : '#cbd5e1',
                  color: selectedOrder.badgePaid ? '#071936' : '#64748b',
                  fontWeight: 'bold',
                  fontSize: '15px',
                  cursor: selectedOrder.badgePaid ? 'pointer' : 'not-allowed',
                }}
              >
                {selectedOrder.badgePaid
                  ? 'Imprimer ce badge maintenant'
                  : 'Paiement requis avant impression'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}