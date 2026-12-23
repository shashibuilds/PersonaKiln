import { useEffect, useMemo } from 'react';
import type { StoredCard } from '../db';
import { getCardCoverUrl } from '../components/gallery/galleryUtils';

/**
 * Cover URL for a card, allocated only when the underlying cover inputs
 * change. Callers often pass a fresh `{ cardData, embeddedAssets }`
 * wrapper on every render (and cardData itself is recreated on each
 * edit), so memoization keys on the fields getCardCoverUrl actually
 * reads — icon uri/ext, avatar fields, and the embedded-assets object —
 * instead of wrapper identity. Any blob: URL created here is revoked
 * when the cover changes or the component unmounts; http(s): and data:
 * URLs are returned as-is and never revoked.
 */
export function useCardCoverUrl(card: StoredCard | null | undefined): string | null {
  const data = card?.cardData?.data;
  const assets = data?.assets || [];
  const iconAsset =
    assets.find((a) => a.type === 'icon' && a.name === 'main') ||
    assets.find((a) => a.type === 'icon');
  const iconUri = iconAsset?.uri;
  const iconExt = iconAsset?.ext;
  const avatar = data?.avatar;
  const extensionAvatar = data?.extensions?.avatar as string | undefined;
  const image = (data as Record<string, unknown> | undefined)?.image as string | undefined;
  const embeddedAssets = card?.embeddedAssets;
  const hasCard = !!card && !!data;

  const coverUrl = useMemo(() => {
    if (!hasCard) return null;
    return getCardCoverUrl({
      cardData: {
        data: {
          assets: iconUri
            ? [{ type: 'icon', name: 'main', uri: iconUri, ext: iconExt || 'png' }]
            : [],
          avatar,
          extensions: { avatar: extensionAvatar },
          image,
        },
      },
      embeddedAssets,
    } as unknown as StoredCard);
  }, [hasCard, iconUri, iconExt, avatar, extensionAvatar, image, embeddedAssets]);

  useEffect(() => {
    if (!coverUrl || !coverUrl.startsWith('blob:')) return;
    return () => URL.revokeObjectURL(coverUrl);
  }, [coverUrl]);

  return coverUrl;
}
