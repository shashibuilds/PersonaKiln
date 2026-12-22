import type { StoredCard } from '../../db';

export type DuplicateChoice = 'overwrite' | 'duplicate' | 'cancel';

// A card counts as mature only from explicit labels, never from prose:
// a mature keyword in its tags or Chub topics, a true Chub nsfwImage
// flag, or the legacy Chub rating string 'nsfw'. The numeric Chub star
// rating is not a content rating, and descriptions are not scanned, so
// a card that merely mentions a word stays visible.
const MATURE_KEYWORDS = [
  'nsfw',
  '18+',
  'adult',
  'explicit',
  'erotic',
  'hentai',
  'mature',
  'r18',
  'nc-17',
  'lewd',
] as const;

// Boundary matching: the keyword must not be glued to other letters or
// digits, so "Mature Themes" and "adult-content" match while
// "adultery" and "matured-cheese" do not.
const MATURE_KEYWORD_PATTERNS = MATURE_KEYWORDS.map(
  (keyword) =>
    new RegExp(
      `(?:^|[^a-z0-9])${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`
    )
);

function hasMatureKeyword(labels: unknown): boolean {
  if (!Array.isArray(labels)) return false;
  return labels.some(
    (label) =>
      typeof label === 'string' &&
      MATURE_KEYWORD_PATTERNS.some((pattern) => pattern.test(label.toLowerCase()))
  );
}

export function isMatureCard(cardRecord: StoredCard): boolean {
  const data = cardRecord.cardData?.data;
  if (hasMatureKeyword(cardRecord.tags) || hasMatureKeyword(data?.tags)) {
    return true;
  }
  const chub = data?.extensions?.chub as
    | { topics?: unknown; nsfwImage?: unknown; rating?: unknown }
    | undefined;
  if (!chub || typeof chub !== 'object') return false;
  if (chub.nsfwImage === true) return true;
  if (typeof chub.rating === 'string' && chub.rating.toLowerCase() === 'nsfw') {
    return true;
  }
  return hasMatureKeyword(chub.topics);
}

export function getCardCoverUrl(cardRecord: StoredCard): string | null {
  const data = cardRecord.cardData?.data;
  if (!data) return null;

  const assets = data.assets || [];
  const iconAsset =
    assets.find((a) => a.type === 'icon' && a.name === 'main') ||
    assets.find((a) => a.type === 'icon');

  if (iconAsset && iconAsset.uri && iconAsset.uri !== 'ccdefault:') {
    const uri = iconAsset.uri;
    if (
      (uri.startsWith('embeded://') || uri.startsWith('chara-ext-asset_:')) &&
      cardRecord.embeddedAssets
    ) {
      const rawBin = cardRecord.embeddedAssets[uri] || cardRecord.embeddedAssets['embeded://icon/main.png'];
      if (rawBin && rawBin.length > 0) {
        const blob = new Blob([rawBin as unknown as BlobPart], { type: `image/${iconAsset.ext || 'png'}` });
        return URL.createObjectURL(blob);
      }
    }
    if (uri.startsWith('data:image/') || uri.startsWith('http://') || uri.startsWith('https://')) {
      return uri;
    }
  }

  // Fallback 1: check embeddedAssets map directly
  if (cardRecord.embeddedAssets) {
    for (const key of Object.keys(cardRecord.embeddedAssets)) {
      const rawBin = cardRecord.embeddedAssets[key];
      if (rawBin && rawBin.length > 0) {
        const blob = new Blob([rawBin as unknown as BlobPart], { type: 'image/png' });
        return URL.createObjectURL(blob);
      }
    }
  }

  // Fallback 2: check avatar / image fields
  const avatar =
    data.avatar ||
    (data.extensions?.avatar as string | undefined) ||
    ((data as Record<string, unknown>).image as string | undefined);
  if (typeof avatar === 'string' && avatar.trim().length > 0) {
    if (avatar.startsWith('data:image/') || avatar.startsWith('http://') || avatar.startsWith('https://')) {
      return avatar;
    }
    const trimmedAvatar = avatar.trim();
    const looksLikeBase64 =
      trimmedAvatar.length > 200 &&
      trimmedAvatar.length % 4 === 0 &&
      /^[A-Za-z0-9+/]+={0,2}$/.test(trimmedAvatar);
    if (looksLikeBase64) {
      return `data:image/png;base64,${trimmedAvatar}`;
    }
  }

  return null;
}
