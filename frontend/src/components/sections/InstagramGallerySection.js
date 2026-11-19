"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './InstagramGallerySection.module.css';

const FEED_REFRESH_MS = 15 * 60 * 1000;
const SCROLL_SPEED = 26;
const INSTAGRAM_PROFILE_URL = 'https://www.instagram.com/prevakitchen/';
const STATIC_INSTAGRAM_POSTS = [
  {
    id: 'Df2keLujLIo',
    type: 'IMAGE',
    url: '/instagram/Df2keLujLIo.jpg',
    thumbnail: '/instagram/Df2keLujLIo.jpg',
    caption: 'Make an ordinary evening a little indulgent. 🦞✨',
    permalink: 'https://www.instagram.com/prevakitchen/p/Df2keLujLIo/'
  },
  {
    id: 'Df2ica_DjrX',
    type: 'IMAGE',
    url: '/instagram/Df2ica_DjrX.jpg',
    thumbnail: '/instagram/Df2ica_DjrX.jpg',
    caption: 'A little lime. A full-flavored bite. 🌮',
    permalink: 'https://www.instagram.com/prevakitchen/p/Df2ica_DjrX/'
  },
  {
    id: 'DfsYD-9D9gD',
    type: 'IMAGE',
    url: '/instagram/DfsYD-9D9gD.jpg',
    thumbnail: '/instagram/DfsYD-9D9gD.jpg',
    caption: 'Golden on the outside. Melted perfection within. ✨',
    permalink: 'https://www.instagram.com/prevakitchen/p/DfsYD-9D9gD/'
  },
  {
    id: 'DfsPuZQD_ME',
    type: 'IMAGE',
    url: '/instagram/DfsPuZQD_ME.jpg',
    thumbnail: '/instagram/DfsPuZQD_ME.jpg',
    caption: 'Let the first bite do the talking. 🍴',
    permalink: 'https://www.instagram.com/prevakitchen/p/DfsPuZQD_ME/'
  },
  {
    id: 'DfpS36RB1U_',
    type: 'IMAGE',
    url: '/instagram/DfpS36RB1U_.jpg',
    thumbnail: '/instagram/DfpS36RB1U_.jpg',
    caption: 'Some cravings deserve your full attention.',
    permalink: 'https://www.instagram.com/prevakitchen/p/DfpS36RB1U_/'
  },
  {
    id: 'DfpRABshHSs',
    type: 'IMAGE',
    url: '/instagram/DfpRABshHSs.jpg',
    thumbnail: '/instagram/DfpRABshHSs.jpg',
    caption: 'PREVA Kitchen & Bar is hiring! We’re welcoming applicants for all roles, with day and evening shifts available.',
    permalink: 'https://www.instagram.com/prevakitchen/p/DfpRABshHSs/'
  }
];

function safeMediaUrl(value) {
  if (typeof value !== 'string') return '';
  if (/^\/(?:instagram\/[A-Za-z0-9_-]+\.jpg|api\/media\/[A-Za-z0-9._-]+)$/i.test(value)) return value;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowedHost = host === 'cdninstagram.com' ||
      host.endsWith('.cdninstagram.com') ||
      host === 'fbcdn.net' ||
      host.endsWith('.fbcdn.net');
    return url.protocol === 'https:' && !url.username && !url.password && allowedHost
      ? url.href
      : '';
  } catch {
    return '';
  }
}

function safePostUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      (host === 'instagram.com' || host.endsWith('.instagram.com'))
      ? url.href
      : '';
  } catch {
    return '';
  }
}

function normalizePost(post) {
  if (!post || typeof post !== 'object' || typeof post.id !== 'string') return null;
  const type = ['IMAGE', 'VIDEO', 'CAROUSEL_ALBUM'].includes(post.type) ? post.type : '';
  const permalink = safePostUrl(post.permalink);
  if (!type || !permalink) return null;

  const children = Array.isArray(post.children)
    ? post.children.slice(0, 10).map((child) => {
        const childType = ['IMAGE', 'VIDEO'].includes(child?.type) ? child.type : '';
        const url = safeMediaUrl(child?.url);
        const thumbnail = safeMediaUrl(child?.thumbnail) || (childType === 'IMAGE' ? url : '');
        return childType && url ? { type: childType, url, thumbnail } : null;
      }).filter(Boolean)
    : [];
  const url = safeMediaUrl(post.url);
  const thumbnail = safeMediaUrl(post.thumbnail);
  if (type === 'CAROUSEL_ALBUM' ? children.length === 0 : !url) return null;

  return {
    id: post.id,
    type,
    url,
    thumbnail,
    caption: typeof post.caption === 'string' ? post.caption.slice(0, 2400) : '',
    permalink,
    children
  };
}

function slideItems(post) {
  return post.type === 'CAROUSEL_ALBUM'
    ? post.children
    : [{ type: post.type, url: post.url, thumbnail: post.thumbnail }];
}

function normalizeManagedPosts(gallery) {
  if (!Array.isArray(gallery?.images)) return [];
  return gallery.images.map((image, index) => normalizePost({
    id: `managed-${index}-${image?.permalink || ''}`,
    type: 'IMAGE',
    url: image?.url,
    thumbnail: image?.url,
    caption: image?.caption,
    permalink: image?.permalink
  })).filter(Boolean);
}

function ArrowIcon({ direction }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {direction === 'left'
        ? <path d="M15 5 8 12l7 7M9 12h11" />
        : <path d="m9 5 7 7-7 7m7-7H4" />}
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle className={styles.profileIconDot} cx="17.5" cy="6.8" r="1" />
    </svg>
  );
}

export default function InstagramGallerySection() {
  const [posts, setPosts] = useState([]);
  const [feedStatus, setFeedStatus] = useState('loading');
  const [selectedPost, setSelectedPost] = useState(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const trackRef = useRef(null);
  const marqueeRef = useRef(null);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const postsRef = useRef([]);
  const feedStatusRef = useRef('loading');
  const previousFocusRef = useRef(null);
  const pointerRef = useRef(null);
  const suppressClickRef = useRef(false);
  const positionRef = useRef(0);
  const loopWidthRef = useRef(0);
  const pauseRef = useRef({
    hover: false,
    focus: false,
    drag: false,
    dialog: false,
    reducedMotion: false,
    hidden: false
  });

  const moveBy = useCallback((amount) => {
    const loopWidth = loopWidthRef.current;
    if (!loopWidth) return;
    positionRef.current = ((positionRef.current + amount) % loopWidth + loopWidth) % loopWidth;
    if (trackRef.current) {
      trackRef.current.style.transform = `translate3d(${-positionRef.current}px, 0, 0)`;
    }
  }, []);

  const moveByCard = useCallback((direction) => {
    const card = trackRef.current?.querySelector('[data-post-id]');
    if (!card) return;
    const gap = Number.parseFloat(window.getComputedStyle(card.parentElement).columnGap) || 0;
    const step = card.getBoundingClientRect().width + gap;
    if (!step) return;
    const current = positionRef.current;
    const target = direction > 0
      ? (Math.floor(current / step) + 1) * step
      : (Math.ceil(current / step) - 1) * step;
    moveBy(target - current);
  }, [moveBy]);

  const applyFeed = useCallback((nextPosts, nextStatus) => {
    postsRef.current = nextPosts;
    feedStatusRef.current = nextStatus;
    setPosts(nextPosts);
    setFeedStatus(nextStatus);
  }, []);

  const loadFeed = useCallback(async (signal) => {
    let apiData = null;
    try {
      const response = await fetch('/api/preva-instagram', {
        credentials: 'same-origin',
        cache: 'no-store',
        signal
      });
      if (!response.ok) throw new Error(`Instagram feed request failed (${response.status}).`);
      apiData = await response.json();
    } catch (error) {
      if (error?.name === 'AbortError') return;
      console.error('[instagram-feed] Unable to load the feed.', error);
    }

    if (signal.aborted) return;
    const apiPosts = Array.isArray(apiData?.items)
      ? apiData.items.map(normalizePost).filter(Boolean)
      : [];
    if (apiPosts.length) {
      applyFeed(apiPosts, apiData.status === 'cached' ? 'cached' : 'live');
      return;
    }

    let managedPosts = [];
    try {
      const response = await fetch('/api/galleries/instagram-feed', {
        credentials: 'same-origin',
        cache: 'no-store',
        signal
      });
      if (response.ok) {
        managedPosts = normalizeManagedPosts(await response.json());
      } else if (response.status !== 404) {
        throw new Error(`Admin-managed Instagram feed request failed (${response.status}).`);
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
      console.error('[instagram-feed] Unable to load admin-managed posts.', error);
    }

    if (signal.aborted) return;
    if (managedPosts.length) {
      applyFeed(managedPosts, 'managed');
      return;
    }

    if (postsRef.current.length) {
      const currentStatus = feedStatusRef.current;
      applyFeed(
        postsRef.current,
        ['live', 'cached'].includes(currentStatus) ? 'cached' : currentStatus
      );
      return;
    }

    const staticPosts = STATIC_INSTAGRAM_POSTS.map(normalizePost).filter(Boolean);
    applyFeed(staticPosts, staticPosts.length ? 'static' : 'unavailable');
  }, [applyFeed]);

  useEffect(() => {
    const controller = new AbortController();
    loadFeed(controller.signal);
    const timer = window.setInterval(() => {
      const refreshController = new AbortController();
      const requestTimer = window.setTimeout(() => refreshController.abort(), 20_000);
      loadFeed(refreshController.signal).finally(() => window.clearTimeout(requestTimer));
    }, FEED_REFRESH_MS);

    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [loadFeed]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !posts.length) {
      loopWidthRef.current = 0;
      positionRef.current = 0;
      return undefined;
    }

    const measure = () => {
      loopWidthRef.current = track.firstElementChild?.getBoundingClientRect().width || 0;
      positionRef.current %= loopWidthRef.current || 1;
      track.style.transform = `translate3d(${-positionRef.current}px, 0, 0)`;
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(track);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [posts]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotionPreference = () => {
      pauseRef.current.reducedMotion = mediaQuery.matches;
    };
    const updateVisibility = () => {
      pauseRef.current.hidden = document.hidden;
    };
    updateMotionPreference();
    updateVisibility();
    mediaQuery.addEventListener('change', updateMotionPreference);
    document.addEventListener('visibilitychange', updateVisibility);

    let frame = 0;
    let previousTime = 0;
    const animate = (time) => {
      if (previousTime && !Object.values(pauseRef.current).some(Boolean) && loopWidthRef.current) {
        const elapsed = Math.min(time - previousTime, 50) / 1000;
        moveBy(SCROLL_SPEED * elapsed);
      }
      previousTime = time;
      frame = window.requestAnimationFrame(animate);
    };
    frame = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(frame);
      mediaQuery.removeEventListener('change', updateMotionPreference);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, [moveBy]);

  useEffect(() => {
    pauseRef.current.dialog = Boolean(selectedPost);
    if (!selectedPost || !dialogRef.current) return undefined;

    const dialog = dialogRef.current;
    if (!dialog.open) {
      dialog.showModal();
      closeButtonRef.current?.focus();
    }
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [selectedPost]);

  const openPost = (post, opener = document.activeElement) => {
    previousFocusRef.current = opener;
    setActiveSlide(0);
    setSelectedPost(post);
  };

  const closePost = () => {
    if (dialogRef.current?.open) dialogRef.current.close();
    else setSelectedPost(null);
  };

  const handleDialogClose = () => {
    pauseRef.current.dialog = false;
    setSelectedPost(null);
    requestAnimationFrame(() => previousFocusRef.current?.focus?.());
  };

  const handlePointerDown = (event) => {
    if (event.button !== 0 || !posts.length) return;
    const card = event.target.closest('[data-post-id]');
    const cardPost = card ? posts.find((post) => post.id === card.dataset.postId) : null;
    pointerRef.current = {
      id: event.pointerId,
      x: event.clientX,
      position: positionRef.current,
      moved: false,
      post: cardPost,
      element: card
    };
    pauseRef.current.drag = true;
    setIsDragging(true);
    marqueeRef.current?.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event) => {
    const pointer = pointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    const distance = event.clientX - pointer.x;
    if (Math.abs(distance) > 6) pointer.moved = true;
    if (pointer.moved) moveBy(pointer.position - positionRef.current - distance);
  };

  const handlePointerEnd = (event) => {
    const pointer = pointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    pointerRef.current = null;
    pauseRef.current.drag = false;
    setIsDragging(false);

    if (pointer.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 100);
    } else if (pointer.post) {
      suppressClickRef.current = true;
      openPost(pointer.post, pointer.element);
      window.setTimeout(() => { suppressClickRef.current = false; }, 100);
    }
  };

  const handlePointerCancel = (event) => {
    if (!pointerRef.current || pointerRef.current.id !== event.pointerId) return;
    pointerRef.current = null;
    pauseRef.current.drag = false;
    setIsDragging(false);
  };

  const handleCardClick = (event, post) => {
    if (suppressClickRef.current) {
      event.preventDefault();
      return;
    }
    openPost(post, event.currentTarget);
  };

  const setHoverState = (hovered) => {
    pauseRef.current.hover = hovered;
  };

  const setFocusState = (focused) => {
    pauseRef.current.focus = focused;
  };

  const selectedSlides = selectedPost ? slideItems(selectedPost) : [];
  const activeMedia = selectedSlides[activeSlide];

  const handleDialogKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePost();
      return;
    }
    if (event.target instanceof HTMLVideoElement) return;
    if (event.target.closest('button, a, input, select, textarea')) return;
    if (event.key === 'ArrowLeft' && selectedSlides.length > 1) {
      event.preventDefault();
      setActiveSlide((current) => (current - 1 + selectedSlides.length) % selectedSlides.length);
    }
    if (event.key === 'ArrowRight' && selectedSlides.length > 1) {
      event.preventDefault();
      setActiveSlide((current) => (current + 1) % selectedSlides.length);
    }
  };

  return (
    <section id="gallery" className={styles.section} aria-labelledby="preva-instagram-title">
      <header className={styles.heading}>
        <div className={styles.branding}>
          <h2 id="preva-instagram-title">FOLLOW US ON INSTAGRAM</h2>
          <a
            className={styles.profile}
            href={INSTAGRAM_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View Preva Kitchen on Instagram"
          >
            <span className={styles.profileIcon}><InstagramIcon /></span>
            <strong>@prevakitchen</strong>
          </a>
        </div>
        {posts.length > 0 ? (
          <div className={styles.controls} aria-label="Instagram carousel controls">
            <button type="button" aria-label="Scroll Instagram posts left" onClick={() => moveByCard(-1)}>
              <ArrowIcon direction="left" />
            </button>
            <button type="button" aria-label="Scroll Instagram posts right" onClick={() => moveByCard(1)}>
              <ArrowIcon direction="right" />
            </button>
          </div>
        ) : null}
      </header>

      {posts.length > 0 ? (
        <div className={styles.feedWrap}>
          <div
            ref={marqueeRef}
            className={`${styles.marquee} ${isDragging ? styles.dragging : ''}`}
            role="region"
            aria-label="Recent Instagram posts from @prevakitchen"
            onPointerEnter={() => setHoverState(true)}
            onPointerLeave={() => setHoverState(false)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerCancel}
            onFocusCapture={() => setFocusState(true)}
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setFocusState(false);
            }}
          >
            <div className={styles.track} ref={trackRef} aria-live="off">
              {[false, true].map((duplicate) => (
                <div
                  className={styles.trackGroup}
                  key={duplicate ? 'loop' : 'posts'}
                  aria-hidden={duplicate || undefined}
                >
                  {posts.map((post) => {
                    const media = post.type === 'CAROUSEL_ALBUM'
                      ? post.children[0]
                      : { type: post.type, url: post.url, thumbnail: post.thumbnail };
                    const imageUrl = media.thumbnail || (media.type === 'IMAGE' ? media.url : '');
                    const label = post.type === 'VIDEO' ? 'REEL' : post.type === 'CAROUSEL_ALBUM' ? 'CAROUSEL' : 'POST';
                    return (
                      <button
                        key={`${post.id}-${duplicate ? 'loop' : 'original'}`}
                        className={styles.card}
                        type="button"
                        data-post-id={post.id}
                        tabIndex={duplicate ? -1 : 0}
                        aria-label={`Open Instagram ${label.toLowerCase()}${post.caption ? `: ${post.caption.slice(0, 90)}` : ''}`}
                        onClick={(event) => handleCardClick(event, post)}
                      >
                        {imageUrl
                          ? <img src={imageUrl} alt={post.caption ? post.caption.slice(0, 125) : 'Preva Kitchen Instagram media'} loading="lazy" decoding="async" />
                          : <span className={styles.noThumbnail}>Instagram media</span>}
                        <span className={styles.viewOnInstagram}>VIEW ON INSTAGRAM</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className={styles.unavailable} role="status" aria-live="polite">
          <span className={styles.unavailableIcon} aria-hidden="true">◎</span>
          <h3>{feedStatus === 'loading' ? 'Loading the Instagram feed' : 'Catch us on Instagram'}</h3>
          <p>
            {feedStatus === 'loading'
              ? 'Fetching the latest posts from @prevakitchen.'
              : 'The live feed is currently unavailable. Visit our Instagram profile for the latest posts.'}
          </p>
          <a href={INSTAGRAM_PROFILE_URL} target="_blank" rel="noopener noreferrer">
            VISIT @PREVAKITCHEN
          </a>
        </div>
      )}

      {posts.length > 0 && ['cached', 'managed'].includes(feedStatus) ? (
        <p className={styles.feedStatus} role="status">
          {feedStatus === 'cached'
            ? 'Showing recently cached posts'
            : 'Showing admin-managed posts · Not live'}
        </p>
      ) : null}

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-label="Instagram media viewer"
        onClose={handleDialogClose}
        onCancel={(event) => {
          event.preventDefault();
          closePost();
        }}
        onKeyDown={handleDialogKeyDown}
        onClick={(event) => {
          if (event.target === dialogRef.current) closePost();
        }}
      >
        {selectedPost && activeMedia ? (
          <div className={styles.dialogShell}>
            <div className={styles.mediaPane}>
              <div className={styles.mediaStage}>
                {activeMedia.type === 'VIDEO'
                  ? (
                    <video
                      src={activeMedia.url}
                      poster={activeMedia.thumbnail || undefined}
                      controls
                      playsInline
                      preload="metadata"
                      aria-label="Instagram video with sound and playback controls"
                    />
                  )
                  : (
                    <img
                      src={activeMedia.url}
                      alt={selectedPost.caption ? selectedPost.caption.slice(0, 160) : 'Instagram carousel photo'}
                    />
                  )}
              </div>
              {selectedSlides.length > 1 ? (
                <>
                  <button
                    className={`${styles.slideButton} ${styles.slidePrevious}`}
                    type="button"
                    aria-label="Previous carousel item"
                    onClick={() => setActiveSlide((current) => (current - 1 + selectedSlides.length) % selectedSlides.length)}
                  >
                    <ArrowIcon direction="left" />
                  </button>
                  <button
                    className={`${styles.slideButton} ${styles.slideNext}`}
                    type="button"
                    aria-label="Next carousel item"
                    onClick={() => setActiveSlide((current) => (current + 1) % selectedSlides.length)}
                  >
                    <ArrowIcon direction="right" />
                  </button>
                  <span className={styles.slideCount} aria-live="polite">
                    {activeSlide + 1} / {selectedSlides.length}
                  </span>
                </>
              ) : null}
            </div>
            <aside className={styles.details}>
              <div className={styles.account}>
                <span className={styles.avatar} aria-hidden="true">P</span>
                <div>
                  <strong>prevakitchen</strong>
                  <small>Original Instagram post</small>
                </div>
                <button
                  ref={closeButtonRef}
                  className={styles.close}
                  type="button"
                  aria-label="Close media viewer"
                  onClick={closePost}
                >
                  Close
                </button>
              </div>
              <div className={styles.caption}>
                {selectedPost.caption || 'Instagram did not provide a caption for this post.'}
              </div>
              <div className={styles.dialogBottom}>
                <a href={selectedPost.permalink} target="_blank" rel="noopener noreferrer">
                  VIEW ORIGINAL ON INSTAGRAM
                </a>
                <small>Video playback and available media are provided by Instagram.</small>
              </div>
            </aside>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}
