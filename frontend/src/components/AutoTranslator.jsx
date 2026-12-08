import React, { useState, useEffect, useRef } from 'react';

const LANGUAGES = [
  { code: 'fr', label: 'Français (FR)' },
  { code: 'en', label: 'English (EN)' },
  { code: 'de', label: 'Deutsch (DE)' },
  { code: 'ru', label: 'Русский (RU)' },
];

function setGoogleTranslateCookie(langCode) {
  const value = `/fr/${langCode}`;
  document.cookie = `googtrans=${value}; path=/`;
  const host = window.location.hostname;
  if (host && host.includes('.')) {
    document.cookie = `googtrans=${value}; domain=.${host}; path=/`;
  }
}

export default function AutoTranslator() {
  const [open, setOpen] = useState(false);
  const [selectedLang, setSelectedLang] = useState('fr');
  const containerRef = useRef(null);

  useEffect(() => {
    window.googleTranslateElementInit = () => {
      if (
        window.google &&
        window.google.translate &&
        document.getElementById('google_translate_element')
      ) {
        try {
          new window.google.translate.TranslateElement(
            {
              pageLanguage: 'fr',
              includedLanguages: 'fr,en,de,ru',
              layout: window.google.translate.TranslateElement.InlineLayout.SIMPLE,
              autoDisplay: false,
            },
            'google_translate_element'
          );
        } catch (err) {
          console.warn('Initialisation Google Translate :', err);
        }
      }
    };

    if (!document.getElementById('google-translate-script')) {
      const script = document.createElement('script');
      script.id = 'google-translate-script';
      script.src =
        'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.async = true;
      document.body.appendChild(script);
    } else if (window.google?.translate) {
      window.googleTranslateElementInit();
    }
  }, []);

  const handleSelectLanguage = (langCode) => {
    setSelectedLang(langCode);
    setGoogleTranslateCookie(langCode);

    const selectEl = document.querySelector('.goog-te-combo');
    if (selectEl) {
      selectEl.value = langCode;
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      window.location.reload();
    }
    setOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className="fixed bottom-4 right-4 z-50 flex flex-col items-end notranslate"
      translate="no"
    >
      <div
        className={`mb-2 w-52 rounded-xl border border-slate-700 bg-slate-900 p-2.5 text-white shadow-2xl transition-all ${
          open ? 'block' : 'hidden'
        }`}
      >
        <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          Langue de la page
        </p>

        <div className="space-y-1">
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => handleSelectLanguage(lang.code)}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                selectedLang === lang.code
                  ? 'bg-[#F2B632] text-[#061A3A] font-extrabold'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <span>{lang.label}</span>
              {selectedLang === lang.code && <span>✓</span>}
            </button>
          ))}
        </div>

        <div className="mt-2 border-t border-slate-800 pt-2">
          <div
            id="google_translate_element"
            className="overflow-hidden rounded-lg"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title="Traduire la page"
        aria-label="Traduire la page"
        className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#061A3A] text-lg text-white shadow-lg transition-all hover:scale-105 hover:bg-[#123D72]"
      >
        🌐
      </button>
    </div>
  );
}