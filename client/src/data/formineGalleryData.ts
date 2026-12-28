export type GalleryLanguage = 'pt' | 'en';

export interface GalleryRoom {
  id: number;
  name: {
    pt: string;
    en: string;
  };
  subtitle: {
    pt: string;
    en: string;
  };
  zRange: [number, number]; // [zMax (near), zMin (far)]
  overviewCamera: {
    x: number;
    y: number;
    z: number;
    lookAtX: number;
    lookAtY: number;
    lookAtZ: number;
  };
}

export interface GalleryArtwork {
  id: number;
  roomId: number;
  title: {
    pt: string;
    en: string;
  };
  date: string;
  location?: string;
  story: {
    pt: string;
    en: string;
  };
  /**
   * Caminho da foto dentro de client/public/formine/ (ex.: '/formine/foto-01.jpg').
   * Enquanto estiver vazio, a galeria gera automaticamente uma obra de arte conceitual elegante
   * com o número do quadro para pré-visualização imediata.
   */
  imageUrl?: string;
  /** Paleta do placeholder elegante enquanto a foto real não é adicionada */
  placeholderTheme: {
    skyTop: string;
    skyMid: string;
    horizon: string;
    accent: string;
    motif: 'embrace' | 'coffee' | 'walk' | 'sunset' | 'city' | 'stars' | 'ocean' | 'dance' | 'hands' | 'forever';
  };
  /** Posição e dimensões no museu 3D */
  position: [number, number, number];
  rotationY: number;
  width: number;
  height: number;
  /** Posição ideal da câmera ao clicar em PREV/NEXT ou aproximar */
  viewPosition: [number, number, number];
  /** Se o quadro está numa parede divisória flutuante (adiciona halo dourado traseiro) */
  onPartition?: {
    width: number;
    height: number;
    depth: number;
    offsetX?: number;
    glowSide?: 'left' | 'right' | 'both';
  };
}

export interface GalleryNote {
  id: string;
  author: string;
  message: string;
  createdAt: string;
  pinned?: boolean;
}

export const GALLERY_CONFIG = {
  /**
   * Data e hora exata de desbloqueio automático da galeria:
   * 01 de Janeiro de 2027 às 00:00:00 (Hora de Moçambique, UTC+02:00)
   */
  unlockDateIso: '2027-01-01T00:00:00+02:00',
  /**
   * Chave secreta de pré-visualização para você testar as fotos antes de 2027:
   * Acesse /formine?preview=felton2027
   */
  ownerPreviewKey: 'felton2027',
  exhibitionTitle: {
    pt: 'A NOSSA GALERIA • EXPOSIÇÃO 3D',
    en: 'THE GALLERY OF US • 3D EXHIBITION',
  },
  songTitle: {
    pt: 'Nossa Música',
    en: 'Our Song',
  },
  /**
   * Opcional: adicione um ficheiro MP3 em client/public/formine/our-song.mp3
   * Se não existir, a galeria toca automaticamente uma melodia romântica suave sintetizada em Web Audio!
   */
  customAudioUrl: '/formine/our-song.mp3',
  dedicationFooter: {
    pt: 'Feito com amor para você • Nossa História',
    en: 'Made with love for you • Our Story',
  },
  welcomeTitle: {
    pt: 'A Nossa Galeria',
    en: 'The Gallery of Us',
  },
  welcomeSubtitle: {
    pt: 'Uma exposição 3D privada com os nossos momentos favoritos — feita especialmente para você.',
    en: 'A private 3D exhibition of our favorite moments — crafted especially for you.',
  },
  featuredLetter: {
    pt: {
      title: 'Para você, com todo o meu amor',
      body: 'Criei este espaço só nosso para guardar cada sorriso, cada olhar e cada capítulo que construímos juntos. Caminhe devagar por cada sala, toque nas fotografias para reviver as histórias — porque os meus momentos favoritos da vida são todos ao seu lado.',
      signature: 'Sempre seu, Felton ♡',
    },
    en: {
      title: 'For you, with all my love',
      body: 'I created this private space just for us to preserve every smile, every glance, and every chapter we have written together. Walk slowly through each room, tap any photograph to relive the story — because my favorite moments in life are all beside you.',
      signature: 'Forever yours, Felton ♡',
    },
  },
};

export const GALLERY_ROOMS: GalleryRoom[] = [
  {
    id: 1,
    name: {
      pt: 'Sala 1: Onde Tudo Começou',
      en: 'Room 1: Where We Met',
    },
    subtitle: {
      pt: 'Os primeiros olhares e o início da nossa história',
      en: 'First glances and the beginning of our story',
    },
    zRange: [8, -7.8],
    overviewCamera: {
      x: 0.05,
      y: 1.66,
      z: 4.5,
      lookAtX: 0.0,
      lookAtY: 1.68,
      lookAtZ: -10.0,
    },
  },
  {
    id: 2,
    name: {
      pt: 'Sala 2: Nossos Melhores Dias',
      en: 'Room 2: Our Favorite Days',
    },
    subtitle: {
      pt: 'Risos, viagens e memórias que aquecem o coração',
      en: 'Laughter, journeys, and memories that warm the heart',
    },
    zRange: [-7.8, -15.4],
    overviewCamera: {
      x: 0.0,
      y: 1.66,
      z: -6.8,
      lookAtX: 0.0,
      lookAtY: 1.68,
      lookAtZ: -17.5,
    },
  },
  {
    id: 3,
    name: {
      pt: 'Sala 3: O Nosso Para Sempre',
      en: 'Room 3: Our Forever',
    },
    subtitle: {
      pt: 'Cada passo futuro de mãos dadas contigo',
      en: 'Every step ahead hand in hand with you',
    },
    zRange: [-15.4, -26],
    overviewCamera: {
      x: 0.0,
      y: 1.66,
      z: -14.2,
      lookAtX: 0.0,
      lookAtY: 1.72,
      lookAtZ: -22.2,
    },
  },
];

export const GALLERY_ARTWORKS: GalleryArtwork[] = [
  // ==================== SALA 1 ====================
  {
    id: 1,
    roomId: 1,
    title: {
      pt: 'O Primeiro Encontro',
      en: 'The First Moment',
    },
    date: 'Capítulo 01',
    location: 'Onde tudo começou',
    story: {
      pt: 'O instante em que percebi que o tempo passa de um jeito diferente quando estou perto de você. Espaço reservado para a nossa Foto 01.',
      en: 'The moment I realized time moves differently whenever I am close to you. Reserved for our Photo 01.',
    },
    placeholderTheme: {
      skyTop: '#2a1c14',
      skyMid: '#8a5533',
      horizon: '#f2c086',
      accent: '#ffdfaa',
      motif: 'embrace',
    },
    position: [-3.78, 1.82, -2.5],
    rotationY: Math.PI / 2,
    width: 1.38,
    height: 1.68,
    viewPosition: [-1.45, 1.66, -2.5],
  },
  {
    id: 2,
    roomId: 1,
    title: {
      pt: 'Sorrisos Sem Hora',
      en: 'Timeless Smiles',
    },
    date: 'Capítulo 02',
    location: 'Nossas conversas',
    story: {
      pt: 'Conversas que poderiam durar a vida inteira e risadas que transformam qualquer dia comum em memória inesquecível. Espaço para a Foto 02.',
      en: 'Conversations that could last a lifetime and laughter that turns any ordinary day into an unforgettable memory. Reserved for Photo 02.',
    },
    placeholderTheme: {
      skyTop: '#241e18',
      skyMid: '#785a40',
      horizon: '#e6c59c',
      accent: '#fff0d6',
      motif: 'coffee',
    },
    position: [-1.72, 1.84, -4.55],
    rotationY: 0,
    width: 1.72,
    height: 1.24,
    viewPosition: [-1.72, 1.66, -1.7],
    onPartition: {
      width: 2.38,
      height: 2.68,
      depth: 0.28,
      glowSide: 'left',
    },
  },
  {
    id: 3,
    roomId: 1,
    title: {
      pt: 'Caminhando Juntos',
      en: 'Walking Together',
    },
    date: 'Capítulo 03',
    location: 'De mãos dadas',
    story: {
      pt: 'Não importa o destino, o melhor caminho é sempre aquele em que seguro a sua mão. Espaço reservado para a Foto 03.',
      en: 'No matter the destination, the best path is always the one where I am holding your hand. Reserved for Photo 03.',
    },
    placeholderTheme: {
      skyTop: '#2b2017',
      skyMid: '#946842',
      horizon: '#f3cfa0',
      accent: '#ffe8c2',
      motif: 'walk',
    },
    position: [2.22, 1.84, -3.75],
    rotationY: 0,
    width: 1.46,
    height: 1.62,
    viewPosition: [2.22, 1.66, -0.95],
    onPartition: {
      width: 2.25,
      height: 2.72,
      depth: 0.28,
      glowSide: 'right',
    },
  },
  {
    id: 4,
    roomId: 1,
    title: {
      pt: 'Cada Detalhe Teu',
      en: 'Every Little Detail',
    },
    date: 'Capítulo 04',
    location: 'Nosso olhar',
    story: {
      pt: 'Nos pequenos gestos escondem-se as maiores provas de carinho. Espaço reservado para a Foto 04.',
      en: 'In the smallest gestures hide the greatest expressions of love. Reserved for Photo 04.',
    },
    placeholderTheme: {
      skyTop: '#1d1917',
      skyMid: '#6b4c38',
      horizon: '#dca97c',
      accent: '#fae0be',
      motif: 'sunset',
    },
    position: [3.78, 1.82, -6.9],
    rotationY: -Math.PI / 2,
    width: 1.68,
    height: 1.28,
    viewPosition: [1.35, 1.66, -6.9],
  },

  // ==================== SALA 2 ====================
  {
    id: 5,
    roomId: 2,
    title: {
      pt: 'Horizontes a Dois',
      en: 'Horizons for Two',
    },
    date: 'Capítulo 05',
    location: 'Nossas descobertas',
    story: {
      pt: 'Cada paisagem ganha outra cor quando compartilhada contigo. Espaço reservado para a Foto 05.',
      en: 'Every landscape takes on a new glow when shared with you. Reserved for Photo 05.',
    },
    placeholderTheme: {
      skyTop: '#1f232c',
      skyMid: '#6e5645',
      horizon: '#e8b98a',
      accent: '#ffe3bf',
      motif: 'city',
    },
    position: [-1.85, 1.84, -10.35],
    rotationY: 0,
    width: 1.66,
    height: 1.26,
    viewPosition: [-1.85, 1.66, -7.55],
    onPartition: {
      width: 2.34,
      height: 2.68,
      depth: 0.28,
      glowSide: 'both',
    },
  },
  {
    id: 6,
    roomId: 2,
    title: {
      pt: 'Luz de Fim de Tarde',
      en: 'Golden Hour Light',
    },
    date: 'Capítulo 06',
    location: 'Pôr do sol',
    story: {
      pt: 'A luz dourada da tarde nunca competiu com o brilho do teu sorriso. Espaço reservado para a Foto 06.',
      en: 'The golden afternoon light could never compete with the warmth of your smile. Reserved for Photo 06.',
    },
    placeholderTheme: {
      skyTop: '#2c1914',
      skyMid: '#9a5436',
      horizon: '#f5bd7a',
      accent: '#ffebc9',
      motif: 'ocean',
    },
    position: [2.15, 1.84, -11.15],
    rotationY: 0,
    width: 1.44,
    height: 1.62,
    viewPosition: [2.15, 1.66, -8.35],
    onPartition: {
      width: 2.22,
      height: 2.72,
      depth: 0.28,
      glowSide: 'left',
    },
  },
  {
    id: 7,
    roomId: 2,
    title: {
      pt: 'Sob as Estrelas',
      en: 'Under the Stars',
    },
    date: 'Capítulo 07',
    location: 'Noites inesquecíveis',
    story: {
      pt: 'Momentos de silêncio bom, onde apenas estar junto já diz tudo. Espaço reservado para a Foto 07.',
      en: 'Quiet, peaceful moments where simply being together says everything. Reserved for Photo 07.',
    },
    placeholderTheme: {
      skyTop: '#141724',
      skyMid: '#373146',
      horizon: '#c29267',
      accent: '#f5d6aa',
      motif: 'stars',
    },
    position: [-3.78, 1.82, -13.9],
    rotationY: Math.PI / 2,
    width: 1.62,
    height: 1.32,
    viewPosition: [-1.4, 1.66, -13.9],
  },
  {
    id: 8,
    roomId: 2,
    title: {
      pt: 'Nosso Ritmo',
      en: 'Our Rhythm',
    },
    date: 'Capítulo 08',
    location: 'Sintonia perfeita',
    story: {
      pt: 'Entre música, risos e cumplicidade, descobrimos o nosso próprio ritmo no mundo. Espaço reservado para a Foto 08.',
      en: 'Between music, laughter, and closeness, we found our very own rhythm in the world. Reserved for Photo 08.',
    },
    placeholderTheme: {
      skyTop: '#241a1d',
      skyMid: '#764949',
      horizon: '#e3ac83',
      accent: '#ffe3c4',
      motif: 'dance',
    },
    position: [3.78, 1.82, -14.6],
    rotationY: -Math.PI / 2,
    width: 1.56,
    height: 1.48,
    viewPosition: [1.4, 1.66, -14.6],
  },

  // ==================== SALA 3 ====================
  {
    id: 9,
    roomId: 3,
    title: {
      pt: 'Mãos Entrelaçadas',
      en: 'Hand in Hand',
    },
    date: 'Capítulo 09',
    location: 'Promessas',
    story: {
      pt: 'O conforto de saber que tenho em você o meu porto seguro em qualquer estação. Espaço reservado para a Foto 09.',
      en: 'The comfort of knowing you are my safe harbor in every season. Reserved for Photo 09.',
    },
    placeholderTheme: {
      skyTop: '#211c17',
      skyMid: '#7c5d3f',
      horizon: '#e7c08e',
      accent: '#fff0d1',
      motif: 'hands',
    },
    position: [-2.12, 1.84, -17.95],
    rotationY: 0,
    width: 1.48,
    height: 1.58,
    viewPosition: [-2.12, 1.66, -15.2],
    onPartition: {
      width: 2.25,
      height: 2.7,
      depth: 0.28,
      glowSide: 'right',
    },
  },
  {
    id: 10,
    roomId: 3,
    title: {
      pt: 'O Nosso Para Sempre',
      en: 'Our Forever',
    },
    date: 'Capítulo 10',
    location: 'Infinito',
    story: {
      pt: 'A obra principal desta galeria: tudo o que já vivemos e tudo o que ainda vamos viver juntos. Espaço reservado para a nossa Foto 10.',
      en: 'The centerpiece of this gallery: everything we have lived and everything still ahead of us together. Reserved for our Photo 10.',
    },
    placeholderTheme: {
      skyTop: '#261a12',
      skyMid: '#936236',
      horizon: '#f5cc8b',
      accent: '#fff1d0',
      motif: 'forever',
    },
    position: [0.0, 1.9, -21.72],
    rotationY: 0,
    width: 2.15,
    height: 1.48,
    viewPosition: [0.0, 1.7, -18.2],
  },
];

export interface FloorWaypoint {
  id: string;
  x: number;
  z: number;
  lookAtX: number;
  lookAtZ: number;
  label?: {
    pt: string;
    en: string;
  };
  emphasis?: 'primary' | 'secondary';
}

export const FLOOR_WAYPOINTS: FloorWaypoint[] = [
  {
    id: 'wp-entry',
    x: 0.15,
    z: 0.9,
    lookAtX: 0.0,
    lookAtZ: -10.0,
    label: { pt: 'Toque na foto para ampliar', en: 'Tap photo to zoom' },
    emphasis: 'primary',
  },
  {
    id: 'wp-hall-1',
    x: 0.15,
    z: -2.15,
    lookAtX: 0.0,
    lookAtZ: -12.0,
    label: { pt: 'Toque para andar', en: 'Tap to walk' },
    emphasis: 'secondary',
  },
  {
    id: 'wp-hall-2',
    x: 0.15,
    z: -5.4,
    lookAtX: 0.0,
    lookAtZ: -14.0,
  },
  {
    id: 'wp-room2-entry',
    x: 0.1,
    z: -8.2,
    lookAtX: 0.0,
    lookAtZ: -18.0,
  },
  {
    id: 'wp-room2-mid',
    x: 0.1,
    z: -12.5,
    lookAtX: 0.0,
    lookAtZ: -21.7,
  },
  {
    id: 'wp-room3-entry',
    x: 0.0,
    z: -15.8,
    lookAtX: 0.0,
    lookAtZ: -21.7,
  },
  {
    id: 'wp-centerpiece',
    x: 0.0,
    z: -18.4,
    lookAtX: 0.0,
    lookAtZ: -21.7,
  },
];

export const DEFAULT_NOTES: GalleryNote[] = [
  {
    id: 'note-welcome',
    author: 'Felton',
    message: 'Cada quadro aqui guarda um pedaço do que sinto por você. Obrigado por tornar a minha vida mais bonita todos os dias. ♡',
    createdAt: 'Exposição Privada',
    pinned: true,
  },
];
