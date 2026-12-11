export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface ShareEnvironment {
  readonly share?: (data: { title: string; url: string }) => Promise<void>;
  readonly writeText?: (text: string) => Promise<void>;
}

function browserEnvironment(): ShareEnvironment {
  return {
    ...('share' in navigator ? { share: (data) => navigator.share(data) } : {}),
    ...('clipboard' in navigator
      ? { writeText: (text) => navigator.clipboard.writeText(text) }
      : {}),
  };
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/** Usa el menú nativo de compartir y, si no existe, copia el enlace al portapapeles. */
export async function shareLink(
  url: string,
  title: string,
  environment: ShareEnvironment = browserEnvironment(),
): Promise<ShareOutcome> {
  if (environment.share !== undefined) {
    try {
      await environment.share({ title, url });
      return 'shared';
    } catch (error) {
      if (isAbort(error)) {
        return 'cancelled';
      }
    }
  }
  if (environment.writeText !== undefined) {
    try {
      await environment.writeText(url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  return 'failed';
}
