export type DownloadStatus =
  | 'NOT_DOWNLOADED'
  | 'QUEUED'
  | 'DOWNLOADING'
  | 'READY'
  | 'FAILED'
  | 'BLOCKED'; // Supera el límite de paquete o de caché del perfil activo

export interface Lesson {
  id: string;
  title: string;
  subject: string;
  summaryText: string;          // Disponible siempre offline
  remoteMediaUrl: string;       // URL del audio/video comprimido
  localMediaUri: string | null; // Ruta en la caché local persistente
  mediaSizeBytes: number;
  downloadStatus: DownloadStatus;
  updatedAt: number;
}