const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Commande = sequelize.define('Commande', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    clientId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE'
    },
    fournisseurId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: { model: 'fournisseurs', key: 'id' },
        onDelete: 'SET NULL'
    },
    statut: {
        type: DataTypes.ENUM('en_attente', 'validée', 'annulée', 'livrée'),
        defaultValue: 'en_attente'
    },
    statutPaiement: {
        type: DataTypes.STRING(24),
        allowNull: false,
        defaultValue: 'en_attente'
    },

    // --- Livraison anti-conflit ---
    modeLivraison: {
        type: DataTypes.ENUM('retrait', 'livreur_client', 'kanari'),
        allowNull: false,
        defaultValue: 'retrait'
    },
    statutFraisLivraison: {
        type: DataTypes.ENUM('aucun', 'a_definir', 'defini'),
        allowNull: false,
        defaultValue: 'aucun'
    },
    fraisLivraison: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0
    },
    adresseLivraison: {
        type: DataTypes.STRING(255),
        allowNull: true
    },
    telephoneContact: {
        type: DataTypes.STRING(30),
        allowNull: true
    },

    // --- Preuve de remise ---
    codeConfirmation: {
        type: DataTypes.STRING(6),
        allowNull: true
    },
    confirmeLe: {
        type: DataTypes.DATE,
        allowNull: true
    },

    // --- Snapshot commission (bloc 3 prêt) ---
    tauxCommissionSnapshot: {
        type: DataTypes.DECIMAL(5, 2),
        allowNull: true,
        defaultValue: null
    },
    montantCommissionSnapshot: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: true,
        defaultValue: null
    },

    montantTotal: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false
    }
}, {
    tableName: 'commandes',
    timestamps: true,
    indexes: [
        { fields: ['clientId'] },
        { fields: ['fournisseurId'] },
        { fields: ['statutPaiement'] },
        { fields: ['modeLivraison'] },
        { fields: ['codeConfirmation'] }
    ]
});

module.exports = Commande;