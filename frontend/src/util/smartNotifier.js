// ============================================================
// Fichier : frontend/src/utils/smartNotifier.js
// ============================================================

const PREFS_KEY = 'kanari_notif_prefs_v1';
const DEFAULT_PREFS = {
  enabled: true,
  soundEnabled: true,
  vibrateEnabled: true,
  quietStartHour: 22,
  quietEndHour: 6,
};

let audioCtx = null;
let lastProductAlertAt = 0;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockNotificationAudioOnInteraction() {
  if (typeof window === 'undefined') return;
  const unlock = () => {
    getAudioContext();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

export function getNotifPrefs() {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return { ...DEFAULT_PREFS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveNotifPrefs(partial = {}) {
  const updated = { ...getNotifPrefs(), ...partial };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('kanari-notif-prefs-change', { detail: updated }));
    } catch {
      // Ignore les erreurs de stockage
    }
  }
  return updated;
}

export async function requestSystemNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'default';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function isQuietHours(prefs = getNotifPrefs()) {
  const hour = new Date().getHours();
  const start = Number(prefs.quietStartHour ?? 22);
  const end = Number(prefs.quietEndHour ?? 6);
  if (start === end) return false;
  if (start > end) {
    return hour >= start || hour < end;
  }
  return hour >= start && hour < end;
}

export function playAppleChime({ soft = false } = {}) {
  const prefs = getNotifPrefs();
  if (!prefs.enabled || !prefs.soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = soft ? [587.33, 880] : [523.25, 659.25, 783.99, 1046.5];
  const peak = soft ? 0.05 : 0.11;

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const startAt = now + idx * 0.08;
    const duration = soft ? 0.22 : 0.32;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startAt);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startAt);
    osc.stop(startAt + duration + 0.02);
  });
}

function triggerVibration(pattern = [160, 80, 160]) {
  const prefs = getNotifPrefs();
  if (!prefs.enabled || !prefs.vibrateEnabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore si bloqué par le navigateur
    }
  }
}

function emitToast({ title, body, url = null }) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('kanari-toast', {
      detail: { title, body, url },
    })
  );
}

function showSystemNotification({ title, body, url = null }) {
  const prefs = getNotifPrefs();
  if (!prefs.enabled) return;
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    const notif = new Notification(title, {
      body,
      icon: '/logo-kanari.jpg',
    });
    if (url) {
      notif.onclick = () => {
        window.focus();
        window.location.assign(url);
      };
    }
  } catch {
    // Ignore si le navigateur bloque la notification système
  }
}

export function notifyMissionReceived({
  missionId = '',
  titre = 'Nouvelle mission',
  quartier = 'Niamey',
  montant = null,
} = {}) {
  const prefs = getNotifPrefs();
  if (!prefs.enabled) return;

  const amountText =
    montant !== null && montant !== undefined && montant !== ''
      ? ` • ${Number(montant).toLocaleString('fr-FR')} FCFA`
      : '';
  const title = `Mission Kanari${missionId ? ` #${missionId}` : ''}`;
  const body = `${titre} — ${quartier}${amountText}`;
  const url = missionId ? `/missions/${missionId}` : '/missions';

  emitToast({ title, body, url });
  if (!isQuietHours(prefs)) {
    playAppleChime({ soft: false });
    triggerVibration([200, 100, 200]);
  }
  showSystemNotification({ title, body, url });
}

export function notifyProductAdded({
  productName = 'Nouveau produit',
  onBoutiquePage = false,
} = {}) {
  const prefs = getNotifPrefs();
  if (!prefs.enabled) return;

  const now = Date.now();
  if (now - lastProductAlertAt < 20000) return;

  setTimeout(() => {
    const currentPrefs = getNotifPrefs();
    if (!currentPrefs.enabled) return;

    const afterWait = Date.now();
    if (afterWait - lastProductAlertAt < 20000) return;
    lastProductAlertAt = afterWait;

    const title = 'Nouveau produit Kanari';
    const body = `${productName} vient d'être ajouté au catalogue.`;
    const url = '/produits';

    emitToast({ title, body, url });
    if (!onBoutiquePage && !isQuietHours(currentPrefs)) {
      playAppleChime({ soft: true });
      showSystemNotification({ title, body, url });
    }
  }, 7000);
}