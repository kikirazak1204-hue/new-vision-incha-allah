const NUMERO_KANARI_OFFICIEL = '+227 82012508';

const MODES_PAIEMENT_AUTORISES = new Set([
  'mobile_money',
  'nita',
  'mynita',
  'amanata',
  'z_cash',
  'airtel_money',
  'moov_money',
  'orange_money',
  'especes',
  'carte_bancaire',
  'virement_bancaire',
  'portefeuille',
]);

const LIBELLES_METHODES = {
  mobile_money: 'Mobile Money',
  nita: 'NITA',
  mynita: 'MyNita',
  amanata: 'AMANATA',
  z_cash: 'Z CASH',
  airtel_money: 'Airtel Money',
  moov_money: 'Moov Money',
  orange_money: 'Orange Money',
  especes: 'Espèces',
  carte_bancaire: 'Carte bancaire',
  virement_bancaire: 'Virement bancaire',
  portefeuille: 'Portefeuille Kanari',
};

function normaliserModePaiement(valeur) {
  if (!valeur || typeof valeur !== 'string') return '';
  const cleaned = valeur
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');

  const alias = {
    my_nita: 'mynita',
    zcash: 'z_cash',
    z_cash: 'z_cash',
    amana: 'amanata',
    amanata: 'amanata',
    amana_money: 'amanata',
    orange: 'orange_money',
    airtel: 'airtel_money',
    moov: 'moov_money',
    cash: 'especes',
    espece: 'especes',
    especes: 'especes',
    wallet: 'portefeuille',
  };

  return alias[cleaned] || cleaned;
}

function estModePaiementValide(valeur) {
  const code = normaliserModePaiement(valeur);
  return Boolean(code) && MODES_PAIEMENT_AUTORISES.has(code);
}

function formaterModePaiement(valeur) {
  const code = normaliserModePaiement(valeur);
  if (!code) return 'Non renseigné';
  return LIBELLES_METHODES[code] || valeur.trim().toUpperCase();
}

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

function construireDestinataireFournisseur(
  fournisseur,
  { isDepot = false, multiPartenaires = false } = {}
) {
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

  const methodeBrute = fournisseur?.methodePaiement || parsed.methodePaiement || '';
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
      nom: fournisseur?.nom || fournisseur?.raisonSociale || 'Partenaire',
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
  MODES_PAIEMENT_AUTORISES,
  LIBELLES_METHODES,
  normaliserModePaiement,
  estModePaiementValide,
  formaterModePaiement,
  extraireInfosDepuisDescription,
  construireDestinataireFournisseur,
  validerEtNormaliserMode,
};
