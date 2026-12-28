const PaiementPart = require('../models/PaiementPart');
const Commande = require('../models/Commande');
const CommandeProduit = require('../models/CommandeProduit');
const Produit = require('../models/Produit');
const Reservation = require('../models/Reservation');
const BonIntervention = require('../models/BonIntervention');
const Fournisseur = require('../models/Fournisseur');
const Solde = require('../models/Solde');
const PF = require('./portefeuilleService');
const { sendNotification } = require('../utils/notifications');

const TAUX_BOUTIQUE = Number(process.env.COMMISSION_BOUTIQUE ?? 5);
const TAUX_MISSION_DEFAUT = Number(process.env.COMMISSION_MISSION ?? 10);
const MODES_DIRECTS = ['direct_prestataire', 'especes'];
const arrondi = (n) => Math.round(Number(n) || 0);

const { ErreurPaiement } = PF;

function lireTauxPartenaire(fournisseur, fallback = TAUX_BOUTIQUE) {
    const brut = fournisseur?.tauxCommission;
    if (brut === null || brut === undefined || brut === '') return fallback;
    const n = Number(brut);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function normaliserMethode(val) {
    if (!val || typeof val !== 'string') return null;
    const s = val.trim().toLowerCase().replace(/\s+/g, '_');
    if (!s) return null;
    if (s === 'my_nita') return 'mynita';
    if (s === 'zcash') return 'z_cash';
    if (s === 'espèces') return 'especes';
    return s;
}

function extrairePaiementDepuisDescription(description) {
    if (!description || typeof description !== 'string') {
        return { methode: null, numero: null, devise: null };
    }
    const match = description.match(/paiement\s*:\s*([^\n\r]+)/i);
    if (!match) return { methode: null, numero: null, devise: null };

    const ligne = match[1].trim();
    const deviseMatch = ligne.match(/\(([^)]+)\)\s*$/);
    const devise = deviseMatch ? deviseMatch[1].trim().toUpperCase() : null;
    const sansDevise = ligne.replace(/\([^)]+\)\s*$/, '').trim();

    const tokens = sansDevise.split(/\s+/).filter(Boolean);
    if (!tokens.length) return { methode: null, numero: null, devise };

    let methode = null;
    let numero = null;

    if (tokens.length >= 2 && tokens[0].toLowerCase() === 'z' && tokens[1].toLowerCase() === 'cash') {
        methode = 'z_cash';
        numero = tokens.slice(2).join(' ') || null;
    } else {
        methode = normaliserMethode(tokens[0]);
        numero = tokens.slice(1).join(' ') || null;
    }

    return { methode, numero, devise };
}

async function notifierFournisseur(fournisseurId, title, body) {
    if (!fournisseurId) return;
    try {
        const f = await Fournisseur.findByPk(fournisseurId, { attributes: ['fcmToken'] });
        if (f?.fcmToken) {
            await sendNotification({ token: f.fcmToken, title, body });
        }
    } catch (e) {
        console.warn('Notification fournisseur ignorée :', e.message);
    }
}

async function chargerDestinataireFournisseur(fournisseurId, t) {
    if (!fournisseurId) return null;
    try {
        const f = await Fournisseur.findByPk(fournisseurId, {
            attributes: [
                'id',
                'nomEntreprise',
                'telephone',
                'description',
                'methodePaiement',
                'numeroPaiement',
                'devisePaiement',
                'codeUnique',
                'userId',
                'tauxCommission'
            ],
            ...(t ? { transaction: t } : {})
        });
        if (!f) return null;

        const depuisDesc = extrairePaiementDepuisDescription(f.description);
        const methodePaiement = normaliserMethode(f.methodePaiement) || depuisDesc.methode || null;
        const numeroPaiement =
            (f.numeroPaiement && String(f.numeroPaiement).trim()) ||
            depuisDesc.numero ||
            null;
        const devisePaiement =
            (f.devisePaiement && String(f.devisePaiement).trim().toUpperCase()) ||
            depuisDesc.devise ||
            'FCFA';

        return {
            id: f.id,
            nom: f.nomEntreprise || (f.codeUnique ? `Partenaire ${f.codeUnique}` : `Partenaire #${f.id}`),
            telephone: f.telephone || null,
            methodePaiement,
            numeroPaiement,
            devisePaiement,
            codeUnique: f.codeUnique || null,
            tauxCommission: lireTauxPartenaire(f)
        };
    } catch (e) {
        console.warn('Chargement destinataire fournisseur ignoré :', e.message);
        return null;
    }
}

async function chargerLignes(commandeId, t) {
    const items = await CommandeProduit.findAll({
        where: { commandeId },
        include: [
            {
                model: Produit,
                as: 'produitCommandeProduit',
                attributes: ['id', 'nom', 'prix', 'fournisseurId'],
                required: false
            }
        ],
        ...(t ? { transaction: t } : {})
    });
    return items.map((i) => {
        const prod = i.produitCommandeProduit;
        const prix = Number(i.prixUnitaire ?? prod?.prix ?? 0);
        const qte = Number(i.quantite || 1);
        return {
            id: i.id,
            nom: i.nomProduit || prod?.nom || `Produit #${i.produitId}`,
            quantite: qte,
            fournisseurId: i.fournisseurId ?? prod?.fournisseurId ?? null,
            sousTotal: arrondi(prix * qte)
        };
    });
}

async function ventilerCommande(lignes, frais, total, t) {
    const parFourn = new Map();
    for (const l of lignes) {
        if (!l.fournisseurId) continue;
        parFourn.set(l.fournisseurId, (parFourn.get(l.fournisseurId) || 0) + l.sousTotal);
    }

    const ids = [...parFourn.keys()];
    const fournisseurs = ids.length
        ? await Fournisseur.findAll({
              where: { id: ids },
              attributes: ['id', 'tauxCommission'],
              ...(t ? { transaction: t } : {})
          })
        : [];
    const tauxParId = new Map(fournisseurs.map((f) => [f.id, lireTauxPartenaire(f)]));

    const base = ids.reduce((s, id) => s + parFourn.get(id), 0);
    let livRestante = frais;

    const parts = ids.map((id, i) => {
        const sub = parFourn.get(id);
        const liv = i === ids.length - 1 ? livRestante : arrondi(base > 0 ? (frais * sub) / base : 0);
        livRestante -= liv;
        const taux = tauxParId.get(id) ?? TAUX_BOUTIQUE;
        const commission = arrondi((sub * taux) / 100);
        const montant = sub + liv;
        return { fournisseurId: id, montant, commission, net: Math.max(0, montant - commission), taux };
    });

    if (parts.length) {
        const ecart = total - parts.reduce((s, x) => s + x.montant, 0);
        parts[parts.length - 1].montant += ecart;
        parts[parts.length - 1].net = Math.max(0, parts[parts.length - 1].net + ecart);
    }
    return parts;
}

async function calculerDu({ commandeId, reservationId, depotMontant, typePaiement, user, t }) {
    if (depotMontant !== undefined && depotMontant !== null && depotMontant !== '') {
        const m = arrondi(depotMontant);
        if (m < PF.DEPOT_MIN) throw new ErreurPaiement(400, `Dépôt minimum : ${PF.DEPOT_MIN} FCFA.`);
        if (m > PF.DEPOT_MAX) {
            throw new ErreurPaiement(400, `Dépôt maximum : ${PF.DEPOT_MAX.toLocaleString('fr-FR')} FCFA.`);
        }
        return {
            typePaiement: 'DEPOT',
            montant: m,
            fournisseurId: null,
            destinataire: null,
            multiPartenaires: false,
            tauxCommission: 0,
            commission: 0,
            net: 0,
            parts: [],
            details: { articles: [{ nom: 'Dépôt sur mon portefeuille Kanari', quantite: 1, sousTotal: m }] }
        };
    }

    if (commandeId) {
        const c = await Commande.findByPk(Number(commandeId), t ? { transaction: t } : {});
        if (!c) throw new ErreurPaiement(404, 'Commande introuvable.');
        if (c.clientId !== user.id && user.role !== 'admin') {
            throw new ErreurPaiement(403, 'Cette commande ne vous appartient pas.');
        }

        const total = arrondi(c.montantTotal);
        const frais = arrondi(c.fraisLivraison);
        const phase = typePaiement === 'LIVRAISON' ? 'LIVRAISON' : 'COMMANDE';

        if (phase === 'LIVRAISON') {
            if (c.modeLivraison !== 'kanari') {
                throw new ErreurPaiement(409, 'Aucun frais de livraison Kanari à régler pour ce mode.');
            }
            if (c.statutFraisLivraison !== 'defini' || frais <= 0) {
                throw new ErreurPaiement(409, 'Les frais de livraison ne sont pas encore définis.', 'FRAIS_A_DEFINIR');
            }
            return {
                typePaiement: 'LIVRAISON',
                montant: frais,
                fournisseurId: null,
                destinataire: null,
                multiPartenaires: false,
                tauxCommission: 0,
                commission: 0,
                net: 0,
                parts: [],
                details: {
                    articles: [{ nom: `Frais de livraison livreur — commande #${c.id}`, quantite: 1, sousTotal: frais }],
                    modeLivraison: c.modeLivraison,
                    statutFraisLivraison: c.statutFraisLivraison,
                },
            };
        }

        const lignes = await chargerLignes(Number(commandeId), t);
        const baseProduits =
            c.statutFraisLivraison === 'a_definir' && frais > 0
                ? Math.max(0, total - frais)
                : total;
        const parts = await ventilerCommande(lignes, 0, baseProduits, t);

        const commission = parts.length
            ? parts.reduce((s, x) => s + x.commission, 0)
            : c.montantCommissionSnapshot != null
              ? arrondi(c.montantCommissionSnapshot)
              : arrondi((baseProduits * TAUX_BOUTIQUE) / 100);

        const multiPartenaires = parts.length > 1;
        const fournisseurId = parts.length === 1 ? parts[0].fournisseurId : c.fournisseurId || null;
        const destinataire = multiPartenaires ? null : await chargerDestinataireFournisseur(fournisseurId, t);

        const tauxEffectif =
            parts.length === 1
                ? parts[0].taux
                : c.tauxCommissionSnapshot != null
                  ? Number(c.tauxCommissionSnapshot)
                  : TAUX_BOUTIQUE;

        return {
            typePaiement: 'COMMANDE',
            montant: baseProduits,
            fournisseurId,
            destinataire,
            multiPartenaires,
            tauxCommission: tauxEffectif,
            commission,
            net: Math.max(0, baseProduits - commission),
            parts,
            details: {
                articles: lignes.map((l) => ({ nom: l.nom, quantite: l.quantite, sousTotal: l.sousTotal })),
                fraisLivraison: frais,
                modeLivraison: c.modeLivraison || 'retrait',
                statutFraisLivraison: c.statutFraisLivraison || 'aucun'
            }
        };
    }

    const r = await Reservation.findByPk(Number(reservationId), t ? { transaction: t } : {});
    if (!r) throw new ErreurPaiement(404, 'Mission introuvable.');

    const profil = await Fournisseur.findOne({
        where: { userId: user.id },
        attributes: ['id'],
        ...(t ? { transaction: t } : {})
    });
    const estPrestataire = !!profil && r.fournisseurId === profil.id;
    const estClient = r.clientId === user.id;
    if (!estPrestataire && !estClient) {
        throw new ErreurPaiement(403, 'Cette mission ne vous concerne pas.');
    }

    const bon = await BonIntervention.findOne({
        where: { reservationId: Number(reservationId) },
        ...(t ? { transaction: t } : {})
    });
    if (!bon || !(bon.valide || bon.valideParAdmin)) {
        throw new ErreurPaiement(409, "Le bon d'intervention doit d'abord être validé par le client.", 'BON_NON_VALIDE');
    }

    const total = arrondi(bon.montantFinal);
    const taux = Number(bon.tauxCommissionApplique ?? TAUX_MISSION_DEFAUT);
    const commission = commissionDuBon(bon);
    const fournisseurId = bon.fournisseurId ?? r.fournisseurId;
    const destinataire = await chargerDestinataireFournisseur(fournisseurId, t);

    if (MODES_DIRECTS.includes(r.modePaiement)) {
        if (!estPrestataire) {
            throw new ErreurPaiement(409, 'Cette mission se règle directement auprès du prestataire.');
        }
        return {
            typePaiement: 'COMMISSION',
            montant: commission,
            fournisseurId,
            destinataire,
            multiPartenaires: false,
            tauxCommission: taux,
            commission,
            net: 0,
            parts: [],
            details: {
                articles: [{ nom: `Commission Kanari — mission #${reservationId}`, quantite: 1, sousTotal: commission }]
            }
        };
    }

    if (!estClient) throw new ErreurPaiement(403, 'Seul le client peut régler cette mission.');
    const articles = [{ nom: "Main d'œuvre", quantite: 1, sousTotal: arrondi(bon.montantMainOeuvre) }];
    if (arrondi(bon.montantPiecesOutils) > 0) {
        articles.push({ nom: 'Pièces / matériel', quantite: 1, sousTotal: arrondi(bon.montantPiecesOutils) });
    }
    return {
        typePaiement: 'MISSION',
        montant: total,
        fournisseurId,
        destinataire,
        multiPartenaires: false,
        tauxCommission: taux,
        commission,
        net: Math.max(0, total - commission),
        parts: fournisseurId
            ? [{ fournisseurId, montant: total, commission, net: Math.max(0, total - commission), taux }]
            : [],
        details: { articles }
    };
}

function commissionDuBon(bon) {
    if (!bon) return 0;
    const taux = Number(bon.tauxCommissionApplique ?? TAUX_MISSION_DEFAUT);
    return bon.montantCommission != null
        ? arrondi(bon.montantCommission)
        : arrondi((arrondi(bon.montantMainOeuvre) * taux) / 100);
}

async function partsDe(p, t) {
    const parts = await PaiementPart.findAll({ where: { paiementId: p.id }, transaction: t });
    if (parts.length) {
        return parts
            .filter((x) => Boolean(x.fournisseurId))
            .map((x) => ({
                fournisseurId: x.fournisseurId,
                montant: Number(x.montant),
                commission: Number(x.commission),
                net: Number(x.net),
                taux: Number(x.taux)
            }));
    }
    if (p.fournisseurId && p.typePaiement !== 'COMMISSION' && p.typePaiement !== 'LIVRAISON') {
        return [
            {
                fournisseurId: p.fournisseurId,
                montant: Number(p.montant),
                commission: Number(p.commissionKanari),
                net: Number(p.montantNet),
                taux: Number(p.tauxCommission)
            }
        ];
    }
    return [];
}

async function crediter(p, t) {
    if (
        p.typePaiement === 'COMMISSION' ||
        p.typePaiement === 'DEPOT' ||
        p.typePaiement === 'LIVRAISON' ||
        p.soldeCredite
    ) {
        return;
    }
    for (const part of await partsDe(p, t)) {
        let s = await Solde.findOne({
            where: { fournisseurId: part.fournisseurId },
            transaction: t,
            lock: t.LOCK.UPDATE
        });
        if (!s) s = await Solde.create({ fournisseurId: part.fournisseurId }, { transaction: t });

        const net = Number(part.net || 0);
        const nouveau = Number(s.solde || 0) + net;
        await s.update({ solde: nouveau, totalGagne: Number(s.totalGagne || 0) + net }, { transaction: t });

        await PF.ecrire(
            {
                cle: `P${p.id}-GAIN-F${part.fournisseurId}`,
                compte: 'GAINS',
                sens: 'CREDIT',
                categorie: 'ENCAISSEMENT',
                montant: net,
                base: Number(part.montant || 0),
                taux: Number(part.taux || 0),
                soldeApres: nouveau,
                fournisseurId: part.fournisseurId,
                paiementId: p.id,
                motif: `Encaissement ${p.typePaiement} #${p.transactionId}`
            },
            t
        );
    }
    p.soldeCredite = true;
}

async function debiterInverseFournisseurs(p, t) {
    if (
        !p.soldeCredite ||
        p.typePaiement === 'COMMISSION' ||
        p.typePaiement === 'DEPOT' ||
        p.typePaiement === 'LIVRAISON'
    ) {
        return;
    }
    for (const part of await partsDe(p, t)) {
        const s = await Solde.findOne({
            where: { fournisseurId: part.fournisseurId },
            transaction: t,
            lock: t.LOCK.UPDATE
        });
        if (!s) continue;
        const net = Number(part.net || 0);
        if (Number(s.solde || 0) < net) {
            throw new ErreurPaiement(409, `Solde fournisseur #${part.fournisseurId} insuffisant pour remboursement.`);
        }
        const nouveau = Number(s.solde || 0) - net;
        await s.update({ solde: nouveau }, { transaction: t });

        await PF.ecrire(
            {
                cle: `P${p.id}-GAIN-F${part.fournisseurId}-ANN`,
                compte: 'GAINS',
                sens: 'DEBIT',
                categorie: 'ANNULATION',
                montant: net,
                soldeApres: nouveau,
                fournisseurId: part.fournisseurId,
                paiementId: p.id,
                motif: `Remboursement paiement #${p.transactionId}`
            },
            t
        );
    }
    p.soldeCredite = false;
}

async function appliquerStatut(p, nouveau, { motif }, t) {
    const notifications = [];
    const ancien = p.statut;

    if (motif !== undefined) {
        p.motif = motif ? String(motif).trim() : null;
    }

    if (nouveau === 'valide') {
        p.confirmationDate = p.confirmationDate || new Date();
        await crediter(p, t);
        if (p.typePaiement === 'COMMANDE' && p.commandeId) {
            await Commande.update({ statutPaiement: 'paye' }, { where: { id: p.commandeId }, transaction: t });
        } else if (p.typePaiement === 'LIVRAISON' && p.commandeId && Commande.rawAttributes?.statutPaiementLivraison) {
            await Commande.update({ statutPaiementLivraison: 'paye' }, { where: { id: p.commandeId }, transaction: t });
        } else if (p.typePaiement === 'MISSION' && p.reservationId) {
            await Reservation.update({ statutPaiement: 'paye' }, { where: { id: p.reservationId }, transaction: t });
        }
        for (const part of await partsDe(p, t)) {
            notifications.push({
                fournisseurId: part.fournisseurId,
                title: 'Paiement validé',
                body: `Part créditée : ${Number(part.net || 0).toLocaleString('fr-FR')} FCFA (${p.transactionId}).`
            });
        }
    } else if (nouveau === 'rembourse' && ancien === 'valide') {
        if (p.typePaiement === 'DEPOT') {
            await PF.annulerDepot(p, t);
        } else if (p.typePaiement !== 'LIVRAISON') {
            await debiterInverseFournisseurs(p, t);
            await PF.annulerRistournes(p, t);
            if (p.modePaiement === 'portefeuille') {
                await PF.restituerPaiementPortefeuille(p, t);
            }
        }
        if (p.typePaiement === 'COMMANDE' && p.commandeId) {
            await Commande.update({ statutPaiement: 'rembourse' }, { where: { id: p.commandeId }, transaction: t });
        } else if (p.typePaiement === 'LIVRAISON' && p.commandeId && Commande.rawAttributes?.statutPaiementLivraison) {
            await Commande.update({ statutPaiementLivraison: 'rembourse' }, { where: { id: p.commandeId }, transaction: t });
        } else if (p.typePaiement === 'MISSION' && p.reservationId) {
            await Reservation.update({ statutPaiement: 'rembourse' }, { where: { id: p.reservationId }, transaction: t });
        }
    }

    p.statut = nouveau;
    await p.save({ transaction: t });
    return { notifications };
}

module.exports = {
    ErreurPaiement,
    calculerDu,
    appliquerStatut,
    notifierFournisseur,
    commissionDuBon,
    MODES_DIRECTS,
    lireTauxPartenaire
};