import React from 'react';

export const BrandMark: React.FC<{ size?: number; className?: string }> = ({ size = 36, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="Irfan Easy Installment Hub emblem"
  >
    <rect width="64" height="64" rx="14" fill="#071E4A" />
    <rect x="2" y="2" width="60" height="60" rx="12" stroke="#D4AF37" strokeOpacity="0.45" strokeWidth="1.5" />
    {/* Roof motif echoing the owner's office signage */}
    <path
      d="M12 31L32 14L52 31"
      stroke="#D4AF37"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M44 18V23" stroke="#D4AF37" strokeWidth="3" strokeLinecap="round" />
    {/* Window squares */}
    <rect x="26" y="27" width="5" height="5" rx="0.8" fill="#D4AF37" />
    <rect x="33" y="27" width="5" height="5" rx="0.8" fill="#D4AF37" />
    <rect x="26" y="34" width="5" height="5" rx="0.8" fill="#D4AF37" />
    <rect x="33" y="34" width="5" height="5" rx="0.8" fill="#D4AF37" />
    {/* Sweeping crescent base */}
    <path
      d="M14 47C23 41 41 41 50 47"
      stroke="#D4AF37"
      strokeWidth="2.8"
      strokeLinecap="round"
    />
  </svg>
);
