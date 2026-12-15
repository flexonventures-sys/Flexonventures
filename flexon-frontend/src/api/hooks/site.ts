/**
 * The FLEXON home's businesses (D-31) and its sliding text (D-35). The reads stay current through `site:home`, so an
 * open home updates when an organiser saves; the writes are the organiser editors'.
 */
import { useApiMutation, useApiQuery } from './query';

/** The four businesses in order, for the home and the editor. Public. */
export const useHome = () => useApiQuery('site', 'getHome');
/** Saves one business (organiser). Refusals: `play_status_locked`, `validation` (field `line`, `title`, `photoId`). */
export const useUpdateBusiness = () => useApiMutation('site', 'updateBusiness');
/** Puts the four businesses in a new order (organiser). */
export const useReorderBusinesses = () => useApiMutation('site', 'reorderBusinesses');
/**
 * What the home's sliding text shows now (D-35). Public. Read again on `site:home`, and once a minute, so a message
 * whose start or end passes shows or goes without an event.
 */
export const useSiteTicker = () => useApiQuery('site', 'getTicker', undefined, { refetchInterval: 60_000 });
/** The sliding text as the organiser set it (organiser). */
export const useTickerSettings = () => useApiQuery('site', 'getTickerSettings');
/** Saves the sliding text's whole order (organiser). Refusals: `validation` (field `items.<n>.<field>`). */
export const useUpdateTickerSettings = () => useApiMutation('site', 'updateTickerSettings');
/** Live on PLAY: the YouTube videos PLAY's home plays now. Public. Read again on `site:home`. */
export const useLiveStreams = () => useApiQuery('site', 'getLiveStreams');
/** Live on PLAY as the organiser set it (organiser). */
export const useLiveStreamSettings = () => useApiQuery('site', 'getLiveStreamSettings');
/** Saves Live on PLAY's switch and videos (organiser). Refusals: `validation` (field `streams.<n>.<field>`). */
export const useUpdateLiveStreamSettings = () => useApiMutation('site', 'updateLiveStreamSettings');
