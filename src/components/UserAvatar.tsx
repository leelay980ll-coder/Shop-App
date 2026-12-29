import { useEffect, useState } from 'react';
import { getAvatarInitials, sanitizePhotoUrl } from '../utils/telegramUser';

interface UserAvatarProps {
  fullName: string;
  photoUrl?: string;
  sizeClass?: string;
  textClass?: string;
  className?: string;
}

export function UserAvatar({
  fullName,
  photoUrl,
  sizeClass = 'h-16 w-16',
  textClass = 'text-xl',
  className = '',
}: UserAvatarProps) {
  const safeUrl = sanitizePhotoUrl(photoUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeUrl]);

  const showImage = Boolean(safeUrl && !failed);
  const initials = getAvatarInitials(fullName);

  return (
    <div
      data-testid="user-avatar"
      data-has-photo={showImage}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-cyan-500/45 via-indigo-500/40 to-fuchsia-500/45 font-bold text-white shadow-inner ring-1 ring-white/25 ${sizeClass} ${textClass} ${className}`}
    >
      {showImage ? (
        <img
          src={safeUrl}
          alt={`${fullName} profile photo`}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true" className="select-none">
          {initials}
        </span>
      )}
    </div>
  );
}
