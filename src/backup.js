export const BACKUP_FORMAT = "meu-controle-financeiro";
export const BACKUP_VERSION = 1;

export function createBackupPayload(storageEntries, exportedAt = new Date().toISOString()) {
  const data = {};
  for (const [key, value] of storageEntries) {
    if (key.startsWith("mcf_") && typeof value === "string") data[key] = value;
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt, data };
}

export function parseBackupPayload(raw) {
  let payload;
  try { payload = typeof raw === "string" ? JSON.parse(raw) : raw; }
  catch { throw new Error("O arquivo não contém um JSON válido."); }
  if (!payload || payload.format !== BACKUP_FORMAT || payload.version !== BACKUP_VERSION ||
      !payload.data || typeof payload.data !== "object" || Array.isArray(payload.data)) {
    throw new Error("Arquivo de backup inválido ou de versão incompatível.");
  }
  const entries = Object.entries(payload.data);
  if (!entries.length) throw new Error("O backup não contém dados do aplicativo.");
  for (const [key, value] of entries) {
    if (!key.startsWith("mcf_") || typeof value !== "string") throw new Error("O backup contém campos inválidos.");
    try { JSON.parse(value); } catch { throw new Error(`O dado "${key}" está corrompido.`); }
  }
  return payload.data;
}

