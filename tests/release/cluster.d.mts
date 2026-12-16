export function startCluster(): Promise<{
  app: string;
  migrator: string;
  sql: (sql: string) => Promise<{ rows: Record<string, unknown>[] }>;
  stop: () => void;
}>;
