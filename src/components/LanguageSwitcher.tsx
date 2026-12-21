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
          className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2 transition-all duration-300 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${(english ? language === 'en' : language === 'es') ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-primary/15'}`}>
          <svg aria-hidden="true" focusable="false" viewBox="0 0 60 40" className="h-3 w-[18px] shrink-0 overflow-hidden rounded-sm">
            {language === 'es' ? <>
              <path fill="#AA151B" d="M0 0h60v40H0z" />
              <path fill="#F1BF00" d="M0 10h60v20H0z" />
            </> : <>
              <path fill="#012169" d="M0 0h60v40H0z" />
              <path stroke="#FFF" strokeWidth="8" d="m0 0 60 40M60 0 0 40" />
              <path stroke="#C8102E" strokeWidth="3" d="m0 0 60 40M60 0 0 40" />
              <path stroke="#FFF" strokeWidth="13" d="M30 0v40M0 20h60" />
              <path stroke="#C8102E" strokeWidth="7" d="M30 0v40M0 20h60" />
            </>}
          </svg>
          {language.toUpperCase()}
        </Link>
      ))}
    </div>
  );
}