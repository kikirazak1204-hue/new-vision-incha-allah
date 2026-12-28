const { Op } = require('sequelize');
const { v4: uuidv4 } = require('uuid');
const sequelize = require('../config/database');
const Paiement = require('../models/Paiement');
const Commande = require('../models/Commande');
const Reservation = require('../models/Reservation');
const Fournisseur = require('../models/Fournisseur');
const BonIntervention = require('../models/BonIntervention');
const Solde = require('../models/Solde');
const PaiementPart = require('../models/PaiementPart');
const PF = require('../services/portefeuilleService');
const {
    ErreurPaiement,
    calculerDu,
    appliquerStatut,
    notifierFournisseur,
    commissionDuBon,
    MODES_DIRECTS,
} = require('../services/paiementService');

const MODES_AUTORISES = new Set([
    'mobile_money',
    'carte_bancaire',
    'depot_kanari',
    'especes',
    'orange_money',
    'moov_money',
    'airtel_money',
    'amanata',
    'mynita',
    'nita',
    'z_cash',
    'virement_bancaire',
    'portefeuille',
]);

const LIBELLES_MODE = {
    nita: 'NITA',
    z_cash: 'Z CASH',
    mynita: 'MyNita',
    amanata: 'Amanata',
    airtel_money: 'Airtel Money',
    moov_money: 'Moov Money',
    orange_money: 'Orange Money',
    especes: 'Espèces',
    mobile_money: 'Mobile Money',
    carte_bancaire: 'Carte bancaire',
    depot_kanari: 'Dépôt Kanari',
    virement_bancaire: 'Virement bancaire',
    portefeuille: 'Portefeuille Kanari',
};

const normaliserModePaiement = (mode, fallback = null) => {
    const raw = mode ?? fallback;
    if (!raw) return null;
    const val = String(raw).trim().toLowerCase().replace(/\s+/g, '_');
    if (!val) return null;
    if (val === 'direct_prestataire') return 'especes';
    if (val === 'my_nita') return 'mynita';
    if (val === 'zcash') return 'z_cash';
    if (val === 'amana' || val === 'amana_money') return 'amanata';
    if (val === 'especes' || val === 'espèces') return 'especes';
    return MODES_AUTORISES.has(val) ? val : val;
};

const estModeDirect = (mode) => {
    if (!mode) return false;
    if (Array.isArray(MODES_DIRECTS)) return MODES_DIRECTS.includes(mode);
    if (MODES_DIRECTS instanceof Set) return MODES_DIRECTS.has(mode);
    return mode === 'especes';
};

const modesDirectsListe = () => {
    if (Array.isArray(MODES_DIRECTS)) return MODES_DIRECTS;
    if (MODES_DIRECTS instanceof Set) return Array.from(MODES_DIRECTS);
    return ['especes'];
};

const appelerCalculerDu = async (params) => {
    if (typeof calculerDu === 'function') {
        return calculerDu(params);
    }
    const service = require('../services/paiementService');
    const fn = service.calculerDu || service.calculerMontantDu;
    if (typeof fn !== 'function') {
        throw new Error('calculerDu est introuvable dans services/paiementService.js');
    }
    return fn(params);
};

const hasAdminAccess = (user) => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    return Boolean(user.roleAdmin || user.habilitationAdmin);
};

const reponseErreur = (res, error, contexte) => {
    if (typeof ErreurPaiement === 'function' && error instanceof ErreurPaiement) {
        const status = Number(error.status ?? error.statusCode) || 400;
        return res.status(status).json({
            success: false,
            message: error.message,
            code: error.code,
        });
    }
    if (error?.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({
            success: false,
            message: 'Cette référence de paiement a déjà été enregistrée.',
        });
    }
    if (error?.name === 'SequelizeValidationError') {
        const msg = error.errors?.[0]?.message || 'Données de paiement invalides.';
        return res.status(400).json({ success: false, message: msg });
    }
    if (error?.name === 'SequelizeDatabaseError') {
        console.error(`❌ SQL ${contexte}:`, error.parent?.sqlMessage || error.message);
        return res.status(400).json({
            success: false,
            message: 'Erreur de base de données lors de l’enregistrement du paiement.',
        });
    }
    console.error(`❌ Erreur ${contexte}:`, error);
    return res.status(500).json({
        success: false,
        message: 'Erreur serveur.',
        detail: error?.message,
    });
};

const paiementExistant = (commandeId, reservationId, typePaiement, t) =>
    Paiement.findOne({
        where: {
            ...(commandeId
                ? { commandeId: Number(commandeId) }
                : { reservationId: Number(reservationId) }),
            typePaiement,
            statut: { [Op.in]: ['en_attente', 'valide'] },
        },
        transaction: t,
    });

const verifierCommandeAvantPaiement = async (commandeId, t) => {
    if (!commandeId) return null;
    const cmd = await Commande.findByPk(Number(commandeId), { transaction: t });
    if (!cmd) throw new ErreurPaiement(404, 'Commande introuvable.');
    return cmd;
};

const INCLUDES = [
    { model: Commande, as: 'commande', required: false },
    { model: Reservation, as: 'reservation', required: false },
];

exports.getPaiementsClient = async (req, res) => {
    try {
        if (!req.user?.id) throw new ErreurPaiement(401, 'Non autorisé.');
        const paiements = await Paiement.findAll({
            where: { clientId: req.user.id },
            include: INCLUDES,
            order: [['createdAt', 'DESC']],
        });
        return res.status(200).json({ success: true, data: paiements });
    } catch (e) {
        return reponseErreur(res, e, 'getPaiementsClient');
    }
};

exports.getAllPaiements = async (req, res) => {
    try {
        const where = {};
        if (req.query.statut) where.statut = req.query.statut;
        if (req.query.typePaiement) where.typePaiement = req.query.typePaiement;
        const limit = Math.min(Number(req.query.limit) || 200, 500);

        const paiements = await Paiement.findAll({
            where,
            include: INCLUDES,
            order: [['createdAt', 'DESC']],
            limit,
        });
        return res.status(200).json({ success: true, data: paiements });
    } catch (e) {
        return reponseErreur(res, e, 'getAllPaiements');
    }
};

exports.verifyPaiement = async (req, res) => {
    try {
        const { txId } = req.params;
        if (!txId) throw new ErreurPaiement(400, 'Le paramètre txId est requis.');

        const paiement = await Paiement.findOne({ where: { transactionId: txId }, include: INCLUDES });
        if (!paiement) throw new ErreurPaiement(404, 'Paiement introuvable.');
        if (paiement.clientId !== req.user.id && !hasAdminAccess(req.user)) {
            throw new ErreurPaiement(403, 'Accès refusé.');
        }
        return res.status(200).json({ success: true, data: paiement });
    } catch (e) {
        return reponseErreur(res, e, 'verifyPaiement');
    }
};

exports.getAPayer = async (req, res) => {
    try {
        const { commandeId, reservationId, depot, typePaiement } = req.query;
        if ([commandeId, reservationId, depot].filter(Boolean).length !== 1) {
            throw new ErreurPaiement(400, 'Fournir commandeId, reservationId ou depot.');
        }
        const cmd = await verifierCommandeAvantPaiement(commandeId);
        const fraisLivraisonEnAttente = Boolean(
            cmd && cmd.modeLivraison === 'kanari' && cmd.statutFraisLivraison === 'a_definir'
        );

        const du = await appelerCalculerDu({
            commandeId,
            reservationId,
            depotMontant: depot,
            typePaiement,
            user: req.user,
        });

        if (du.typePaiement !== 'DEPOT') {
            const existant = await paiementExistant(commandeId, reservationId, du.typePaiement);
            if (existant) {
                throw new ErreurPaiement(
                    409,
                    existant.statut === 'valide'
                        ? 'Déjà réglé.'
                        : 'Un paiement est déjà en attente de validation.',
                    existant.statut === 'valide' ? 'DEJA_REGLE' : 'EN_ATTENTE'
                );
            }
        }
        const { parts, commission, net, tauxCommission, fournisseurId, destinataire, multiPartenaires, ...visible } = du;
        const modeCode = normaliserModePaiement(destinataire?.methodePaiement);
        const destinataireEnrichi = destinataire
            ? {
                  ...destinataire,
                  methodePaiement: modeCode || destinataire.methodePaiement || null,
                  modeLibelle: modeCode ? (LIBELLES_MODE[modeCode] || modeCode) : null,
                  numeroPaiement: destinataire.numeroPaiement || null,
                  devisePaiement: destinataire.devisePaiement || 'FCFA',
              }
            : null;

        return res.json({
            success: true,
            data: {
                ...visible,
                fraisLivraisonEnAttente,
                statutFraisLivraison: cmd?.statutFraisLivraison || null,
                destinataire: destinataireEnrichi,
                partenaire: destinataireEnrichi,
                multiPartenaires: Boolean(multiPartenaires),
                devise: destinataireEnrichi?.devisePaiement || 'FCFA',
            },
        });
    } catch (e) {
        return reponseErreur(res, e, 'getAPayer');
    }
};

exports.definirModeReservation = async (req, res) => {
    try {
        const { reservationId, modePaiement } = req.body;
        if (!['mobile_money', 'carte_bancaire', 'direct_prestataire'].includes(modePaiement)) {
            throw new ErreurPaiement(400, 'Mode de règlement invalide.');
        }
        const r = await Reservation.findByPk(reservationId);
        if (!r) throw new ErreurPaiement(404, 'Mission introuvable.');
        if (r.clientId !== req.user.id) {
            throw new ErreurPaiement(403, 'Cette mission ne vous appartient pas.');
        }

        await r.update({ modePaiement });
        return res.json({ success: true, message: 'Mode de règlement enregistré.' });
    } catch (e) {
        return reponseErreur(res, e, 'definirModeReservation');
    }
};

async function creerPaiement(
    du,
    { commandeId, reservationId, user, mode, telephone, nom, messageClient, referenceClient, transactionId },
    t
) {
    const montant = Number(du.montant || 0);
    const tauxCommission = Number(du.tauxCommission ?? 0);
    const commissionKanari = Number(du.commission ?? 0);
    const montantNet = Number(du.net ?? Math.max(0, montant - commissionKanari));

    const paiement = await Paiement.create(
        {
            commandeId: commandeId ? Number(commandeId) : null,
            reservationId: reservationId ? Number(reservationId) : null,
            clientId: user.id,
            fournisseurId: du.fournisseurId ?? null,
            typePaiement: du.typePaiement || 'COMMANDE',
            montant,
            tauxCommission,
            commissionKanari,
            montantNet,
            telephone: String(telephone).trim(),
            nom: String(nom || user.nom || 'Client').trim(),
            statut: 'en_attente',
            modePaiement: mode,
            transactionId: transactionId || 'NV-TRX-' + uuidv4().substring(0, 8).toUpperCase(),
            referenceClient: String(referenceClient).trim(),
            messageClient: messageClient ? String(messageClient).trim() : null,
        },
        { transaction: t }
    );

    if (Array.isArray(du.parts) && du.parts.length) {
        await PaiementPart.bulkCreate(
            du.parts.map((x) => ({
                paiementId: paiement.id,
                fournisseurId: x.fournisseurId,
                montant: Number(x.montant || 0),
                commission: Number(x.commission || 0),
                net: Number(x.net || 0),
                taux: Number(x.taux || 0),
            })),
            { transaction: t }
        );
    }
    return paiement;
}

exports.createMobileMoneyPaiement = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const {
            commandeId,
            reservationId,
            depot,
            typePaiement,
            telephone,
            nom,
            messageClient,
            referenceClient,
            modePaiement,
            numeroDestinataire,
        } = req.body;

        if (!req.user?.id) throw new ErreurPaiement(401, 'Session expirée ou utilisateur non identifié.');
        if ([commandeId, reservationId, depot].filter(Boolean).length !== 1) {
            throw new ErreurPaiement(400, 'Fournir commandeId, reservationId ou depot.');
        }
        if (!telephone || !String(telephone).trim()) {
            throw new ErreurPaiement(400, 'Le téléphone est obligatoire.');
        }

        await verifierCommandeAvantPaiement(commandeId, t);

        const refClean =
            String(referenceClient || '').trim() ||
            `REF-${Date.now()}-${uuidv4().slice(0, 6).toUpperCase()}`;

        const du = await appelerCalculerDu({
            commandeId,
            reservationId,
            depotMontant: depot,
            typePaiement,
            user: req.user,
            t,
        });
        if (Number(du.montant || 0) <= 0) throw new ErreurPaiement(409, 'Aucun montant à régler.');

        if (du.typePaiement !== 'DEPOT') {
            const existant = await paiementExistant(commandeId, reservationId, du.typePaiement, t);
            if (existant) {
                throw new ErreurPaiement(
                    409,
                    existant.statut === 'valide'
                        ? 'Déjà réglé.'
                        : 'Un paiement est déjà en attente de validation.'
                );
            }
        }

        // Source de vérité : moyen enregistré du partenaire (sans inventer) -> sinon choix explicite du client
        const modePartenaire = normaliserModePaiement(du.destinataire?.methodePaiement);
        const modeDemande = normaliserModePaiement(modePaiement);
        const mode = modePartenaire || modeDemande || (du.typePaiement === 'DEPOT' ? 'mobile_money' : null);

        if (!mode) {
            throw new ErreurPaiement(
                400,
                'Aucun moyen de paiement renseigné pour ce partenaire. Veuillez sélectionner un mode ou mettre à jour son profil.'
            );
        }

        const numCible =
            du.destinataire?.numeroPaiement ||
            du.destinataire?.telephone ||
            (numeroDestinataire ? String(numeroDestinataire).trim() : null);

        const etiquette = du.multiPartenaires
            ? 'Commande multi-partenaires (compte Kanari)'
            : du.destinataire?.nom || (du.typePaiement === 'LIVRAISON' ? 'livreur Kanari' : 'destinataire');

        const libelleMode = LIBELLES_MODE[mode] || mode;
        const messageFinal =
            messageClient?.trim() ||
            (numCible
                ? `Paiement ${libelleMode} vers ${etiquette} (${numCible})`
                : `Paiement ${libelleMode} vers ${etiquette}`);

        const paiement = await creerPaiement(
            du,
            {
                commandeId,
                reservationId,
                user: req.user,
                mode,
                telephone,
                nom,
                messageClient: messageFinal,
                referenceClient: refClean,
            },
            t
        );

        await t.commit();
        return res.status(201).json({
            success: true,
            message: "Paiement enregistré et transmis à l'administration pour validation.",
            data: {
                ...paiement.toJSON(),
                modeLibelle: libelleMode,
                numeroDestinataire: numCible,
                devise: du.destinataire?.devisePaiement || 'FCFA',
            },
        });
    } catch (e) {
        if (!t.finished) await t.rollback();
        return reponseErreur(res, e, 'createMobileMoneyPaiement');
    }
};

exports.payerParPortefeuille = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { commandeId, reservationId, depot, typePaiement } = req.body;
        if (!req.user?.id) throw new ErreurPaiement(401, 'Session expirée.');
        if ([commandeId, reservationId, depot].filter(Boolean).length !== 1) {
            throw new ErreurPaiement(400, 'Fournir commandeId, reservationId ou depot.');
        }

        await verifierCommandeAvantPaiement(commandeId, t);

        const du = await appelerCalculerDu({
            commandeId,
            reservationId,
            depotMontant: depot,
            typePaiement,
            user: req.user,
            t,
        });
        if (Number(du.montant || 0) <= 0) throw new ErreurPaiement(409, 'Aucun montant à régler.');
        if (du.typePaiement !== 'DEPOT') {
            const existant = await paiementExistant(commandeId, reservationId, du.typePaiement, t);
            if (existant) {
                throw new ErreurPaiement(
                    409,
                    existant.statut === 'valide'
                        ? 'Déjà réglé.'
                        : 'Un paiement est déjà en attente de validation.'
                );
            }
        }

        const ref = 'WAL-' + uuidv4().substring(0, 8).toUpperCase();
        const paiement = await creerPaiement(
            du,
            {
                commandeId,
                reservationId,
                user: req.user,
                mode: 'portefeuille',
                telephone: req.user.telephone || 'portefeuille',
                nom: req.user.nom,
                messageClient: 'Payé avec le portefeuille Kanari',
                referenceClient: ref,
                transactionId: ref,
            },
            t
        );

        await PF.debiterPortefeuille(req.user.id, du.montant, paiement.id, t);
        const { notifications } = await appliquerStatut(paiement, 'valide', { motif: null }, t);
        await t.commit();

        for (const n of notifications || []) {
            await notifierFournisseur(n.fournisseurId, n.title, n.body);
        }
        return res.status(201).json({
            success: true,
            message: 'Paiement effectué avec votre portefeuille.',
            data: paiement,
        });
    } catch (e) {
        if (!t.finished) await t.rollback();
        return reponseErreur(res, e, 'payerParPortefeuille');
    }
};

exports.updateStatutPaiement = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { statut, motif } = req.body;
        if (!['valide', 'rejete', 'rembourse'].includes(statut)) {
            throw new ErreurPaiement(400, 'Statut invalide.');
        }
        const p = await Paiement.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
        if (!p) throw new ErreurPaiement(404, 'Paiement introuvable.');

        if (p.statut === statut) {
            await t.rollback();
            return res.status(200).json({
                success: true,
                message: `Paiement déjà ${statut}.`,
                data: p,
            });
        }

        const { notifications } = await appliquerStatut(p, statut, { motif }, t);
        await t.commit();

        for (const n of notifications || []) {
            await notifierFournisseur(n.fournisseurId, n.title, n.body);
        }
        return res.status(200).json({
            success: true,
            message: `Paiement mis à jour : ${statut}.`,
            data: p,
        });
    } catch (e) {
        if (!t.finished) await t.rollback();
        return reponseErreur(res, e, 'updateStatutPaiement');
    }
};

const choisirPaiement = (liste) => {
    const pays = [...(liste || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return pays.find((p) => ['valide', 'en_attente'].includes(p.statut)) || pays[0] || null;
};

const resumePaiement = (p) =>
    p
        ? {
              id: p.id,
              statut: p.statut,
              transactionId: p.transactionId,
              modePaiement: p.modePaiement,
              modeLibelle: LIBELLES_MODE[p.modePaiement] || p.modePaiement,
              referenceClient: p.referenceClient,
              motif: p.motif,
              date: p.confirmationDate || p.createdAt,
          }
        : null;

exports.getClientMissions = async (req, res) => {
    try {
        if (!req.user?.id) throw new ErreurPaiement(401, 'Non autorisé.');

        const reservations = await Reservation.findAll({
            where: { clientId: req.user.id },
            attributes: ['id', 'serviceNom', 'statut', 'modePaiement', 'fournisseurId', 'createdAt'],
            include: [
                { model: BonIntervention, as: 'bonIntervention', required: false },
                {
                    model: Paiement,
                    as: 'paiementsReservation',
                    required: false,
                    where: { typePaiement: 'MISSION' },
                },
            ],
            order: [['createdAt', 'DESC']],
        });

        const data = reservations.map((r) => {
            const bon = r.bonIntervention;
            const paiement = choisirPaiement(r.paiementsReservation);
            const direct = estModeDirect(r.modePaiement);
            const montant = bon
                ? Number(
                      bon.montantFinal ??
                          Number(bon.montantMainOeuvre || 0) + Number(bon.montantPiecesOutils || 0)
                  )
                : null;

            let etat;
            if (r.statut === 'ANNULEE') etat = 'annulee';
            else if (!bon) etat = 'sans_bon';
            else if (!(bon.valide || bon.valideParAdmin)) etat = 'bon_a_valider';
            else if (paiement?.statut === 'valide') etat = 'paye';
            else if (paiement?.statut === 'en_attente') etat = 'en_attente';
            else if (direct) etat = 'direct';
            else if (paiement?.statut === 'rejete') etat = 'rejete';
            else if (paiement?.statut === 'rembourse') etat = 'rembourse';
            else etat = 'a_payer';

            return {
                reservationId: r.id,
                serviceNom: r.serviceNom,
                statutMission: r.statut,
                modePaiement: r.modePaiement,
                montant,
                mainOeuvre: bon ? Number(bon.montantMainOeuvre || 0) : null,
                pieces: bon ? Number(bon.montantPiecesOutils || 0) : null,
                etat,
                paiement: resumePaiement(paiement),
            };
        });

        const cmds = await Commande.findAll({
            where: { clientId: req.user.id },
            include: [
                {
                    model: Paiement,
                    as: 'paiementsCommande',
                    required: false,
                    where: { typePaiement: { [Op.in]: ['COMMANDE', 'LIVRAISON'] } },
                },
            ],
            order: [['createdAt', 'DESC']],
        });

        const commandes = cmds.map((c) => {
            const tousPaiements = c.paiementsCommande || [];
            const paiement = choisirPaiement(tousPaiements.filter((p) => p.typePaiement === 'COMMANDE'));
            const paiementLivraison = choisirPaiement(tousPaiements.filter((p) => p.typePaiement === 'LIVRAISON'));
            const statutCmd = String(c.statut || '').toUpperCase();
            let etat;
            if (paiement?.statut === 'valide') etat = 'paye';
            else if (paiement?.statut === 'en_attente') etat = 'en_attente';
            else if (paiement?.statut === 'rembourse') etat = 'rembourse';
            else if (statutCmd === 'ANNULEE' || statutCmd === 'ANNULÉE') etat = 'annulee';
            else if (paiement?.statut === 'rejete') etat = 'rejete';
            else etat = 'a_payer';

            return {
                commandeId: c.id,
                montant: Number(c.montantTotal),
                fraisLivraison: Number(c.fraisLivraison || 0),
                etat,
                statutCommande: c.statut,
                modeLivraison: c.modeLivraison,
                statutFraisLivraison: c.statutFraisLivraison,
                codeConfirmation: etat === 'paye' ? c.codeConfirmation : null,
                date: c.createdAt,
                paiement: resumePaiement(paiement),
                paiementLivraison: resumePaiement(paiementLivraison),
            };
        });

        const somme = (arr, etat) =>
            arr.filter((x) => x.etat === etat).reduce((s, x) => s + (x.montant || 0), 0);

        return res.json({
            success: true,
            data,
            commandes,
            totaux: {
                paye: somme(data, 'paye') + somme(commandes, 'paye'),
                enAttente: somme(data, 'en_attente') + somme(commandes, 'en_attente'),
                aPayer: somme(data, 'a_payer') + somme(commandes, 'a_payer'),
            },
        });
    } catch (e) {
        return reponseErreur(res, e, 'getClientMissions');
    }
};

exports.getPortefeuilleFournisseur = async (req, res) => {
    try {
        if (!req.user?.id) throw new ErreurPaiement(401, 'Non autorisé.');
        const profil = await Fournisseur.findOne({ where: { userId: req.user.id }, attributes: ['id'] });
        if (!profil) throw new ErreurPaiement(403, 'Profil prestataire introuvable.');
        const fid = profil.id;
        const TYPES = { [Op.in]: ['COMMANDE', 'MISSION'] };
        const STATUTS = { [Op.in]: ['valide', 'en_attente'] };

        const solde = await Solde.findOne({ where: { fournisseurId: fid } });

        const parts = await PaiementPart.findAll({ where: { fournisseurId: fid } });
        const idsParts = [...new Set(parts.map((x) => x.paiementId).filter(Boolean))];
        const partParPaiement = new Map();
        for (const x of parts) {
            if (!x.paiementId) continue;
            const prev = partParPaiement.get(x.paiementId) || {
                montant: 0,
                commission: 0,
                net: 0,
                taux: Number(x.taux || 0),
            };
            partParPaiement.set(x.paiementId, {
                montant: prev.montant + Number(x.montant || 0),
                commission: prev.commission + Number(x.commission || 0),
                net: prev.net + Number(x.net || 0),
                taux: Number(x.taux ?? prev.taux ?? 0),
            });
        }

        const avecParts = idsParts.length
            ? await Paiement.findAll({ where: { id: { [Op.in]: idsParts }, typePaiement: TYPES, statut: STATUTS } })
            : [];
        const anciens = await Paiement.findAll({
            where: {
                fournisseurId: fid,
                typePaiement: TYPES,
                statut: STATUTS,
                ...(idsParts.length ? { id: { [Op.notIn]: idsParts } } : {}),
            },
        });

        const ligne = (p, part) => ({
            id: p.id,
            type: p.typePaiement,
            commandeId: p.commandeId,
            reservationId: p.reservationId,
            referenceCompteRecepteur: `CPT-FRN-${fid}`,
            montant: Number(part ? part.montant : p.montant),
            commission: Number(part ? part.commission : p.commissionKanari),
            net: Number(part ? part.net : p.montantNet),
            taux: Number(part ? part.taux : p.tauxCommission),
            statut: p.statut,
            modePaiement: p.modePaiement,
            modeLibelle: LIBELLES_MODE[p.modePaiement] || p.modePaiement,
            transactionId: p.transactionId,
            date: p.confirmationDate || p.createdAt,
        });

        const toutes = [
            ...avecParts.map((p) => ligne(p, partParPaiement.get(p.id))),
            ...anciens.map((p) => ligne(p)),
        ]
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 300);

        const encaissements = toutes.filter((x) => x.statut === 'valide');
        const enAttente = toutes.filter((x) => x.statut === 'en_attente');

        const directes = await Reservation.findAll({
            where: {
                fournisseurId: fid,
                modePaiement: { [Op.in]: modesDirectsListe() },
                commissionStatut: { [Op.in]: ['en_attente', 'en_retard'] },
            },
            attributes: ['id', 'serviceNom', 'commissionStatut', 'commissionDateLimite'],
            include: [
                {
                    model: BonIntervention,
                    as: 'bonIntervention',
                    required: true,
                    where: { [Op.or]: [{ valide: true }, { valideParAdmin: true }] },
                },
            ],
        });

        const depots = await Paiement.findAll({
            where: { fournisseurId: fid, typePaiement: 'COMMISSION', statut: 'en_attente' },
            attributes: ['reservationId'],
        });
        const enVerification = new Set(depots.map((d) => d.reservationId));
        const maintenant = Date.now();

        const commissionsDues = directes
            .map((r) => {
                const bon = r.bonIntervention;
                const limite = r.commissionDateLimite ? new Date(r.commissionDateLimite) : null;
                const retard =
                    r.commissionStatut === 'en_retard' || (!!limite && limite.getTime() < maintenant);
                return {
                    reservationId: r.id,
                    serviceNom: r.serviceNom,
                    montantMission: Number(bon.montantFinal || 0),
                    commission: commissionDuBon(bon),
                    dateLimite: limite,
                    retard,
                    joursRetard:
                        retard && limite
                            ? Math.max(1, Math.ceil((maintenant - limite.getTime()) / 86400000))
                            : 0,
                    depotEnVerification: enVerification.has(r.id),
                };
            })
            .filter((c) => c.commission > 0)
            .sort((a, b) => Number(b.retard) - Number(a.retard));

        const somme = (arr, k) => arr.reduce((s, x) => s + x[k], 0);
        return res.json({
            success: true,
            referenceCompteRecepteur: `CPT-FRN-${fid}`,
            totaux: {
                solde: Number(solde?.solde || 0),
                totalGagne: Number(solde?.totalGagne || 0),
                totalRetire: Number(solde?.totalRetire || 0),
                brut: somme(encaissements, 'montant'),
                commission: somme(encaissements, 'commission'),
                net: somme(encaissements, 'net'),
                enAttenteNet: somme(enAttente, 'net'),
                commissionsDues: somme(commissionsDues, 'commission'),
                commissionsEnRetard: somme(commissionsDues.filter((c) => c.retard), 'commission'),
            },
            encaissements,
            enAttente,
            commissionsDues,
        });
    } catch (e) {
        return reponseErreur(res, e, 'getPortefeuilleFournisseur');
    }
};
