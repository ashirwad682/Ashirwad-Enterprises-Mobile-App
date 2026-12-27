import { Platform } from 'react-native';
import { API_BASE_URL, releaseNotesApi, persistentCache } from '@ashirwad/api';
import { ReleaseNote } from '@ashirwad/types';
import { safeStore } from '@ashirwad/auth';
import { pushNotificationService } from './PushNotificationService';

export const GITHUB_REPO_OWNER = 'ashirwad682';
export const GITHUB_REPO_NAME = 'Ashirwad-Enterprises-Mobile-App';
export const GITHUB_RELEASES_HTML_URL = `https://github.com/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases`;
export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases/latest`;
export const GITHUB_ALL_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}/releases?per_page=10`;

const CACHE_KEY_LATEST_GIT_RELEASE = 'ashirwad_git_latest_release_v1';
const CACHE_KEY_ALL_GIT_RELEASES = 'ashirwad_git_all_releases_v1';
const STORE_KEY_LAST_NOTIFIED_VERSION = 'ashirwad_git_last_notified_version_v1';
const STORE_KEY_DISMISSED_PROMPT_VERSION = 'ashirwad_git_dismissed_prompt_version_v1';

export interface GitHubReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
  content_type?: string;
}

export interface GitHubReleaseRaw {
  id: number;
  tag_name: string;
  name?: string;
  body?: string;
  html_url: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  created_at?: string;
  assets?: GitHubReleaseAsset[];
}

export interface ParsedGitRelease {
  id: string;
  version: string;
  tagName: string;
  title: string;
  buildNumber: number;
  publishedAt: string;
  summary: string;
  highlights: string[];
  downloadUrl: string;
  releaseHtmlUrl: string;
  androidApkUrl?: string;
  iosIpaUrl?: string;
  iosBundleUrl?: string;
  mandatory?: boolean;
  source: 'github_release' | 'backend_api';
}

export interface GitUpdateCheckResult {
  hasUpdate: boolean;
  shouldAutoPrompt: boolean;
  currentVersion: string;
  currentBuild: number;
  latestRelease: ParsedGitRelease | null;
}

/**
 * Strips leading `v` or prerelease suffixes and normalizes a semver string.
 */
export function normalizeVersion(raw?: string | null): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split(/[-+\s]/)[0];
  return /^\d+(\.\d+)*$/.test(cleaned) ? cleaned : '0.0.0';
}

/**
 * Numeric semver comparison: returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a?: string | null, b?: string | null): number {
  const partsA = normalizeVersion(a)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const partsB = normalizeVersion(b)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const maxLen = Math.max(partsA.length, partsB.length, 3);

  for (let i = 0; i < maxLen; i += 1) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }
  return 0;
}

function cleanMarkdownLine(line: string): string {
  return line
    .replace(/^[-*•\d.)]+\s+/, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

function extractSummaryAndHighlights(body?: string, fallbackTitle?: string): {
  summary: string;
  highlights: string[];
  buildNumber?: number;
  mandatory: boolean;
} {
  const text = String(body || '').trim();
  const buildMatch = text.match(/(?:build|versionCode)[^\d]{0,12}(\d{2,5})/i);
  const parsedBuild = buildMatch ? parseInt(buildMatch[1], 10) : undefined;
  const mandatory = /\[mandatory\]|mandatory\s*update|critical\s*security\s*update/i.test(text);

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const highlights: string[] = [];
  let summary = '';

  for (const line of lines) {
    if (line.startsWith('#')) continue;
    if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const cleaned = cleanMarkdownLine(line);
      if (
        cleaned.length > 8 &&
        !/\.(apk|ipa|zip)$/i.test(cleaned) &&
        !/^Download\s+Ashirwad/i.test(cleaned) &&
        highlights.length < 6
      ) {
        highlights.push(cleaned);
      }
    } else if (!summary && line.length > 20) {
      summary = cleanMarkdownLine(line);
    }
  }

  if (!summary) {
    summary =
      highlights.slice(0, 2).join(' • ') ||
      cleanMarkdownLine(fallbackTitle || 'New production update available from Ashirwad GitHub Releases.');
  }

  return {
    summary,
    highlights: highlights.slice(0, 6),
    buildNumber: parsedBuild,
    mandatory,
  };
}

export function parseGitHubRelease(raw: GitHubReleaseRaw): ParsedGitRelease | null {
  if (!raw || raw.draft) return null;
  const version = normalizeVersion(raw.tag_name || raw.name);
  if (version === '0.0.0') return null;

  const assets = Array.isArray(raw.assets) ? raw.assets : [];
  const apkAsset = assets.find((a) => /\.apk$/i.test(a.name || ''));
  const ipaAsset = assets.find((a) => /\.ipa$/i.test(a.name || ''));
  const zipAsset = assets.find((a) => /\.zip$/i.test(a.name || ''));

  // Do not surface Android-only APK patch releases on iOS
  if (Platform.OS === 'ios' && apkAsset && !ipaAsset && !zipAsset) {
    return null;
  }

  const { summary, highlights, buildNumber, mandatory } = extractSummaryAndHighlights(
    raw.body,
    raw.name
  );

  const releaseHtmlUrl = raw.html_url || `${GITHUB_RELEASES_HTML_URL}/tag/${raw.tag_name}`;
  const platformDownloadUrl =
    Platform.OS === 'android'
      ? apkAsset?.browser_download_url || releaseHtmlUrl
      : ipaAsset?.browser_download_url || releaseHtmlUrl;

  return {
    id: `git-rel-${raw.id || version}`,
    version,
    tagName: raw.tag_name || `v${version}`,
    title: raw.name || `Ashirwad Connect v${version}`,
    buildNumber: buildNumber || Math.max(30, parseInt(version.replace(/\./g, ''), 10) || 30),
    publishedAt: raw.published_at || raw.created_at || new Date().toISOString(),
    summary,
    highlights,
    downloadUrl: platformDownloadUrl,
    releaseHtmlUrl,
    androidApkUrl: apkAsset?.browser_download_url,
    iosIpaUrl: ipaAsset?.browser_download_url,
    iosBundleUrl: zipAsset?.browser_download_url,
    mandatory,
    source: 'github_release',
  };
}

export function gitReleaseToReleaseNote(rel: ParsedGitRelease, currentVersion: string): ReleaseNote {
  return {
    id: rel.id,
    version: rel.version,
    build_number: rel.buildNumber,
    android_build_number: rel.buildNumber,
    ios_build_number: rel.buildNumber,
    release_date: rel.publishedAt.slice(0, 10),
    release_type: rel.version.endsWith('.0.0') ? 'major' : rel.version.endsWith('.0') ? 'minor' : 'patch',
    platform: 'all',
    status: 'published',
    codename: rel.title.replace(/^Ashirwad Connect\s*v?[\d.]+\s*/i, '').replace(/^\((.*)\)$/, '$1') || 'Official GitHub Release',
    summary: rel.summary,
    highlights: rel.highlights,
    is_current: compareSemver(rel.version, currentVersion) === 0,
    ...( {
      download_url: rel.downloadUrl,
      release_html_url: rel.releaseHtmlUrl,
      is_mandatory: rel.mandatory,
    } as any),
  };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6500): Promise<T | null> {
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Ashirwad-Connect-Mobile-Updater',
      },
      signal: controller?.signal,
    });
    if (timer) clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export class GitReleaseUpdateService {
  /**
   * Fetch all published releases from GitHub Releases (with cached offline resilience).
   */
  static async fetchGitReleases(forceRefresh = false): Promise<ParsedGitRelease[]> {
    if (!forceRefresh) {
      const cached = persistentCache.getSync<ParsedGitRelease[]>(CACHE_KEY_ALL_GIT_RELEASES);
      if (Array.isArray(cached) && cached.length > 0) {
        return cached;
      }
    }

    const list = await fetchJsonWithTimeout<GitHubReleaseRaw[]>(GITHUB_ALL_RELEASES_API);
    if (Array.isArray(list) && list.length > 0) {
      const parsed = list
        .filter((r) => !r.draft && !r.prerelease)
        .map(parseGitHubRelease)
        .filter((r): r is ParsedGitRelease => Boolean(r))
        .sort((a, b) => compareSemver(b.version, a.version));

      if (parsed.length > 0) {
        persistentCache.set(CACHE_KEY_ALL_GIT_RELEASES, parsed, 10 * 60 * 1000);
        persistentCache.set(CACHE_KEY_LATEST_GIT_RELEASE, parsed[0], 10 * 60 * 1000);
        return parsed;
      }
    }

    const single = await fetchJsonWithTimeout<GitHubReleaseRaw>(GITHUB_LATEST_RELEASE_API);
    const parsedSingle = single ? parseGitHubRelease(single) : null;
    if (parsedSingle) {
      persistentCache.set(CACHE_KEY_LATEST_GIT_RELEASE, parsedSingle, 10 * 60 * 1000);
      return [parsedSingle];
    }

    return persistentCache.getSync<ParsedGitRelease[]>(CACHE_KEY_ALL_GIT_RELEASES) || [];
  }

  /**
   * Check GitHub Releases (primary) and backend release notes (secondary) for updates.
   * Triggers a local OS push + in-app notification once per newly detected version.
   */
  static async checkForUpdates(params: {
    currentVersion: string;
    currentBuild: number;
    force?: boolean;
    notifyIfNew?: boolean;
  }): Promise<GitUpdateCheckResult> {
    const { currentVersion, currentBuild, force = false, notifyIfNew = true } = params;
    let candidate: ParsedGitRelease | null = null;

    // 1. Check GitHub Releases directly
    const gitReleases = await this.fetchGitReleases(force);
    if (gitReleases.length > 0) {
      candidate = gitReleases[0];
    } else if (!force) {
      candidate = persistentCache.getSync<ParsedGitRelease>(CACHE_KEY_LATEST_GIT_RELEASE) || null;
    }

    // 2. Also inspect backend / Supabase releaseNotesApi in case backend carries a newer hotfix release
    try {
      const data = await releaseNotesApi.getReleaseNotes({ page: 1, limit: 1, forceRefresh: force });
      if (data?.latest) {
        const latest = data.latest;
        const apiVersion = normalizeVersion(latest.version);
        const apiBuild = Number(
          latest.build_number || latest.android_build_number || latest.ios_build_number || 0
        );
        const isApiNewerThanCandidate =
          !candidate ||
          compareSemver(apiVersion, candidate.version) > 0 ||
          (compareSemver(apiVersion, candidate.version) === 0 && apiBuild > candidate.buildNumber);

        if (isApiNewerThanCandidate && apiVersion !== '0.0.0') {
          const rawDownload = (latest as any).download_url;
          const downloadUrl = rawDownload
            ? rawDownload.startsWith('http')
              ? rawDownload
              : `${API_BASE_URL}${rawDownload.startsWith('/') ? '' : '/'}${rawDownload}`
            : `${API_BASE_URL}/api/app-version/download`;

          candidate = {
            id: latest.id || `api-rel-${apiVersion}`,
            version: apiVersion,
            tagName: `v${apiVersion}`,
            title: `Ashirwad Connect v${apiVersion}`,
            buildNumber: apiBuild || currentBuild,
            publishedAt: latest.release_date || new Date().toISOString(),
            summary: latest.summary || 'A newer update of Ashirwad Connect is available.',
            highlights: Array.isArray(latest.highlights) ? latest.highlights : [],
            downloadUrl,
            releaseHtmlUrl: GITHUB_RELEASES_HTML_URL,
            mandatory: Boolean((latest as any).is_mandatory),
            source: 'backend_api',
          };
        }
      }
    } catch (_) {}

    if (!candidate) {
      return {
        hasUpdate: false,
        shouldAutoPrompt: false,
        currentVersion,
        currentBuild,
        latestRelease: null,
      };
    }

    const semverCmp = compareSemver(candidate.version, currentVersion);
    const hasHigherVersion = semverCmp > 0;
    const hasHigherBuild = semverCmp === 0 && candidate.buildNumber > currentBuild;
    const hasUpdate = hasHigherVersion || hasHigherBuild;

    let shouldAutoPrompt = false;

    if (hasUpdate) {
      const releaseKey = `${candidate.version}_${candidate.buildNumber}`;

      if (notifyIfNew) {
        const lastNotified = await safeStore.getItemAsync(STORE_KEY_LAST_NOTIFIED_VERSION).catch(() => null);
        if (lastNotified !== releaseKey) {
          await safeStore.setItemAsync(STORE_KEY_LAST_NOTIFIED_VERSION, releaseKey).catch(() => {});
          pushNotificationService.sendPushNotification({
            id: `git_update_${releaseKey}`,
            title: `🚀 New Update v${candidate.version} Available!`,
            body:
              candidate.summary ||
              `Tap to download and install Ashirwad Connect v${candidate.version} from GitHub Releases.`,
            category: 'system',
            data: {
              screen: 'VersionDetails',
              openUpdateModal: true,
              version: candidate.version,
              downloadUrl: candidate.downloadUrl,
              releaseHtmlUrl: candidate.releaseHtmlUrl,
            },
          });
        }
      }

      const dismissedKey = await safeStore.getItemAsync(STORE_KEY_DISMISSED_PROMPT_VERSION).catch(() => null);
      if (candidate.mandatory || dismissedKey !== releaseKey) {
        shouldAutoPrompt = true;
      }
    }

    return {
      hasUpdate,
      shouldAutoPrompt,
      currentVersion,
      currentBuild,
      latestRelease: candidate,
    };
  }

  /**
   * Marks the currently offered version prompt as snoozed when user clicks "Later".
   */
  static async markPromptDismissed(version?: string, buildNumber?: number): Promise<void> {
    if (!version) return;
    const key = `${normalizeVersion(version)}_${buildNumber || 0}`;
    await safeStore.setItemAsync(STORE_KEY_DISMISSED_PROMPT_VERSION, key).catch(() => {});
  }
}
