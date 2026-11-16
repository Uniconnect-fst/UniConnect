/** Erreur métier traduite en réponse HTTP `{ error: { code, message } }` par le middleware d'erreurs. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
  }
}
