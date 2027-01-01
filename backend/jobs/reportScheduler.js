const fs = require('fs');
const path = require('path');
const cron = require('node-cron');
const { exportPartnersToExcel, exportMissionsToExcel } = require('../services/exportService');

const EXPORT_DIR = path.join(__dirname, '..', 'exports');

function ensureExportDir() {
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
}

async function runDailyExcelExport({ PartnerModel, PartnerDraft, MissionModel, AutomationLog }) {
  ensureExportDir();

  const partners = PartnerModel && typeof PartnerModel.findAll === 'function'
    ? await PartnerModel.findAll({ raw: true })
    : [];
  const drafts = PartnerDraft && typeof PartnerDraft.findAll === 'function'
    ? await PartnerDraft.findAll({ raw: true })
    : [];
  const missions = MissionModel && typeof MissionModel.findAll === 'function'
    ? await MissionModel.findAll({ raw: true })
    : [];

  const partnersBuffer = await exportPartnersToExcel(partners, drafts);
  const missionsBuffer = await exportMissionsToExcel(missions);

  const stamp = new Date().toISOString().slice(0, 10);
  const partnersPath = path.join(EXPORT_DIR, `partenaires_${stamp}.xlsx`);
  const missionsPath = path.join(EXPORT_DIR, `missions_${stamp}.xlsx`);

  fs.writeFileSync(partnersPath, Buffer.from(partnersBuffer));
  fs.writeFileSync(missionsPath, Buffer.from(missionsBuffer));

  if (AutomationLog) {
    await AutomationLog.create({
      action: 'EXCEL_EXPORT_CRON',
      source: 'scheduler',
      payload: { partnersPath, missionsPath, partnersCount: partners.length, draftsCount: drafts.length, missionsCount: missions.length },
    });
  }

  return { partnersPath, missionsPath };
}

function startReportScheduler(models) {
  // Tous les jours à 20h00 (heure serveur)
  cron.schedule('0 20 * * *', async () => {
    try {
      await runDailyExcelExport(models);
      console.log('[reportScheduler] Exports Excel quotidiens générés.');
    } catch (err) {
      console.error('[reportScheduler] Erreur export cron:', err.message);
    }
  });
}

module.exports = { startReportScheduler, runDailyExcelExport };