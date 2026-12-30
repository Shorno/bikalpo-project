import { env } from "@bikalpo-project/env/server";
import { Client } from "pg";

const RETRY_MS = 5_000;

/**
 * Listens to a Postgres channel on a connection of its own, and connects
 * again when that is lost. Messages sent in between are not repeated.
 */
export function listenToChannel(
  channel: string,
  onMessage: (payload: string) => void,
) {
  const connect = async () => {
    const client = new Client({
      connectionString: env.DATABASE_URL,
      keepAlive: true,
    });
    let isLost = false;
    const retry = (error?: Error) => {
      if (isLost) return;
      isLost = true;
      console.error(`[Listen ${channel}] connection lost`, error?.message ?? "");
      client.end().catch(() => undefined);
      setTimeout(connect, RETRY_MS);
    };
    client.on("error", retry);
    client.on("end", () => retry());
    client.on("notification", (message) => onMessage(message.payload ?? ""));
    try {
      await client.connect();
      await client.query(`LISTEN "${channel}"`);
    } catch (error) {
      retry(error as Error);
    }
  };
  void connect();
}
