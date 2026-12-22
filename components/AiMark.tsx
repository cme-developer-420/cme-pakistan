/** The AI Tutor mark: a speech mark carrying a pulse line. Takes the text colour of its parent (swappable here only). */
export function AiMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 5h16a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-8l-6.5 5V23H8a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4z" />
      <path d="M8.5 14.5h3.4l2.1-4.6 3.2 8.2 2.1-3.6h4.2" stroke="var(--gold)" />
    </svg>
  );
}
