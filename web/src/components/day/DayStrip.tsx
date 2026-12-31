import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { DAY_MOMENTS, guamNow } from '../../data/day';
import { PronunciationButton } from '../PronunciationButton';
import { CTA, ROOT } from './DayChrome';
import { DayScene } from './DayScenes';
import { calmMotion, dayMemory } from './dayMemory';
import './day.css';

/** The four parts of the day. A phone shows one at a time, opening on Guam's own hour. */
export function DayStrip() {
  const strip = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => guamNow());
  const [start] = useState(() => dayMemory.index ?? now.index);
  const [current, setCurrent] = useState(start);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(guamNow()), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  const goTo = useCallback((index: number, smooth: boolean) => {
    const el = strip.current;
    if (!el) return;
    el.scrollTo?.({ left: (el.scrollWidth - el.clientWidth) * (index / 3), behavior: smooth && !calmMotion() ? 'smooth' : 'instant' });
  }, []);

  useLayoutEffect(() => { goTo(start, false); }, [goTo, start]);

  const onScroll = () => {
    const el = strip.current;
    const range = el ? el.scrollWidth - el.clientWidth : 0;
    if (!el || range <= 0) return;
    const index = Math.round(Math.min(1, Math.max(0, el.scrollLeft / range)) * 3);
    if (index !== current) { dayMemory.index = index; setCurrent(index); }
  };

  return (
    <div>
      <div role="group" aria-label="Parts of the day" className="grid grid-cols-4 px-2 bigtext:grid-cols-2 lg:hidden">
        {DAY_MOMENTS.map((moment, index) => (
          <button key={moment.id} type="button" aria-current={index === current ? 'true' : undefined} onClick={() => goTo(index, true)} className={`min-h-11 border-b-4 px-1 text-base max-[359px]:text-sm bigtext:!text-[min(1rem,7.5vw)] ${index === current ? 'border-action font-bold text-ink' : 'border-transparent font-medium text-muted'}`}>{moment.name}</button>
        ))}
      </div>

      <div ref={strip} onScroll={onScroll} aria-label="The day, morning to bedtime" role="group" className="day-strip scrollbar-hide flex overflow-x-auto lg:flex-wrap lg:overflow-visible">
        {DAY_MOMENTS.map((moment, index) => (
          <section key={moment.id} aria-labelledby={`day-${moment.id}`} data-m={moment.id} className="day-sky relative flex w-full flex-none flex-col sm:w-1/2 lg:w-auto lg:min-w-[15rem] lg:flex-1">
            <div className="px-4 pt-2 lg:px-6 lg:pt-6">
              <p className="flex min-h-7 items-center gap-2 whitespace-nowrap bigtext:whitespace-normal text-base font-semibold">
                <span className="max-lg:sr-only">{moment.name}</span>
                {index === now.index && <span className="rounded-full bg-surface px-2.5 py-0.5 text-sm text-ink">{now.time} on Guam</span>}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 lg:block">
                <div className="min-w-0">
                  <h2 id={`day-${moment.id}`} lang="ch" className="font-chamorro text-[2.5rem] font-semibold leading-[1.15] tracking-tight bigtext:!text-[min(2.5rem,18vw)] sm:max-md:text-[2.125rem] max-[379px]:text-[2.125rem] max-[339px]:text-[1.875rem] lg:mt-1 lg:text-[clamp(2rem,3vw,3.5rem)]">{moment.phrase.chamorro}</h2>
                  <p className="text-lg">{moment.phrase.english}</p>
                </div>
                <div className="day-sound day-sound--round lg:mt-3"><PronunciationButton text={moment.phrase.chamorro} label="Hear it" /></div>
              </div>
            </div>
            {/* Same place as the button below it, for a child who taps the picture first. */}
            <Link to={`${ROOT}/${moment.id}`} onClick={() => { dayMemory.index = index; }} tabIndex={-1} aria-hidden="true" className="no-press day-window mt-auto block"><DayScene id={moment.id} /></Link>
            <div data-m={moment.id} className="day-earth px-4 pb-4 pt-2 lg:px-6 lg:pb-7">
              <Link to={`${ROOT}/${moment.id}`} onClick={() => { dayMemory.index = index; }} className={`${CTA} ${index === now.index ? '' : 'lg:bg-surface lg:text-ink'}`}>
                {moment.openLabel} <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
