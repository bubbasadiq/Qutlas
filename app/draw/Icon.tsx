// One set of line icons for the drawing tool: 24 grid, one weight, square joints like cut steel.
const paths = {
  select: 'M6 3.500v15l4-3.7 2.5 5.7 2.6-1.1-2.5-5.600H18z',
  draw: 'M4 20l1.2-4.800L16.4 4l3.6 3.600L8.8 18.800zM13.9 6.500l3.6 3.6',
  shape: 'M4 11V4h7v7zM17.2 4.2 21 11h-7.600zM7.5 20.500a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM14 14h6.500v6.500H14z',
  letters: 'M5 7V4.500h14V7M12 4.500v15M9 19.500h6',
  logo: 'M4 4.500h16v15H4zM4 15.500l4.5-4.5 4.5 4.5 2.5-2.5 4.5 4.500M15.5 9h.01',
  trace: 'M4 7.500h3.500L9 5h6l1.5 2.500H20V19H4zM12 16.300a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.800z',
  minus: 'M6 12h12',
  plus: 'M6 12h12M12 6v12',
  fit: 'M4.5 9V4.500H9M15 4.500h4.500V9M19.5 15v4.500H15M9 19.500H4.500V15',
  full: 'M13.5 4.500h6v6M19.5 4.500l-7 7M10.5 19.500h-6v-6M4.5 19.500l7-7',
  small: 'M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6',
  undo: 'M8.5 5 4 9.5 8.5 14M4.5 9.500H14a5.5 5.5 0 0 1 0 11h-3',
  redo: 'M15.5 5 20 9.5 15.5 14M19.5 9.500H10a5.5 5.5 0 0 0 0 11h3',
  download: 'M12 4v11M7.5 11 12 15.5 16.5 11M4.5 19.500h15',
  share: 'M12 15.500V4M7.5 8.5 12 4l4.5 4.500M5 12.500v7h14v-7',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  mirror: 'M12 3.500v17M9 7v10H3.500zM15 7v10h5.500z',
  repeat: 'M3.5 5h4v14h-4zM10 5h4v14h-4zM16.5 5h4v14h-4z',
  cut: 'M4 4h16v16H4zM12 15.500a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  even: 'M4 4v16M20 4v16M9.5 7.500h5v9h-5z',
  remove: 'M4.5 6.500h15M9.5 6.500V4h5v2.500M6.5 6.500l1 13.500h9l1-13.500M10.3 10.500v5.500M13.7 10.500v5.5',
  down: 'M6 9.500l6 6 6-6',
} as const;

export type IconName = keyof typeof paths;
export default function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
