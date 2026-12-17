// Build-time settings read through `import.meta.env` (see docs/BACKEND.md).
/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where `src/state/telemetry.ts` sends anonymous play events. Unset = telemetry is off. */
  readonly VITE_TELEMETRY_URL?: string;
}
