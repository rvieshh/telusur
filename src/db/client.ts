import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { configuration } from "@/config";

import * as schema from "./schema";

export const queryClient = postgres(configuration.DATABASE_URL, { max: 10 });

export const db = drizzle(queryClient, { schema });

export type Database = typeof db;
