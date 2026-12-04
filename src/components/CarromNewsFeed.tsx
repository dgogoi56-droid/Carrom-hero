import React, { useCallback, useEffect, useState } from 'react';
import {
  Newspaper,
  RefreshCw,
  ExternalLink,
  X,
  Clock,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';

export interface GroundedArticle {
  id: string;
  title: string;
  summary: string;
  keyTakeaways: string[];
  category: 'Championships' | 'Rules & Federation' | 'Player Spotlight';
  sourceName: string;
  sourceUrl: string | null;
  publishedDate: string;
}

interface GroundingSource {
  title: string;
  uri: string;
}

interface NewsApiResponse {
  topic: string;
  articles: GroundedArticle[];
  groundingSources: GroundingSource[];
  lastUpdatedAt: string;
  nextRefreshAt: string;
  cached: boolean;
  staleWarning?: string;
}

type TopicKey = 'all' | 'tournaments' | 'rules' | 'players';

const AUTO_REFRESH_INTERVAL_MS = 10 * 60 * 1000; // Auto-update every 10 minutes
const STORAGE_KEY_PREFIX = 'carromhero_news_';

function readCachedNews(topic: TopicKey): NewsApiResponse | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${topic}`);
    return raw ? (JSON.parse(raw) as NewsApiResponse) : null;
  } catch {
    return null;
  }
}

function writeCachedNews(topic: TopicKey, data: NewsApiResponse): void {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${topic}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

const formatSyncTime = (iso?: string): string => {
  if (!iso) return 'Syncing...';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const CarromNewsFeed: React.FC = () => {
  const [topic, setTopic] = useState<TopicKey>('all');
  const [articles, setArticles] = useState<GroundedArticle[]>(
    () => readCachedNews('all')?.articles || []
  );
  const [groundingSources, setGroundingSources] = useState<GroundingSource[]>(
    () => readCachedNews('all')?.groundingSources || []
  );
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>(
    () => readCachedNews('all')?.lastUpdatedAt || ''
  );
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<GroundedArticle | null>(null);

  const loadNews = useCallback(
    async (targetTopic: TopicKey, force = false) => {
      setLoading(true);
      setErrorMsg(null);

      try {
        const res = await fetch(
          `/api/carrom-news?topic=${encodeURIComponent(targetTopic)}${force ? '&force=true' : ''}`
        );
        const data = (await res.json()) as NewsApiResponse & { error?: string };

        if (!res.ok) {
          throw new Error(data.error || `News service returned status ${res.status}`);
        }

        setArticles(data.articles || []);
        setGroundingSources(data.groundingSources || []);
        setLastUpdatedAt(data.lastUpdatedAt || new Date().toISOString());
        if (data.staleWarning) {
          setErrorMsg(data.staleWarning);
        }
        writeCachedNews(targetTopic, data);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to fetch latest carrom news right now.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Load cached preview instantly on topic switch, then fetch fresh grounded data
  useEffect(() => {
    const cached = readCachedNews(topic);
    if (cached) {
      setArticles(cached.articles || []);
      setGroundingSources(cached.groundingSources || []);
      setLastUpdatedAt(cached.lastUpdatedAt || '');
    } else {
      setArticles([]);
      setGroundingSources([]);
      setLastUpdatedAt('');
    }
    loadNews(topic, false);
  }, [topic, loadNews]);

  // Automatic background refresh every 10 minutes + refresh on tab focus when stale
  useEffect(() => {
    if (!autoRefresh) return;

    const timer = window.setInterval(() => {
      loadNews(topic, true);
    }, AUTO_REFRESH_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && lastUpdatedAt) {
        const ageMs = Date.now() - new Date(lastUpdatedAt).getTime();
        if (ageMs >= AUTO_REFRESH_INTERVAL_MS) {
          loadNews(topic, true);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [autoRefresh, topic, lastUpdatedAt, loadNews]);

  return (
    <section className="bg-[#12151C] border border-white/[0.08] rounded-xl overflow-hidden min-w-0">
      {/* Header & Controls */}
      <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Newspaper className="w-4 h-4 text-amber-400 shrink-0" />
            Carrom News &amp; Articles
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>Verified ICF, AICF &amp; tournament press coverage</span>
            {lastUpdatedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums text-slate-300">
                  <Clock className="w-3 h-3 text-slate-400" />
                  Updated {formatSyncTime(lastUpdatedAt)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full">
          {/* Topic Segmented Control */}
          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] overflow-x-auto no-scrollbar max-w-full"
            role="group"
            aria-label="Filter carrom news by topic"
          >
            {(
              [
                { id: 'all', label: 'All News' },
                { id: 'tournaments', label: 'Championships' },
                { id: 'rules', label: 'Rules & ICF' },
                { id: 'players', label: 'Players' }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTopic(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                  topic === tab.id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Auto-update toggle */}
          <button
            type="button"
            onClick={() => setAutoRefresh((prev) => !prev)}
            aria-pressed={autoRefresh}
            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap transition-colors ${
              autoRefresh
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-[#181C25] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
            title="Automatically refreshes news every 10 minutes"
          >
            Auto-Update: {autoRefresh ? 'On' : 'Off'}
          </button>

          {/* Manual Refresh */}
          <button
            type="button"
            onClick={() => loadNews(topic, true)}
            disabled={loading}
            className="px-2.5 py-1.5 rounded-lg bg-[#181C25] hover:bg-[#202531] border border-white/[0.08] text-slate-200 text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin text-amber-400' : ''}`} />
            <span>{loading ? 'Updating' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Error Notice */}
      {errorMsg && (
        <div className="px-5 py-3 bg-rose-950/30 border-b border-rose-500/20 text-xs text-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="truncate">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => loadNews(topic, true)}
            className="px-2.5 py-1 rounded-md bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-semibold shrink-0 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Articles Body */}
      {loading && articles.length === 0 ? (
        <div className="divide-y divide-white/[0.06]">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="px-5 py-4 space-y-2 animate-pulse">
              <div className="h-3 w-44 rounded bg-white/[0.06]" />
              <div className="h-4 w-3/4 rounded bg-white/[0.08]" />
              <div className="h-3 w-full rounded bg-white/[0.05]" />
            </div>
          ))}
        </div>
      ) : articles.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400 space-y-3">
          <p>No articles loaded yet for this topic.</p>
          <button
            type="button"
            onClick={() => loadNews(topic, true)}
            className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition-colors"
          >
            Fetch Latest Articles
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-white/[0.06]">
          {articles.map((article) => (
            <article
              key={article.id}
              className="bg-[#12151C] p-4 sm:p-5 flex flex-col justify-between gap-3 hover:bg-[#151922] transition-colors min-w-0"
            >
              <div className="space-y-1.5">
                {/* Unboxed Metadata */}
                <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5">
                  <span className="text-amber-400 font-semibold">{article.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[180px]">{article.sourceName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{article.publishedDate}</span>
                </div>

                {/* Headline */}
                <h3 className="text-sm font-bold text-white leading-snug">
                  <button
                    type="button"
                    onClick={() => setSelectedArticle(article)}
                    className="text-left hover:text-amber-400 transition-colors"
                  >
                    {article.title}
                  </button>
                </h3>

                {/* Factual Summary */}
                <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
                  {article.summary}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.06] text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedArticle(article)}
                  className="text-slate-300 hover:text-white font-medium transition-colors"
                >
                  Read Summary →
                </button>

                {article.sourceUrl && (
                  <a
                    href={article.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-400 hover:text-amber-300 font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <span>Source</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Grounded Web Sources Strip */}
      {groundingSources.length > 0 && (
        <div className="px-5 py-3 border-t border-white/[0.08] bg-[#0F1218] flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-400">
          <span className="font-semibold text-slate-300">Verified Sources:</span>
          {groundingSources.slice(0, 5).map((src, index) => (
            <React.Fragment key={src.uri}>
              {index > 0 && <span aria-hidden="true">·</span>}
              <a
                href={src.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-amber-400 transition-colors inline-flex items-center gap-1 truncate max-w-[180px]"
              >
                <span className="truncate">{src.title}</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
              </a>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Inline Article Reader Modal */}
      {selectedArticle && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-[#12151C] border border-white/10 rounded-xl max-w-xl w-full p-4 sm:p-6 text-slate-100 shadow-2xl space-y-4 my-auto max-h-[92dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
                  <span className="text-amber-400 font-semibold">
                    {selectedArticle.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedArticle.sourceName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{selectedArticle.publishedDate}</span>
                </div>
                <h3 className="text-lg font-bold text-white leading-snug">
                  {selectedArticle.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                aria-label="Close article"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              {selectedArticle.summary}
            </p>

            {selectedArticle.keyTakeaways.length > 0 && (
              <div className="bg-[#0B0D11] border border-white/[0.08] rounded-lg p-4 space-y-2">
                <div className="text-xs font-semibold text-white">Key Takeaways</div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {selectedArticle.keyTakeaways.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => setSelectedArticle(null)}
                className="px-4 py-2 rounded-lg bg-[#181C25] hover:bg-[#202531] text-slate-200 text-xs font-semibold border border-white/[0.08] transition-colors"
              >
                Close
              </button>
              {selectedArticle.sourceUrl && (
                <a
                  href={selectedArticle.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Read Original Source</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
