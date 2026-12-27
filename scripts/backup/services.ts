import {
  DeleteObjectCommand,
  GetObjectCommand,
  paginateListObjectsV2,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

/** The README explains each variable. */
export function env(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Set ${name}`);
  return value;
}

const isLocal = (url: string) => ["127.0.0.1", "localhost"].includes(new URL(url).hostname);

/** The certificate that proves that the server is the one of Supabase. A local one has none. */
export const databaseCertificate = (url: string) =>
  isLocal(url) ? undefined : env("SUPABASE_DB_CERTIFICATE");

export async function connect(url: string) {
  const ca = databaseCertificate(url);
  const client = new pg.Client({ connectionString: url, ssl: ca ? { ca } : false });
  await client.connect();
  return client;
}

export function connectStorage() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false },
  }).storage;
}

/** The private bucket that has the backups. Any service that works like S3 is fine. */
export function openBackups() {
  const client = new S3Client({
    endpoint: env("BACKUP_ENDPOINT"),
    region: process.env.BACKUP_REGION || "auto",
    credentials: {
      accessKeyId: env("BACKUP_ACCESS_KEY_ID"),
      secretAccessKey: env("BACKUP_SECRET_ACCESS_KEY"),
    },
    forcePathStyle: true,
    // Not every service that works like S3 knows the newer checksums.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const Bucket = env("BACKUP_BUCKET");
  return {
    async list(Prefix: string) {
      const keys: string[] = [];
      for await (const page of paginateListObjectsV2({ client }, { Bucket, Prefix })) {
        for (const { Key } of page.Contents ?? []) if (Key) keys.push(Key);
      }
      return keys;
    },
    async read(Key: string) {
      const { Body } = await client.send(new GetObjectCommand({ Bucket, Key }));
      if (!Body) throw new Error(`${Key} is empty`);
      return Body.transformToByteArray();
    },
    async write(Key: string, Body: Uint8Array | string) {
      await client.send(new PutObjectCommand({ Bucket, Key, Body }));
    },
    async remove(Key: string) {
      await client.send(new DeleteObjectCommand({ Bucket, Key }));
    },
  };
}
export type Backups = ReturnType<typeof openBackups>;
