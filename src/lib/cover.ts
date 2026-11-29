import type { ImageContentPosition } from 'expo-image';

import type { ProfileCover } from './types';

export type CoverPosition = { x: number; y: number };

/** sem enquadramento salvo: um pouco acima do meio, onde costumam estar os rostos (igual ao web) */
export const DEFAULT_COVER_POSITION: CoverPosition = { x: 50, y: 30 };

/** altura do fundo do topo do perfil no app; o enquadramento mostra essa mesma proporção */
export const COVER_HEIGHT = 340;

export function coverPositionOf(cover: Pick<ProfileCover, 'x' | 'y'> | null | undefined): CoverPosition {
  return { x: cover?.x ?? DEFAULT_COVER_POSITION.x, y: cover?.y ?? DEFAULT_COVER_POSITION.y };
}

/** o object-position do web, no formato do expo-image */
export function coverContentPosition({ x, y }: CoverPosition): ImageContentPosition {
  return { left: `${x}%`, top: `${y}%` };
}
