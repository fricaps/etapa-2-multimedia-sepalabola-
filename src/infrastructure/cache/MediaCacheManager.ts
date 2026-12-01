import * as FileSystem from 'expo-file-system/legacy';
import { ILessonRepository } from '../../domain/repositories/ILessonRepository';
import { ConstraintsService } from '../config/ConstraintsService';
import { JsonFileStore } from './JsonFileStore';

export const MEDIA_DIR = `${FileSystem.documentDirectory}lessons_media/`;

interface CacheIndex {
  lastAccess: Record<string, number>; // lessonId -> timestamp del último uso
}

interface CachedFile {
  name: string;
  uri: string;
  lessonId: string;
  size: number;
  modifiedAt: number;
}

function lessonIdFromFileName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/**
 * Caché multimedia persistente con tope estricto por perfil.
 * Política: si un paquete nuevo no cabe, se desalojan primero los archivos huérfanos
 * (descargas interrumpidas) y luego los menos usados recientemente (LRU).
 */
export class MediaCacheManager {
  private readonly index = new JsonFileStore<CacheIndex>(
    'edurural_cache_index.json',
    { lastAccess: {} }
  );
  private lock: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly lessonRepo: ILessonRepository,
    private readonly constraints: ConstraintsService
  ) {}

  async getUsage(): Promise<{ usedBytes: number; fileCount: number }> {
    const files = await this.listFiles();
    return {
      usedBytes: files.reduce((sum, f) => sum + f.size, 0),
      fileCount: files.length,
    };
  }

  /** Revisa el peso declarado del paquete contra el límite del perfil activo. */
  isPackageAllowed(declaredBytes: number): boolean {
    return declaredBytes <= this.constraints.current.profile.maxPackageBytes;
  }

  /** Verifica el peso real del archivo ya descargado. */
  async isFileWithinPackageLimit(uri: string): Promise<boolean> {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return false;
    return info.size <= this.constraints.current.profile.maxPackageBytes;
  }

  /** Libera espacio para un paquete nuevo. Devuelve false si no cabe aunque se desaloje todo. */
  makeRoomFor(neededBytes: number, protectedLessonId: string): Promise<boolean> {
    return this.exclusive(() => this.reclaim(neededBytes, protectedLessonId));
  }

  /** Reaplica el tope del perfil activo (arranque o cambio de perfil). */
  enforceLimits(): Promise<boolean> {
    return this.exclusive(() => this.reclaim(0, null));
  }

  async recordAccess(lessonId: string): Promise<void> {
    const data = await this.index.read();
    data.lastAccess[lessonId] = Date.now();
    await this.index.write(data);
  }

  async removeFile(uri: string): Promise<void> {
    try {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    } catch {
      // Si no se puede borrar ahora, se limpiará como archivo huérfano más adelante
    }
  }

  // ---------------------------------------------------------------------------

  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const run = this.lock.then(job, job);
    this.lock = run.catch(() => undefined);
    return run;
  }

  private async reclaim(
    neededBytes: number,
    protectedLessonId: string | null
  ): Promise<boolean> {
    const { cacheMaxBytes } = this.constraints.current.profile;
    const [files, lessons, index] = await Promise.all([
      this.listFiles(),
      this.lessonRepo.getLocalLessons(),
      this.index.read(),
    ]);
    const statusById = new Map(lessons.map((l) => [l.id, l.downloadStatus]));

    let used = 0;
    const evictable: CachedFile[] = [];

    for (const file of files) {
      // Restos de una descarga anterior de la misma lección: se reemplazan
      if (file.lessonId === protectedLessonId) {
        await this.removeFile(file.uri);
        continue;
      }
      const status = statusById.get(file.lessonId);
      // Huérfano: sin lección o sin multimedia listo ni en descarga activa
      if (status !== 'READY' && status !== 'DOWNLOADING') {
        await this.removeFile(file.uri);
        continue;
      }
      used += file.size;
      if (status === 'READY') evictable.push(file);
    }

    // Menos usado primero
    evictable.sort(
      (a, b) =>
        (index.lastAccess[a.lessonId] ?? a.modifiedAt) -
        (index.lastAccess[b.lessonId] ?? b.modifiedAt)
    );

    let indexChanged = false;
    while (used + neededBytes > cacheMaxBytes && evictable.length > 0) {
      const victim = evictable.shift()!;
      await this.removeFile(victim.uri);
      await this.lessonRepo.updateMediaStatus(victim.lessonId, null, 'NOT_DOWNLOADED');
      delete index.lastAccess[victim.lessonId];
      indexChanged = true;
      used -= victim.size;
    }

    if (indexChanged) await this.index.write(index);
    return used + neededBytes <= cacheMaxBytes;
  }

  private async listFiles(): Promise<CachedFile[]> {
    const dir = await FileSystem.getInfoAsync(MEDIA_DIR);
    if (!dir.exists) return [];

    const names = await FileSystem.readDirectoryAsync(MEDIA_DIR);
    const entries = await Promise.all(
      names.map(async (name): Promise<CachedFile | null> => {
        const uri = `${MEDIA_DIR}${name}`;
        const info = await FileSystem.getInfoAsync(uri);
        if (!info.exists || info.isDirectory) return null;
        return {
          name,
          uri,
          lessonId: lessonIdFromFileName(name),
          size: info.size,
          modifiedAt: info.modificationTime * 1000,
        };
      })
    );
    return entries.filter((e): e is CachedFile => e !== null);
  }
}
