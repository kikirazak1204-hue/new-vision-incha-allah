const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Solde = sequelize.define('Solde', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fournisseurId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        unique: 'unique_solde_fournisseur'
    },
    solde: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
    totalGagne: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
    totalRetire: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 }
}, {
    tableName: 'soldes',
    timestamps: false
});

module.exports = Solde;