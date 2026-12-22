import type { FetchedLinkCard } from '../../io/linkImport';
import type { CharacterCardV3 } from '../../schemas/cardSchema';
import { getCardCoverUrl, isMatureCard } from './galleryUtils';

export interface LinkPreview {
  card: CharacterCardV3;
  embeddedAssets?: Record<string, Uint8Array>;
  warnings?: string[];
  name: string;
  creator: string;
  tags: string[];
  sourceLabel: string;
  fileLabel: string;
  coverUrl: string | null;
  /** Chub star rating, when Chub metadata carried one. */
  starRating?: number;
  ratingCount?: number;
  /** True only when Chub metadata was fetched, so the content rating is known. */
  isRated: boolean;
  isMature: boolean;
  blurCover: boolean;
  blurNote: string | null;
}

/**
 * Unrated covers stay blurred. A mature-tagged cover also stays blurred
 * while "Show mature content" is off, even when its rating is known.
 * A known non-mature Chub cover may show unblurred.
 */
export function shouldBlurPreviewCover(options: {
  isRated: boolean;
  isMature: boolean;
  showMatureContent: boolean;
}): boolean {
  if (!options.isRated) return true;
  return options.isMature && !options.showMatureContent;
}

export function buildLinkPreview(
  fetched: FetchedLinkCard,
  showMatureContent: boolean
): LinkPreview | null {
  const card = fetched.result.card;
  if (!card) return null;

  const chub = card.data.extensions?.chub as
    | { rating?: unknown; ratingCount?: unknown }
    | undefined;
  // Direct links carry no rating of their own, even if the file happens
  // to embed old Chub metadata; only a Chub fetch with metadata counts.
  const isRated = fetched.kind === 'chub' && Boolean(chub && typeof chub === 'object');
  const record = {
    uuid: 'link-preview',
    name: card.data.name || 'Untitled',
    creator: card.data.creator || '',
    tags: card.data.tags || [],
    cardData: card,
    embeddedAssets: fetched.result.embeddedAssets,
  };
  const isMature = isMatureCard(record);
  const blurCover = shouldBlurPreviewCover({ isRated, isMature, showMatureContent });

  let blurNote: string | null = null;
  if (blurCover && !isRated) {
    blurNote = isMature
      ? 'Cover blurred — this link has no content rating, and the card is mature-tagged.'
      : 'Cover blurred — this link has no content rating.';
  } else if (blurCover) {
    blurNote =
      'Cover blurred — mature-tagged, and mature content is off in Settings.';
  }

  return {
    card,
    embeddedAssets: fetched.result.embeddedAssets,
    warnings: fetched.result.warnings,
    name: record.name,
    creator: record.creator,
    tags: record.tags,
    sourceLabel: fetched.sourceLabel,
    fileLabel: fetched.fileLabel,
    coverUrl: getCardCoverUrl(record),
    starRating:
      isRated && typeof chub?.rating === 'number' ? chub.rating : undefined,
    ratingCount:
      isRated && typeof chub?.ratingCount === 'number' ? chub.ratingCount : undefined,
    isRated,
    isMature,
    blurCover,
    blurNote,
  };
}
