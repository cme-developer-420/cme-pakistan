/** Mounted again for every screen: the short fade in globals.css is the screen transition. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="screen">{children}</div>;
}
