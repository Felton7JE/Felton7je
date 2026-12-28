import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import * as THREE from 'three';
import {
  FLOOR_WAYPOINTS,
  GALLERY_ARTWORKS,
  GALLERY_ROOMS,
  type FloorWaypoint,
  type GalleryArtwork,
  type GalleryLanguage,
} from '@/data/formineGalleryData';
import {
  createPlaqueCanvas,
  createSlateFloorCanvas,
  createWallPlasterCanvas,
  createWarmGlowCanvas,
  generatePlaceholderArtworkCanvas,
} from './placeholderArt';

export interface Gallery3DHandle {
  goToArtwork: (artworkId: number) => void;
  goToRoom: (roomId: number) => void;
  resetExplore: () => void;
  setJoystickInput: (forward: number, turn: number, strafe?: number) => void;
}

interface Gallery3DSceneProps {
  language: GalleryLanguage;
  onSelectArtwork: (artwork: GalleryArtwork) => void;
  onActiveRoomChange: (roomId: number) => void;
  onActiveArtworkFocus?: (artworkId: number | null) => void;
  paused?: boolean;
}

const HALL_HALF_WIDTH = 3.9;
const HALL_HEIGHT = 4.15;
const HALL_Z_START = 7.4;
const HALL_Z_END = -22.25;
const EYE_HEIGHT = 1.66;

// Volumetric spotlight beam shader (soft warm museum light cone)
const BEAM_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BEAM_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vec3 viewDir = normalize(vViewPos);
    float edge = abs(dot(normalize(vNormal), viewDir));
    float fresnel = pow(edge, 1.75);
    // vUv.y = 1 at tip (lamp), 0 at base (floor/wall)
    float verticalFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    float hotCore = pow(vUv.y, 2.2) * 0.65;
    float alpha = (verticalFade * 0.75 + hotCore * 0.35) * fresnel * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function shortestAngleDiff(from: number, to: number) {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function yawFromDirection(dx: number, dz: number) {
  // Three.js camera looks down -Z when yaw = 0
  return Math.atan2(-dx, -dz);
}

/** Ajusta UVs de uma textura real para preenchimento tipo object-fit: cover sem distorção */
function applyCoverAspect(tex: THREE.Texture, frameAspect: number) {
  const img = tex.image as { width?: number; height?: number } | undefined;
  if (!img || !img.width || !img.height) return;
  const imgAspect = img.width / img.height;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;

  if (imgAspect > frameAspect) {
    // Imagem mais larga que o quadro -> corta laterais
    const scaleX = frameAspect / imgAspect;
    tex.repeat.set(scaleX, 1);
    tex.offset.set((1 - scaleX) / 2, 0);
  } else {
    // Imagem mais alta que o quadro -> corta topo/base
    const scaleY = imgAspect / frameAspect;
    tex.repeat.set(1, scaleY);
    tex.offset.set(0, (1 - scaleY) / 2);
  }
  tex.needsUpdate = true;
}

export const Gallery3DScene = forwardRef<Gallery3DHandle, Gallery3DSceneProps>(
  function Gallery3DScene(
    { language, onSelectArtwork, onActiveRoomChange, onActiveArtworkFocus, paused = false },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement>(null);
    const labelPrimaryRef = useRef<HTMLDivElement>(null);
    const labelSecondaryRef = useRef<HTMLDivElement>(null);
    const langRef = useRef<GalleryLanguage>(language);
    const pausedRef = useRef<boolean>(paused);
    const onSelectRef = useRef(onSelectArtwork);
    const onRoomRef = useRef(onActiveRoomChange);
    const onFocusRef = useRef(onActiveArtworkFocus);

    langRef.current = language;
    pausedRef.current = paused;
    onSelectRef.current = onSelectArtwork;
    onRoomRef.current = onActiveRoomChange;
    onFocusRef.current = onActiveArtworkFocus;

    // Estado de navegação da câmera (mantido em refs para zero re-render em 60fps)
    const navRef = useRef({
      pos: new THREE.Vector3(0.05, EYE_HEIGHT, 4.5),
      targetPos: new THREE.Vector3(0.05, EYE_HEIGHT, 4.5),
      yaw: 0,
      targetYaw: 0,
      pitch: -0.02,
      targetPitch: -0.02,
      isAutoGliding: false,
      joyForward: 0,
      joyTurn: 0,
      joyStrafe: 0,
      keys: new Set<string>(),
      lastRoomId: 1,
      hoveredType: '' as '' | 'artwork' | 'waypoint',
    });

    // Referências para atualizar texturas de placa/placeholder quando idioma muda
    const dynamicVisualsRef = useRef<
      Array<{
        artwork: GalleryArtwork;
        photoMats: THREE.MeshStandardMaterial[];
        plaqueMat: THREE.MeshStandardMaterial;
      }>
    >([]);

    // Obstáculos retangulares (paredes divisórias flutuantes) para colisão suave
    const partitionBoxesRef = useRef<Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>>([]);

    const clampPositionWithCollisions = (pos: THREE.Vector3) => {
      pos.x = clamp(pos.x, -HALL_HALF_WIDTH + 0.72, HALL_HALF_WIDTH - 0.72);
      pos.z = clamp(pos.z, HALL_Z_END + 1.15, HALL_Z_START - 1.2);
      pos.y = EYE_HEIGHT;

      for (const box of partitionBoxesRef.current) {
        if (pos.x > box.minX && pos.x < box.maxX && pos.z > box.minZ && pos.z < box.maxZ) {
          const dLeft = Math.abs(pos.x - box.minX);
          const dRight = Math.abs(box.maxX - pos.x);
          const dFront = Math.abs(box.maxZ - pos.z);
          const dBack = Math.abs(pos.z - box.minZ);
          const m = Math.min(dLeft, dRight, dFront, dBack);
          if (m === dFront) pos.z = box.maxZ;
          else if (m === dBack) pos.z = box.minZ;
          else if (m === dLeft) pos.x = box.minX;
          else pos.x = box.maxX;
        }
      }
    };

    useImperativeHandle(ref, () => ({
      goToArtwork(artworkId: number) {
        const art = GALLERY_ARTWORKS.find((a) => a.id === artworkId);
        if (!art) return;
        const nav = navRef.current;
        nav.targetPos.set(art.viewPosition[0], EYE_HEIGHT, art.viewPosition[2]);
        const dx = art.position[0] - art.viewPosition[0];
        const dy = art.position[1] - EYE_HEIGHT;
        const dz = art.position[2] - art.viewPosition[2];
        nav.targetYaw = yawFromDirection(dx, dz);
        const horiz = Math.hypot(dx, dz) || 1;
        nav.targetPitch = clamp(Math.atan2(dy, horiz), -0.32, 0.32);
        nav.isAutoGliding = true;
        onFocusRef.current?.(art.id);
      },
      goToRoom(roomId: number) {
        const room = GALLERY_ROOMS.find((r) => r.id === roomId);
        if (!room) return;
        const nav = navRef.current;
        const cam = room.overviewCamera;
        nav.targetPos.set(cam.x, EYE_HEIGHT, cam.z);
        const dx = cam.lookAtX - cam.x;
        const dy = cam.lookAtY - EYE_HEIGHT;
        const dz = cam.lookAtZ - cam.z;
        nav.targetYaw = yawFromDirection(dx, dz);
        nav.targetPitch = clamp(Math.atan2(dy, Math.hypot(dx, dz) || 1), -0.25, 0.25);
        nav.isAutoGliding = true;
        onFocusRef.current?.(null);
      },
      resetExplore() {
        const cam = GALLERY_ROOMS[0].overviewCamera;
        const nav = navRef.current;
        nav.targetPos.set(cam.x, EYE_HEIGHT, cam.z);
        nav.targetYaw = 0;
        nav.targetPitch = -0.02;
        nav.isAutoGliding = true;
        onFocusRef.current?.(null);
      },
      setJoystickInput(forward: number, turn: number, strafe = 0) {
        const nav = navRef.current;
        nav.joyForward = forward;
        nav.joyTurn = turn;
        nav.joyStrafe = strafe;
        if (Math.abs(forward) > 0.02 || Math.abs(turn) > 0.02 || Math.abs(strafe) > 0.02) {
          nav.isAutoGliding = false;
        }
      },
    }));

    // Atualiza placas e placeholders ao trocar idioma (PT <-> EN)
    useEffect(() => {
      dynamicVisualsRef.current.forEach(({ artwork, photoMats, plaqueMat }) => {
        const plaqueCanvas = createPlaqueCanvas(artwork.title[language], artwork.date);
        const newPlaqueTex = new THREE.CanvasTexture(plaqueCanvas);
        newPlaqueTex.colorSpace = THREE.SRGBColorSpace;
        plaqueMat.map?.dispose();
        plaqueMat.map = newPlaqueTex;
        plaqueMat.needsUpdate = true;

        if (!artwork.imageUrl) {
          const artCanvas = generatePlaceholderArtworkCanvas(artwork, language);
          const newArtTex = new THREE.CanvasTexture(artCanvas);
          newArtTex.colorSpace = THREE.SRGBColorSpace;
          photoMats.forEach((m) => {
            m.map?.dispose();
            m.map = newArtTex;
            m.emissiveMap = newArtTex;
            m.needsUpdate = true;
          });
        }
      });
    }, [language]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0c0a09');
      scene.fog = new THREE.FogExp2('#0c0a09', 0.032);

      const getAdaptiveFov = (w: number, h: number) => {
        const aspect = w / Math.max(h, 1);
        // Em celular vertical (portrait), FOV vertical maior amplia a visão horizontal da galeria
        if (aspect < 0.72) return 68;
        if (aspect < 1.0) return 60;
        return 52;
      };

      const camera = new THREE.PerspectiveCamera(
        getAdaptiveFov(container.clientWidth, container.clientHeight),
        container.clientWidth / Math.max(container.clientHeight, 1),
        0.1,
        75,
      );
      camera.rotation.order = 'YXZ';

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.appendChild(renderer.domElement);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const disposables: Array<{ dispose: () => void }> = [];
      const track = <T extends { dispose: () => void }>(obj: T): T => {
        disposables.push(obj);
        return obj;
      };

      // ==================== ILUMINAÇÃO AMBIENTE ====================
      const hemi = new THREE.HemisphereLight('#f2d5ad', '#1a1613', 0.45);
      scene.add(hemi);

      const ambient = new THREE.AmbientLight('#2b241d', 0.52);
      scene.add(ambient);

      // Luzes quentes pontuais ao longo do corredor
      const corridorLightsZ = [2.0, -3.5, -9.8, -15.5, -20.6];
      corridorLightsZ.forEach((zPos, i) => {
        const pt = new THREE.PointLight('#ffd294', i === 4 ? 10 : 7.5, 13.5, 1.55);
        pt.position.set(0, 3.45, zPos);
        scene.add(pt);
      });

      // ==================== MATERIAIS ARQUITETÔNICOS ====================
      const wallPlasterTex = track(new THREE.CanvasTexture(createWallPlasterCanvas()));
      wallPlasterTex.colorSpace = THREE.SRGBColorSpace;
      wallPlasterTex.wrapS = THREE.RepeatWrapping;
      wallPlasterTex.wrapT = THREE.RepeatWrapping;
      wallPlasterTex.repeat.set(8, 3);

      const wallMat = track(
        new THREE.MeshStandardMaterial({
          map: wallPlasterTex,
          color: '#2d2a26',
          roughness: 0.88,
          metalness: 0.05,
        }),
      );

      const partitionMat = track(
        new THREE.MeshStandardMaterial({
          map: wallPlasterTex,
          color: '#272522',
          roughness: 0.82,
          metalness: 0.08,
        }),
      );

      const ceilingMat = track(
        new THREE.MeshStandardMaterial({
          color: '#171513',
          roughness: 0.9,
          metalness: 0.08,
        }),
      );

      const beamMat = track(
        new THREE.MeshStandardMaterial({
          color: '#1e1b18',
          roughness: 0.82,
          metalness: 0.12,
        }),
      );

      const trackRailMat = track(
        new THREE.MeshStandardMaterial({
          color: '#0e0d0c',
          roughness: 0.45,
          metalness: 0.72,
        }),
      );

      const warmBulbMat = track(
        new THREE.MeshBasicMaterial({
          color: '#fff0cf',
        }),
      );

      const goldLedMat = track(
        new THREE.MeshBasicMaterial({
          color: '#f7c982',
        }),
      );

      const warmGlowTex = track(new THREE.CanvasTexture(createWarmGlowCanvas()));
      warmGlowTex.colorSpace = THREE.SRGBColorSpace;

      const softEdgeGlowTex = track(
        new THREE.CanvasTexture(
          createWarmGlowCanvas('rgba(255, 206, 136, 0.72)', 'rgba(255, 178, 92, 0)'),
        ),
      );
      softEdgeGlowTex.colorSpace = THREE.SRGBColorSpace;

      // ==================== ESTRUTURA DO MUSEU ====================
      const hallLength = HALL_Z_START - HALL_Z_END;
      const hallCenterZ = (HALL_Z_START + HALL_Z_END) / 2;

      // Paredes Laterais e Fundo
      const sideWallGeo = track(new THREE.PlaneGeometry(hallLength, HALL_HEIGHT));
      const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
      leftWall.position.set(-HALL_HALF_WIDTH, HALL_HEIGHT / 2, hallCenterZ);
      leftWall.rotation.y = Math.PI / 2;
      scene.add(leftWall);

      const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
      rightWall.position.set(HALL_HALF_WIDTH, HALL_HEIGHT / 2, hallCenterZ);
      rightWall.rotation.y = -Math.PI / 2;
      scene.add(rightWall);

      const endWallGeo = track(new THREE.PlaneGeometry(HALL_HALF_WIDTH * 2, HALL_HEIGHT));
      const backWall = new THREE.Mesh(endWallGeo, wallMat);
      backWall.position.set(0, HALL_HEIGHT / 2, HALL_Z_END);
      scene.add(backWall);

      const frontWall = new THREE.Mesh(endWallGeo, wallMat);
      frontWall.position.set(0, HALL_HEIGHT / 2, HALL_Z_START);
      frontWall.rotation.y = Math.PI;
      scene.add(frontWall);

      // Rodapés escuros elegantes
      const baseboardMat = track(
        new THREE.MeshStandardMaterial({ color: '#11100e', roughness: 0.65, metalness: 0.2 }),
      );
      const sideBaseGeo = track(new THREE.BoxGeometry(0.06, 0.14, hallLength));
      [-HALL_HALF_WIDTH + 0.03, HALL_HALF_WIDTH - 0.03].forEach((x) => {
        const b = new THREE.Mesh(sideBaseGeo, baseboardMat);
        b.position.set(x, 0.07, hallCenterZ);
        scene.add(b);
      });

      // ==================== TETO EM CAISSÕES (COFFERED CEILING) ====================
      const ceilingSlab = new THREE.Mesh(
        track(new THREE.PlaneGeometry(HALL_HALF_WIDTH * 2, hallLength)),
        ceilingMat,
      );
      ceilingSlab.rotation.x = Math.PI / 2;
      ceilingSlab.position.set(0, HALL_HEIGHT, hallCenterZ);
      scene.add(ceilingSlab);

      // Vigas longitudinais (criando os nichos quadrados do teto da foto!)
      const longBeamGeo = track(new THREE.BoxGeometry(0.24, 0.34, hallLength));
      [-3.68, -1.85, 0, 1.85, 3.68].forEach((bx) => {
        const beam = new THREE.Mesh(longBeamGeo, beamMat);
        beam.position.set(bx, HALL_HEIGHT - 0.17, hallCenterZ);
        scene.add(beam);
      });

      // Vigas transversais a cada 2.7m
      const crossBeamGeo = track(new THREE.BoxGeometry(HALL_HALF_WIDTH * 2, 0.34, 0.24));
      for (let z = HALL_Z_START - 1.2; z >= HALL_Z_END + 0.5; z -= 2.7) {
        const beam = new THREE.Mesh(crossBeamGeo, beamMat);
        beam.position.set(0, HALL_HEIGHT - 0.17, z);
        scene.add(beam);
      }

      // Trilhos metálicos pretos para spots de iluminação
      const railGeo = track(new THREE.BoxGeometry(0.055, 0.04, hallLength - 2));
      [-2.5, -0.75, 0.75, 2.5].forEach((rx) => {
        const rail = new THREE.Mesh(railGeo, trackRailMat);
        rail.position.set(rx, HALL_HEIGHT - 0.38, hallCenterZ);
        scene.add(rail);
      });

      // ==================== GRUPO ESPELHADO PARA REFLEXOS NO PISO ====================
      const reflectionGroup = new THREE.Group();
      reflectionGroup.scale.set(1, -1, 1);
      reflectionGroup.position.y = -0.02;
      scene.add(reflectionGroup);

      // ==================== PAINEL GEOMÉTRICO DOURADO DE DESTAQUE ====================
      const addGeometricGoldAccent = (xPos: number, zPos: number, panelW: number, panelH: number, mirrorSign = 1) => {
        const group = new THREE.Group();
        group.position.set(xPos, HALL_HEIGHT / 2 - 0.05, zPos);

        // Fundo facetado escuro
        const base = new THREE.Mesh(
          track(new THREE.BoxGeometry(panelW, panelH, 0.12)),
          partitionMat,
        );
        group.add(base);

        // Linhas diagonais geométricas iluminadas em dourado quente (idênticas ao fundo da referência!)
        const lines: Array<[number, number, number, number]> = [
          [-panelW * 0.44 * mirrorSign, panelH * 0.42, panelW * 0.36 * mirrorSign, panelH * 0.08],
          [panelW * 0.36 * mirrorSign, panelH * 0.08, -panelW * 0.38 * mirrorSign, -panelH * 0.22],
          [-panelW * 0.38 * mirrorSign, -panelH * 0.22, panelW * 0.42 * mirrorSign, -panelH * 0.44],
          [-panelW * 0.12 * mirrorSign, panelH * 0.45, panelW * 0.25 * mirrorSign, -panelH * 0.08],
        ];

        lines.forEach(([x1, y1, x2, y2]) => {
          const len = Math.hypot(x2 - x1, y2 - y1);
          const angle = Math.atan2(y2 - y1, x2 - x1);
          const strip = new THREE.Mesh(
            track(new THREE.BoxGeometry(len, 0.032, 0.03)),
            goldLedMat,
          );
          strip.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0.075);
          strip.rotation.z = angle;
          group.add(strip);

          // Halo suave ao longo da linha dourada
          const glowMat = track(
            new THREE.MeshBasicMaterial({
              map: softEdgeGlowTex,
              transparent: true,
              opacity: 0.48,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          );
          const glow = new THREE.Mesh(track(new THREE.PlaneGeometry(len * 1.12, 0.46)), glowMat);
          glow.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0.082);
          glow.rotation.z = angle;
          group.add(glow);
        });

        scene.add(group);

        // Versão refletida no piso
        const reflClone = group.clone();
        reflectionGroup.add(reflClone);
      };

      // Painéis geométricos dourados no fundo da Sala 3 (flanqueando a obra principal) e na transição Sala 2 -> 3
      addGeometricGoldAccent(-2.72, HALL_Z_END + 0.08, 1.95, 3.65, 1);
      addGeometricGoldAccent(2.72, HALL_Z_END + 0.08, 1.95, 3.65, -1);
      addGeometricGoldAccent(-3.18, -14.8, 1.25, 3.15, 1);
      addGeometricGoldAccent(3.18, -14.8, 1.25, 3.15, -1);

      // ==================== CONSTRUÇÃO DOS QUADROS & DIVISÓRIAS ====================
      const raycastTargets: THREE.Object3D[] = [];
      const texLoader = new THREE.TextureLoader();
      partitionBoxesRef.current = [];
      dynamicVisualsRef.current = [];

      const frameOuterMat = track(
        new THREE.MeshStandardMaterial({
          color: '#11100e',
          roughness: 0.42,
          metalness: 0.25,
        }),
      );
      const matBoardMat = track(
        new THREE.MeshStandardMaterial({
          color: '#ede7dc',
          roughness: 0.92,
          metalness: 0.0,
          emissive: '#382f22',
          emissiveIntensity: 0.25,
        }),
      );
      const spotBodyGeo = track(new THREE.CylinderGeometry(0.055, 0.072, 0.22, 16));
      const spotBulbGeo = track(new THREE.CircleGeometry(0.055, 14));

      const addSpotlightForArtwork = (art: GalleryArtwork) => {
        const normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(
          new THREE.Vector3(0, 1, 0),
          art.rotationY,
        );
        const lampPos = new THREE.Vector3(
          art.position[0] + normal.x * 1.48,
          HALL_HEIGHT - 0.46,
          art.position[2] + normal.z * 1.48,
        );
        const targetPos = new THREE.Vector3(art.position[0], art.position[1] + 0.08, art.position[2]);

        // Luminária cilíndrica preta no trilho
        const lampGroup = new THREE.Group();
        lampGroup.position.copy(lampPos);
        lampGroup.lookAt(targetPos);

        const canister = new THREE.Mesh(spotBodyGeo, trackRailMat);
        canister.rotation.x = Math.PI / 2;
        lampGroup.add(canister);

        const bulb = new THREE.Mesh(spotBulbGeo, warmBulbMat);
        bulb.position.z = 0.112;
        lampGroup.add(bulb);

        scene.add(lampGroup);

        // Cone volumétrico de luz quente apontando da luminária para o quadro
        const dist = lampPos.distanceTo(targetPos);
        const coneHeight = dist * 1.08;
        const coneRadius = Math.max(art.width, art.height) * 0.68;
        const coneGeo = track(new THREE.ConeGeometry(coneRadius, coneHeight, 24, 1, true));
        // Translada para o vértice (topo) ficar em (0,0,0) e crescer ao longo de +Z
        coneGeo.translate(0, -coneHeight / 2, 0);
        coneGeo.rotateX(-Math.PI / 2);

        const beamMat = track(
          new THREE.ShaderMaterial({
            uniforms: {
              uColor: { value: new THREE.Color('#ffda9e') },
              uOpacity: { value: 0.155 },
            },
            vertexShader: BEAM_VERTEX_SHADER,
            fragmentShader: BEAM_FRAGMENT_SHADER,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
          }),
        );

        const cone = new THREE.Mesh(coneGeo, beamMat);
        cone.position.copy(lampPos);
        cone.lookAt(targetPos);
        scene.add(cone);
      };

      GALLERY_ARTWORKS.forEach((art) => {
        const frameGroup = new THREE.Group();
        frameGroup.position.set(art.position[0], art.position[1], art.position[2]);
        frameGroup.rotation.y = art.rotationY;

        // 1. Se o quadro está numa parede divisória flutuante
        if (art.onPartition) {
          const { width: pw, height: ph, depth: pd, glowSide = 'both' } = art.onPartition;
          const partMesh = new THREE.Mesh(
            track(new THREE.BoxGeometry(pw, ph, pd)),
            partitionMat,
          );
          partMesh.position.set(0, 0.04, -pd / 2 - 0.01);
          frameGroup.add(partMesh);

          // Registra caixa de colisão no espaço mundo (divisórias são voltadas para +Z)
          const pad = 0.52;
          partitionBoxesRef.current.push({
            minX: art.position[0] - pw / 2 - pad,
            maxX: art.position[0] + pw / 2 + pad,
            minZ: art.position[2] - pd - pad,
            maxZ: art.position[2] + pad,
          });

          // Fita de LED dourada retroiluminada atrás das bordas laterais da divisória flutuante
          const sides: number[] =
            glowSide === 'both' ? [-1, 1] : glowSide === 'left' ? [-1] : [1];
          sides.forEach((dir) => {
            const strip = new THREE.Mesh(
              track(new THREE.BoxGeometry(0.032, ph * 0.94, 0.025)),
              goldLedMat,
            );
            strip.position.set(dir * (pw / 2 + 0.008), 0.04, -pd - 0.005);
            frameGroup.add(strip);

            const edgeHaloMat = track(
              new THREE.MeshBasicMaterial({
                map: softEdgeGlowTex,
                transparent: true,
                opacity: 0.44,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              }),
            );
            const edgeHalo = new THREE.Mesh(
              track(new THREE.PlaneGeometry(0.75, ph * 1.15)),
              edgeHaloMat,
            );
            edgeHalo.position.set(dir * (pw / 2 + 0.06), 0.04, -pd - 0.02);
            frameGroup.add(edgeHalo);
          });
        }

        // 2. Halo suave de luz de galeria na parede atrás do quadro
        const wallHaloMat = track(
          new THREE.MeshBasicMaterial({
            map: warmGlowTex,
            transparent: true,
            opacity: 0.38,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        const wallHalo = new THREE.Mesh(
          track(new THREE.PlaneGeometry(art.width * 1.85, art.height * 1.75)),
          wallHaloMat,
        );
        wallHalo.position.set(0, 0.08, 0.004);
        frameGroup.add(wallHalo);

        // 3. Moldura externa preta profunda + passe-partout creme
        const border = 0.065;
        const matPad = 0.1;
        const outerW = art.width + (border + matPad) * 2;
        const outerH = art.height + (border + matPad) * 2;

        const frameBox = new THREE.Mesh(
          track(new THREE.BoxGeometry(outerW, outerH, 0.075)),
          frameOuterMat,
        );
        frameBox.position.z = 0.038;
        frameGroup.add(frameBox);

        const matBoard = new THREE.Mesh(
          track(new THREE.PlaneGeometry(art.width + matPad * 2, art.height + matPad * 2)),
          matBoardMat,
        );
        matBoard.position.z = 0.077;
        frameGroup.add(matBoard);

        // 4. Textura da fotografia (real se existir imageUrl, ou obra conceitual elegante)
        const placeholderCanvas = generatePlaceholderArtworkCanvas(art, langRef.current);
        const initialTex = track(new THREE.CanvasTexture(placeholderCanvas));
        initialTex.colorSpace = THREE.SRGBColorSpace;
        initialTex.anisotropy = maxAniso;

        const photoMat = track(
          new THREE.MeshStandardMaterial({
            map: initialTex,
            emissive: '#ffffff',
            emissiveMap: initialTex,
            emissiveIntensity: 0.42,
            roughness: 0.38,
            metalness: 0.04,
          }),
        );

        const photoGeo = track(new THREE.PlaneGeometry(art.width, art.height));
        const photoMesh = new THREE.Mesh(photoGeo, photoMat);
        photoMesh.position.z = 0.082;
        photoMesh.userData = { type: 'artwork', artworkId: art.id };
        frameGroup.add(photoMesh);
        raycastTargets.push(photoMesh);

        // Hitbox ligeiramente maior (cobrindo a moldura) para clique fácil no celular
        const hitMesh = new THREE.Mesh(
          track(new THREE.PlaneGeometry(outerW + 0.12, outerH + 0.16)),
          track(new THREE.MeshBasicMaterial({ visible: false })),
        );
        hitMesh.position.z = 0.095;
        hitMesh.userData = { type: 'artwork', artworkId: art.id };
        frameGroup.add(hitMesh);
        raycastTargets.push(hitMesh);

        // 5. Plaquinha dourada de museu abaixo do quadro
        const plaqueTex = track(
          new THREE.CanvasTexture(createPlaqueCanvas(art.title[langRef.current], art.date)),
        );
        plaqueTex.colorSpace = THREE.SRGBColorSpace;
        plaqueTex.anisotropy = maxAniso;

        const plaqueMat = track(
          new THREE.MeshStandardMaterial({
            map: plaqueTex,
            roughness: 0.34,
            metalness: 0.65,
            emissive: '#8d6b34',
            emissiveIntensity: 0.14,
          }),
        );
        const plaque = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.105, 0.014)), plaqueMat);
        plaque.position.set(0, -outerH / 2 - 0.15, 0.012);
        frameGroup.add(plaque);

        scene.add(frameGroup);

        // 6. Versão refletida no piso escuro polido (sutil e brilhante)
        const reflFrameGroup = new THREE.Group();
        reflFrameGroup.position.copy(frameGroup.position);
        reflFrameGroup.rotation.copy(frameGroup.rotation);

        const reflPhotoMat = track(
          new THREE.MeshStandardMaterial({
            map: initialTex,
            emissive: '#ffffff',
            emissiveMap: initialTex,
            emissiveIntensity: 0.5,
            roughness: 0.6,
            transparent: true,
            opacity: 0.62,
          }),
        );

        const reflMatBoard = new THREE.Mesh(
          track(new THREE.PlaneGeometry(art.width + matPad * 2, art.height + matPad * 2)),
          track(
            new THREE.MeshBasicMaterial({
              color: '#c8bfb2',
              transparent: true,
              opacity: 0.48,
            }),
          ),
        );
        reflMatBoard.position.z = 0.075;
        reflFrameGroup.add(reflMatBoard);

        const reflPhoto = new THREE.Mesh(photoGeo, reflPhotoMat);
        reflPhoto.position.z = 0.082;
        reflFrameGroup.add(reflPhoto);

        const reflHalo = new THREE.Mesh(
          track(new THREE.PlaneGeometry(art.width * 1.9, art.height * 1.8)),
          track(
            new THREE.MeshBasicMaterial({
              map: warmGlowTex,
              transparent: true,
              opacity: 0.28,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            }),
          ),
        );
        reflHalo.position.set(0, 0.08, 0.005);
        reflFrameGroup.add(reflHalo);

        reflectionGroup.add(reflFrameGroup);

        dynamicVisualsRef.current.push({
          artwork: art,
          photoMats: [photoMat, reflPhotoMat],
          plaqueMat,
        });

        // Se existir foto real configurada, carrega com crop proporcional (cover)
        if (art.imageUrl) {
          texLoader.load(
            art.imageUrl,
            (loadedTex) => {
              loadedTex.colorSpace = THREE.SRGBColorSpace;
              loadedTex.anisotropy = maxAniso;
              applyCoverAspect(loadedTex, art.width / art.height);
              photoMat.map = loadedTex;
              photoMat.emissiveMap = loadedTex;
              photoMat.needsUpdate = true;
              reflPhotoMat.map = loadedTex;
              reflPhotoMat.emissiveMap = loadedTex;
              reflPhotoMat.needsUpdate = true;
              disposables.push(loadedTex);
            },
            undefined,
            () => {
              // Se o arquivo ainda não existir, mantém o placeholder elegante sem erros
            },
          );
        }

        // Spot de luz + feixe volumétrico dedicado a este quadro
        addSpotlightForArtwork(art);
      });

      // ==================== PISO DE ARDÓSIA POLIDA REFLEXIVA ====================
      const floorCanvases = createSlateFloorCanvas();
      const floorColorTex = track(new THREE.CanvasTexture(floorCanvases.color));
      floorColorTex.colorSpace = THREE.SRGBColorSpace;
      floorColorTex.wrapS = THREE.RepeatWrapping;
      floorColorTex.wrapT = THREE.RepeatWrapping;
      floorColorTex.repeat.set(4, 15);
      floorColorTex.anisotropy = maxAniso;

      const floorRoughTex = track(new THREE.CanvasTexture(floorCanvases.roughness));
      floorRoughTex.wrapS = THREE.RepeatWrapping;
      floorRoughTex.wrapT = THREE.RepeatWrapping;
      floorRoughTex.repeat.set(4, 15);

      const floorMat = track(
        new THREE.MeshStandardMaterial({
          map: floorColorTex,
          roughnessMap: floorRoughTex,
          color: '#201e1c',
          roughness: 0.36,
          metalness: 0.25,
          transparent: true,
          opacity: 0.72,
        }),
      );

      const floorMesh = new THREE.Mesh(
        track(new THREE.PlaneGeometry(HALL_HALF_WIDTH * 2, hallLength)),
        floorMat,
      );
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.set(0, 0, hallCenterZ);
      floorMesh.userData = { type: 'floor' };
      scene.add(floorMesh);
      raycastTargets.push(floorMesh);

      // Sub-base opaca escura sob as reflexões para evitar fundo vazado
      const underFloor = new THREE.Mesh(
        track(new THREE.PlaneGeometry(HALL_HALF_WIDTH * 2 + 4, hallLength + 4)),
        track(new THREE.MeshBasicMaterial({ color: '#090807' })),
      );
      underFloor.rotation.x = -Math.PI / 2;
      underFloor.position.set(0, -3.6, hallCenterZ);
      scene.add(underFloor);

      // ==================== ANÉIS INTERATIVOS NO PISO (TAP TO WALK) ====================
      const waypointMeshes: Array<{
        outerRing: THREE.Mesh;
        innerRing: THREE.Mesh;
        waypoint: FloorWaypoint;
        baseScale: number;
      }> = [];

      FLOOR_WAYPOINTS.forEach((wp) => {
        const isPrimary = wp.emphasis === 'primary';
        const rInner = isPrimary ? 0.34 : 0.26;
        const rOuter = isPrimary ? 0.43 : 0.33;

        const wpGroup = new THREE.Group();
        wpGroup.position.set(wp.x, 0.016, wp.z);

        const ringMat = track(
          new THREE.MeshBasicMaterial({
            color: '#f5efe6',
            transparent: true,
            opacity: isPrimary ? 0.78 : 0.56,
            depthWrite: false,
          }),
        );
        const innerRing = new THREE.Mesh(
          track(new THREE.RingGeometry(rInner, rOuter, 48)),
          ringMat,
        );
        innerRing.rotation.x = -Math.PI / 2;
        wpGroup.add(innerRing);

        const haloMat = track(
          new THREE.MeshBasicMaterial({
            color: '#f2c98a',
            transparent: true,
            opacity: isPrimary ? 0.24 : 0.16,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        const outerRing = new THREE.Mesh(
          track(new THREE.RingGeometry(rOuter, rOuter + 0.15, 48)),
          haloMat,
        );
        outerRing.rotation.x = -Math.PI / 2;
        wpGroup.add(outerRing);

        const hitDisc = new THREE.Mesh(
          track(new THREE.CircleGeometry(0.68, 24)),
          track(new THREE.MeshBasicMaterial({ visible: false })),
        );
        hitDisc.rotation.x = -Math.PI / 2;
        hitDisc.position.y = 0.01;
        hitDisc.userData = { type: 'waypoint', waypoint: wp };
        wpGroup.add(hitDisc);
        raycastTargets.push(hitDisc);

        scene.add(wpGroup);
        waypointMeshes.push({ outerRing, innerRing, waypoint: wp, baseScale: 1 });
      });

      // ==================== PARTÍCULAS DOURADAS SUTIS NO AR ====================
      const dustCount = 85;
      const dustPositions = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        dustPositions[i * 3] = (Math.random() - 0.5) * (HALL_HALF_WIDTH * 1.8);
        dustPositions[i * 3 + 1] = 0.4 + Math.random() * 3.2;
        dustPositions[i * 3 + 2] = HALL_Z_END + Math.random() * (HALL_Z_START - HALL_Z_END);
      }
      const dustGeo = track(new THREE.BufferGeometry());
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
      const dustMat = track(
        new THREE.PointsMaterial({
          color: '#ffe0ab',
          size: 0.032,
          transparent: true,
          opacity: 0.32,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const dustPoints = new THREE.Points(dustGeo, dustMat);
      scene.add(dustPoints);

      // ==================== INTERAÇÃO: ARRASTAR, TOCAR E TECLADO ====================
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let isPointerDown = false;
      let pointerMoved = false;
      let startX = 0;
      let startY = 0;
      let lastX = 0;
      let lastY = 0;

      const dom = renderer.domElement;

      const updatePointerNdc = (clientX: number, clientY: number) => {
        const rect = dom.getBoundingClientRect();
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const onPointerDown = (e: PointerEvent) => {
        if (pausedRef.current) return;
        isPointerDown = true;
        pointerMoved = false;
        startX = e.clientX;
        startY = e.clientY;
        lastX = e.clientX;
        lastY = e.clientY;
      };

      const onPointerMove = (e: PointerEvent) => {
        if (pausedRef.current) return;
        const nav = navRef.current;

        if (!isPointerDown) {
          // Cursor pointer sutil ao passar sobre foto ou anel no desktop
          updatePointerNdc(e.clientX, e.clientY);
          raycaster.setFromCamera(pointerNdc, camera);
          const hits = raycaster.intersectObjects(raycastTargets, false);
          const first = hits[0]?.object;
          if (first?.userData?.type === 'artwork' || first?.userData?.type === 'waypoint') {
            dom.style.cursor = 'pointer';
          } else {
            dom.style.cursor = 'grab';
          }
          return;
        }

        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;

        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 7) {
          pointerMoved = true;
        }

        if (pointerMoved) {
          nav.isAutoGliding = false;
          dom.style.cursor = 'grabbing';
          // Olhar em torno suavemente
          nav.targetYaw += dx * 0.0042;
          nav.targetPitch = clamp(nav.targetPitch + dy * 0.0032, -0.42, 0.42);
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!isPointerDown) return;
        isPointerDown = false;
        dom.style.cursor = 'grab';
        if (pausedRef.current || pointerMoved) return;

        // Foi um toque/clique limpo -> raycast!
        updatePointerNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(raycastTargets, false);
        if (!hits.length) return;

        // Prioriza clique em quadro > anel waypoint > piso
        const artHit = hits.find((h) => h.object.userData?.type === 'artwork');
        if (artHit) {
          const artId = artHit.object.userData.artworkId as number;
          const art = GALLERY_ARTWORKS.find((a) => a.id === artId);
          if (art) {
            const nav = navRef.current;
            nav.targetPos.set(art.viewPosition[0], EYE_HEIGHT, art.viewPosition[2]);
            nav.targetYaw = yawFromDirection(
              art.position[0] - art.viewPosition[0],
              art.position[2] - art.viewPosition[2],
            );
            nav.targetPitch = 0.03;
            nav.isAutoGliding = true;
            onFocusRef.current?.(art.id);
            onSelectRef.current(art);
          }
          return;
        }

        const wpHit = hits.find((h) => h.object.userData?.type === 'waypoint');
        if (wpHit) {
          const wp = wpHit.object.userData.waypoint as FloorWaypoint;
          const nav = navRef.current;
          nav.targetPos.set(wp.x, EYE_HEIGHT, wp.z);
          nav.targetYaw = yawFromDirection(wp.lookAtX - wp.x, wp.lookAtZ - wp.z);
          nav.targetPitch = -0.02;
          nav.isAutoGliding = true;
          onFocusRef.current?.(null);
          return;
        }

        const floorHit = hits.find((h) => h.object.userData?.type === 'floor');
        if (floorHit && floorHit.distance < 18) {
          const nav = navRef.current;
          nav.targetPos.set(floorHit.point.x, EYE_HEIGHT, floorHit.point.z);
          clampPositionWithCollisions(nav.targetPos);
          nav.isAutoGliding = true;
          onFocusRef.current?.(null);
        }
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (pausedRef.current) return;
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        navRef.current.keys.add(e.code);
      };

      const onKeyUp = (e: KeyboardEvent) => {
        navRef.current.keys.delete(e.code);
      };

      const onWheel = (e: WheelEvent) => {
        if (pausedRef.current) return;
        e.preventDefault();
        const nav = navRef.current;
        nav.isAutoGliding = false;
        const step = -Math.sign(e.deltaY) * 0.65;
        const forwardVec = new THREE.Vector3(-Math.sin(nav.yaw), 0, -Math.cos(nav.yaw));
        nav.targetPos.addScaledVector(forwardVec, step);
        clampPositionWithCollisions(nav.targetPos);
      };

      dom.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      dom.addEventListener('wheel', onWheel, { passive: false });

      const onResize = () => {
        if (!container) return;
        const w = container.clientWidth;
        const h = Math.max(container.clientHeight, 1);
        camera.fov = getAdaptiveFov(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      // ==================== LOOP DE ANIMAÇÃO (60FPS) ====================
      const clock = new THREE.Clock();
      const projVec = new THREE.Vector3();
      let animId = 0;

      const updateProjectedLabel = (
        el: HTMLDivElement | null,
        worldX: number,
        worldY: number,
        worldZ: number,
      ) => {
        if (!el) return;
        projVec.set(worldX, worldY, worldZ);
        const dist = camera.position.distanceTo(projVec);
        projVec.project(camera);

        if (projVec.z > 1 || dist < 1.3 || dist > 11.5) {
          el.style.opacity = '0';
          return;
        }
        const sx = (projVec.x * 0.5 + 0.5) * container.clientWidth;
        const sy = (-projVec.y * 0.5 + 0.5) * container.clientHeight;
        el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
        const fade = clamp(1 - Math.abs(dist - 5.2) / 6.2, 0.25, 0.95);
        el.style.opacity = String(fade);
      };

      const animate = () => {
        animId = requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.05);
        const elapsed = clock.elapsedTime;
        const nav = navRef.current;

        // 1. Movimento por teclado ou D-Pad / Joystick
        let moveF = nav.joyForward;
        let moveS = nav.joyStrafe;
        let turnInput = nav.joyTurn;

        if (nav.keys.has('KeyW') || nav.keys.has('ArrowUp')) moveF += 1;
        if (nav.keys.has('KeyS') || nav.keys.has('ArrowDown')) moveF -= 1;
        if (nav.keys.has('KeyA')) moveS -= 1;
        if (nav.keys.has('KeyD')) moveS += 1;
        if (nav.keys.has('ArrowLeft')) turnInput += 1;
        if (nav.keys.has('ArrowRight')) turnInput -= 1;

        if (!pausedRef.current && (Math.abs(moveF) > 0.01 || Math.abs(moveS) > 0.01 || Math.abs(turnInput) > 0.01)) {
          nav.isAutoGliding = false;
          const speed = 3.2 * dt;
          const turnSpeed = 1.65 * dt;

          nav.targetYaw += turnInput * turnSpeed;
          const fwdX = -Math.sin(nav.yaw);
          const fwdZ = -Math.cos(nav.yaw);
          const rightX = Math.cos(nav.yaw);
          const rightZ = -Math.sin(nav.yaw);

          nav.targetPos.x += (fwdX * moveF + rightX * moveS) * speed;
          nav.targetPos.z += (fwdZ * moveF + rightZ * moveS) * speed;
          clampPositionWithCollisions(nav.targetPos);
        }

        // 2. Interpolação suave da câmera (glide + respiração sutil)
        const lerpPos = nav.isAutoGliding ? 1 - Math.exp(-3.4 * dt) : 1 - Math.exp(-7.5 * dt);
        const lerpRot = nav.isAutoGliding ? 1 - Math.exp(-3.8 * dt) : 1 - Math.exp(-10.0 * dt);

        nav.pos.lerp(nav.targetPos, lerpPos);
        nav.yaw += shortestAngleDiff(nav.yaw, nav.targetYaw) * lerpRot;
        nav.pitch += (nav.targetPitch - nav.pitch) * lerpRot;

        const moveDist = nav.pos.distanceTo(nav.targetPos);
        const walkBob = moveDist > 0.04 ? Math.sin(elapsed * 7.2) * 0.016 : Math.sin(elapsed * 1.1) * 0.005;

        camera.position.set(nav.pos.x, EYE_HEIGHT + walkBob, nav.pos.z);
        camera.rotation.y = nav.yaw;
        camera.rotation.x = nav.pitch;

        // 3. Detecção automática da sala atual (Room 1 / Room 2 / Room 3)
        const currentRoom =
          GALLERY_ROOMS.find((r) => nav.pos.z <= r.zRange[0] && nav.pos.z > r.zRange[1]) ||
          GALLERY_ROOMS[GALLERY_ROOMS.length - 1];
        if (currentRoom.id !== nav.lastRoomId) {
          nav.lastRoomId = currentRoom.id;
          onRoomRef.current(currentRoom.id);
        }

        // 4. Animação suave dos anéis do piso (pulso elegante)
        waypointMeshes.forEach(({ outerRing, innerRing }, idx) => {
          const pulse = 1 + Math.sin(elapsed * 2.2 + idx * 0.7) * 0.07;
          outerRing.scale.set(pulse, pulse, 1);
          const innerMat = innerRing.material as THREE.MeshBasicMaterial;
          innerMat.opacity = 0.52 + Math.sin(elapsed * 2.2 + idx * 0.7) * 0.16;
        });

        // 5. Partículas douradas flutuando devagar
        dustPoints.position.y = Math.sin(elapsed * 0.35) * 0.14;

        // 6. Atualiza posições dos rótulos flutuantes ("Tap photo to zoom" & "Tap to walk")
        const wp0 = FLOOR_WAYPOINTS[0];
        const wp1 = FLOOR_WAYPOINTS[1];
        if (wp0) updateProjectedLabel(labelPrimaryRef.current, wp0.x, 0.24, wp0.z);
        if (wp1) updateProjectedLabel(labelSecondaryRef.current, wp1.x, 0.22, wp1.z);

        renderer.render(scene, camera);
      };

      animate();

      return () => {
        cancelAnimationFrame(animId);
        dom.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        dom.removeEventListener('wheel', onWheel);
        window.removeEventListener('resize', onResize);

        disposables.forEach((d) => {
          try {
            d.dispose();
          } catch {
            // ignore
          }
        });
        renderer.dispose();
        if (dom.parentNode === container) {
          container.removeChild(dom);
        }
      };
    }, []);

    const wpPrimary = FLOOR_WAYPOINTS[0];
    const wpSecondary = FLOOR_WAYPOINTS[1];

    return (
      <div className="relative w-full h-full select-none overflow-hidden bg-[#0c0a09]">
        <div ref={mountRef} className="w-full h-full touch-none" />

        {/* Rótulos flutuantes projetados exatamente acima dos anéis do chão (idêntico à referência) */}
        <div
          ref={labelSecondaryRef}
          className="pointer-events-none absolute top-0 left-0 z-10 whitespace-nowrap text-[11px] sm:text-xs font-medium tracking-[0.06em] text-[#efe7db]/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] transition-opacity duration-200"
          style={{ opacity: 0 }}
        >
          {wpSecondary?.label?.[language]}
        </div>
        <div
          ref={labelPrimaryRef}
          className="pointer-events-none absolute top-0 left-0 z-10 whitespace-nowrap text-[12px] sm:text-[13px] font-medium tracking-[0.06em] text-[#f5ede0]/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] transition-opacity duration-200"
          style={{ opacity: 0 }}
        >
          {wpPrimary?.label?.[language]}
        </div>
      </div>
    );
  },
);
