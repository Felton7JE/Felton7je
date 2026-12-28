import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Heart,
  MapPin,
  RotateCcw,
  Send,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DEFAULT_NOTES,
  GALLERY_ARTWORKS,
  GALLERY_CONFIG,
  GALLERY_ROOMS,
  type GalleryArtwork,
  type GalleryLanguage,
  type GalleryNote,
} from '@/data/formineGalleryData';
import { getPlaceholderDataUrl } from './placeholderArt';

const NOTES_STORAGE_KEY = 'formine_gallery_notes_v1';

/* ============================================================================
 * 1. PHOTO LIGHTBOX MODAL (CLOSE-UP + HISTÓRIA + PINCH-TO-ZOOM)
 * ============================================================================ */
interface PhotoLightboxProps {
  artwork: GalleryArtwork | null;
  language: GalleryLanguage;
  onClose: () => void;
  onNavigate: (artwork: GalleryArtwork) => void;
}

export function PhotoLightboxModal({
  artwork,
  language,
  onClose,
  onNavigate,
}: PhotoLightboxProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [imgSrc, setImgSrc] = useState<string>('');
  const dragRef = useRef<{ active: boolean; x: number; y: number; ox: number; oy: number }>({
    active: false,
    x: 0,
    y: 0,
    ox: 0,
    oy: 0,
  });
  const pinchRef = useRef<{ dist: number; startScale: number } | null>(null);

  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    if (!artwork) return;
    setImgSrc(artwork.imageUrl || getPlaceholderDataUrl(artwork, language));
  }, [artwork, language]);

  useEffect(() => {
    if (!artwork) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') handleStep(1);
      if (e.key === 'ArrowLeft') handleStep(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!artwork) return null;

  const idx = GALLERY_ARTWORKS.findIndex((a) => a.id === artwork.id);
  const room = GALLERY_ROOMS.find((r) => r.id === artwork.roomId);

  const handleStep = (delta: number) => {
    const nextIdx = (idx + delta + GALLERY_ARTWORKS.length) % GALLERY_ARTWORKS.length;
    onNavigate(GALLERY_ARTWORKS[nextIdx]);
  };

  const adjustScale = (next: number) => {
    const clamped = Math.max(1, Math.min(3.2, Number(next.toFixed(2))));
    setScale(clamped);
    if (clamped <= 1.02) setOffset({ x: 0, y: 0 });
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    adjustScale(scale + (e.deltaY < 0 ? 0.25 : -0.25));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { dist: Math.hypot(dx, dy), startScale: scale };
    } else if (e.touches.length === 1 && scale > 1) {
      dragRef.current = {
        active: true,
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        ox: offset.x,
        oy: offset.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / Math.max(pinchRef.current.dist, 1);
      adjustScale(pinchRef.current.startScale * ratio);
    } else if (e.touches.length === 1 && dragRef.current.active && scale > 1) {
      const dx = e.touches[0].clientX - dragRef.current.x;
      const dy = e.touches[0].clientY - dragRef.current.y;
      setOffset({ x: dragRef.current.ox + dx, y: dragRef.current.oy + dy });
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
    dragRef.current.active = false;
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale <= 1) return;
    dragRef.current = {
      active: true,
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragRef.current.active) return;
    setOffset({
      x: dragRef.current.ox + (e.clientX - dragRef.current.x),
      y: dragRef.current.oy + (e.clientY - dragRef.current.y),
    });
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-xl"
        onClick={onClose}
      >
        {/* Top Controls */}
        <div
          className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-white/10 bg-black/40"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2 py-0.5 rounded-full bg-[#e6bd7d]/15 border border-[#e6bd7d]/35 text-[#f0cfa0] text-[10px] font-mono uppercase tracking-wider shrink-0">
              {String(artwork.id).padStart(2, '0')} / {String(GALLERY_ARTWORKS.length).padStart(2, '0')}
            </span>
            <span className="text-xs text-[#cfc3b2] truncate">
              {room?.name[language]}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => adjustScale(scale - 0.4)}
              disabled={scale <= 1}
              className="p-2 rounded-full bg-white/5 hover:bg-white/15 disabled:opacity-35 text-[#efe7db] transition-colors cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut size={16} />
            </button>
            <span className="text-[11px] font-mono text-[#d6c8b6] w-11 text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={() => adjustScale(scale + 0.4)}
              disabled={scale >= 3.2}
              className="p-2 rounded-full bg-white/5 hover:bg-white/15 disabled:opacity-35 text-[#efe7db] transition-colors cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn size={16} />
            </button>
            {scale > 1 && (
              <button
                onClick={() => adjustScale(1)}
                className="p-2 rounded-full bg-white/5 hover:bg-white/15 text-[#efe7db] transition-colors cursor-pointer"
                title="Reset Zoom"
              >
                <RotateCcw size={15} />
              </button>
            )}
            <button
              onClick={onClose}
              className="ml-2 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Center Framed Photo (Pinch/Wheel Zoom) */}
        <div
          className="relative flex-1 flex items-center justify-center overflow-hidden px-4 py-4 sm:py-6"
          onClick={(e) => e.stopPropagation()}
          onWheel={handleWheel}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          {/* Setas Laterais */}
          <button
            onClick={() => handleStep(-1)}
            className="absolute left-3 sm:left-6 z-20 p-2.5 sm:p-3 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-[#f5ede0] backdrop-blur-md transition-all cursor-pointer"
            aria-label="Previous photo"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            onClick={() => handleStep(1)}
            className="absolute right-3 sm:right-6 z-20 p-2.5 sm:p-3 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-[#f5ede0] backdrop-blur-md transition-all cursor-pointer"
            aria-label="Next photo"
          >
            <ChevronRight size={20} />
          </button>

          {/* Moldura de Museu */}
          <motion.div
            key={artwork.id}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.28 }}
            style={{
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
              cursor: scale > 1 ? 'grab' : 'zoom-in',
            }}
            onDoubleClick={() => adjustScale(scale > 1.2 ? 1 : 2)}
            className="relative p-2.5 sm:p-4 bg-[#efe9df] border-[7px] sm:border-[10px] border-[#151311] shadow-[0_25px_80px_rgba(0,0,0,0.85),0_0_60px_rgba(240,196,125,0.12)] max-h-[54vh] sm:max-h-[60vh] max-w-[88vw] flex items-center justify-center transition-transform duration-75"
          >
            <img
              src={imgSrc}
              alt={artwork.title[language]}
              onError={() => setImgSrc(getPlaceholderDataUrl(artwork, language))}
              draggable={false}
              className="max-h-[46vh] sm:max-h-[52vh] max-w-[76vw] object-contain select-none"
            />
          </motion.div>
        </div>

        {/* Placa e História da Fotografia */}
        <div
          className="px-5 sm:px-8 pb-6 pt-4 border-t border-white/10 bg-gradient-to-t from-[#0d0b0a] via-[#12100e]/95 to-transparent"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="max-w-2xl mx-auto text-center space-y-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.2em] text-[#e0b878]">
              <span>{artwork.date}</span>
              {artwork.location && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={11} />
                    {artwork.location}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-serif font-semibold text-[#faf4eb] tracking-tight">
              {artwork.title[language]}
            </h2>
            <p className="text-xs sm:text-sm text-[#cec3b4] leading-relaxed max-w-xl mx-auto">
              {artwork.story[language]}
            </p>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

/* ============================================================================
 * 2. TIMELINE MODAL (LINHA DO TEMPO CRONOLÓGICA)
 * ============================================================================ */
interface TimelineModalProps {
  open: boolean;
  language: GalleryLanguage;
  onClose: () => void;
  onVisitArtwork: (artwork: GalleryArtwork) => void;
}

export function TimelineModal({
  open,
  language,
  onClose,
  onVisitArtwork,
}: TimelineModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#13110f]/95 border border-[#d8b47c]/25 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <Calendar size={18} className="text-[#e3b978]" />
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-[#faf4eb] tracking-wide uppercase">
                    {language === 'pt' ? 'Linha do Tempo' : 'Our Timeline'}
                  </h3>
                  <p className="text-[11px] text-[#a99e8e]">
                    {language === 'pt'
                      ? 'Toque em qualquer memória para caminhar até ela na galeria 3D'
                      : 'Tap any memory to walk right up to it in the 3D gallery'}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-full bg-white/5 hover:bg-white/15 text-[#efe7db] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Conteúdo Rolável */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-7">
              {GALLERY_ROOMS.map((room) => {
                const roomArtworks = GALLERY_ARTWORKS.filter((a) => a.roomId === room.id);
                return (
                  <div key={room.id} className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#e3b978]" />
                      <h4 className="text-xs font-mono uppercase tracking-[0.18em] text-[#e3b978]">
                        {room.name[language]}
                      </h4>
                    </div>

                    <div className="space-y-2.5 pl-3 border-l border-[#e3b978]/20">
                      {roomArtworks.map((art) => {
                        const thumb = art.imageUrl || getPlaceholderDataUrl(art, language);
                        return (
                          <button
                            key={art.id}
                            onClick={() => {
                              onVisitArtwork(art);
                              onClose();
                            }}
                            className="w-full text-left group flex items-center gap-3.5 p-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 hover:border-[#e3b978]/35 transition-all cursor-pointer"
                          >
                            <div className="w-16 h-16 sm:w-20 sm:h-16 rounded-xl overflow-hidden bg-[#1e1b18] border border-white/10 shrink-0">
                              <img
                                src={thumb}
                                alt={art.title[language]}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-[#cba56a]">
                                <span>{art.date}</span>
                                <span>•</span>
                                <span>#{String(art.id).padStart(2, '0')}</span>
                              </div>
                              <div className="text-sm font-semibold text-[#f7f0e6] truncate">
                                {art.title[language]}
                              </div>
                              <p className="text-xs text-[#a99e8e] line-clamp-1 mt-0.5">
                                {art.story[language]}
                              </p>
                            </div>
                            <div className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#e3b978]/10 text-[#e8c389] text-[11px] font-medium shrink-0">
                              <Compass size={12} />
                              <span>{language === 'pt' ? 'Ir' : 'Visit'}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ============================================================================
 * 3. LEAVE A NOTE / CARTA DE AMOR MODAL
 * ============================================================================ */
interface LeaveNoteModalProps {
  open: boolean;
  language: GalleryLanguage;
  onClose: () => void;
}

export function LeaveNoteModal({ open, language, onClose }: LeaveNoteModalProps) {
  const [notes, setNotes] = useState<GalleryNote[]>(DEFAULT_NOTES);
  const [author, setAuthor] = useState('');
  const [message, setMessage] = useState('');
  const [justSent, setJustSent] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(NOTES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as GalleryNote[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setNotes(parsed);
        }
      }
    } catch {
      // ignore storage error
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) return;

    const newNote: GalleryNote = {
      id: `note-${Date.now()}`,
      author: author.trim() || (language === 'pt' ? 'Com amor' : 'With love'),
      message: trimmed,
      createdAt: new Date().toLocaleDateString(language === 'pt' ? 'pt-PT' : 'en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };

    const updated = [newNote, ...notes];
    setNotes(updated);
    setMessage('');
    setJustSent(true);
    setTimeout(() => setJustSent(false), 2400);

    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const letter = GALLERY_CONFIG.featuredLetter[language];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xl max-h-[86dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#13110f]/95 border border-[#d8b47c]/25 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <Heart size={18} className="text-[#e3b978] fill-[#e3b978]/30" />
                <h3 className="text-sm sm:text-base font-semibold text-[#faf4eb] tracking-wide uppercase">
                  {language === 'pt' ? 'Carta & Recados' : 'Love Letter & Notes'}
                </h3>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-full bg-white/5 hover:bg-white/15 text-[#efe7db] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
              {/* Carta Especial */}
              <div className="relative p-5 rounded-2xl bg-gradient-to-br from-[#211b14] via-[#17130f] to-[#110f0d] border border-[#e3b978]/30">
                <Sparkles size={15} className="text-[#e3b978]/70 absolute top-4 right-4" />
                <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#e3b978] mb-2">
                  {language === 'pt' ? 'DEDICATÓRIA' : 'DEDICATION'}
                </p>
                <h4 className="text-lg font-serif font-semibold text-[#faf4eb] mb-2.5">
                  {letter.title}
                </h4>
                <p className="text-sm text-[#d4c8b8] leading-relaxed">
                  {letter.body}
                </p>
                <p className="text-sm font-serif italic text-[#ebc78c] mt-3.5 text-right">
                  {letter.signature}
                </p>
              </div>

              {/* Formulário para deixar recado */}
              <form onSubmit={handleSubmit} className="space-y-3">
                <label className="block text-xs font-mono uppercase tracking-[0.18em] text-[#b9ac9b]">
                  {language === 'pt' ? 'Deixar um recado na galeria' : 'Leave a note in the gallery'}
                </label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder={language === 'pt' ? 'Seu nome (opcional)' : 'Your name (optional)'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[#e3b978]/50 outline-none text-sm text-[#faf4eb] placeholder:text-[#786f64]"
                />
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={
                    language === 'pt'
                      ? 'Escreva uma mensagem especial para guardar aqui...'
                      : 'Write a special message to keep here...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 focus:border-[#e3b978]/50 outline-none text-sm text-[#faf4eb] placeholder:text-[#786f64] resize-none"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[#e3b978]">
                    {justSent
                      ? language === 'pt'
                        ? 'Recado guardado com carinho ♡'
                        : 'Note saved with love ♡'
                      : ''}
                  </span>
                  <button
                    type="submit"
                    disabled={!message.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#e3b978] hover:bg-[#ecc78d] disabled:opacity-40 text-[#14100b] font-semibold text-xs tracking-wide transition-colors cursor-pointer"
                  >
                    <Send size={13} />
                    <span>{language === 'pt' ? 'Guardar Recado' : 'Save Note'}</span>
                  </button>
                </div>
              </form>

              {/* Lista de Recados */}
              <div className="space-y-2.5">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/8 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#e6c389]">{n.author}</span>
                      <span className="font-mono text-[#7c7266]">{n.createdAt}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#d6cabe] leading-relaxed">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
