import { useEffect, useState } from 'react';

interface ShopLogoProps {
  emoji?: string;
  imageUrl?: string;
  alt?: string;
  sizeClass?: string;
  emojiClass?: string;
  className?: string;
}

/**
 * Renders the owner-configured Shop Logo image if provided, falling back cleanly to the emoji.
 */
export function ShopLogo({
  emoji = '💎',
  imageUrl,
  alt = 'Shop logo',
  sizeClass = 'h-9 w-9',
  emojiClass = 'text-lg',
  className = '',
}: ShopLogoProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  const showImage = Boolean(imageUrl && imageUrl.trim()) && !failed;

  return (
    <div
      data-testid="shop-logo"
      data-has-image={showImage}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/12 shadow-inner ${sizeClass} ${className}`}
    >
      {showImage ? (
        <img
          src={imageUrl}
          alt={alt}
          draggable={false}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover select-none"
        />
      ) : (
        <span className={emojiClass}>{emoji || '💎'}</span>
      )}
    </div>
  );
}
