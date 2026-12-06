// The schema of the app, applied in order at boot (server/utils/db.ts). A migration that was published is never edited:
// add the next one. The hash of each one is locked in migrations.lock.json (make migrations-lock; tests/architecture).
export interface Migration {
  readonly id: string
  readonly sql: string
}

export const migrations: readonly Migration[] = [
  {
    id: '001_notes',
    sql: `
      create table note (
        id bigint generated always as identity primary key,
        title text not null check (length(title) between 1 and 200),
        created_at timestamptz not null default now()
      );
    `,
  },
]
