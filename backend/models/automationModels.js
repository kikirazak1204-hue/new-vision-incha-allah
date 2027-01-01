const { DataTypes } = require('sequelize');

function initAutomationModels(sequelize) {
  const ConversationState = sequelize.define('ConversationState', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    source: { type: DataTypes.ENUM('whatsapp', 'app'), allowNull: false },
    contactId: { type: DataTypes.STRING, allowNull: false, unique: 'unique_source_contact' },
    state: {
      type: DataTypes.ENUM('IDLE', 'QUALIFICATION_MISSION', 'INSCRIPTION_PARTENAIRE', 'DONE'),
      defaultValue: 'IDLE',
    },
    isPaused: { type: DataTypes.BOOLEAN, defaultValue: false },
    collectedData: { type: DataTypes.JSON, defaultValue: {} },
    history: { type: DataTypes.JSON, defaultValue: [] },
  }, { tableName: 'automation_conversations', timestamps: true });

  const PartnerDraft = sequelize.define('PartnerDraft', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    phone: { type: DataTypes.STRING, allowNull: false },
    fullName: { type: DataTypes.STRING, allowNull: true },
    serviceType: { type: DataTypes.STRING, allowNull: true },
    quartier: { type: DataTypes.STRING, allowNull: true },
    experience: { type: DataTypes.STRING, allowNull: true },
    documentsUrls: { type: DataTypes.JSON, defaultValue: [] },
    status: {
      type: DataTypes.ENUM('EN_ATTENTE_VALIDATION', 'VALIDE', 'REJETE'),
      defaultValue: 'EN_ATTENTE_VALIDATION',
    },
    notes: { type: DataTypes.TEXT, allowNull: true },
  }, { tableName: 'automation_partner_drafts', timestamps: true });

  const AutomationLog = sequelize.define('AutomationLog', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    action: { type: DataTypes.STRING, allowNull: false },
    source: { type: DataTypes.STRING, allowNull: true },
    payload: { type: DataTypes.JSON, defaultValue: {} },
  }, { tableName: 'automation_logs', timestamps: true });

  return { ConversationState, PartnerDraft, AutomationLog };
}

module.exports = { initAutomationModels };