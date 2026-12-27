const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Message = sequelize.define('Message', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    reservationId: { type: DataTypes.INTEGER, allowNull: true },
    produitId: { type: DataTypes.INTEGER, allowNull: true },
    fournisseurId: { type: DataTypes.INTEGER, allowNull: true },
    clientId: { type: DataTypes.INTEGER, allowNull: true },
    senderId: { type: DataTypes.INTEGER, allowNull: false },
    type: {
        type: DataTypes.ENUM('texte', 'audio'),
        defaultValue: 'texte',
        allowNull: false
    },
    contenu: { type: DataTypes.TEXT, allowNull: true },
    audioUrl: { type: DataTypes.STRING, allowNull: true },
    duree: { type: DataTypes.INTEGER, allowNull: true, defaultValue: null },
    lu: { type: DataTypes.BOOLEAN, defaultValue: false },
}, {
    tableName: 'messages',
    timestamps: true,
    indexes: [
        { fields: ['reservationId'] },
        { fields: ['produitId', 'fournisseurId', 'clientId'] }
    ]
});

module.exports = Message;