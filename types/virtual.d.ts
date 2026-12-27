// Types for the modules the core's integration provides to its own pages.
declare module 'virtual:fieldmanual/config' {
  const config: {
    root: string;
    version: string;
    navLinks: { href: string; label: string }[];
    [key: string]: any;
  };
  export default config;
}
declare module 'virtual:fieldmanual/data' {
  export const GAMES: any[];
  export const DECKS: any[];
  export const NOTES: Record<string, Record<string, string>>;
  // One loader per builder pack, keyed by its file name in src/data/builders/.
  export const BUILDERS: Record<string, () => Promise<any>>;
}
declare module 'virtual:fieldmanual/changelog' {
  export const Content: any;
}
declare module 'virtual:fieldmanual/theme.css';
