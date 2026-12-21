import { Link, useLocation } from 'react-router-dom';
import { isEnglishPath, languagePair } from '@/lib/languages';

export function LanguageSwitcher({ onChange }: { onChange?: () => void }) {
  const { pathname, search } = useLocation();
  const pair = languagePair(pathname);
  const english = isEnglishPath(pathname);
  return (
    <div role="group" aria-label={english ? 'Language' : 'Idioma'} className="inline-flex shrink-0 items-center rounded-full border border-foreground/25 bg-background/40 p-0.5 text-xs font-bold backdrop-blur-sm">
      {(['es', 'en'] as const).map((language) => (
        <Link key={language} to={`${pair?.[language] ?? (language === 'en' ? '/en' : '/')}${pair ? search : ''}`}
          lang={language} aria-label={language === 'es' ? 'Español' : 'English'}
          aria-current={(english ? language === 'en' : language === 'es') ? 'page' : undefined}
          onClick={onChange}
          className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full transition-all duration-300 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${(english ? language === 'en' : language === 'es') ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-primary/15'}`}>
          {language.toUpperCase()}
        </Link>
      ))}
    </div>
  );
}