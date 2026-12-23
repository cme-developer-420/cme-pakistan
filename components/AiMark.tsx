/** The CME doctor: white coat, stethoscope, blue ground. Own drawing, so it stays sharp at every size. */
export function AiMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="ai-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <clipPath id="ai-mark-round"><circle cx="32" cy="32" r="32" /></clipPath>
        <linearGradient id="ai-mark-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d9ecff" /><stop offset="1" stopColor="#8cc4ff" /></linearGradient>
      </defs>
      <g clipPath="url(#ai-mark-round)">
        <rect width="64" height="64" fill="url(#ai-mark-sky)" />
        <path d="M5 66c0-13 8.500-19.500 20-21.500h14C50.500 46.500 59 53 59 66z" fill="#fff" />
        <path d="M24 44.500 32 58l8-13.500z" fill="#0f9fb0" />
        <path d="M27 37h10v7.500a5 5 0 0 1-10 0z" fill="#d99f74" />
        <path d="M24.500 43.500 32 58l-6.500 3.500L19 46.200zM39.500 43.500 32 58l6.500 3.500L45 46.200z" fill="#fff" stroke="#b8d3f2" strokeWidth="1" strokeLinejoin="round" />
        <path d="M32 59.500V66" stroke="#b8d3f2" strokeWidth="1.200" />
        <ellipse cx="20.700" cy="27.500" rx="2.300" ry="3.200" fill="#d99f74" /><ellipse cx="43.300" cy="27.500" rx="2.300" ry="3.200" fill="#d99f74" />
        <path d="M21 23c0-8 5-12 11-12s11 4 11 12v5c0 8-5.500 13.500-11 13.500S21 36 21 28z" fill="#edbb90" />
        <path d="M19.800 25C18 14 24 7 33 7.200c8.500.2 13 7 11.200 17.800-1-1-1.700-3-2-5.500-4 .6-9.500-.3-13-3.200-1.500 3-4.200 5-7.200 5.700-.5 1.200-1 2.200-2.200 3z" fill="#132a55" />
        <g className="ai-eyes" fill="#132a55"><circle cx="27.200" cy="28" r="1.700" /><circle cx="36.800" cy="28" r="1.700" /></g>
        <path d="M24.800 24.600q2.200-1.400 4.500-.3M34.700 24.300q2.300-1.100 4.500.3" fill="none" stroke="#132a55" strokeWidth="1.200" strokeLinecap="round" />
        <path d="M27.800 34q4.200 4 8.400 0" fill="none" stroke="#a8523f" strokeWidth="1.700" strokeLinecap="round" />
        <path d="M20.500 45.500c-1.500 9 3 12.500 6.500 12.500" fill="none" stroke="#0b57d0" strokeWidth="2.400" strokeLinecap="round" />
        <path d="M43.500 45.500c1 3.500 1.200 5.500.8 8" fill="none" stroke="#0b57d0" strokeWidth="2.400" strokeLinecap="round" />
        <circle cx="44" cy="56" r="3.400" fill="#fff" stroke="#0b57d0" strokeWidth="2.200" />
      </g>
    </svg>
  );
}
