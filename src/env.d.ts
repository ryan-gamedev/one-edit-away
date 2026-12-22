// Build-time settings read through `import.meta.env` (see docs/BACKEND.md).
/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where `src/state/telemetry.ts` sends anonymous play events. Unset = telemetry is off. */
  readonly VITE_TELEMETRY_URL?: string;
  /** Set when the site is served with the Worker, which answers `/s/<code>` share links. Unset = share an image card. */
  readonly VITE_SHARE_LINKS?: string;
}
