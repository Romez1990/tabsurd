import { useEffect, useRef, useState } from 'react';
import { knownWatch, type NowPlaying } from '@/entities/watch';
import { type BrowserPlaying, useBrowserPlaying } from '@/features/watch-tracking';
import { useServiceTopic } from '@/shared/api';
import type { LivePlayback } from './closed';

/**
 * What plays now (docs/extension/pages/player.md, section 1): VLC by the `now_playing` topic, controlled by the
 * player; otherwise the last video played in a tab of the browser, shown only.
 */
export interface Playing {
  source: 'vlc' | 'browser';
  /** The video in the viewing statistics; null while it is not known there yet. */
  videoId: number | null;
  /** VLC only: the file of the archive, for «Показать в папке»; null for a file not in it. */
  fileId: number | null;
  title: string;
  preview: string | null;
  position: number;
  length: number;
  /** VLC only: the play queue of the list it was started from; null for a video not from a list. */
  queue: NowPlaying['queue'];
  loop: boolean;
  /** VLC only: whether «Дальше» and «Назад» have somewhere to go (of the list, else of the folder). */
  hasNext: boolean;
  hasPrevious: boolean;
  /** The browser only: the page of the video and its tab. */
  url: string | null;
  tabId: number | null;
}

/**
 * VLC with a video (playing, or stopped on its last one) and a tab of the browser: the one that started later is
 * `preferred` while both play; a stopped VLC never covers a tab. Nothing known — null.
 */
export function playingOf(
  vlc: NowPlaying | null,
  browserTab: BrowserPlaying | null,
  tabVideoId: number | null,
  preferred: Playing['source'] = 'vlc',
): Playing | null {
  const isVlcLive = vlc?.state !== 'stopped';
  if (vlc?.video && (!browserTab || (isVlcLive && preferred === 'vlc')))
    return {
      source: 'vlc',
      videoId: vlc.video.id,
      fileId: vlc.video.file_id,
      title: vlc.video.title,
      preview: vlc.video.preview,
      position: vlc.position,
      length: vlc.length,
      queue: vlc.queue,
      loop: vlc.loop,
      hasNext: vlc.has_next,
      hasPrevious: vlc.has_previous,
      url: null,
      tabId: null,
    };
  if (!browserTab) return null;
  const tab = browserTab.observation;
  return {
    source: 'browser',
    videoId: tabVideoId,
    fileId: null,
    title: tab.title || tab.url,
    preview: tab.thumbnail_url ?? null,
    position: tab.position,
    length: tab.length ?? 0,
    queue: null,
    loop: false,
    hasNext: false,
    hasPrevious: false,
    url: tab.url,
    tabId: browserTab.tabId,
  };
}

/** What plays right now in VLC and in a tab, for the closed player: a paused or stopped source plays nothing. */
export function livePlaybackOf(vlc: NowPlaying | null, browserTab: BrowserPlaying | null): LivePlayback {
  return {
    vlc: vlc?.video && vlc.state === 'playing' ? `${vlc.video.id}:${vlc.video.title}` : null,
    browser: browserTab?.observation.state === 'playing' ? browserTab.observation.url : null,
  };
}

/**
 * The live state of the player for every extension page and what plays right now. It does not clear by itself: when
 * nothing is reported any more (VLC stopped and not answering, a tab gone) the last shown stays until a new video
 * starts.
 */
export function usePlaying(): { playing: Playing | null; live: LivePlayback } {
  const { snapshot } = useServiceTopic('now_playing', true);
  const browserTab = useBrowserPlaying();
  const [tabVideo, setTabVideo] = useState<{ url: string; id: number | null } | null>(null);
  const [preferred, setPreferred] = useState<Playing['source']>('vlc');
  const lastShown = useRef<Playing | null>(null);
  const url = browserTab?.observation.url ?? null;
  useEffect(() => {
    if (!url) return;
    // The page becomes a video of the statistics with its first observation; it is asked once per address.
    void knownWatch(url)
      .then((known) => setTabVideo({ url, id: known.video_id }))
      .catch(() => setTabVideo({ url, id: null }));
  }, [url]);
  const vlcVideo =
    snapshot?.video && snapshot.state !== 'stopped' ? `${snapshot.video.id}:${snapshot.video.title}` : null;
  useEffect(() => {
    if (vlcVideo) setPreferred('vlc');
  }, [vlcVideo]);
  useEffect(() => {
    if (url) setPreferred('browser');
  }, [url]);
  const current = playingOf(snapshot, browserTab, tabVideo?.url === url ? (tabVideo?.id ?? null) : null, preferred);
  if (current) lastShown.current = current;
  return { playing: current ?? lastShown.current, live: livePlaybackOf(snapshot, browserTab) };
}
