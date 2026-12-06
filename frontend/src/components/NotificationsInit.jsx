// ============================================================
// Fichier : frontend/src/components/NotificationsInit.jsx
// ============================================================

import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Volume2, VolumeX, Smartphone, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import {
  getNotifPrefs,
  saveNotifPrefs,
  requestSystemNotificationPermission,
  unlockNotificationAudioOnInteraction,
  playAppleChime,
  notifyMissionReceived,
  notifyProductAdded,
} from '../utils/smartNotifier';

export default function NotificationsInit() {
  const location = useLocation();
  const [prefs, setPrefs] = useState(() => getNotifPrefs());
  const [permission, setPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'default'
  );
  const [panelOpen, setPanelOpen] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    unlockNotificationAudioOnInteraction();

    const onToast = (e) => {
      setToast(e.detail);
    };
    const onPrefsChange = (e) => {
      setPrefs(e.detail);
    };
    const onMissionEvent = (e) => {
      if (e.detail) {
        notifyMissionReceived(e.detail);
      }
    };
    const onProductEvent = (e) => {
      const detail = e.detail || {};
      notifyProductAdded({
        ...detail,
        onBoutiquePage:
          detail.onBoutiquePage ?? location.pathname.startsWith('/produits'),
      });
    };

    window.addEventListener('kanari-toast', onToast);
    window.addEventListener('kanari-notif-prefs-change', onPrefsChange);
    window.addEventListener('kanari-mission-received', onMissionEvent);
    window.addEventListener('kanari-product-added', onProductEvent);

    return () => {
      window.removeEventListener('kanari-toast', onToast);
      window.removeEventListener('kanari-notif-prefs-change', onPrefsChange);
      window.removeEventListener('kanari-mission-received', onMissionEvent);
      window.removeEventListener('kanari-product-added', onProductEvent);
    };
  }, [location.pathname]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const handleEnableAll = async () => {
    const res = await requestSystemNotificationPermission();
    setPermission(res);
    const updated = saveNotifPrefs({ enabled: true, soundEnabled: true, vibrateEnabled: true });
    setPrefs(updated);
    playAppleChime({ soft: false });
  };

  const togglePref = (key) => {
    const updated = saveNotifPrefs({ [key]: !prefs[key] });
    setPrefs(updated);
    if (key === 'soundEnabled' && updated.soundEnabled) {
      playAppleChime({ soft: true });
    }
  };

  const handleTestMission = () => {
    notifyMissionReceived({
      missionId: 'TEST-101',
      titre: 'Dépannage électrique',
      quartier: 'Plateau, Niamey',
      montant: 15000,
    });
  };

  const handleTestProduct = () => {
    notifyProductAdded({
      productName: 'Disjoncteur 32A',
      onBoutiquePage: false,
    });
  };

  return (
    <>
      {toast && (
        <div className="fixed bottom-16 right-4 z-50 max-w-sm rounded-2xl border border-amber-400/40 bg-[#061A3A] p-3.5 text-white shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-black uppercase tracking-wide text-[#F2B632]">
                {toast.title}
              </p>
              <p className="mt-0.5 text-xs text-slate-200">{toast.body}</p>
              {toast.url && (
                <Link
                  to={toast.url}
                  onClick={() => setToast(null)}
                  className="mt-2 inline-block text-xs font-extrabold text-[#F2B632] underline"
                >
                  Ouvrir →
                </Link>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Fermer"
              className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
        {panelOpen && (
          <div className="w-72 rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-xs font-black text-[#061A3A]">Réglages Notifications</span>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={14} />
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span>État navigateur :</span>
                <span className="font-bold text-[#123D72]">{permission}</span>
              </div>

              {permission !== 'granted' && (
                <button
                  type="button"
                  onClick={handleEnableAll}
                  className="w-full rounded-xl bg-[#F2B632] px-3 py-2 font-black text-[#061A3A] hover:bg-[#e5a91f]"
                >
                  Activer les alertes &amp; le son
                </button>
              )}

              <button
                type="button"
                onClick={() => togglePref('soundEnabled')}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 font-semibold"
              >
                <span className="inline-flex items-center gap-2">
                  {prefs.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                  Carillon type Apple
                </span>
                <span className="font-bold">{prefs.soundEnabled ? 'Activé' : 'Coupé'}</span>
              </button>

              <button
                type="button"
                onClick={() => togglePref('vibrateEnabled')}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 font-semibold"
              >
                <span className="inline-flex items-center gap-2">
                  <Smartphone size={14} />
                  Vibration (missions)
                </span>
                <span className="font-bold">{prefs.vibrateEnabled ? 'Activée' : 'Désactivée'}</span>
              </button>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleTestMission}
                  className="rounded-lg bg-[#061A3A] px-2 py-1.5 text-[11px] font-bold text-[#F2B632]"
                >
                  Test Mission
                </button>
                <button
                  type="button"
                  onClick={handleTestProduct}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] font-bold text-[#061A3A]"
                >
                  Test Produit
                </button>
              </div>

              <p className="text-[11px] text-slate-500">
                Mode intelligent : les ajouts de produits sont regroupés et silencieux entre 22h et 6h.
              </p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setPanelOpen((o) => !o)}
          title="Notifications Kanari"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#061A3A] px-3.5 py-2 text-xs font-extrabold text-white shadow-lg transition hover:border-[#F2B632]"
        >
          {prefs.enabled && permission === 'granted' ? (
            <Bell size={15} className="text-[#F2B632]" />
          ) : (
            <BellOff size={15} className="text-amber-300" />
          )}
          <span>Notif</span>
        </button>
      </div>
    </>
  );
}