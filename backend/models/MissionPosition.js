// backend/models/MissionPosition.js
// Une seule ligne par mission : la dernière position connue du prestataire.
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const MissionPosition = sequelize.define('MissionPosition', {
    reservationId: { type: DataTypes.INTEGER, primaryKey: true },
    latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: false },
    longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: false },
    precision: { type: DataTypes.FLOAT, allowNull: true },   // en mètres
    vitesse: { type: DataTypes.FLOAT, allowNull: true }      // en m/s
}, {
    sequelize,
    modelName: 'MissionPosition',
    tableName: 'mission_positions',
    freezeTableName: true,
    timestamps: true,
    createdAt: false // seul updatedAt est utile (fraîcheur de la position)
});

module.exports = MissionPosition;

/* SQL si vous ne synchronisez pas automatiquement les modèles :

CREATE TABLE mission_positions (
  reservationId INT NOT NULL PRIMARY KEY,
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  `precision` FLOAT NULL,
  vitesse FLOAT NULL,
  updatedAt DATETIME NOT NULL
);

ALTER TABLE reservations
  ADD COLUMN latitudeClient DECIMAL(10,7) NULL,
  ADD COLUMN longitudeClient DECIMAL(10,7) NULL;
*/