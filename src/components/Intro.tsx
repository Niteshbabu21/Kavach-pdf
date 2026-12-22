import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

const SESSION_KEY = 'kavach:intro-played';

/**
 * Opening sequence, kept deliberately plain: the shield draws itself in
 * one stroke, the wordmark rises letter by letter, a single hairline
 * fills, then the whole thing dissolves into the hero. About 1.5s,
 * once per session, click/key skips, reduced-motion skips, and a hard
 * timeout guarantees it can never block the app underneath.
 */
export function IntroOverlay() {
  const [state, setState] = useState<'playing' | 'leaving' | 'gone'>(() => {
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return 'gone';
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return 'gone';
      }
    } catch {
      return 'gone';
    }
    return 'playing';
  });

  useEffect(() => {
    if (state !== 'playing') return;
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // ignore
    }
    const leave = () => setState('leaving');
    const timers = [
      window.setTimeout(leave, 1480),
      window.setTimeout(() => setState('gone'), 2200),
    ];
    const skip = () => leave();
    window.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', skip);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('keydown', skip);
    };
  }, [state]);

  useEffect(() => {
    if (state !== 'leaving') return;
    const t = window.setTimeout(() => setState('gone'), 420);
    return () => clearTimeout(t);
  }, [state]);

  if (state === 'gone') return null;

  const word = 'Kavach';
  return (
    <div
      aria-hidden
      className={`kavach-intro fixed inset-0 z-[80] overflow-hidden ${
        state === 'leaving' ? 'kavach-intro-leaving' : ''
      }`}
    >
      <div className="kavach-intro-frame">
        <div className="flex items-baseline justify-between">
          <p className="kavach-intro-meta">Kavach PDF</p>
          <p className="kavach-intro-meta">52 tools</p>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-24 w-24 sm:h-28 sm:w-28"
          >
            <path
              className="kavach-shield-path"
              stroke="#34d399"
              d="M12 2.5l7.5 2.7v5.3c0 4.9-3.2 9-7.5 10.7C7.7 19.5 4.5 15.4 4.5 10.5V5.2L12 2.5z"
            />
            <path
              className="kavach-check-path"
              stroke="#e7f6ef"
              d="M8.8 11.8l2.2 2.2 4.2-4.4"
            />
          </svg>

          <div className="font-display mt-7 flex overflow-hidden pb-2 text-6xl font-[600] leading-none tracking-[-0.015em] text-neutral-50 sm:text-7xl">
            {word.split('').map((letter, i) => (
              <span
                key={i}
                className="kavach-letter inline-block"
                style={{ animationDelay: `${0.38 + i * 0.035}s` }}
              >
                {letter}
              </span>
            ))}
            <span
              className="kavach-letter ml-3 inline-block text-emerald-300"
              style={{ animationDelay: '0.62s' }}
            >
              PDF
            </span>
          </div>

          <div className="mt-9 h-px w-56 bg-white/12 sm:w-72">
            <div className="kavach-progress h-px bg-emerald-400" />
          </div>
        </div>

        <div className="flex items-baseline justify-between">
          <p className="kavach-intro-meta">Redact · Convert · Organise</p>
          <p className="kavach-intro-meta hidden sm:block">
            Files stay on your device
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Scroll entrance. Content is visible by default; JS adds the hidden state
 * only when IntersectionObserver exists and reduced motion is not requested.
 */
export function Reveal({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    el.classList.add('kavach-reveal-init');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            el.classList.add('kavach-reveal-visible');
            observer.disconnect();
          }
        }
      },
      { threshold: 0.07, rootMargin: '0px 0px -36px 0px' },
    );
    observer.observe(el);
    const fallback = window.setTimeout(
      () => el.classList.add('kavach-reveal-visible'),
      2600,
    );
    return () => {
      observer.disconnect();
      clearTimeout(fallback);
    };
  }, []);

  return (
    <div ref={ref} className={className} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}
