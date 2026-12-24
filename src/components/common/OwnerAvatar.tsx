import React, { useState } from 'react';
import { OWNER_PORTRAIT_URL } from '../../data/demoData';

interface OwnerAvatarProps {
  className?: string;
  alt?: string;
}

export const OwnerAvatar: React.FC<OwnerAvatarProps> = ({
  className = 'w-12 h-12 rounded-xl object-cover object-top',
  alt = 'Muhammad Irfan — Owner, Irfan Easy Installment Hub',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} bg-[#0A2A66] text-[#D4AF37] font-display font-bold flex items-center justify-center border border-[#D4AF37]/40`}
        aria-label={alt}
      >
        MI
      </div>
    );
  }

  return (
    <img
      src={OWNER_PORTRAIT_URL}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
