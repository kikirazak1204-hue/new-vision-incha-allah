const sequelize = require('../config/database');

// 1. Import des modèles
const User = require('./User');
const Service = require('./Service');
const Fournisseur = require('./Fournisseur');
const Produit = require('./Produit');
const Commande = require('./Commande');
const CommandeProduit = require('./CommandeProduit');
const Facture = require('./Facture');
const Paiement = require('./Paiement');
const Reservation = require('./Reservation');
const Message = require('./Message');
const Solde = require('./Solde');
const Retrait = require('./Retrait');
const Devis = require('./Devis');
const BonIntervention = require('./BonIntervention');
const Setting = require('./Setting');
const { Abonnement, AbonnementPrestataire, AbonnementVersement, AbonnementReglement } = require('./AbonnementModels');
const { ServiceBranche, FournisseurBranche } = require('./BranchesModels');
// Correction de la casse pour Render (h minuscule correspondant au fichier Git)
const SettingHistory = require('./Settinghistory');

// Nouveaux modèles : Dossier, KYC, Contrats, Recrutement, Audit & Badges
const Dossier = require('./Dossier');
const Document = require('./Document');
const Contrat = require('./Contrat');
const Recrutement = require('./Recrutement');
const AuditLog = require('./AuditLog');
const BadgeOrder = require('./BadgeOrder')(sequelize);

// 2. Définition des associations

// Service
Service.hasMany(Fournisseur, { foreignKey: 'serviceId', as: 'fournisseursService' });
Fournisseur.belongsTo(Service, { foreignKey: 'serviceId', as: 'serviceFournisseur' });

Service.hasMany(Produit, { foreignKey: 'serviceId', as: 'produitsService' });
Produit.belongsTo(Service, { foreignKey: 'serviceId', as: 'produitService' });

Service.hasMany(Reservation, { foreignKey: 'serviceId', as: 'reservationsService' });
Reservation.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });

// Fournisseur
User.hasOne(Fournisseur, { foreignKey: 'userId', as: 'profilFournisseur' });
Fournisseur.belongsTo(User, { foreignKey: 'userId', as: 'userFournisseur' });

Fournisseur.hasMany(Produit, { foreignKey: 'fournisseurId', as: 'produitsFournisseur' });
Produit.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseur' });

Fournisseur.hasMany(Commande, { foreignKey: 'fournisseurId', as: 'commandesFournisseur' });
Commande.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseurCommande' });

Fournisseur.hasMany(Reservation, { foreignKey: 'fournisseurId', as: 'missionsPrestataire' });
Reservation.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'prestataire' });

// Factures liées au fournisseur (correction de l'erreur 500 EagerLoadingError)
Fournisseur.hasMany(Facture, { foreignKey: 'fournisseurId', as: 'facturesFournisseur', constraints: false });
Facture.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseurFacture', constraints: false });

// Commande & Produits
User.hasMany(Commande, { foreignKey: 'clientId', as: 'commandesClient' });
Commande.belongsTo(User, { foreignKey: 'clientId', as: 'clientCommande' });

Commande.hasMany(Facture, { foreignKey: 'commandeId', as: 'facturesCommande' });
Facture.belongsTo(Commande, { foreignKey: 'commandeId', as: 'factureCommande' });

Commande.hasMany(Paiement, { foreignKey: 'commandeId', as: 'paiementsCommande' });
Paiement.belongsTo(Commande, { foreignKey: 'commandeId', as: 'commande' });

Commande.hasMany(CommandeProduit, { foreignKey: 'commandeId', as: 'itemsCommande' });
CommandeProduit.belongsTo(Commande, { foreignKey: 'commandeId', as: 'commandeProduit' });
Produit.hasMany(CommandeProduit, { foreignKey: 'produitId', as: 'commandeProduits' });
CommandeProduit.belongsTo(Produit, { foreignKey: 'produitId', as: 'produitCommandeProduit' });

// Reservation
User.hasMany(Reservation, { foreignKey: 'clientId', as: 'reservationsClient' });
Reservation.belongsTo(User, { foreignKey: 'clientId', as: 'client' });

Reservation.hasMany(Paiement, { foreignKey: 'reservationId', as: 'paiementsReservation' });
Paiement.belongsTo(Reservation, { foreignKey: 'reservationId', as: 'reservation' });

Reservation.hasMany(Message, { foreignKey: 'reservationId', as: 'messages' });
Message.belongsTo(Reservation, { foreignKey: 'reservationId', as: 'reservationMessage' });

// Paiement (Relation User)
User.hasMany(Paiement, { foreignKey: 'clientId', as: 'paiementsClient' });
Paiement.belongsTo(User, { foreignKey: 'clientId', as: 'client' });

// Messages & Devis
User.hasMany(Message, { foreignKey: 'senderId', as: 'messagesEnvoyes' });
Message.belongsTo(User, { foreignKey: 'senderId', as: 'expediteur' });

Produit.hasMany(Message, { foreignKey: 'produitId', as: 'messagesProduit', constraints: false });
Message.belongsTo(Produit, { foreignKey: 'produitId', as: 'produitMessage', constraints: false });

Fournisseur.hasMany(Message, { foreignKey: 'fournisseurId', as: 'messagesFournisseur', constraints: false });
Message.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseurMessage', constraints: false });

User.hasMany(Message, { foreignKey: 'clientId', as: 'messagesClient', constraints: false });
Message.belongsTo(User, { foreignKey: 'clientId', as: 'clientMessage', constraints: false });

Reservation.hasMany(Devis, { foreignKey: 'reservationId', as: 'devis' });
Devis.belongsTo(Reservation, { foreignKey: 'reservationId', as: 'reservationDevis' });

Fournisseur.hasMany(Devis, { foreignKey: 'fournisseurId', as: 'devisFournisseur' });
Devis.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseur' });

// Finances Fournisseur (Solde & Retrait)
Fournisseur.hasOne(Solde, { foreignKey: 'fournisseurId', as: 'soldeFournisseur' });
Solde.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseurSolde' });

Fournisseur.hasMany(Retrait, { foreignKey: 'fournisseurId', as: 'retraits' });
Retrait.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseurRetrait' });

// Bon Intervention
Reservation.hasOne(BonIntervention, { foreignKey: 'reservationId', as: 'bonIntervention' });
BonIntervention.belongsTo(Reservation, { foreignKey: 'reservationId', as: 'reservationBon' });

Fournisseur.hasMany(BonIntervention, { foreignKey: 'fournisseurId', as: 'bonsIntervention' });
BonIntervention.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseurBon' });

// Paramètres (Setting)
User.hasMany(SettingHistory, { foreignKey: 'modifiePar', as: 'modificationsParametres' });
SettingHistory.belongsTo(User, { foreignKey: 'modifiePar', as: 'auteur' });

// Abonnements
Abonnement.belongsTo(User, { foreignKey: 'clientId', as: 'client' });
Abonnement.hasMany(Reservation, { foreignKey: 'abonnementId', as: 'visites', constraints: false });
Reservation.belongsTo(Abonnement, { foreignKey: 'abonnementId', as: 'abonnement', constraints: false });

Abonnement.hasMany(AbonnementPrestataire, { foreignKey: 'abonnementId', as: 'prestataires' });
AbonnementPrestataire.belongsTo(Abonnement, { foreignKey: 'abonnementId', as: 'abonnement' });
AbonnementPrestataire.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseur' });

Abonnement.hasMany(AbonnementVersement, { foreignKey: 'abonnementId', as: 'versements' });
AbonnementVersement.belongsTo(Abonnement, { foreignKey: 'abonnementId', as: 'abonnement' });

Abonnement.hasMany(AbonnementReglement, { foreignKey: 'abonnementId', as: 'reglements' });
AbonnementReglement.belongsTo(Abonnement, { foreignKey: 'abonnementId', as: 'abonnement' });
AbonnementReglement.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseur' });

// Branches
Service.hasMany(ServiceBranche, { foreignKey: 'serviceId', as: 'branches' });
ServiceBranche.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });
FournisseurBranche.belongsTo(ServiceBranche, { foreignKey: 'brancheId', as: 'branche' });
FournisseurBranche.belongsTo(Fournisseur, { foreignKey: 'fournisseurId', as: 'fournisseur' });
Fournisseur.hasMany(FournisseurBranche, { foreignKey: 'fournisseurId', as: 'branchesChoisies' });

// Dossier & Documents (KYC)
User.hasOne(Dossier, { foreignKey: 'userId', as: 'dossier' });
Dossier.belongsTo(User, { foreignKey: 'userId', as: 'utilisateurDossier' });

Dossier.hasMany(Document, { foreignKey: 'dossierId', as: 'documents' });
Document.belongsTo(Dossier, { foreignKey: 'dossierId', as: 'dossier' });
Document.belongsTo(User, { foreignKey: 'verifiePar', as: 'verificateur' });

// Contrats
User.hasMany(Contrat, { foreignKey: 'userId', as: 'contrats' });
Contrat.belongsTo(User, { foreignKey: 'userId', as: 'utilisateurContrat' });

// Recrutement
User.hasMany(Recrutement, { foreignKey: 'userId', as: 'candidatures' });
Recrutement.belongsTo(User, { foreignKey: 'userId', as: 'candidat' });
Recrutement.belongsTo(User, { foreignKey: 'evaluePar', as: 'evaluateur' });

// AuditLogs
User.hasMany(AuditLog, { foreignKey: 'targetUserId', as: 'historiqueActions' });
AuditLog.belongsTo(User, { foreignKey: 'targetUserId', as: 'utilisateurCible' });
AuditLog.belongsTo(User, { foreignKey: 'adminId', as: 'administrateur' });

// Commandes de Badges Kanari
User.hasMany(BadgeOrder, { foreignKey: 'userId', as: 'badgeOrders', constraints: false });
BadgeOrder.belongsTo(User, { foreignKey: 'userId', as: 'userBadgeOrder', constraints: false });

// 3. Export global
module.exports = {
  sequelize,
  User,
  Service,
  Fournisseur,
  Produit,
  Commande,
  CommandeProduit,
  Facture,
  Paiement,
  Reservation,
  Message,
  Solde,
  Retrait,
  Devis,
  BonIntervention,
  Setting,
  SettingHistory,
  Abonnement,
  AbonnementPrestataire,
  AbonnementVersement,
  AbonnementReglement,
  ServiceBranche,
  FournisseurBranche,
  Dossier,
  Document,
  Contrat,
  Recrutement,
  AuditLog,
  BadgeOrder,
};