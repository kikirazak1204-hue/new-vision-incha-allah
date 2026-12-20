const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const CommandeProduit = sequelize.define('CommandeProduit', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    commandeId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'commandes', key: 'id' },
        onDelete: 'CASCADE'
    },
    produitId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: { model: 'produits', key: 'id' },
        onDelete: 'CASCADE'
    },
    fournisseurId: {
        type: DataTypes.INTEGER,
        allowNull: true,
        references: { model: 'fournisseurs', key: 'id' },
        onDelete: 'SET NULL'
    },
    nomProduit: {
        type: DataTypes.STRING(255),
        allowNull: true
    },
    prixUnitaire: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: true
    },
    quantite: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1
    }
}, {
    tableName: 'commande_produits',
    timestamps: true,
    indexes: [
        { fields: ['commandeId'] },
        { fields: ['fournisseurId'] }
    ]
});

module.exports = CommandeProduit;