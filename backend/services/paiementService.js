const { Op } = require('sequelize');
const Commande = require('../models/Commande');
const Reservation = require('../models/Reservation');
const Fournisseur = require('../models/Fournisseur');
const BonIntervention = require('../models/BonIntervention');
const Paiement = require('../models/Paiement');
const Solde = require('../models/Solde');
const PF = require('./portefeuilleService');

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

const MODES_DIRECTS = ['especes', 'direct_prestataire'];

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

class ErreurPaiement extends Error {
  constructor(status, message, code = 'ERREUR_PAIEMENT') {
    super(message);
    this.name = 'ErreurPaiement';
    this.status = Number(status) || 400;
    this.statusCode = this.status;
    this.code = code;
  }
}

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
    direct_prestataire: 'especes',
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
      nom: fournisseur?.nom || fournisseur?.nomEntreprise || fournisseur?.raisonSociale || 'Partenaire',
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
    throw new ErreurPaiement(400, 'Mode de paiement non pris en charge.', 'MODE_PAIEMENT_INVALIDE');
  }
  return modeNormalise;
}

function commissionDuBon(bon) {
  if (!bon) return 0;
  if (bon.montantCommission != null) return Number(bon.montantCommission) || 0;
  const total = Number(bon.montantFinal ?? 0);
  const taux = Number(bon.tauxCommissionApplique ?? 0);
  return Math.round((total * taux) / 100);
}

async function calculerDu({ commandeId, reservationId, depotMontant, typePaiement, user, t }) {
  if (depotMontant != null && depotMontant !== '') {
    const montant = Number(depotMontant);
    if (!Number.isFinite(montant) || montant <= 0) {
      throw new ErreurPaiement(400, 'Montant de dépôt invalide.');
    }
    return {
      typePaiement: 'DEPOT',
      montant,
      tauxCommission: 0,
      commission: 0,
      net: montant,
      fournisseurId: null,
      multiPartenaires: false,
      destinataire: construireDestinataireFournisseur(null, { isDepot: true }),
    };
  }

  if (commandeId) {
    const cmd = await Commande.findByPk(Number(commandeId), { transaction: t });
    if (!cmd) throw new ErreurPaiement(404, 'Commande introuvable.');
    if (user?.id && cmd.clientId && cmd.clientId !== user.id && user.role !== 'admin') {
      throw new ErreurPaiement(403, 'Accès refusé à cette commande.');
    }

    const typeNormalise = String(typePaiement || 'COMMANDE').toUpperCase();
    const isLivraison = typeNormalise === 'LIVRAISON';
    const montant = isLivraison
      ? Number(cmd.fraisLivraison || 0)
      : Number(cmd.montantTotal || 0);

    const taux = isLivraison ? 0 : Number(cmd.tauxCommissionSnapshot || 0);
    const commission = isLivraison
      ? 0
      : Number(cmd.montantCommissionSnapshot ?? Math.round((montant * taux) / 100));
    const net = Math.max(0, montant - commission);

    const fournisseur = cmd.fournisseurId
      ? await Fournisseur.findByPk(cmd.fournisseurId, { transaction: t })
      : null;

    return {
      typePaiement: isLivraison ? 'LIVRAISON' : 'COMMANDE',
      montant,
      tauxCommission: taux,
      commission,
      net,
      fournisseurId: cmd.fournisseurId || null,
      multiPartenaires: false,
      destinataire: construireDestinataireFournisseur(fournisseur, { isDepot: isLivraison }),
    };
  }

  if (reservationId) {
    const resa = await Reservation.findByPk(Number(reservationId), {
      include: [{ model: BonIntervention, as: 'bonIntervention', required: false }],
      transaction: t,
    });
    if (!resa) throw new ErreurPaiement(404, 'Mission introuvable.');
    if (user?.id && resa.clientId && resa.clientId !== user.id && user.role !== 'admin') {
      throw new ErreurPaiement(403, 'Accès refusé à cette mission.');
    }

    const bon = resa.bonIntervention;
    const montant = bon
      ? Number(
          bon.montantFinal ??
            Number(bon.montantMainOeuvre || 0) + Number(bon.montantPiecesOutils || 0)
        )
      : Number(resa.montantTotal || 0);

    const taux = Number(bon?.tauxCommissionApplique || 0);
    const commission = bon ? commissionDuBon(bon) : Math.round((montant * taux) / 100);
    const net = Math.max(0, montant - commission);

    const fournisseur = resa.fournisseurId
      ? await Fournisseur.findByPk(resa.fournisseurId, { transaction: t })
      : null;

    return {
      typePaiement: String(typePaiement || 'MISSION').toUpperCase(),
      montant,
      tauxCommission: taux,
      commission,
      net,
      fournisseurId: resa.fournisseurId || null,
      multiPartenaires: false,
      destinataire: construireDestinataireFournisseur(fournisseur),
    };
  }

  throw new ErreurPaiement(400, 'Cible de paiement manquante.');
}

async function appliquerStatut(paiement, statut, { motif = null } = {}, t) {
  const updates = { statut };
  if (motif !== undefined) updates.motif = motif;
  if (statut === 'valide') updates.confirmationDate = new Date();

  await paiement.update(updates, { transaction: t });

  const notifications = [];
  if (statut === 'valide') {
    if (paiement.typePaiement === 'DEPOT' && paiement.clientId && typeof PF?.crediterPortefeuille === 'function') {
      await PF.crediterPortefeuille(paiement.clientId, paiement.montant, paiement.id, t);
    }

    if (paiement.commandeId) {
      const cmd = await Commande.findByPk(paiement.commandeId, { transaction: t });
      if (cmd) {
        const paye = await Paiement.findOne({
          where: {
            commandeId: cmd.id,
            typePaiement: 'COMMANDE',
            statut: 'valide',
            id: { [Op.ne]: paiement.id },
          },
          transaction: t,
        });
        if (paiement.typePaiement === 'COMMANDE' || paye) {
          await cmd.update({ statutPaiement: 'paye' }, { transaction: t });
        }
      }
    }

    if (paiement.fournisseurId && paiement.typePaiement !== 'DEPOT') {
      const montantNet = Number(paiement.montantNet ?? paiement.montant ?? 0);
      const solde = await Solde.findOne({
        where: { fournisseurId: paiement.fournisseurId },
        transaction: t,
      });
      if (solde) {
        await solde.update(
          {
            solde: Number(solde.solde || 0) + montantNet,
            totalGagne: Number(solde.totalGagne || 0) + montantNet,
          },
          { transaction: t }
        );
      }
      notifications.push({
        fournisseurId: paiement.fournisseurId,
        title: 'Paiement validé',
        body: `Un paiement de ${montantNet} FCFA (${paiement.transactionId}) a été validé.`,
      });
    }
  }

  return { notifications };
}

async function notifierFournisseur(fournisseurId, title, body) {
  if (!fournisseurId) return;
  try {
    const f = await Fournisseur.findByPk(fournisseurId, { attributes: ['id', 'userId'] });
    if (!f?.userId) return;
    // Hook notification optionnel si un service FCM/Socket existe dans le projet
    console.log(`🔔 Notif fournisseur #${fournisseurId} (user #${f.userId}): ${title} — ${body}`);
  } catch (err) {
    console.error('⚠️ notifierFournisseur:', err.message);
  }
}

module.exports = {
  NUMERO_KANARI_OFFICIEL,
  MODES_PAIEMENT_AUTORISES,
  MODES_DIRECTS,
  LIBELLES_METHODES,
  ErreurPaiement,
  normaliserModePaiement,
  estModePaiementValide,
  formaterModePaiement,
  extraireInfosDepuisDescription,
  construireDestinataireFournisseur,
  validerEtNormaliserMode,
  commissionDuBon,
  calculerDu,
  appliquerStatut,
  notifierFournisseur,
};
