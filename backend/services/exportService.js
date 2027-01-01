const ExcelJS = require('exceljs');

function applyHeaderStyle(sheet) {
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1F4E78' },
  };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: sheet.columnCount },
  };
}

async function exportPartnersToExcel(partners = [], drafts = []) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Kanari Service';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Partenaires');
  sheet.columns = [
    { header: 'ID', key: 'id', width: 10 },
    { header: 'Nom complet', key: 'fullName', width: 25 },
    { header: 'Téléphone', key: 'phone', width: 18 },
    { header: 'Métier / Service', key: 'serviceType', width: 22 },
    { header: 'Quartier', key: 'quartier', width: 20 },
    { header: 'Statut', key: 'status', width: 24 },
    { header: 'Date', key: 'createdAt', width: 20 },
  ];

  const rows = [
    ...partners.map((p) => ({
      id: p.id,
      fullName: p.nom || p.fullName || p.name || '',
      phone: p.telephone || p.phone || '',
      serviceType: p.service || p.specialite || p.serviceType || '',
      quartier: p.quartier || p.zone || '',
      status: p.statut || p.status || 'ACTIF',
      createdAt: p.createdAt ? new Date(p.createdAt).toLocaleString('fr-FR') : '',
    })),
    ...drafts.map((d) => ({
      id: `DRAFT-${d.id}`,
      fullName: d.fullName || '',
      phone: d.phone || '',
      serviceType: d.serviceType || '',
      quartier: d.quartier || '',
      status: d.status || 'EN_ATTENTE_VALIDATION',
      createdAt: d.createdAt ? new Date(d.createdAt).toLocaleString('fr-FR') : '',
    })),
  ];

  rows.forEach((r) => sheet.addRow(r));
  applyHeaderStyle(sheet);

  return workbook.xlsx.writeBuffer();
}

async function exportMissionsToExcel(missions = []) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Kanari Service';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Missions');
  sheet.columns = [
    { header: 'ID', key: 'id', width: 10 },
    { header: 'Client', key: 'client', width: 22 },
    { header: 'Téléphone', key: 'phone', width: 18 },
    { header: 'Service', key: 'service', width: 22 },
    { header: 'Quartier', key: 'quartier', width: 18 },
    { header: 'Description', key: 'description', width: 40 },
    { header: 'Statut', key: 'status', width: 24 },
    { header: 'Date', key: 'createdAt', width: 20 },
  ];

  missions.forEach((m) => {
    sheet.addRow({
      id: m.id,
      client: m.clientName || m.client || '',
      phone: m.clientPhone || m.phone || '',
      service: m.serviceType || m.service || '',
      quartier: m.quartier || m.zone || '',
      description: m.description || '',
      status: m.statut || m.status || 'EN_ATTENTE_COORDINATION',
      createdAt: m.createdAt ? new Date(m.createdAt).toLocaleString('fr-FR') : '',
    });
  });

  applyHeaderStyle(sheet);

  return workbook.xlsx.writeBuffer();
}

module.exports = { exportPartnersToExcel, exportMissionsToExcel };