// ============================================================
// Fichier : frontend/src/utils/smartNotifier.js
// Son doux type Apple + vibration + anti-spam intelligent
// ============================================================

const STORAGE_PREFS_KEY = 'kanari_notif_prefs_v1';

const DEFAULT_PREFS = {
  enabled: true,
  soundEnabled: true,
  vibrateEnabled: true,
  quietStartHour: 22, // 22h
  quietEndHour: 6,    // 06h
};

let audioCtx = null;
let pendingProductCount = 0;
let productBatchTimer = null;
let lastAlertAt = 0;

export function getNotifPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_PREFS };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveNotifPrefs(partial) {
  const next = { ...getNotifPrefs(), ...partial };
  localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('kanari-notif-prefs-change', { detail: next }));
  return next;
}

function isQuietHours(prefs) {
  const h = new Date().getHours();
  const { quietStartHour: start, quietEndHour: end } = prefs;
  if (start === end) return false;
  if (start > end) {
    return h >= start || h < end;
  }
  return h >= start && h < end;
}

function ensureAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

// Débloque l'audio dès le premier clic/appui de l'utilisateur
export function unlockNotificationAudioOnInteraction() {
  if (typeof window === 'undefined') return;
  const unlock = () => {
    ensureAudioContext();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

// Carillon doux et clair façon alerte Apple (deux notes harmoniques avec fondu)
export function playAppleChime({ soft = false } = {}) {
  const prefs = getNotifPrefs();
  if (!prefs.enabled || !prefs.soundEnabled) return;

  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  const peak = soft ? 0.045 : 0.12;

  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
  masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
  masterGain.connect(ctx.destination);

  const notes = soft
    ? [{ freq: 880, start: 0, dur: 0.28 }]
    : [
        { freq: 880, start: 0, dur: 0.22 },     // La5
        { freq: 1174.66, start: 0.11, dur: 0.42 }, // Ré6
      ];

  notes.forEach(({ freq, start, dur }) => {
    const osc = ctx.createOscillator();
    const noteGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + start);

    noteGain.gain.setValueAtTime(0.0001, now + start);
    noteGain.gain.exponentialRampToValueAtTime(1, now + start + 0.012);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

    osc.connect(noteGain);
    noteGain.connect(masterGain);

    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  });
}

export function triggerVibration(pattern = [160, 70, 160]) {
  const prefs = getNotifPrefs();
  if (!prefs.enabled || !prefs.vibrateEnabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignorer si non supporté
    }
  }
}

export async function requestSystemNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return await Notification.requestPermission();
}

export function showSystemNotification({ title, body, tag, url = '/', silent = false }) {
  const prefs = getNotifPrefs();
  if (!prefs.enabled) return;
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    const n = new Notification(title, {
      body,
      tag,
      renotify: !silent,
      silent: silent || !prefs.soundEnabled,
      icon: '/icon-192.png',
    });
    n.onclick = () => {
      window.focus();
      if (url) window.location.assign(url);
      n.close();
    };
  } catch {
    // Fallback silencieux si bloqué par le contexte
  }
}

// 1. MISSION REÇUE : priorité haute, alerte immédiate + son + vibration
export function notifyMissionReceived({ missionId, titre, quartier, montant }) {
  const prefs = getNotifPrefs();
  const quiet = isQuietHours(prefs);

  if (!quiet) {
    playAppleChime({ soft: false });
    triggerVibration([180, 80, 180]);
  } else {
    triggerVibration([90]);
  }

  const details = [
    titre || 'Nouvelle mission assignée',
    quartier ? `Quartier : ${quartier}` : null,
    montant ? `${Number(montant).toLocaleString('fr-FR')} FCFA` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  const targetUrl = missionId ? `/suivi-commande/${missionId}` : '/dashboard-fournisseur';

  showSystemNotification({
    title: 'Nouvelle mission Kanari Service',
    body: details,
    tag: `mission-${missionId || Date.now()}`,
    url: targetUrl,
    silent: quiet,
  });

  window.dispatchEvent(
    new CustomEvent('kanari-toast', {
      detail: {
        type: 'mission',
        title: 'Nouvelle mission reçue',
        body: details,
        url: targetUrl,
      },
    })
  );
}

// 2. PRODUIT AJOUTÉ : intelligent, regroupé, sans déranger
export function notifyProductAdded({ productName, onBoutiquePage = false } = {}) {
  const prefs = getNotifPrefs();
  if (!prefs.enabled || isQuietHours(prefs)) return;

  pendingProductCount += 1;

  if (productBatchTimer) {
    clearTimeout(productBatchTimer);
  }

  // Attend 7 secondes pour regrouper plusieurs ajouts consécutifs
  productBatchTimer = setTimeout(() => {
    const count = pendingProductCount;
    pendingProductCount = 0;
    productBatchTimer = null;

    const now = Date.now();
    // Anti-spam : pas plus d'une alerte produit toutes les 20 secondes
    if (now - lastAlertAt < 20000) return;
    lastAlertAt = now;

    const message =
      count > 1
        ? `${count} nouveaux produits ajoutés au catalogue.`
        : productName
          ? `Nouveau produit ajouté : ${productName}`
          : 'Un nouveau produit a été ajouté au catalogue.';

    // Si l'utilisateur est déjà sur /produits, pas besoin de le déranger avec un son ou une popup système
    if (!onBoutiquePage) {
      playAppleChime({ soft: true });
      showSystemNotification({
        title: 'Nouveauté Boutique Kanari',
        body: message,
        tag: 'kanari-products-batch',
        url: '/produits',
        silent: true,
      });
    }

    window.dispatchEvent(
      new CustomEvent('kanari-toast', {
        detail: {
          type: 'product',
          title: 'Catalogue mis à jour',
          body: message,
          url: '/produits',
        },
      })
    );
  }, 7000);
}