export type DatabaseTargetKind = 'runtime' | 'migration' | 'sqlite' | 'local-postgres-test';

export type DatabaseTargetDescriptor = {
  type: 'supabase-postgresql' | 'postgresql' | 'local-sqlite';
  source: string;
  fingerprint: string;
};

export function loadProjectEnvironment(cwd?: string): void;
export function describeDatabaseTarget(targetKind?: DatabaseTargetKind, env?: NodeJS.ProcessEnv, cwd?: string): DatabaseTargetDescriptor;
export function assertDatabaseWriteAuthorized(
  action: string,
  targetKind?: DatabaseTargetKind,
  options?: { env?: NodeJS.ProcessEnv; cwd?: string; loadEnvironment?: boolean },
): { action: string; environment: string; target: DatabaseTargetDescriptor };
