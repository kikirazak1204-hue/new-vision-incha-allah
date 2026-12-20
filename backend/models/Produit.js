const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Produit = sequelize.define('Produit', {
    id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    nom: {
        type: DataTypes.STRING,
        allowNull: false
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    prix: {
        type: DataTypes.FLOAT,
        allowNull: false
    },
    image: {
        type: DataTypes.STRING,
        allowNull: true
    },
    images: {
        type: DataTypes.TEXT,
        allowNull: true,
        get() {
            const brut = this.getDataValue('images');
            if (!brut) return this.getDataValue('image') ? [this.getDataValue('image')] : [];
            try {
                const liste = JSON.parse(brut);
                return Array.isArray(liste) ? liste : [];
            } catch {
                return this.getDataValue('image') ? [this.getDataValue('image')] : [];
            }
        },
        set(valeur) {
            const liste = Array.isArray(valeur) ? valeur.filter(Boolean).slice(0, 4) : [];
            this.setDataValue('images', liste.length ? JSON.stringify(liste) : null);
        }
    },
    categorie: {
        type: DataTypes.STRING,
        allowNull: true
    },
    quantite: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0
    },
    fournisseurId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },
    serviceId: {
        type: DataTypes.INTEGER,
        allowNull: true
    }
}, {
    tableName: 'produits',
    timestamps: true
});

module.exports = Produit;