const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Fournisseur = sequelize.define('Fournisseur', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE'
    },
    serviceId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: { model: 'services', key: 'id' },
        onDelete: 'SET NULL'
    },

    nomEntreprise: { type: DataTypes.STRING, allowNull: false },
    adresse: { type: DataTypes.STRING, allowNull: true },
    quartier: { type: DataTypes.STRING, allowNull: true },
    secteur: { type: DataTypes.STRING, allowNull: true },
    telephone: { type: DataTypes.STRING, allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },

    // Coordonnées de paiement réelles du partenaire (NULL si non renseigné)
    methodePaiement: { type: DataTypes.STRING(50), allowNull: true, defaultValue: null },
    numeroPaiement: { type: DataTypes.STRING(50), allowNull: true, defaultValue: null },
    devisePaiement: { type: DataTypes.STRING(10), allowNull: true, defaultValue: 'FCFA' },

    latitude: { type: DataTypes.DOUBLE, allowNull: true },
    longitude: { type: DataTypes.DOUBLE, allowNull: true },

    hasTransport: { type: DataTypes.BOOLEAN, defaultValue: false },
    hasMateriel: { type: DataTypes.BOOLEAN, defaultValue: false },

    statut: {
        type: DataTypes.ENUM('EN_ATTENTE', 'EN_EVALUATION', 'CONFORME', 'SUSPENDU'),
        defaultValue: 'EN_ATTENTE'
    },

    // Taux de commission boutique personnalisé (NULL = 5% par défaut)
    tauxCommission: {
        type: DataTypes.DECIMAL(5, 2),
        allowNull: true,
        defaultValue: null,
        validate: {
            min: { args: [0], msg: 'Le taux de commission ne peut pas être négatif.' },
            max: { args: [100], msg: 'Le taux de commission ne peut pas dépasser 100 %.' }
        }
    },

    cniRecto: { type: DataTypes.STRING, allowNull: true },
    cniVerso: { type: DataTypes.STRING, allowNull: true },
    selfie: { type: DataTypes.STRING, allowNull: true },
    diplome: { type: DataTypes.STRING, allowNull: true },
    carteProf: { type: DataTypes.STRING, allowNull: true },

    note: { type: DataTypes.FLOAT, defaultValue: 0 },
    nombreAvis: { type: DataTypes.INTEGER, defaultValue: 0 },

    // Inscription enrichie
    anneesExperience: { type: DataTypes.STRING, allowNull: true },
    saitLireEcrire: { type: DataTypes.ENUM('oui', 'non'), allowNull: true },
    referenceClient: { type: DataTypes.STRING, allowNull: true },
    immatriculation: { type: DataTypes.STRING, allowNull: true },

    // Jeton Firebase (Passé en TEXT pour éviter la troncature)
    fcmToken: { type: DataTypes.TEXT, allowNull: true },

    // Code unique
    codeUnique: { type: DataTypes.STRING, allowNull: true, unique: true }

}, {
    sequelize,
    modelName: 'Fournisseur',
    tableName: 'fournisseurs',
    freezeTableName: true,
    timestamps: true,
    hooks: {
        beforeCreate: (fournisseur) => {
            const suffixe = Math.random().toString(36).substring(2, 8).toUpperCase();
            fournisseur.codeUnique = `KAN-${suffixe}`;
        }
    }
});

module.exports = Fournisseur;