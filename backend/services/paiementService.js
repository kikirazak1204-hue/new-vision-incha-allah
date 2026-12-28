const {
  normaliserModePaiement,
  estModePaiementValide,
  formaterModePaiement,
} = require('../utils/moyensPaiement');

const NUMERO_KANARI_OFFICIEL = '+227 82012508';

function extraireInfosDepuisDescription(description = '') {
  if (!description || typeof description !== 'string') {
    return { methodePaiement: '', numeroPaiement: '', devisePaiement: 'FCFA' };
  }

  const lower = description.toLowerCase();
  let methodePaiement = '';
  if (lower.includes('z cash') || lower.includes('z_cash') || lower.includes('zcash')) {
    methodePaiement = 'z_cash';
  } else if (lower.includes('mynita') || lower.includes('my nita')) {
    methodePaiement = 'mynita';
  } else if (lower.includes('nita')) {
    methodePaiement = 'nita';
  } else if (lower.includes('amanata') || lower.includes('amana')) {
    methodePaiement = 'amanata';
  } else if (lower.includes('orange')) {
    methodePaiement = 'orange_money';
  } else if (lower.includes('airtel')) {
    methodePaiement = 'airtel_money';
  } else if (lower.includes('moov')) {
    methodePaiement = 'moov_money';
  }

  const telMatch = description.match(/(\+?\d[\d\s-]{6,18}\d)/);
  const numeroPaiement = telMatch ? telMatch[1].trim() : '';
  const devisePaiement = lower.includes('usd') ? 'USD' : 'FCFA';

  return { methodePaiement, numeroPaiement, devisePaiement };
}

function construireDestinataireFournisseur(fournisseur, { isDepot = false, multiPartenaires = false } = {}) {
  if (isDepot) {
    return {
      nom: 'Kanari Service (Compte officiel)',
      numeroPaiement: NUMERO_KANARI_OFFICIEL,
      methodePaiement: 'mobile_money',
      modeLibelle: 'Mobile Money / Dépôt Kanari',
      devisePaiement: 'FCFA',
      source: 'plateforme',
    };
  }

  if (multiPartenaires) {
    return {
      nom: 'Kanari Service (Commande multi-partenaires)',
      numeroPaiement: NUMERO_KANARI_OFFICIEL,
      methodePaiement: 'mobile_money',
      modeLibelle: 'Compte central Kanari',
      devisePaiement: 'FCFA',
      source: 'multi',
    };
  }

  const parsed = extraireInfosDepuisDescription(fournisseur?.description || '');
  const numeroBrut =
    fournisseur?.numeroPaiement ||
    fournisseur?.telephone ||
    parsed.numeroPaiement ||
    '';

  const methodeBrute =
    fournisseur?.methodePaiement ||
    parsed.methodePaiement ||
    '';
  const methodeNormalisee = normaliserModePaiement(methodeBrute);
  const devise = (
    fournisseur?.devisePaiement ||
    parsed.devisePaiement ||
    'FCFA'
  )
    .toString()
    .trim()
    .toUpperCase();

  if (numeroBrut && String(numeroBrut).trim()) {
    return {
      nom:
        fournisseur?.nom ||
        fournisseur?.raisonSociale ||
        'Partenaire',
      numeroPaiement: String(numeroBrut).trim(),
      methodePaiement: methodeNormalisee || '',
      modeLibelle: formaterModePaiement(methodeNormalisee || methodeBrute),
      devisePaiement: devise || 'FCFA',
      source: 'partenaire',
    };
  }

  return {
    nom: 'Kanari Service (Secours — numéro partenaire non renseigné)',
    numeroPaiement: NUMERO_KANARI_OFFICIEL,
    methodePaiement: methodeNormalisee || '',
    modeLibelle: methodeNormalisee ? formaterModePaiement(methodeNormalisee) : 'Non renseigné',
    devisePaiement: devise || 'FCFA',
    source: 'fallback',
  };
}

function validerEtNormaliserMode(modeInput) {
  const modeNormalise = normaliserModePaiement(modeInput || 'mobile_money');
  if (!estModePaiementValide(modeNormalise)) {
    const err = new Error('Mode de paiement non pris en charge.');
    err.statusCode = 400;
    err.code = 'MODE_PAIEMENT_INVALIDE';
    throw err;
  }
  return modeNormalise;
}

module.exports = {
  NUMERO_KANARI_OFFICIEL,
  extraireInfosDepuisDescription,
  construireDestinataireFournisseur,
  validerEtNormaliserMode,
};
