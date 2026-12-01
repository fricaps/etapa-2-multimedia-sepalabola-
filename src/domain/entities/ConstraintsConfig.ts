export interface ProfileLimits {
  id: string;
  label: string;
  ramGB: number;
  cacheMaxBytes: number;       // Tope de la caché multimedia persistente
  maxPackageBytes: number;     // Peso máximo de un paquete multimedia antes de sincronizar
  syncIntervalSeconds: number; // Frecuencia de la sincronización en segundo plano
}

export type ProfileSource = 'auto' | 'manual';

export interface RuntimeConstraints {
  mode: string;
  network: {
    timeoutMs: number;
    maxRetries: number;
    syncBatchSize: number;
  };
  deferredDownload: {
    minBatteryLevel: number;
    allowOnSlowNetwork: boolean;
  };
  media: {
    imageQuality: number;
    videoMaxHeightPx: number;
  };
  profile: ProfileLimits;
  profileSource: ProfileSource;
}

/** Foto del estado de restricciones para mostrar en pantalla. */
export interface ConstraintsSnapshot {
  mode: string;
  profileId: string;
  profileLabel: string;
  profileSource: ProfileSource;
  detectedRamMB: number | null;
  cacheUsedBytes: number;
  cacheMaxBytes: number;
  maxPackageBytes: number;
  syncIntervalSeconds: number;
  availableProfiles: { id: string; label: string }[];
  canForceProfile: boolean;
}
