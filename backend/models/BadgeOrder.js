const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  const BadgeOrder = sequelize.define(
    'BadgeOrder',
    {
      id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true,
      },
      kanariId: {
        type: DataTypes.STRING(40),
        allowNull: false,
        unique: true,
      },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      fournisseurId: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      accountType: {
        type: DataTypes.STRING(30),
        allowNull: true,
        defaultValue: 'client',
      },
      fullName: {
        type: DataTypes.STRING(120),
        allowNull: false,
      },
      badgeRole: {
        type: DataTypes.STRING(80),
        allowNull: false,
        defaultValue: 'Membre Kanari',
      },
      metier: {
        type: DataTypes.STRING(120),
        allowNull: true,
      },
      category: {
        type: DataTypes.STRING(120),
        allowNull: false,
      },
      activities: {
        type: DataTypes.JSON,
        allowNull: true,
      },
      photoUrl: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      zoneIntervention: {
        type: DataTypes.STRING(120),
        allowNull: true,
        defaultValue: 'Niamey',
      },
      promoCode: {
        type: DataTypes.STRING(40),
        allowNull: false,
      },
      supportType: {
        type: DataTypes.STRING(100),
        allowNull: false,
        defaultValue: 'Carte PVC Rigide (85,6 × 54 mm)',
      },
      amount: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      badgePaid: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      badgeStatus: {
        type: DataTypes.STRING(30),
        allowNull: false,
        defaultValue: 'ACTIF',
      },
      paidAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      status: {
        type: DataTypes.ENUM(
          'PENDING_PAYMENT',
          'PAID_TO_PRINT',
          'READY_FOR_PICKUP',
          'DELIVERED'
        ),
        allowNull: false,
        defaultValue: 'PENDING_PAYMENT',
      },
    },
    {
      tableName: 'badge_orders',
      timestamps: true,
      indexes: [
        { fields: ['promoCode'] },
        { fields: ['badgePaid'] },
        { fields: ['status'] },
        { fields: ['userId'] },
      ],
    }
  );

  BadgeOrder.associate = (models) => {
    if (models.User) {
      BadgeOrder.belongsTo(models.User, {
        foreignKey: 'userId',
        as: 'userBadgeOrder',
        constraints: false,
      });
    }
  };

  return BadgeOrder;
};