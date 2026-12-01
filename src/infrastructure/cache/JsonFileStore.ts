import * as FileSystem from 'expo-file-system/legacy';

/**
 * Almacén JSON pequeño y persistente sobre expo-file-system.
 * Se usa para el índice de la caché y el perfil elegido; no guarda datos personales.
 */
export class JsonFileStore<T extends object> {
  constructor(
    private readonly fileName: string,
    private readonly fallback: T
  ) {}

  private get uri(): string {
    return `${FileSystem.documentDirectory}${this.fileName}`;
  }

  async read(): Promise<T> {
    try {
      const info = await FileSystem.getInfoAsync(this.uri);
      if (!info.exists) return { ...this.fallback };
      const text = await FileSystem.readAsStringAsync(this.uri);
      return { ...this.fallback, ...(JSON.parse(text) as Partial<T>) };
    } catch {
      // Archivo corrupto o ilegible: se parte del valor por defecto
      return { ...this.fallback };
    }
  }

  async write(value: T): Promise<void> {
    try {
      await FileSystem.writeAsStringAsync(this.uri, JSON.stringify(value));
    } catch {
      // Fallo de escritura no crítico: el sistema sigue funcionando con la caché en memoria
    }
  }
}
