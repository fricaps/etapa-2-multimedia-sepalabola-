import * as Battery from 'expo-battery';
import * as FileSystem from 'expo-file-system/legacy';
import { IMediaDownloaderPort, INetworkPort } from '../../domain/ports/HardwarePorts';
import { ILessonRepository } from '../../domain/repositories/ILessonRepository';
import { MEDIA_DIR, MediaCacheManager } from '../cache/MediaCacheManager';
import { ConstraintsService } from '../config/ConstraintsService';

interface QueueEntry {
  lessonId: string;
  remoteUrl: string;
}

export class BatteryAwareMediaDownloader implements IMediaDownloaderPort {
  private queue: QueueEntry[] = [];
  private isProcessing = false;
  private currentLessonId: string | null = null;
  private activeDownload: FileSystem.DownloadResumable | null = null;

  constructor(
    private readonly lessonRepo: ILessonRepository,
    private readonly networkPort: INetworkPort,
    private readonly cache: MediaCacheManager,
    private readonly constraints: ConstraintsService
  ) {}

  async enqueueDeferredDownload(lessonId: string, remoteUrl: string): Promise<void> {
    const alreadyQueued =
      this.currentLessonId === lessonId ||
      this.queue.some((item) => item.lessonId === lessonId);
    if (!alreadyQueued) {
      this.queue.push({ lessonId, remoteUrl });
      await this.lessonRepo.updateMediaStatus(lessonId, null, 'QUEUED');
    }

    // Inicia el procesamiento asíncrono controlado sin bloquear el hilo de UI
    void this.processNextInQueue();
  }

  async pauseAllDownloads(): Promise<void> {
    const affectedIds = this.queue.map((item) => item.lessonId);
    if (this.currentLessonId) affectedIds.push(this.currentLessonId);
    this.queue = [];

    if (this.activeDownload) {
      try {
        await this.activeDownload.pauseAsync();
      } catch {
        // Ignorar si ya había finalizado o perdido conexión
      } finally {
        this.activeDownload = null;
        this.currentLessonId = null;
        this.isProcessing = false;
      }
    }

    // Sin esto las lecciones quedaban en QUEUED/DOWNLOADING para siempre tras perder la red
    for (const id of affectedIds) {
      await this.lessonRepo.updateMediaStatus(id, null, 'FAILED');
    }
  }

  /**
   * Al abrir la app, cualquier QUEUED/DOWNLOADING es una descarga que se cortó
   * (cierre de app, apagado). Se marca FAILED para que se reintente.
   */
  async recoverInterruptedDownloads(): Promise<void> {
    const lessons = await this.lessonRepo.getLocalLessons();
    for (const lesson of lessons) {
      if (lesson.downloadStatus === 'QUEUED' || lesson.downloadStatus === 'DOWNLOADING') {
        await this.lessonRepo.updateMediaStatus(lesson.id, null, 'FAILED');
      }
    }
  }

  private async processNextInQueue(): Promise<void> {
    if (this.isProcessing || this.queue.length === 0) return;

    // 1. Verificar restricciones de batería y red antes de consumir radio celular
    const canRun = await this.hasOptimalConditions();
    if (!canRun) {
      // Mantiene los elementos en estado QUEUED para reintentar luego
      return;
    }
    if (this.isProcessing || this.queue.length === 0) return;

    this.isProcessing = true;
    const current = this.queue.shift()!;
    this.currentLessonId = current.lessonId;

    try {
      const lesson = await this.lessonRepo.getLessonById(current.lessonId);
      if (!lesson) return;

      const { maxPackageBytes } = this.constraints.current.profile;

      // 2. Límite de peso del paquete (según el catálogo, antes de gastar datos)
      if (!this.cache.isPackageAllowed(lesson.mediaSizeBytes)) {
        await this.lessonRepo.updateMediaStatus(lesson.id, null, 'BLOCKED');
        return;
      }

      // 3. Límite de caché: desaloja lo menos usado si hace falta
      const fits = await this.cache.makeRoomFor(lesson.mediaSizeBytes, lesson.id);
      if (!fits) {
        await this.lessonRepo.updateMediaStatus(lesson.id, null, 'BLOCKED');
        return;
      }

      await this.ensureMediaDirectory();
      await this.lessonRepo.updateMediaStatus(lesson.id, null, 'DOWNLOADING');

      const extension = this.extractExtension(current.remoteUrl);
      const localTargetUri = `${MEDIA_DIR}${current.lessonId}.${extension}`;

      // 4. Guardia de peso real: corta la descarga si el servidor envía más de lo permitido
      let overLimit = false;
      let signalOverLimit: () => void = () => undefined;
      const overLimitSignal = new Promise<'OVER_LIMIT'>((resolve) => {
        signalOverLimit = () => resolve('OVER_LIMIT');
      });

      const download = FileSystem.createDownloadResumable(
        current.remoteUrl,
        localTargetUri,
        { headers: this.buildQualityHeaders() },
        (progress) => {
          if (overLimit) return;
          if (
            progress.totalBytesExpectedToWrite > maxPackageBytes ||
            progress.totalBytesWritten > maxPackageBytes
          ) {
            overLimit = true;
            signalOverLimit();
            void download.pauseAsync().catch(() => undefined);
          }
        }
      );
      this.activeDownload = download;

      const outcome = await Promise.race([download.downloadAsync(), overLimitSignal]);

      if (outcome === 'OVER_LIMIT' || overLimit) {
        await this.cache.removeFile(localTargetUri);
        await this.lessonRepo.updateMediaStatus(lesson.id, null, 'BLOCKED');
        return;
      }

      if (outcome && outcome.status >= 200 && outcome.status < 300) {
        const sizeOk = await this.cache.isFileWithinPackageLimit(outcome.uri);
        if (!sizeOk) {
          await this.cache.removeFile(outcome.uri);
          await this.lessonRepo.updateMediaStatus(lesson.id, null, 'BLOCKED');
          return;
        }
        await this.lessonRepo.updateMediaStatus(lesson.id, outcome.uri, 'READY');
        await this.cache.recordAccess(lesson.id);
      } else {
        await this.lessonRepo.updateMediaStatus(lesson.id, null, 'FAILED');
      }
    } catch {
      // Ante caída de red 2G/3G, marcamos FAILED para reintentar cuando vuelva la señal
      await this.lessonRepo.updateMediaStatus(current.lessonId, null, 'FAILED');
    } finally {
      this.activeDownload = null;
      this.currentLessonId = null;
      this.isProcessing = false;
      // Continuar secuencialmente con el siguiente archivo
      void this.processNextInQueue();
    }
  }

  private async hasOptimalConditions(): Promise<boolean> {
    const rules = this.constraints.current.deferredDownload;

    const net = await this.networkPort.getCurrentStatus();
    if (!net.isConnected) return false;
    if (net.isSlowOrMetered && !rules.allowOnSlowNetwork) return false;

    const [batteryLevel, batteryState] = await Promise.all([
      Battery.getBatteryLevelAsync(),
      Battery.getBatteryStateAsync(),
    ]);

    const isCharging =
      batteryState === Battery.BatteryState.CHARGING ||
      batteryState === Battery.BatteryState.FULL;

    // batteryLevel devuelve -1 en emuladores sin batería simulada
    if (batteryLevel >= 0 && batteryLevel < rules.minBatteryLevel && !isCharging) {
      return false;
    }

    return true;
  }

  /**
   * Calidad pedida al backend (restricciones.json). Un servidor que la soporte puede
   * entregar video más liviano; el servidor de ejemplo de la Fase 1 simplemente la ignora.
   */
  private buildQualityHeaders(): Record<string, string> {
    const { media } = this.constraints.current;
    return {
      'X-Edu-Max-Video-Height': String(media.videoMaxHeightPx),
      'X-Edu-Image-Quality': String(media.imageQuality),
    };
  }

  private async ensureMediaDirectory(): Promise<void> {
    const info = await FileSystem.getInfoAsync(MEDIA_DIR);
    if (!info.exists) {
      await FileSystem.makeDirectoryAsync(MEDIA_DIR, { intermediates: true });
    }
  }

  private extractExtension(url: string): string {
    const cleanUrl = url.split('?')[0];
    const parts = cleanUrl.split('.');
    return parts.length > 1 ? parts.pop()! : 'mp4';
  }
}
