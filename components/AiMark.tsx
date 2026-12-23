/** The doctor of the AI Tutor, drawn with the same line as the icon set. No avatar file was supplied: to use one, swap it here. */
export function AiMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="16" cy="9" r="5" />
      <path d="M5 28v-1.5A8.5 8.5 0 0 1 13.5 18h5A8.5 8.5 0 0 1 27 26.500V28" />
      <path d="M12 18.200v2.800a4 4 0 0 0 8 0v-2.800M16 25v3" stroke="var(--sky)" />
    </svg>
  );
}
