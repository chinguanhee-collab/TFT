import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';

export interface RiotLiveStatus {
  inGame: boolean;
  isTftMatch: boolean;
  clientConnected: boolean;
  gameMode: string | null;
  gameTimeSec: number;
  estimatedStage: string | null;
}

const DEFAULT_LOCKFILE_PATHS = [
  'C:\\Riot Games\\League of Legends\\lockfile',
  'D:\\Riot Games\\League of Legends\\lockfile',
  'E:\\Riot Games\\League of Legends\\lockfile',
  'F:\\Riot Games\\League of Legends\\lockfile',
  '/Applications/League of Legends.app/Contents/LoL/lockfile',
];

function discoverExtraLockfilePaths(): string[] {
  const extra: string[] = [];
  if (process.platform === 'win32') {
    const programData = process.env.PROGRAMDATA || 'C:\\ProgramData';
    const installsJson = path.join(programData, 'Riot Games', 'RiotClientInstalls.json');
    try {
      if (fs.existsSync(installsJson)) {
        const parsed = JSON.parse(fs.readFileSync(installsJson, 'utf8')) as {
          associated_client?: Record<string, string>;
        };
        for (const installDir of Object.keys(parsed.associated_client ?? {})) {
          extra.push(path.join(installDir, 'lockfile'));
        }
      }
    } catch {
      // Ignore missing or unreadable RiotClientInstalls.json
    }
  }
  return extra;
}

/**
 * Checks whether the Riot League/TFT client lockfile is present (read-only).
 * Never reads game memory or modifies any Riot files.
 */
export function detectRiotLockfile(): { port: number; password: string } | null {
  const candidates = [...new Set([...DEFAULT_LOCKFILE_PATHS, ...discoverExtraLockfilePaths()])];
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const content = fs.readFileSync(candidate, 'utf8').trim();
      const parts = content.split(':');
      if (parts.length >= 4) {
        const port = parseInt(parts[2], 10);
        const password = parts[3];
        if (Number.isFinite(port) && password) {
          return { port, password };
        }
      }
    } catch {
      // Ignore permission/missing path errors
    }
  }
  return null;
}

/**
 * Queries Riot's official local Live Client Data API (127.0.0.1:2999).
 * Uses self-signed localhost TLS strictly restricted to loopback 127.0.0.1.
 */
export function pollRiotLiveClient(): Promise<{ gameMode: string; gameTime: number } | null> {
  return new Promise((resolve) => {
    const req = https.request(
      {
        hostname: '127.0.0.1',
        port: 2999,
        path: '/liveclientdata/gamestats',
        method: 'GET',
        rejectUnauthorized: false, // Riot local Live Client uses Riot's self-signed localhost cert
        timeout: 1200,
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          resolve(null);
          return;
        }
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body) as { gameMode?: string; gameTime?: number };
            resolve({
              gameMode: String(parsed.gameMode ?? 'TFT'),
              gameTime: Number(parsed.gameTime ?? 0),
            });
          } catch {
            resolve(null);
          }
        });
      }
    );

    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.end();
  });
}

/**
 * Rough fallback stage estimation from elapsed match seconds when OCR stage banner is occluded.
 */
export function estimateStageFromSeconds(sec: number): string {
  if (sec < 150) return '2-1';
  if (sec < 360) return '2-5';
  if (sec < 540) return '3-2';
  if (sec < 760) return '3-5';
  if (sec < 1020) return '4-2';
  if (sec < 1260) return '4-5';
  if (sec < 1520) return '5-2';
  return '6-1';
}

export async function inspectRiotSession(): Promise<RiotLiveStatus> {
  const lock = detectRiotLockfile();
  const live = await pollRiotLiveClient();
  const inGame = Boolean(live);
  const isTftMatch = Boolean(live && /tft|turbo|doubleup/i.test(live.gameMode));
  return {
    inGame,
    isTftMatch,
    clientConnected: Boolean(lock) || inGame,
    gameMode: live?.gameMode ?? null,
    gameTimeSec: Math.round(live?.gameTime ?? 0),
    estimatedStage: isTftMatch && live ? estimateStageFromSeconds(live.gameTime) : null,
  };
}

export function resolveDistPath(rel: string): string {
  return path.join(__dirname, '..', 'dist', rel);
}
