import React from 'react';

export const InstitutionCrestSVG: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
    <path
      d="M32 6L10 15.5V31.5C10 45.8 19.4 58.6 32 62C44.6 58.6 54 45.8 54 31.5V15.5L32 6Z"
      fill="#ECFDF5"
      stroke="#065F46"
      strokeWidth="2.5"
    />
    <path
      d="M32 12L16 19V31C16 42 22.8 51.8 32 54.8C41.2 51.8 48 42 48 31V19L32 12Z"
      fill="#065F46"
    />
    <path
      d="M23 30L32 25L41 30L32 35L23 30Z"
      fill="#ECFDF5"
    />
    <path
      d="M26 33.5V39C26 40.5 28.7 42 32 42C35.3 42 38 40.5 38 39V33.5"
      stroke="#34D399"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const VerificationSealSVG: React.FC<{ seed: string; className?: string }> = ({
  seed,
  className = 'w-16 h-16',
}) => {
  // Deterministic 9x9 verification matrix from student roll + reg + exam
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const cells: Array<{ x: number; y: number }> = [];
  const size = 9;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Finder corners
      const inTopLeft = x < 3 && y < 3;
      const inTopRight = x >= size - 3 && y < 3;
      const inBottomLeft = x < 3 && y >= size - 3;
      if (inTopLeft || inTopRight || inBottomLeft) {
        const lx = x >= size - 3 ? x - (size - 3) : x;
        const ly = y >= size - 3 ? y - (size - 3) : y;
        if (lx === 0 || lx === 2 || ly === 0 || ly === 2 || (lx === 1 && ly === 1)) {
          cells.push({ x, y });
        }
        continue;
      }
      const bit = ((hash >>> ((x * 5 + y * 3) % 24)) ^ (x * 7 + y * 13)) & 1;
      if (bit === 1) {
        cells.push({ x, y });
      }
    }
  }

  return (
    <svg viewBox="0 0 90 90" className={className} aria-label="Verification Code">
      <rect width="90" height="90" rx="4" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      {cells.map((c, idx) => (
        <rect
          key={idx}
          x={9 + c.x * 8}
          y={9 + c.y * 8}
          width="7"
          height="7"
          rx="1"
          fill="#0F172A"
        />
      ))}
    </svg>
  );
};
