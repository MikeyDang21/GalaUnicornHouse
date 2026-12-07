import React from 'react';

export const UNICORN_LOGO_URL =
  '/assets/aistudio/711494352_122204336030434770_2616818264055959984_n__1__b0c414c0.jpg';

interface UnicornMarkProps {
  className?: string;
  color?: string;
}

/**
 * Official Unicorn House emblem cropped cleanly in a circular badge with original colors preserved.
 */
export const UnicornMark: React.FC<UnicornMarkProps> = ({
  className = 'w-8 h-8',
}) => (
  <span
    className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#120b18] ring-1 ring-white/30 shadow-sm ${className}`}
  >
    <img
      src={UNICORN_LOGO_URL}
      alt="Logo Nhà Unicorn"
      draggable={false}
      className="h-full w-full select-none object-cover object-[50%_50%] scale-[1.38]"
    />
  </span>
);
