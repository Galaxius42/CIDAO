/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CONTENT_BASE?: string;
  readonly VITE_PACK?: string;
  readonly VITE_API_BASE?: string;
  readonly VITE_STUDIO_URL?: string;
  /** Pack d'art par défaut (« lpc » si absent ; les tests e2e historiques utilisent « classic »). */
  readonly VITE_DEFAULT_ART?: string;
}
