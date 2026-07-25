/**
 * Opis: Klasy błędów aplikacyjnych mapowane na kody HTTP przez globalny errorHandler w app.ts.
 */
export class ApiError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}

export class BadRequestError extends ApiError {
  constructor(message = 'Nieprawidłowe żądanie') {
    super(message, 400);
    this.name = 'BadRequestError';
  }
}

export class UnauthorizedError extends ApiError {
  constructor(message = 'Brak autoryzacji') {
    super(message, 401);
    this.name = 'UnauthorizedError';
  }
}

export class ForbiddenError extends ApiError {
  constructor(message = 'Brak uprawnień') {
    super(message, 403);
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends ApiError {
  constructor(message = 'Nie znaleziono zasobu') {
    super(message, 404);
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends ApiError {
  constructor(message = 'Konflikt zasobów') {
    super(message, 409);
    this.name = 'ConflictError';
  }
}
