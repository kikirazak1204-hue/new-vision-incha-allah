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
    fraisLivraison: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0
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
        { fields: ['statutPaiement'] }
    ]
});

module.exports = Commande;