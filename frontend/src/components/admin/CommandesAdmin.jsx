import React, { useState, useEffect, useCallback } from 'react';
import {
  getAdminCommandes,
  getAdminCommande,
  adminFixerFraisLivraison,
  adminChangerStatutCommande,
  deleteAdminCommande,
} from '../../util/api';

const MODES_LIVRAISON = {
  retrait: 'Retrait sur place',
  livreur_client: 'Livreur du client',
  kanari: 'Livraison Kanari',
};

const STATUTS_CMD = [
  'EN_ATTENTE',
  'CONFIRMEE',
  'EN_PREPARATION',
  'EN_LIVRAISON',
  'LIVREE',
  'ANNULEE',
];

const liste = (r) => (Array.isArray(r) ? r : r?.data || []);
const fcfa = (n) => `${Number(n || 0).toLocaleString('fr-FR')} FCFA`;

function DetailCommandeModal({ id, onClose, onChange }) {
  const [cmd, setCmd] = useState(null);
  const [frais, setFrais] = useState('');
  const [saving, setSaving] = useState(false);

  const charger = useCallback(async () => {
    try {
      const r = await getAdminCommande(id);
      const data = r?.data || r;
      setCmd(data);
      setFrais(data?.fraisLivraison ?? '');
    } catch (e) {
      alert(e.message);
    }
  }, [id]);

  useEffect(() => {
    charger();
  }, [charger]);

  if (!cmd) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center text-white">
        Chargement…
      </div>
    );
  }

  const client = cmd.clientCommande || cmd.client || {};
  const paiements = Array.isArray(cmd.paiementsCommande) ? cmd.paiementsCommande : [];

  const enregistrerFrais = async () => {
    setSaving(true);
    try {
      await adminFixerFraisLivraison(cmd.id, Number(frais));
      await charger();
      onChange();
    } catch (e) {
      alert(e.message);
    } finally {
      setSaving(false);
    }
  };

  const changerStatut = async (statut) => {
    setSaving(true);
    try {
      await adminChangerStatutCommande(cmd.id, statut);
      await charger();
      onChange();
    } catch (e) {
      alert(e.message);
    } finally {
      setSaving(false);
    }
  };

  const supprimer = async () => {
    if (!window.confirm(`Supprimer la commande #${cmd.id} ?`)) return;
    setSaving(true);
    try {
      await deleteAdminCommande(cmd.id);
      onChange();
      onClose();
    } catch (e) {
      alert(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl w-full max-w-3xl p-6 space-y-5 text-left my-4">
        <div className="flex justify-between items-start gap-3">
          <div>
            <h3 className="font-black text-lg text-[#061a3a]">Commande #{cmd.id}</h3>
            <p className="text-xs text-slate-500">
              Client : {client.prenom || ''} {client.nom || '—'} · {client.telephone || cmd.telephone || '—'} · Rôle : {client.role || 'client'}
            </p>
            <p className="text-xs text-slate-500">
              Livraison : <b>{MODES_LIVRAISON[cmd.modeLivraison] || cmd.modeLivraison || '—'}</b> · Frais : <b>{cmd.statutFraisLivraison || '—'}</b>
            </p>
            {cmd.adresse && <p className="text-xs text-slate-600 mt-1">Adresse : {cmd.adresse}</p>}
          </div>
          <button onClick={onClose} className="text-xl text-slate-500">×</button>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-3.5 rounded-2xl">
          <div>Articles / Total : <b>{fcfa(cmd.montantTotal)}</b></div>
          <div>Frais livraison : <b>{fcfa(cmd.fraisLivraison)}</b></div>
          <div>Code remise : <b className="font-mono">{cmd.codeConfirmation || '—'}</b></div>
        </div>

        <div className="border border-slate-200 rounded-2xl p-4 space-y-3">
          <h4 className="font-black text-sm">Frais de livraison Kanari (2e temps)</h4>
          <div className="flex flex-wrap gap-2 items-center">
            <input
              type="number"
              min="0"
              value={frais}
              onChange={(e) => setFrais(e.target.value)}
              placeholder="Montant FCFA"
              className="border border-slate-200 rounded-xl p-2.5 text-sm w-48"
            />
            <button
              disabled={saving || frais === ''}
              onClick={enregistrerFrais}
              className="px-4 py-2.5 rounded-xl text-xs font-bold bg-blue-600 text-white disabled:opacity-50"
            >
              Fixer et marquer défini
            </button>
          </div>
        </div>

        <div className="border border-slate-200 rounded-2xl p-4 space-y-2">
          <h4 className="font-black text-sm">Statut de la commande</h4>
          <div className="flex flex-wrap gap-2">
            {STATUTS_CMD.map((s) => (
              <button
                key={s}
                disabled={saving || cmd.statut === s}
                onClick={() => changerStatut(s)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  cmd.statut === s ? 'bg-slate-900 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {paiements.length > 0 && (
          <div className="border border-slate-200 rounded-2xl p-4 space-y-1.5 text-xs">
            <h4 className="font-black text-sm">Paiements liés ({paiements.length})</h4>
            {paiements.map((p) => (
              <p key={p.id} className="text-slate-600">
                #{p.id} · {p.typePaiement || 'COMMANDE'} · {fcfa(p.montant)} · <b>{p.statut}</b> · {p.modePaiement}
              </p>
            ))}
          </div>
        )}

        <div className="flex justify-between pt-2">
          <button
            disabled={saving}
            onClick={supprimer}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-red-50 text-red-700"
          >
            Supprimer
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CommandesAdmin() {
  const [commandes, setCommandes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statut, setStatut] = useState('');
  const [modeLivraison, setModeLivraison] = useState('');
  const [statutFrais, setStatutFrais] = useState('');
  const [detailId, setDetailId] = useState(null);

  const charger = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (statut) params.statut = statut;
      if (modeLivraison) params.modeLivraison = modeLivraison;
      if (statutFrais) params.statutFraisLivraison = statutFrais;
      const res = await getAdminCommandes(params);
      setCommandes(liste(res));
    } catch (e) {
      alert(e.message);
    } finally {
      setLoading(false);
    }
  }, [statut, modeLivraison, statutFrais]);

  useEffect(() => {
    charger();
  }, [charger]);

  return (
    <div className="p-5 space-y-4 text-left">
      <div className="flex flex-wrap gap-3 items-center">
        <select
          value={statut}
          onChange={(e) => setStatut(e.target.value)}
          className="border border-slate-200 rounded-xl p-2 text-sm"
        >
          <option value="">Tous statuts</option>
          {STATUTS_CMD.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={modeLivraison}
          onChange={(e) => setModeLivraison(e.target.value)}
          className="border border-slate-200 rounded-xl p-2 text-sm"
        >
          <option value="">Tous modes livraison</option>
          <option value="kanari">Livraison Kanari</option>
          <option value="retrait">Retrait sur place</option>
          <option value="livreur_client">Livreur du client</option>
        </select>

        <select
          value={statutFrais}
          onChange={(e) => setStatutFrais(e.target.value)}
          className="border border-slate-200 rounded-xl p-2 text-sm"
        >
          <option value="">Tous frais</option>
          <option value="a_definir">Frais à définir</option>
          <option value="defini">Frais définis</option>
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Chargement…</p>
      ) : commandes.length === 0 ? (
        <p className="text-sm text-slate-500 p-8 text-center">Aucune commande.</p>
      ) : (
        <div className="space-y-3">
          {commandes.map((c) => {
            const client = c.clientCommande || c.client || {};
            return (
              <button
                key={c.id}
                onClick={() => setDetailId(c.id)}
                className="w-full text-left border border-slate-200 rounded-2xl p-4 hover:bg-slate-50 flex flex-wrap justify-between gap-3"
              >
                <div>
                  <p className="font-bold text-sm text-[#061a3a]">
                    #{c.id} · {client.nom || c.telephone || 'Client'} · {MODES_LIVRAISON[c.modeLivraison] || c.modeLivraison || '—'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {c.adresse || 'Sans adresse'} · Frais : {c.statutFraisLivraison || '—'} ({fcfa(c.fraisLivraison)})
                  </p>
                </div>
                <div className="text-right text-xs">
                  <span className="inline-flex px-2.5 py-1 rounded-full font-bold bg-slate-100 text-slate-800">
                    {c.statut || '—'}
                  </span>
                  <p className="mt-1 font-bold">{fcfa(c.montantTotal)}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {detailId && (
        <DetailCommandeModal
          id={detailId}
          onClose={() => setDetailId(null)}
          onChange={charger}
        />
      )}
    </div>
  );
}