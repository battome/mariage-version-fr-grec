import { useEffect, useState } from "react";
import { type Language, useLanguage } from "@/lib/i18n";

// Drapeaux en SVG : les émojis drapeaux s'affichent en lettres sous Windows.
const FrenchFlag = () => (
  <svg viewBox="0 0 3 2" className="h-full w-full" aria-hidden="true">
    <rect width="1" height="2" x="0" fill="#002654" />
    <rect width="1" height="2" x="1" fill="#ffffff" />
    <rect width="1" height="2" x="2" fill="#ce1126" />
  </svg>
);

const GreekFlag = () => (
  <svg viewBox="0 0 27 18" className="h-full w-full" aria-hidden="true">
    <rect width="27" height="18" fill="#0d5eaf" />
    {[2, 6, 10, 14].map((y) => (
      <rect key={y} y={y} width="27" height="2" fill="#ffffff" />
    ))}
    <rect width="10" height="10" fill="#0d5eaf" />
    <rect x="4" width="2" height="10" fill="#ffffff" />
    <rect y="4" width="10" height="2" fill="#ffffff" />
  </svg>
);

const choices: { language: Language; label: string; Flag: () => JSX.Element }[] = [
  { language: "fr", label: "Français", Flag: FrenchFlag },
  { language: "el", label: "Ελληνικά", Flag: GreekFlag },
];

const LanguagePicker = () => {
  const { setLanguage } = useLanguage();
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;

  const choose = (language: Language) => {
    setLanguage(language);
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="language-picker-title"
    >
      <div className="wedding-modal w-full max-w-md px-6 py-9 text-center shadow-2xl md:px-10">
        <h2 id="language-picker-title" className="space-y-1 font-accent text-xl text-cream md:text-2xl">
          <span className="block">Choisissez votre langue</span>
          <span className="block" lang="el">
            Επιλέξτε τη γλώσσα σας
          </span>
          <span className="block" lang="en">
            Choose your language
          </span>
        </h2>

        <div className="mt-8 flex justify-center gap-6">
          {choices.map(({ language, label, Flag }) => (
            <button
              key={language}
              type="button"
              onClick={() => choose(language)}
              className="group flex flex-col items-center gap-3 rounded-lg p-3 transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label={label}
            >
              <span className="block h-16 w-24 overflow-hidden rounded-md shadow-lg ring-1 ring-cream/30 transition group-hover:ring-2 group-hover:ring-accent md:h-20 md:w-[120px]">
                <Flag />
              </span>
              <span className="font-accent text-base tracking-wide text-cream/90">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default LanguagePicker;
