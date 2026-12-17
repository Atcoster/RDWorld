import { parseTileBinary, type ParsedTile } from "./tileBinaryParser.ts";

interface PendingTask {
  resolve: (tile: ParsedTile) => void;
  reject: (err: Error) => void;
}

const POOL_SIZE = 2;
const workers: Worker[] = [];
const pending = new Map<number, PendingTask>();
let nextId = 1;
let rrCursor = 0;
let workerFailed = false;

function ensurePool(): Worker[] | null {
  if (workerFailed || typeof Worker === "undefined") return null;
  if (workers.length > 0) return workers;
  try {
    for (let i = 0; i < POOL_SIZE; i++) {
      const w = new Worker(new URL("./tileWorker.ts", import.meta.url), { type: "module" });
      w.onmessage = (ev: MessageEvent<{ id: number; tile?: ParsedTile; error?: string }>) => {
        const task = pending.get(ev.data.id);
        if (!task) return;
        pending.delete(ev.data.id);
        if (ev.data.error) task.reject(new Error(ev.data.error));
        else if (ev.data.tile) task.resolve(ev.data.tile);
      };
      w.onerror = () => {
        workerFailed = true;
      };
      workers.push(w);
    }
    return workers;
  } catch {
    workerFailed = true;
    return null;
  }
}

export function decodeTileInWorker(buf: ArrayBuffer): Promise<ParsedTile> {
  const pool = ensurePool();
  if (!pool) {
    return Promise.resolve(parseTileBinary(new Uint8Array(buf)));
  }
  const id = nextId++;
  const w = pool[rrCursor++ % pool.length];
  return new Promise<ParsedTile>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    w.postMessage({ id, buf }, [buf]);
  });
}
