import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from 'react';

const PanierContext = createContext(null);

export const usePanier = () => {
  const ctx = useContext(PanierContext);
  if (!ctx) {
    throw new Error('usePanier doit être utilisé à l’intérieur de PanierProvider');
  }
  return ctx;
};

function getCurrentScopeKey() {
  try {
    const rawUser =
      localStorage.getItem('user') ||
      localStorage.getItem('utilisateur') ||
      localStorage.getItem('currentUser') ||
      localStorage.getItem('kanari_user');

    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      const scopeId =
        parsed?.id ||
        parsed?._id ||
        parsed?.userId ||
        parsed?.email ||
        parsed?.telephone;
      if (scopeId) {
        return `user_${String(scopeId).trim().toLowerCase()}`;
      }
    }
  } catch {
    // Fallback invité
  }

  let guestId = localStorage.getItem('kanari_guest_id');
  if (!guestId) {
    guestId = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    try {
      localStorage.setItem('kanari_guest_id', guestId);
    } catch {
      // Ignorer si stockage bloqué
    }
  }
  return guestId;
}

function getStorageKey(scopeKey) {
  return `kanari_panier_${scopeKey}`;
}

function getItemKey(item) {
  if (!item) return '';
  const vendorPart = String(
    item.vendeurId ??
      item.boutiqueId ??
      item.prestataireId ??
      item.ownerId ??
      ''
  )
    .trim()
    .toLowerCase();

  const raw =
    item.cartKey ??
    item.id ??
    item._id ??
    item.produitId ??
    item.serviceId ??
    item.code ??
    item.sku ??
    item.nom ??
    item.name ??
    '';

  const baseKey = String(raw).trim().toLowerCase();
  if (!baseKey) return '';
  return vendorPart ? `${vendorPart}::${baseKey}` : baseKey;
}

function normalizePrice(item) {
  const raw =
    item?.prix ??
    item?.prixUnitaire ??
    item?.price ??
    item?.montant ??
    item?.tarif ??
    0;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function normalizeQuantity(item) {
  const raw = item?.quantite ?? item?.qte ?? item?.qty ?? item?.quantity ?? 1;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 1 ? Math.floor(num) : 1;
}

function normalizeCartItem(item) {
  const key = getItemKey(item);
  const prix = normalizePrice(item);
  const quantite = normalizeQuantity(item);
  const nom =
    item?.nom ||
    item?.name ||
    item?.titre ||
    item?.title ||
    item?.code ||
    'Article Kanari';

  return {
    ...item,
    cartKey: key,
    id: item?.id ?? item?._id ?? key,
    nom,
    prix,
    quantite,
  };
}

function readScopedCart(storageKey) {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeCartItem).filter((it) => Boolean(it.cartKey));
  } catch (error) {
    console.error('Erreur lors de la lecture du panier:', error);
    return [];
  }
}

export const PanierProvider = ({ children }) => {
  const [scopeKey, setScopeKey] = useState(() => getCurrentScopeKey());
  const storageKey = useMemo(() => getStorageKey(scopeKey), [scopeKey]);

  const [panier, setPanier] = useState(() => readScopedCart(storageKey));

  // Synchronise le panier si l'utilisateur change de compte dans le même onglet ou un autre
  useEffect(() => {
    const syncScope = () => {
      const nextScope = getCurrentScopeKey();
      setScopeKey((prev) => {
        if (prev !== nextScope) {
          setPanier(readScopedCart(getStorageKey(nextScope)));
          return nextScope;
        }
        return prev;
      });
    };

    window.addEventListener('storage', syncScope);
    window.addEventListener('focus', syncScope);
    return () => {
      window.removeEventListener('storage', syncScope);
      window.removeEventListener('focus', syncScope);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(panier));
    } catch (error) {
      console.error('Erreur lors de la sauvegarde du panier:', error);
    }
  }, [panier, storageKey]);

  const totalPanier = useMemo(() => {
    return panier.reduce((total, item) => {
      return total + normalizePrice(item) * normalizeQuantity(item);
    }, 0);
  }, [panier]);

  const nombreArticles = useMemo(() => {
    return panier.reduce((count, item) => count + normalizeQuantity(item), 0);
  }, [panier]);

  const ajouterAuPanier = useCallback((produit) => {
    if (!produit) return;
    const normalizedIncoming = normalizeCartItem(produit);
    if (!normalizedIncoming.cartKey) return;

    setPanier((prevPanier) => {
      const index = prevPanier.findIndex(
        (item) => getItemKey(item) === normalizedIncoming.cartKey
      );

      if (index !== -1) {
        return prevPanier.map((item, idx) => {
          if (idx !== index) return item;
          const currentQty = normalizeQuantity(item);
          const addedQty = normalizeQuantity(normalizedIncoming);
          return {
            ...item,
            ...normalizedIncoming,
            nom:
              normalizedIncoming.nom && normalizedIncoming.nom !== 'Article Kanari'
                ? normalizedIncoming.nom
                : item.nom,
            prix:
              normalizePrice(normalizedIncoming) > 0
                ? normalizePrice(normalizedIncoming)
                : normalizePrice(item),
            quantite: currentQty + addedQty,
          };
        });
      }

      return [...prevPanier, normalizedIncoming];
    });
  }, []);

  const modifierQuantite = useCallback((id, nouvelleQuantite) => {
    const qty = Number(nouvelleQuantite);
    if (!Number.isFinite(qty) || qty < 1) return;
    const targetKey = String(id ?? '').trim().toLowerCase();

    setPanier((prevPanier) =>
      prevPanier.map((item) => {
        const itemKey = getItemKey(item);
        const matches =
          itemKey === targetKey ||
          String(item.cartKey) === targetKey ||
          String(item.id) === String(id) ||
          String(item._id) === String(id);
        return matches ? { ...item, quantite: Math.floor(qty) } : item;
      })
    );
  }, []);

  const retirerDuPanier = useCallback((id) => {
    const targetKey = String(id ?? '').trim().toLowerCase();
    setPanier((prevPanier) =>
      prevPanier.filter((item) => {
        const itemKey = getItemKey(item);
        return (
          itemKey !== targetKey &&
          String(item.cartKey) !== targetKey &&
          String(item.id) !== String(id) &&
          String(item._id) !== String(id)
        );
      })
    );
  }, []);

  const viderPanier = useCallback(() => {
    setPanier([]);
  }, []);

  const value = useMemo(
    () => ({
      panier,
      totalPanier,
      nombreArticles,
      ajouterAuPanier,
      modifierQuantite,
      retirerDuPanier,
      viderPanier,
    }),
    [
      panier,
      totalPanier,
      nombreArticles,
      ajouterAuPanier,
      modifierQuantite,
      retirerDuPanier,
      viderPanier,
    ]
  );

  return (
    <PanierContext.Provider value={value}>
      {children}
    </PanierContext.Provider>
  );
};