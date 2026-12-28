import postgres from "postgres";

const make = () =>
  postgres(process.env.DATABASE_URL!, {
    prepare: false, // kompatibel dengan pooler Supabase (mode transaction)
    max: 5,
    onnotice: () => {},
    types: {
      date: { to: 1082, from: [1082], serialize: (v: string) => v, parse: (v: string) => v },
      numeric: { to: 1700, from: [1700], serialize: (v: number) => String(v), parse: (v: string) => Number(v) },
    },
  });

const g = globalThis as unknown as { __sql?: ReturnType<typeof make> };
export const db = () => (g.__sql ??= make());
