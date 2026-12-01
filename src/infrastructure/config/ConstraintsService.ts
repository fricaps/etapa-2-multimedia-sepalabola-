import * as Device from 'expo-device';
import rawConfig from '../../../config/restricciones.json';
import {
  ProfileLimits,
  ProfileSource,
  RuntimeConstraints,
} from '../../domain/entities/ConstraintsConfig';
import { JsonFileStore } from '../cache/JsonFileStore';

const MB = 1024 * 1024;

interface RawProfile {
  etiqueta?: string;
  ramGB?: number;
  cacheMaxMB?: number;
  paqueteMaxMB?: number;
  intervaloSyncSegundos?: number;
}

interface RawConfig {
  modo?: string;
  deteccionPerfil?: {
    umbralRamMB?: number;
    perfilBajaRAM?: string;
    perfilAltaRAM?: string;
    permitirForzarPerfil?: boolean;
  };
  red?: { timeoutMs?: number; maxReintentos?: number; tamanoLoteSync?: number };
  descargaDiferida?: { bateriaMinima?: number; permitirEnRedLenta?: boolean };
  multimedia?: { calidadImagen?: number; videoAlturaMaxPx?: number };
  perfiles?: Record<string, RawProfile>;
}

interface PersistedState {
  forcedProfileId: string | null;
}

// Valores de seguridad: son los mismos límites de la Fase 1 y del Perfil A.
const FALLBACK_PROFILE: ProfileLimits = {
  id: 'A_1GB',
  label: 'Perfil A (1 GB RAM)',
  ramGB: 1,
  cacheMaxBytes: 50 * MB,
  maxPackageBytes: 5 * MB,
  syncIntervalSeconds: 1800,
};

function positive(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function nonNegative(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

function parseProfiles(raw: RawConfig): Record<string, ProfileLimits> {
  const result: Record<string, ProfileLimits> = {};

  for (const [id, p] of Object.entries(raw.perfiles ?? {})) {
    const cacheMaxBytes = positive(p.cacheMaxMB, 50) * MB;
    const maxPackageBytes = positive(p.paqueteMaxMB, 5) * MB;
    result[id] = {
      id,
      label: p.etiqueta ?? id,
      ramGB: positive(p.ramGB, 1),
      cacheMaxBytes,
      // Un paquete nunca puede ser más grande que toda la caché
      maxPackageBytes: Math.min(maxPackageBytes, cacheMaxBytes),
      syncIntervalSeconds: positive(p.intervaloSyncSegundos, 1800),
    };
  }

  if (Object.keys(result).length === 0) {
    result[FALLBACK_PROFILE.id] = FALLBACK_PROFILE;
  }
  return result;
}

export class ConstraintsService {
  private constructor(
    private readonly raw: RawConfig,
    private readonly profileMap: Record<string, ProfileLimits>,
    private readonly autoProfileId: string,
    private readonly ramMB: number | null,
    private forcedProfileId: string | null,
    private readonly store: JsonFileStore<PersistedState>
  ) {}

  /** Lee restricciones.json, detecta la RAM y recupera el perfil forzado guardado. */
  static async load(): Promise<ConstraintsService> {
    const raw = rawConfig as unknown as RawConfig;
    const profiles = parseProfiles(raw);
    const ids = Object.keys(profiles);

    const totalMemory = Device.totalMemory;
    const ramMB = totalMemory ? Math.round(totalMemory / MB) : null;

    const detection = raw.deteccionPerfil ?? {};
    const lowId =
      detection.perfilBajaRAM && profiles[detection.perfilBajaRAM]
        ? detection.perfilBajaRAM
        : ids[0];
    const highId =
      detection.perfilAltaRAM && profiles[detection.perfilAltaRAM]
        ? detection.perfilAltaRAM
        : lowId;
    const threshold = positive(detection.umbralRamMB, 3072);

    // Sin dato de RAM se asume el perfil más conservador
    const autoId = ramMB !== null && ramMB >= threshold ? highId : lowId;

    const store = new JsonFileStore<PersistedState>(
      'edurural_constraints_state.json',
      { forcedProfileId: null }
    );
    const saved = await store.read();
    const canForce = detection.permitirForzarPerfil === true;
    const forced =
      canForce && saved.forcedProfileId && profiles[saved.forcedProfileId]
        ? saved.forcedProfileId
        : null;

    return new ConstraintsService(raw, profiles, autoId, ramMB, forced, store);
  }

  get current(): RuntimeConstraints {
    const profileId = this.forcedProfileId ?? this.autoProfileId;
    const source: ProfileSource = this.forcedProfileId ? 'manual' : 'auto';

    return {
      mode: this.raw.modo ?? 'offline-first',
      network: {
        timeoutMs: positive(this.raw.red?.timeoutMs, 10000),
        maxRetries: positive(this.raw.red?.maxReintentos, 5),
        syncBatchSize: positive(this.raw.red?.tamanoLoteSync, 10),
      },
      deferredDownload: {
        minBatteryLevel: Math.min(
          nonNegative(this.raw.descargaDiferida?.bateriaMinima, 0.2),
          1
        ),
        allowOnSlowNetwork: this.raw.descargaDiferida?.permitirEnRedLenta !== false,
      },
      media: {
        imageQuality: Math.min(positive(this.raw.multimedia?.calidadImagen, 0.6), 1),
        videoMaxHeightPx: positive(this.raw.multimedia?.videoAlturaMaxPx, 360),
      },
      profile: this.profileMap[profileId],
      profileSource: source,
    };
  }

  get profiles(): ProfileLimits[] {
    return Object.values(this.profileMap);
  }

  get detectedRamMB(): number | null {
    return this.ramMB;
  }

  get canForceProfile(): boolean {
    return this.raw.deteccionPerfil?.permitirForzarPerfil === true;
  }

  /** Fuerza un perfil (solo pruebas) o vuelve a automático con null. */
  async setForcedProfile(profileId: string | null): Promise<void> {
    if (!this.canForceProfile) return;
    if (profileId !== null && !this.profileMap[profileId]) return;
    this.forcedProfileId = profileId;
    await this.store.write({ forcedProfileId: profileId });
  }
}
