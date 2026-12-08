import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';

const PanierContext = createContext(null);

export const usePanier = () => {
  const ctx = useContext(PanierContext);
  if (!ctx) {
    throw new Error('usePanier doit être utilisé à l’intérieur de PanierProvider');
  }
  return ctx;
};

function getItemKey(item) {
  if (!item) return '';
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
  return String(raw).trim().toLowerCase();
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
  const nom = item?.nom || item?.name || item?.titre || item?.title || item?.code || 'Article Kanari';

  return {
    ...item,
    cartKey: key,
    id: item?.id ?? item?._id ?? key,
    nom,
    prix,
    quantite,
  };
}

export const PanierProvider = ({ children }) => {
  const [panier, setPanier] = useState(() => {
    try {
      const savedPanier =
        localStorage.getItem('monPanier') ?? localStorage.getItem('panier');
      if (!savedPanier) return [];
      const parsed = JSON.parse(savedPanier);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(normalizeCartItem).filter((it) => Boolean(it.cartKey));
    } catch (error) {
      console.error('Erreur lors de la lecture du panier:', error);
      return [];
    }
  });

  useEffect(() => {
    try {
      const serialized = JSON.stringify(panier);
      localStorage.setItem('monPanier', serialized);
      localStorage.setItem('panier', serialized);
    } catch (error) {
      console.error('Erreur lors de la sauvegarde du panier:', error);
    }
  }, [panier]);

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