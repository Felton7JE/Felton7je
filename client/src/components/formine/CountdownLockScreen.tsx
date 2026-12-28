import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Lock, Sparkles } from 'lucide-react';
import type { GalleryLanguage } from '@/data/formineGalleryData';

interface CountdownLockScreenProps {
  targetTimestamp: number;
  language: GalleryLanguage;
  onToggleLanguage: () => void;
  onUnlock: () => void;
}

interface TimeRemaining {
  totalMs: number;
  totalHours: number;
  days: number;
  hoursOfDay: number;
  minutes: number;
  seconds: number;
}

function computeRemaining(targetTimestamp: number): TimeRemaining {
  const totalMs = Math.max(0, targetTimestamp - Date.now());
  const totalSeconds = Math.floor(totalMs / 1000);
  const totalHours = Math.floor(totalSeconds / 3600);
  const days = Math.floor(totalSeconds / 86400);
  const hoursOfDay = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { totalMs, totalHours, days, hoursOfDay, minutes, seconds };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function CountdownLockScreen({
  targetTimestamp,
  language,
  onToggleLanguage,
  onUnlock,
}: CountdownLockScreenProps) {
  const [time, setTime] = useState<TimeRemaining>(() => computeRemaining(targetTimestamp));

  useEffect(() => {
    const tick = () => {
      const next = computeRemaining(targetTimestamp);
      setTime(next);
      if (next.totalMs <= 0) {
        onUnlock();
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [targetTimestamp, onUnlock]);

  const hoursLabel = language === 'pt' ? 'HORAS' : 'HOURS';
  const minutesLabel = language === 'pt' ? 'MINUTOS' : 'MINUTES';
  const secondsLabel = language === 'pt' ? 'SEGUNDOS' : 'SECONDS';

  return (
    <div className="fixed inset-0 w-full h-[100dvh] overflow-hidden bg-[#0a0908] text-[#f5ede0] flex flex-col justify-between select-none">
      {/* Iluminação quente minimalista ao fundo */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[520px] rounded-full opacity-25 blur-[110px]"
          style={{
            background:
              'radial-gradient(circle, rgba(240,194,122,0.55) 0%, rgba(196,138,68,0.18) 45%, rgba(10,9,8,0) 75%)',
          }}
        />
        <div
          className="absolute -bottom-36 left-1/2 -translate-x-1/2 w-[680px] h-[340px] rounded-full opacity-20 blur-[95px]"
          style={{
            background:
              'radial-gradient(ellipse, rgba(227,185,120,0.42) 0%, rgba(10,9,8,0) 72%)',
          }}
        />
      </div>

      {/* Top Bar Minimalista sem spoilers */}
      <header className="relative z-20 px-5 sm:px-8 pt-5 pb-3 flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em] text-[#a79b8a]">
          <Lock size={12} className="text-[#dfba7a]" />
          <span>01 • 01 • 2027</span>
        </div>

        <button
          onClick={onToggleLanguage}
          className="px-2.5 py-1.5 rounded-full bg-[#1a1714]/80 border border-white/12 text-[10px] font-mono uppercase tracking-wider text-[#c5b9a8] hover:text-white transition-colors cursor-pointer backdrop-blur-md shrink-0"
          title="Mudar idioma / Switch language"
        >
          {language.toUpperCase()}
        </button>
      </header>

      {/* Conteúdo Central: Apenas Contagem para 2027 */}
      <main className="relative z-20 flex-1 flex items-center justify-center px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          className="w-full max-w-xl text-center"
        >
          {/* Emblema */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#e3b978]/10 border border-[#e3b978]/30 text-[#ecc98d] text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.24em] mb-5">
            <Sparkles size={12} />
            <span>{language === 'pt' ? 'SURPRESA • 2027' : 'SURPRISE • 2027'}</span>
          </div>

          {/* Título */}
          <h1 className="text-3xl sm:text-5xl font-serif font-semibold text-[#faf4eb] tracking-tight leading-tight">
            {language === 'pt' ? 'Contagem para 2027' : 'Countdown to 2027'}
          </h1>

          <p className="mt-3 text-xs sm:text-sm text-[#bfb3a3] max-w-md mx-auto leading-relaxed">
            {language === 'pt'
              ? 'Algo especial está guardado para si e será revelado exatamente às 00:00.'
              : 'Something special is waiting for you and will be revealed right at 00:00.'}
          </p>

          {/* Relógio Principal em Horas : Minutos : Segundos */}
          <div className="mt-8 sm:mt-10 grid grid-cols-3 gap-2.5 sm:gap-4 max-w-lg mx-auto">
            {[
              { value: pad2(time.totalHours), label: hoursLabel, highlight: true },
              { value: pad2(time.minutes), label: minutesLabel, highlight: false },
              { value: pad2(time.seconds), label: secondsLabel, highlight: false },
            ].map((item) => (
              <div
                key={item.label}
                className={`relative rounded-2xl sm:rounded-3xl px-3 py-5 sm:py-7 backdrop-blur-md border shadow-[0_18px_50px_rgba(0,0,0,0.65)] ${
                  item.highlight
                    ? 'bg-gradient-to-b from-[#231c14]/90 to-[#14110e]/95 border-[#e3b978]/45'
                    : 'bg-[#151310]/85 border-white/12'
                }`}
              >
                <div
                  className={`text-4xl sm:text-6xl font-mono font-bold tabular-nums tracking-tight ${
                    item.highlight ? 'text-[#f4d299]' : 'text-[#faf4eb]'
                  }`}
                >
                  {item.value}
                </div>
                <div className="mt-2 text-[9px] sm:text-[11px] font-mono uppercase tracking-[0.22em] text-[#a99d8d]">
                  {item.label}
                </div>
              </div>
            ))}
          </div>

          {/* Resumo complementar */}
          <div className="mt-6 inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 px-4 py-2 rounded-full bg-white/[0.03] border border-white/10 text-[11px] sm:text-xs text-[#cbbda9]">
            <span className="inline-flex items-center gap-1.5 text-[#e6c389] font-medium">
              <Clock size={13} />
              {language === 'pt'
                ? time.days > 0
                  ? `${time.days} ${time.days === 1 ? 'dia' : 'dias'} e ${time.hoursOfDay}h`
                  : 'Menos de 24 horas'
                : time.days > 0
                  ? `${time.days} ${time.days === 1 ? 'day' : 'days'} & ${time.hoursOfDay}h`
                  : 'Less than 24 hours'}
            </span>
            <span className="text-white/20">•</span>
            <span className="font-mono text-[#a99d8d]">01 / 01 / 2027 • 00:00</span>
          </div>

          <p className="mt-6 text-[11px] text-[#8f8476] tracking-wide">
            {language === 'pt'
              ? 'Guarde este link e volte às 00:00 de 2027 ✨'
              : 'Save this link and return at 00:00 in 2027 ✨'}
          </p>
        </motion.div>
      </main>

      {/* Rodapé Discreto */}
      <footer className="relative z-20 px-6 pb-5 pt-3 text-center">
        <div className="max-w-md mx-auto border-t border-white/10 pt-3">
          <p className="text-[11px] text-[#b4a796]/75 font-light tracking-[0.18em] uppercase font-mono">
            2027
          </p>
        </div>
      </footer>
    </div>
  );
}
