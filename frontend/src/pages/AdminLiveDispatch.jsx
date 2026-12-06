import React, { useState, useEffect } from 'react';
import PartnerDispatchView from '../components/PartnerDispatchView';

const API_BASE =
  import.meta.env?.VITE_API_URL || 'https://newvision-backend.onrender.com';

function getAuthHeaders() {
  const token =
    localStorage.getItem('token') || sessionStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function extractArray(payload, keys = []) {
  if (Array.isArray(payload)) return payload;
  for (const key of keys) {
    if (Array.isArray(payload?.[key])) return payload[key];
  }
  return [];
}

export default function AdminLiveDispatch({
  missions: propMissions,
  orders: propOrders,
  services: propServices,
  onAssignMission,
  onAssignOrder,
}) {
  const [partners, setPartners] = useState([]);
  const [missions, setMissions] = useState(
    Array.isArray(propMissions) ? propMissions : []
  );
  const [orders, setOrders] = useState(
    Array.isArray(propOrders) ? propOrders : []
  );
  const [services, setServices] = useState(
    Array.isArray(propServices) ? propServices : []
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (Array.isArray(propMissions)) setMissions(propMissions);
  }, [propMissions]);

  useEffect(() => {
    if (Array.isArray(propOrders)) setOrders(propOrders);
  }, [propOrders]);

  useEffect(() => {
    if (Array.isArray(propServices)) setServices(propServices);
  }, [propServices]);

  useEffect(() => {
    let active = true;

    const loadDispatchData = async () => {
      setLoading(true);
      setErrorMsg('');

      try {
        const headers = getAuthHeaders();

        // 1. Chargement des partenaires via la route dédiée dispatch (avec repli /api/fournisseurs)
        let partnersRes = await fetch(`${API_BASE}/api/fournisseurs/dispatch`, {
          headers,
        });
        if (partnersRes.status === 404) {
          partnersRes = await fetch(`${API_BASE}/api/fournisseurs`, {
            headers,
          });
        }

        const partnersData = await partnersRes.json().catch(() => ({}));
        if (!active) return;

        if (!partnersRes.ok) {
          throw new Error(
            partnersData?.message ||
              `Erreur chargement partenaires (HTTP ${partnersRes.status})`
          );
        }

        const partnerList = extractArray(partnersData, [
          'partners',
          'fournisseurs',
          'data',
        ]);
        setPartners(partnerList);

        // 2. Chargement optionnel des services si non fournis en prop
        if (!Array.isArray(propServices) || propServices.length === 0) {
          try {
            const srvRes = await fetch(`${API_BASE}/api/services`, { headers });
            if (srvRes.ok) {
              const srvData = await srvRes.json().catch(() => ({}));
              if (active) {
                setServices(extractArray(srvData, ['services', 'data']));
              }
            }
          } catch {
            // Ignorer si l'endpoint services est indisponible
          }
        }

        // 3. Chargement optionnel des missions et commandes si non fournis en prop
        if (!Array.isArray(propMissions) || propMissions.length === 0) {
          try {
            const misRes = await fetch(`${API_BASE}/api/missions`, { headers });
            if (misRes.ok) {
              const misData = await misRes.json().catch(() => ({}));
              if (active) {
                setMissions(extractArray(misData, ['missions', 'data']));
              }
            }
          } catch {
            // Ignorer si l'endpoint missions est indisponible
          }
        }

        if (!Array.isArray(propOrders) || propOrders.length === 0) {
          try {
            const ordRes = await fetch(`${API_BASE}/api/commandes`, { headers });
            if (ordRes.ok) {
              const ordData = await ordRes.json().catch(() => ({}));
              if (active) {
                setOrders(extractArray(ordData, ['commandes', 'orders', 'data']));
              }
            }
          } catch {
            // Ignorer si l'endpoint commandes est indisponible
          }
        }
      } catch (err) {
        if (active) {
          setErrorMsg(
            err.message || 'Impossible de charger les données de dispatch.'
          );
          setPartners([]);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadDispatchData();
    return () => {
      active = false;
    };
  }, [propMissions, propOrders, propServices]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-bold text-slate-600">
        Chargement des partenaires et de la carte de dispatch...
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-bold text-rose-800">
        {errorMsg}
      </div>
    );
  }

  return (
    <PartnerDispatchView
      partners={partners}
      missions={missions}
      orders={orders}
      services={services}
      onAssignMission={onAssignMission}
      onAssignOrder={onAssignOrder}
    />
  );
}