export const REPO_ROOT: string;

export function resolveE2EDatabaseUrl(): string;

export function ensureE2EDatabase(databaseUrl?: string): Promise<void>;

export function syncE2ESchema(databaseUrl?: string): void;

export function prepareE2EDatabase(databaseUrl?: string): Promise<string>;
