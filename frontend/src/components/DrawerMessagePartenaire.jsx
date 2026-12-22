import React from 'react';

export default function DrawerMessagePartenaire({ open, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
      <div className="w-full max-w-md bg-white p-4 shadow-xl">
        <div className="flex items-center justify-between border-b pb-2">
          <h2 className="text-base font-semibold">Message partenaire</h2>
          <button type="button" onClick={onClose} className="text-sm text-gray-600">
            Fermer
          </button>
        </div>
        <p className="mt-4 text-sm text-gray-600">
          Messagerie partenaire en cours de chargement.
        </p>
      </div>
    </div>
  );
}