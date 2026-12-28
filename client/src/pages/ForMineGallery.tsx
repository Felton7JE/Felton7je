import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Heart,
  MessageCircle,
  Music,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GALLERY_ARTWORKS,
  GALLERY_CONFIG,
  GALLERY_ROOMS,
  type GalleryArtwork,
  type GalleryLanguage,
} from '@/data/formineGalleryData';
import type { Gallery3DHandle } from '@/components/formine/Gallery3DScene';
import { CountdownLockScreen } from '@/components/formine/CountdownLockScreen';
import {
  LeaveNoteModal,
  PhotoLightboxModal,
  TimelineModal,
} from '@/components/formine/GalleryModals';
import { formatAudioTime, GalleryAudioEngine } from '@/components/formine/ambientAudio';

const LazyGallery3DScene = lazy(() =>
  import('@/components/formine/Gallery3DScene').then((m) => ({
    default: m.Gallery3DScene,
  })),
);

/* ============================================================================
 * CONTROLE CIRCULAR VIRTUAL (D-PAD + JOYSTICK ANALÓGICO) — FIEL À REFERÊNCIA
 * ============================================================================ */
interface VirtualDPadProps {
  onMoveChange: (forward: number, turn: number) => void;
}

function VirtualDPad({ onMoveChange }: VirtualDPadProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activePointerId = useRef<number | null>(null);

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = padRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.32;

      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }

      setKnob({ x: dx, y: dy });
      // Para cima (dy < 0) = andar para frente (+1); esquerda (dx < 0) = girar esquerda (+1)
      const forward = -dy / maxR;
      const turn = -dx / maxR;
      onMoveChange(forward, turn);
    },
    [onMoveChange],
  );

  const resetStick = useCallback(() => {
    activePointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMoveChange(0, 0);
  }, [onMoveChange]);

  const handlePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    activePointerId.current = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    resetStick();
  };

  return (
    <div
      ref={padRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      role="application"
      aria-label="Gallery navigation pad"
      className="relative w-[78px] h-[78px] sm:w-[86px] sm:h-[86px] rounded-full bg-[#1a1816]/72 backdrop-blur-md border border-[#d6c2a5]/30 shadow-[0_8px_30px_rgba(0,0,0,0.65),inset_0_1px_1px_rgba(255,255,255,0.12)] flex items-center justify-center touch-none select-none cursor-pointer"
    >
      {/* Setinhas direcionais sutis dentro do anel */}
      <ChevronUp
        size={13}
        className="pointer-events-none absolute top-1.5 text-[#dfd2bf]/70"
      />
      <ChevronDown
        size={13}
        className="pointer-events-none absolute bottom-1.5 text-[#dfd2bf]/70"
      />
      <ChevronLeft
        size={13}
        className="pointer-events-none absolute left-1.5 text-[#dfd2bf]/70"
      />
      <ChevronRight
        size={13}
        className="pointer-events-none absolute right-1.5 text-[#dfd2bf]/70"
      />

      {/* Botão Central Móvel */}
      <div
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
        className="pointer-events-none w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-b from-[#6e675e]/90 to-[#3f3a34]/95 border border-[#efe2ce]/35 shadow-[0_2px_10px_rgba(0,0,0,0.55)] transition-transform duration-75"
      />
    </div>
  );
}

/* ============================================================================
 * PÁGINA PRINCIPAL: /formine — THE GALLERY OF US • 3D EXHIBITION
 * ============================================================================ */
export default function ForMineGallery() {
  const sceneRef = useRef<Gallery3DHandle>(null);
  const audioRef = useRef<GalleryAudioEngine | null>(null);

  const unlockTimestamp = useMemo(
    () => new Date(GALLERY_CONFIG.unlockDateIso).getTime(),
    [],
  );

  const isOwnerPreview = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('preview') === GALLERY_CONFIG.ownerPreviewKey;
  }, []);

  const [isUnlocked, setIsUnlocked] = useState<boolean>(
    () => isOwnerPreview || Date.now() >= unlockTimestamp,
  );
  const [language, setLanguage] = useState<GalleryLanguage>('pt');
  const [entered, setEntered] = useState(false);
  const [activeRoomId, setActiveRoomId] = useState(1);
  const [activeArtworkIdx, setActiveArtworkIdx] = useState<number>(-1);
  const [selectedArtwork, setSelectedArtwork] = useState<GalleryArtwork | null>(null);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioSeconds, setAudioSeconds] = useState(0);

  // Atualiza título da aba do navegador exclusivamente para /formine
  useEffect(() => {
    const prevTitle = document.title;
    if (!isUnlocked) {
      document.title =
        language === 'pt'
          ? 'Contagem para 2027 • A Nossa Galeria'
          : 'Countdown to 2027 • The Gallery of Us';
    } else {
      document.title =
        language === 'pt'
          ? 'A Nossa Galeria • Exposição 3D'
          : 'The Gallery of Us • 3D Exhibition';
    }
    return () => {
      document.title = prevTitle;
    };
  }, [language, isUnlocked]);

  // Inicializa motor de áudio híbrido apenas quando a galeria estiver desbloqueada
  useEffect(() => {
    if (!isUnlocked) return;
    const engine = new GalleryAudioEngine(
      GALLERY_CONFIG.customAudioUrl,
      (secs, playing) => {
        setAudioSeconds(secs);
        setIsPlayingAudio(playing);
      },
    );
    audioRef.current = engine;
    return () => {
      engine.destroy();
      audioRef.current = null;
    };
  }, [isUnlocked]);

  const handleEnterGallery = async (withAudio: boolean) => {
    setEntered(true);
    if (withAudio && audioRef.current) {
      await audioRef.current.play();
    }
  };

  const handleToggleAudio = async () => {
    if (!audioRef.current) return;
    await audioRef.current.toggle();
  };

  const handlePrevArtwork = () => {
    const nextIdx =
      activeArtworkIdx <= 0 ? GALLERY_ARTWORKS.length - 1 : activeArtworkIdx - 1;
    const art = GALLERY_ARTWORKS[nextIdx];
    setActiveArtworkIdx(nextIdx);
    setActiveRoomId(art.roomId);
    sceneRef.current?.goToArtwork(art.id);
  };

  const handleNextArtwork = () => {
    const nextIdx =
      activeArtworkIdx < 0 || activeArtworkIdx >= GALLERY_ARTWORKS.length - 1
        ? 0
        : activeArtworkIdx + 1;
    const art = GALLERY_ARTWORKS[nextIdx];
    setActiveArtworkIdx(nextIdx);
    setActiveRoomId(art.roomId);
    sceneRef.current?.goToArtwork(art.id);
  };

  const handleJoystickMove = useCallback((forward: number, turn: number) => {
    sceneRef.current?.setJoystickInput(forward, turn);
  }, []);

  const handleVisitFromTimeline = (art: GalleryArtwork) => {
    const idx = GALLERY_ARTWORKS.findIndex((a) => a.id === art.id);
    setActiveArtworkIdx(idx);
    setActiveRoomId(art.roomId);
    sceneRef.current?.goToArtwork(art.id);
  };

  const handleLightboxNavigate = (art: GalleryArtwork) => {
    const idx = GALLERY_ARTWORKS.findIndex((a) => a.id === art.id);
    setActiveArtworkIdx(idx);
    setActiveRoomId(art.roomId);
    setSelectedArtwork(art);
    sceneRef.current?.goToArtwork(art.id);
  };

  const handleUnlock = useCallback(() => {
    setIsUnlocked(true);
  }, []);

  const handleToggleLanguage = useCallback(() => {
    setLanguage((l) => (l === 'pt' ? 'en' : 'pt'));
  }, []);

  // Antes de 01/01/2027 às 00:00 -> bloqueado exclusivamente na contagem regressiva!
  if (!isUnlocked) {
    return (
      <CountdownLockScreen
        targetTimestamp={unlockTimestamp}
        language={language}
        onToggleLanguage={handleToggleLanguage}
        onUnlock={handleUnlock}
      />
    );
  }

  const currentRoom =
    GALLERY_ROOMS.find((r) => r.id === activeRoomId) || GALLERY_ROOMS[0];

  const isAnyModalOpen = Boolean(selectedArtwork || timelineOpen || notesOpen || !entered);

  return (
    <div className="fixed inset-0 w-full h-[100dvh] overflow-hidden bg-[#0c0a09] text-[#f5ede0] select-none">
      {/* ================================================================= */}
      {/* CENA 3D INTERATIVA EM TELA CHEIA                                  */}
      {/* ================================================================= */}
      <Suspense
        fallback={
          <div className="w-full h-full flex flex-col items-center justify-center bg-[#0c0a09] text-[#e3b978] gap-3">
            <div className="w-8 h-8 rounded-full border-2 border-[#e3b978]/30 border-t-[#e3b978] animate-spin" />
            <span className="text-xs font-mono uppercase tracking-[0.22em] text-[#cfc2b0]">
              {language === 'pt' ? 'Preparando Exposição 3D...' : 'Preparing 3D Exhibition...'}
            </span>
          </div>
        }
      >
        <LazyGallery3DScene
          ref={sceneRef}
          language={language}
          paused={isAnyModalOpen}
          onSelectArtwork={(art) => {
            const idx = GALLERY_ARTWORKS.findIndex((a) => a.id === art.id);
            setActiveArtworkIdx(idx);
            setSelectedArtwork(art);
          }}
          onActiveRoomChange={(roomId) => setActiveRoomId(roomId)}
          onActiveArtworkFocus={(artId) => {
            if (artId === null) return;
            const idx = GALLERY_ARTWORKS.findIndex((a) => a.id === artId);
            if (idx >= 0) setActiveArtworkIdx(idx);
          }}
        />
      </Suspense>

      {/* Vinheta superior/inferior para leitura nítida dos controles HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-28 bg-gradient-to-b from-[#0b0a09]/92 via-[#0b0a09]/55 to-transparent z-20" />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#0b0a09]/95 via-[#0b0a09]/65 to-transparent z-20" />

      {/* ================================================================= */}
      {/* TOP BAR DE EXPOSIÇÃO (FIEL À REFERÊNCIA)                          */}
      {/* ================================================================= */}
      <header className="fixed top-0 inset-x-0 z-30 px-4 sm:px-6 pt-3.5 pb-2.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase text-[#f4ece0] truncate">
            {GALLERY_CONFIG.exhibitionTitle[language]}
          </h1>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-[11px] sm:text-xs text-[#b5a998] truncate">
              {currentRoom.name[language]}
            </span>
            {/* Bolinhas clicáveis das 3 salas */}
            <div className="flex items-center gap-1.5 ml-1">
              {GALLERY_ROOMS.map((room) => {
                const active = room.id === activeRoomId;
                return (
                  <button
                    key={room.id}
                    onClick={() => {
                      setActiveRoomId(room.id);
                      sceneRef.current?.goToRoom(room.id);
                    }}
                    title={room.name[language]}
                    className={`rounded-full transition-all cursor-pointer ${
                      active
                        ? 'w-2 h-2 bg-[#f1e5d1] shadow-[0_0_8px_rgba(241,229,209,0.75)]'
                        : 'w-1.5 h-1.5 bg-[#70675c] hover:bg-[#b5a998]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Direita: Nossa Música + Alternador PT/EN discreto */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleToggleAudio}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] sm:text-xs transition-all cursor-pointer backdrop-blur-md ${
              isPlayingAudio
                ? 'bg-[#e3b978]/15 border-[#e3b978]/40 text-[#f3d4a2]'
                : 'bg-[#1a1816]/65 border-white/12 text-[#c8bcb0] hover:text-white'
            }`}
          >
            <Music
              size={13}
              className={isPlayingAudio ? 'text-[#e8c07f] animate-pulse' : 'text-[#c9a369]'}
            />
            <span className="font-medium">
              {GALLERY_CONFIG.songTitle[language]} ({formatAudioTime(audioSeconds)})
            </span>
          </button>

          <button
            onClick={() => setLanguage((l) => (l === 'pt' ? 'en' : 'pt'))}
            className="px-2 py-1.5 rounded-full bg-[#1a1816]/65 border border-white/12 text-[10px] font-mono uppercase tracking-wider text-[#b9ac9b] hover:text-white transition-colors cursor-pointer backdrop-blur-md"
            title="Mudar idioma / Switch language"
          >
            {language.toUpperCase()}
          </button>
        </div>
      </header>

      {/* ================================================================= */}
      {/* BOTTOM HUD — NAVEGAÇÃO 3D & AÇÕES (FIEL À REFERÊNCIA)             */}
      {/* ================================================================= */}
      <div className="fixed bottom-0 inset-x-0 z-30 px-3 sm:px-6 pb-3.5 sm:pb-4 flex flex-col items-center gap-2.5 pointer-events-none">
        {/* Linha 1: < PREV | D-PAD CIRCULAR | NEXT > */}
        <div className="flex items-center justify-center gap-4 sm:gap-6 pointer-events-auto">
          <button
            onClick={handlePrevArtwork}
            className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-full bg-[#1c1a17]/75 hover:bg-[#2a2621]/90 active:scale-95 backdrop-blur-md border border-[#d6c2a5]/28 text-[11px] sm:text-xs font-medium tracking-[0.14em] uppercase text-[#efe7db] shadow-[0_6px_22px_rgba(0,0,0,0.5)] transition-all cursor-pointer"
          >
            <ChevronLeft size={14} />
            <span>{language === 'pt' ? 'ANTERIOR' : 'PREV'}</span>
          </button>

          <VirtualDPad onMoveChange={handleJoystickMove} />

          <button
            onClick={handleNextArtwork}
            className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-full bg-[#1c1a17]/75 hover:bg-[#2a2621]/90 active:scale-95 backdrop-blur-md border border-[#d6c2a5]/28 text-[11px] sm:text-xs font-medium tracking-[0.14em] uppercase text-[#efe7db] shadow-[0_6px_22px_rgba(0,0,0,0.5)] transition-all cursor-pointer"
          >
            <span>{language === 'pt' ? 'PRÓXIMO' : 'NEXT'}</span>
            <ChevronRight size={14} />
          </button>
        </div>

        {/* Micro-instrução de toque */}
        <p className="text-[10px] tracking-[0.2em] uppercase text-[#b8ab9a]/85">
          {language === 'pt' ? 'TOQUE E ARRASTE PARA EXPLORAR' : 'TOUCH & DRAG TO WALK'}
        </p>

        {/* Linha 2: 4 Pílulas de Ação (EXPLORE • TIMELINE • LEAVE A NOTE ♡ • AUDIO) */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5 pointer-events-auto max-w-full">
          <button
            onClick={() => {
              setActiveArtworkIdx(-1);
              setActiveRoomId(1);
              sceneRef.current?.resetExplore();
            }}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full bg-[#1c1a17]/80 hover:bg-[#2a2621] border border-[#d6c2a5]/28 text-[10px] sm:text-[11px] font-medium tracking-[0.09em] uppercase text-[#efe7db] backdrop-blur-md transition-all cursor-pointer"
          >
            <Compass size={13} className="text-[#dec296]" />
            <span>{language === 'pt' ? 'EXPLORAR' : 'EXPLORE'}</span>
          </button>

          <button
            onClick={() => setTimelineOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full bg-[#1c1a17]/80 hover:bg-[#2a2621] border border-[#d6c2a5]/28 text-[10px] sm:text-[11px] font-medium tracking-[0.09em] uppercase text-[#efe7db] backdrop-blur-md transition-all cursor-pointer"
          >
            <Calendar size={13} className="text-[#dec296]" />
            <span>{language === 'pt' ? 'LINHA DO TEMPO' : 'TIMELINE'}</span>
          </button>

          <button
            onClick={() => setNotesOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full bg-[#1c1a17]/80 hover:bg-[#2a2621] border border-[#d6c2a5]/28 text-[10px] sm:text-[11px] font-medium tracking-[0.09em] uppercase text-[#efe7db] backdrop-blur-md transition-all cursor-pointer"
          >
            <MessageCircle size={13} className="text-[#dec296]" />
            <span>{language === 'pt' ? 'RECADO' : 'LEAVE A NOTE'}</span>
            <Heart size={12} className="text-[#e3b978]" />
          </button>

          <button
            onClick={handleToggleAudio}
            className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full border text-[10px] sm:text-[11px] font-medium tracking-[0.09em] uppercase backdrop-blur-md transition-all cursor-pointer ${
              isPlayingAudio
                ? 'bg-[#e3b978]/20 border-[#e3b978]/50 text-[#f6d9a8]'
                : 'bg-[#1c1a17]/80 hover:bg-[#2a2621] border-[#d6c2a5]/28 text-[#efe7db]'
            }`}
          >
            {isPlayingAudio ? (
              <Volume2 size={13} className="text-[#f0c784]" />
            ) : (
              <VolumeX size={13} className="text-[#b5a795]" />
            )}
            <span>{language === 'pt' ? 'ÁUDIO' : 'AUDIO'}</span>
          </button>
        </div>

        {/* Dica de zoom + Rodapé de Dedicatória */}
        <p className="text-[10px] sm:text-[11px] text-[#afa393]/85 text-center leading-tight px-2">
          {language === 'pt'
            ? 'Toque em qualquer fotografia para ampliar e ler a história • Pinça para zoom'
            : 'Tap any photograph to view close-up & read the story • Pinch to zoom'}
        </p>
        <div className="w-full max-w-md border-t border-white/10 pt-2 text-center">
          <p className="text-[11px] text-[#c5b9a8]/80 font-light tracking-wide">
            {GALLERY_CONFIG.dedicationFooter[language]}
          </p>
        </div>
      </div>

      {/* ================================================================= */}
      {/* CORTINA CINEMATOGRÁFICA DE BOAS-VINDAS (DESBLOQUEIA O ÁUDIO)      */}
      {/* ================================================================= */}
      <AnimatePresence>
        {!entered && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.7, ease: 'easeInOut' }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#090807]/88 backdrop-blur-md px-6"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.6 }}
              className="w-full max-w-md text-center p-8 sm:p-10 rounded-3xl bg-gradient-to-b from-[#1a1612]/95 to-[#0f0d0b]/95 border border-[#e3b978]/30 shadow-[0_30px_90px_rgba(0,0,0,0.85)]"
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e3b978]/10 border border-[#e3b978]/30 text-[#e9c487] text-[10px] font-mono uppercase tracking-[0.22em] mb-5">
                <Sparkles size={11} />
                <span>{language === 'pt' ? 'EXPOSIÇÃO PRIVADA 3D' : 'PRIVATE 3D EXHIBITION'}</span>
              </div>

              <h2 className="text-3xl sm:text-4xl font-serif font-semibold text-[#faf4eb] tracking-tight mb-3">
                {GALLERY_CONFIG.welcomeTitle[language]}
              </h2>

              <p className="text-xs sm:text-sm text-[#c7bbb0] leading-relaxed mb-7">
                {GALLERY_CONFIG.welcomeSubtitle[language]}
              </p>

              <div className="flex flex-col items-center gap-3">
                <button
                  onClick={() => handleEnterGallery(true)}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-gradient-to-r from-[#d8aa65] via-[#ecc78d] to-[#d8aa65] hover:brightness-105 active:scale-[0.99] text-[#14100b] font-semibold text-xs sm:text-sm tracking-[0.1em] uppercase shadow-[0_8px_30px_rgba(227,185,120,0.3)] transition-all cursor-pointer"
                >
                  <Music size={15} />
                  <span>
                    {language === 'pt' ? 'Entrar na Exposição' : 'Enter Exhibition'}
                  </span>
                </button>

                <button
                  onClick={() => handleEnterGallery(false)}
                  className="text-[11px] text-[#9b8f80] hover:text-[#e6d9c7] transition-colors py-1 cursor-pointer"
                >
                  {language === 'pt' ? 'Entrar sem música' : 'Enter without audio'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================= */}
      {/* MODAIS: CLOSE-UP ZOOM, LINHA DO TEMPO & CARTA/RECADOS             */}
      {/* ================================================================= */}
      <PhotoLightboxModal
        artwork={selectedArtwork}
        language={language}
        onClose={() => setSelectedArtwork(null)}
        onNavigate={handleLightboxNavigate}
      />

      <TimelineModal
        open={timelineOpen}
        language={language}
        onClose={() => setTimelineOpen(false)}
        onVisitArtwork={handleVisitFromTimeline}
      />

      <LeaveNoteModal
        open={notesOpen}
        language={language}
        onClose={() => setNotesOpen(false)}
      />
    </div>
  );
}
