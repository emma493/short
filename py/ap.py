#!/usr/bin/env python3
"""
xxxfollow.py - bulk page -> raw .mp4 link extractor

Reads page links from links.txt, opens each page, finds the raw .mp4 file URL,
and writes it to extracted_urls.txt. memory.txt remembers what was already done
(and what failed), so re-running never repeats work.

    python xxxfollow.py              watch mode: keeps running, picks up new links
    python xxxfollow.py --once       process whatever is queued, then exit
    python xxxfollow.py --probe URL  debug ONE page: shows every mp4 candidate found
    python xxxfollow.py --help       all options

Required:  pip install requests beautifulsoup4
Optional:  pip install yt-dlp      (fallback extractor for pages with no plain mp4)
           pip install pyperclip   (auto-queue URLs you copy to the clipboard)
"""
import argparse
import concurrent.futures
import json
import os
import random
import re
import shutil
import sys
import threading
import time
from collections import Counter, deque
from datetime import datetime
from html import unescape
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup

try:
    import yt_dlp
except ImportError:
    yt_dlp = None
try:
    import pyperclip
except ImportError:
    pyperclip = None

# --------------------------------------------------------------------------
# Defaults (all can be overridden on the command line)
# --------------------------------------------------------------------------
LINKS_FILE = "links.txt"
OUTPUT_FILE = "extracted_urls.txt"
MEMORY_FILE = "memory.txt"
MAX_SESSIONS = 10        # concurrent workers
MAX_ATTEMPTS = 3         # how many separate runs a failing link is retried before it is parked

USER_AGENT = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")

CFG = argparse.Namespace()          # filled in by parse_args()
stop_event = threading.Event()
_tls = threading.local()


# ==========================================================================
# Small helpers
# ==========================================================================
def now_hms():
    return datetime.now().strftime("%H:%M:%S")


def normalize_url(url):
    """Trim whitespace, trailing junk, '...' truncation marks, fragments and trailing slash."""
    if not url:
        return ""
    url = url.strip().strip("\"'<>()[]{}")
    url = re.sub(r"\.{2,}$", "", url)
    url = url.split("#", 1)[0]
    return url.rstrip("/")


def is_valid_url(url):
    clean = (url or "").strip()
    if not clean or clean.endswith(".."):          # truncated copy/paste like http://site/abc...
        return False
    try:
        p = urlparse(clean)
        return p.scheme in ("http", "https") and bool(p.netloc)
    except ValueError:
        return False


def is_mp4_url(url):
    try:
        return bool(re.search(r"\.mp4(?![\w.\-])", urlparse(url).path, re.I))
    except ValueError:
        return False


def short(url, n=60):
    s = re.sub(r"^https?://(www\.)?", "", url or "")
    if len(s) <= n:
        return s
    keep = n - 1
    head = keep * 2 // 3
    return s[:head] + "…" + s[-(keep - head):]


def one_line(text, n=160):
    return re.sub(r"\s+", " ", str(text)).replace("|", "/").strip()[:n]


def get_session():
    s = getattr(_tls, "session", None)
    if s is None:
        s = requests.Session()
        s.headers.update({
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.7",
        })
        _tls.session = s
    return s


def sleep_or_stop(seconds):
    """Sleep in small slices so Ctrl+C / shutdown is quick. Returns True if stopped."""
    end = time.time() + seconds
    while time.time() < end:
        if stop_event.is_set():
            return True
        time.sleep(min(0.2, end - time.time()))
    return stop_event.is_set()


# ==========================================================================
# Files: links queue, output, memory
# ==========================================================================
file_lock = threading.RLock()


def read_links(path):
    """Links split on commas / whitespace / newlines. Order kept, duplicates removed."""
    with file_lock:
        if not os.path.exists(path):
            return [], 0
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
    seen, out, bad = set(), [], 0
    for raw in re.split(r"[\s,]+", content):
        if not raw:
            continue
        if not is_valid_url(raw):
            bad += 1
            continue
        u = normalize_url(raw)
        if u and u not in seen:
            seen.add(u)
            out.append(u)
    return out, bad


def append_to_links(path, url):
    with file_lock:
        need_nl = False
        if os.path.exists(path) and os.path.getsize(path) > 0:
            with open(path, "rb") as f:
                f.seek(-1, os.SEEK_END)
                need_nl = f.read(1) not in (b"\n", b"\r")
        with open(path, "a", encoding="utf-8") as f:
            f.write(("\n" if need_nl else "") + url + "\n")


class Memory:
    """
    memory.txt  - one line per result, compatible with the old script's format:
        [2025-01-01 12:00:00] SOURCE: <page url> | DIRECT_URL: <mp4 url>
        [2025-01-01 12:00:05] SOURCE: <page url> | FAILED: <reason>
    """
    def __init__(self, path):
        self.path = path
        self.done = {}              # source -> direct url
        self.fails = Counter()      # source -> number of recorded failures
        self.last_reason = {}
        self.direct_urls = set()
        self.load()

    def load(self):
        with file_lock:
            if not os.path.exists(self.path):
                return
            with open(self.path, "r", encoding="utf-8", errors="ignore") as f:
                for line in f:
                    src = re.search(r"SOURCE:\s*(\S+)", line)
                    if not src:
                        continue
                    s = normalize_url(src.group(1))
                    d = re.search(r"DIRECT_URL:\s*(\S+)", line)
                    fl = re.search(r"FAILED:\s*(.*)$", line)
                    if d:
                        du = normalize_url(d.group(1))
                        self.done[s] = du
                        self.direct_urls.add(du)
                    elif fl:
                        self.fails[s] += 1
                        self.last_reason[s] = fl.group(1).strip()

    def is_done(self, src):
        return src in self.done or src in self.direct_urls

    def attempts(self, src):
        return self.fails.get(src, 0)

    def _append(self, line):
        with file_lock:
            with open(self.path, "a", encoding="utf-8") as f:
                f.write(line + "\n")

    def record_ok(self, src, direct):
        with file_lock:
            self.done[src] = direct
            self.direct_urls.add(direct)
            self._append("[%s] SOURCE: %s | DIRECT_URL: %s"
                         % (datetime.now().strftime("%Y-%m-%d %H:%M:%S"), src, direct))

    def record_fail(self, src, reason):
        with file_lock:
            self.fails[src] += 1
            self.last_reason[src] = reason
            self._append("[%s] SOURCE: %s | FAILED: %s"
                         % (datetime.now().strftime("%Y-%m-%d %H:%M:%S"), src, one_line(reason)))


class Output:
    """extracted_urls.txt - one raw mp4 link per line, never written twice."""
    def __init__(self, path, sep):
        self.path = path
        self.sep = "\n" if sep == "newline" else ", "
        self.urls = set()
        with file_lock:
            if os.path.exists(path):
                with open(path, "r", encoding="utf-8", errors="ignore") as f:
                    for tok in re.split(r"[\s,]+", f.read()):
                        if tok:
                            self.urls.add(normalize_url(tok))

    def _prefix(self):
        """What must be written before the next link so entries never run together."""
        if not (os.path.exists(self.path) and os.path.getsize(self.path) > 0):
            return ""
        with open(self.path, "rb") as f:
            f.seek(-1, os.SEEK_END)
            last = f.read(1)
        if self.sep == "\n":
            return "" if last in (b"\n", b"\r") else "\n"      # old files may end without a newline
        return "" if last in (b",", b" ") else self.sep

    def add(self, url):
        with file_lock:
            if url in self.urls:
                return False
            prefix = self._prefix()
            with open(self.path, "a", encoding="utf-8") as f:
                f.write(prefix + url + ("\n" if self.sep == "\n" else ""))
            self.urls.add(url)
            return True

    def rewrite(self, urls):
        with file_lock:
            self.urls = set()
            with open(self.path, "w", encoding="utf-8") as f:
                first = True
                for u in urls:
                    if u in self.urls:
                        continue
                    self.urls.add(u)
                    f.write(u + "\n" if self.sep == "\n" else (("" if first else self.sep) + u))
                    first = False


# ==========================================================================
# mp4 extraction
# ==========================================================================
MP4_RE = re.compile(
    r"""(?:https?:)?//[^\s"'<>\\)\]]+?\.mp4(?![\w.\-])(?:\?[^\s"'<>\\)\]]*)?""", re.I)
PREVIEW_RE = re.compile(r"(preview|thumb|teaser|trailer|sample|poster|/ads?/|_ad_|promo)", re.I)
META_KEYS = {"og:video", "og:video:url", "og:video:secure_url", "twitter:player:stream"}
RES_RE = re.compile(r"(?<!\d)(2160|1440|1080|720|576|540|480|360|240|144)p?(?!\d)", re.I)


def deescape(text):
    """Undo the escaping used when URLs are embedded inside JSON / JS in a page."""
    for a, b in (("\\/", "/"), ("\\u002F", "/"), ("\\u002f", "/"), ("\\x2F", "/"), ("\\x2f", "/"),
                 ("\\u0026", "&"), ("\\u003D", "="), ("\\u003d", "="), ("&amp;", "&")):
        text = text.replace(a, b)
    return text


def quality_score(url):
    l = url.lower()
    s = 0
    m = RES_RE.search(l)
    if m:
        s = int(m.group(1))
    if re.search(r"(?<![a-z])(4k|uhd)(?![a-z])", l):
        s = max(s, 2160)
    elif re.search(r"(?<![a-z])fhd(?![a-z])", l):
        s = max(s, 1080)
    elif re.search(r"(?<![a-z])hd(?![a-z])", l):
        s = max(s, 720)
    elif re.search(r"(?<![a-z])sd(?![a-z])", l):
        s = max(s, 360)
    return s


def is_preview(url):
    try:
        p = urlparse(url)
        return bool(PREVIEW_RE.search(p.netloc + p.path))
    except ValueError:
        return False


def stem_key(url):
    """Same video in several qualities => same key (resolution/quality tokens removed)."""
    p = urlparse(url)
    path = re.sub(r"\.mp4$", "", p.path, flags=re.I)
    path = RES_RE.sub("", path)
    path = re.sub(r"(?<![a-z])(4k|uhd|fhd|hd|sd)(?![a-z])", "", path, flags=re.I)
    return p.netloc + re.sub(r"[_\-./]+", "/", path)


class Cand(object):
    __slots__ = ("url", "tier", "order", "group", "label")

    def __init__(self, url, tier, order, group, label):
        self.url, self.tier, self.order, self.group, self.label = url, tier, order, group, label


def _walk_json(node, found):
    if isinstance(node, dict):
        for k, v in node.items():
            if isinstance(v, str) and k in ("contentUrl", "embedUrl", "url", "video_url", "videoUrl"):
                found.append(v)
            else:
                _walk_json(v, found)
    elif isinstance(node, list):
        for v in node:
            _walk_json(v, found)


def collect_candidates(html, base_url):
    """
    Every mp4 URL on the page, tagged with how trustworthy the place it came from is:
      tier 3  <meta og:video ...> and JSON-LD VideoObject
      tier 2  <video>/<source> tags and direct <a href="x.mp4"> links
      tier 1  any mp4 URL found anywhere in the raw page text / embedded JSON
    """
    found = {}
    counter = [0]

    def add(raw, tier, group, label):
        if not raw:
            return
        u = urljoin(base_url, deescape(unescape(str(raw).strip())))
        if not is_valid_url(u) or not is_mp4_url(u):
            return
        u = normalize_url(u) if "?" not in u else u.split("#", 1)[0]
        old = found.get(u)
        if old is None:
            counter[0] += 1
            found[u] = Cand(u, tier, counter[0], group, label)
        elif tier > old.tier:
            old.tier, old.group, old.label = tier, group, label

    soup = BeautifulSoup(html, "html.parser")

    for m in soup.find_all("meta"):
        key = (m.get("property") or m.get("name") or "").lower()
        if key in META_KEYS:
            add(m.get("content"), 3, "meta", key)

    for s in soup.find_all("script", type=re.compile(r"ld\+json", re.I)):
        try:
            data = json.loads(s.string or s.get_text() or "")
        except ValueError:
            continue
        urls = []
        _walk_json(data, urls)
        for u in urls:
            add(u, 3, "ldjson", "json-ld")

    for i, v in enumerate(soup.find_all("video")):
        g = "video%d" % i
        for attr in ("src", "data-src", "data-video", "data-mp4"):
            add(v.get(attr), 2, g, "<video>")
        for s in v.find_all("source"):
            add(s.get("src") or s.get("data-src"), 2, g, "<source>")
    for s in soup.find_all("source"):
        add(s.get("src") or s.get("data-src"), 2, "source", "<source>")
    for a in soup.find_all("a", href=True):
        add(a["href"], 2, "anchor", "<a href>")

    text = deescape(html)
    for m in MP4_RE.finditer(text):
        raw = m.group(0)
        if raw.startswith("//"):
            raw = "https:" + raw
        u = urljoin(base_url, raw)
        # regex hits are grouped by "same video, different quality" so related-video previews
        # embedded in the page can't hijack the quality choice
        add(u, 1, "t:" + stem_key(u), "page text")

    return list(found.values())


def rank_candidates(cands):
    """Best-first list. Main-video candidates first; previews/thumbnails last."""
    if not cands:
        return []
    good = [c for c in cands if not is_preview(c.url)]
    previews = [c for c in cands if is_preview(c.url)]
    ordered = []
    if good:
        top = max(c.tier for c in good)
        first = min((c for c in good if c.tier == top), key=lambda c: c.order)
        grp = [c for c in good if c.tier == top and c.group == first.group]
        grp.sort(key=lambda c: (-quality_score(c.url), c.order))
        rest = [c for c in good if c not in grp]
        rest.sort(key=lambda c: (-c.tier, -quality_score(c.url), c.order))
        ordered = grp + rest
    previews.sort(key=lambda c: (-c.tier, -quality_score(c.url), c.order))
    return ordered + previews


def fetch_page(url, on_stage=None):
    """Returns (html or None, reason). Retries transient errors with backoff."""
    sess = get_session()
    reason = "page fetch failed"
    for attempt in range(CFG.retries + 1):
        if stop_event.is_set():
            return None, "stopped"
        try:
            r = sess.get(url, timeout=CFG.timeout, allow_redirects=True)
        except requests.RequestException as e:
            reason = "network error (%s)" % type(e).__name__
        else:
            if r.status_code == 200:
                return r.text, ""
            if r.status_code in (404, 410):
                return None, "page not found (HTTP %d)" % r.status_code
            if r.status_code in (401, 403):
                return None, "blocked by site (HTTP %d)" % r.status_code
            reason = "HTTP %d" % r.status_code
            if r.status_code not in (408, 425, 429) and r.status_code < 500:
                return None, reason
            ra = r.headers.get("Retry-After", "")
            if ra.isdigit():
                if sleep_or_stop(min(int(ra), 30)):
                    return None, "stopped"
                continue
        if attempt < CFG.retries:
            if on_stage:
                on_stage("retrying page (%d/%d)" % (attempt + 1, CFG.retries))
            if sleep_or_stop(1.5 * (2 ** attempt) + random.random()):
                return None, "stopped"
    return None, reason


def verify_mp4(url, referer):
    """
    True  = reachable and looks like video
    False = definitely bad (403/404/410, or an HTML page pretending to be the mp4)
    None  = couldn't tell (timeouts, odd status) -> caller keeps the link
    """
    try:
        r = get_session().get(url, headers={"Range": "bytes=0-1023", "Referer": referer},
                              stream=True, timeout=CFG.timeout, allow_redirects=True)
        try:
            code = r.status_code
            ctype = (r.headers.get("Content-Type") or "").lower()
        finally:
            r.close()
    except requests.RequestException as e:
        return None, "unreachable (%s)" % type(e).__name__
    if code in (200, 206):
        if ctype.startswith("text/") or "html" in ctype or "json" in ctype:
            return False, "not a video (%s)" % (ctype or "unknown type")
        return True, ""
    if code in (401, 403, 404, 410):
        return False, "HTTP %d" % code
    return None, "HTTP %d" % code


def ytdlp_extract(url):
    """Fallback: let yt-dlp find a direct (non-HLS) mp4 format."""
    if yt_dlp is None or not CFG.use_ytdlp:
        return None
    opts = {"skip_download": True, "quiet": True, "no_warnings": True, "noprogress": True,
            "noplaylist": True, "socket_timeout": CFG.timeout, "retries": 2, "geo_bypass": True}
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
    except Exception:
        return None
    if not info:
        return None
    formats = list(info.get("formats") or [])
    if info.get("url"):
        formats.append(info)
    mp4s = [f for f in formats if f.get("url") and (f.get("ext") == "mp4" or is_mp4_url(f["url"]))
            and f.get("protocol") in (None, "http", "https") and f.get("vcodec") != "none"]
    if mp4s:
        mp4s.sort(key=lambda f: ((f.get("height") or 0), (f.get("tbr") or 0)), reverse=True)
        return mp4s[0]["url"]
    if CFG.allow_m3u8:
        hls = [f for f in formats if f.get("url") and "m3u8" in (f.get("protocol") or f["url"])]
        if hls:
            hls.sort(key=lambda f: (f.get("height") or 0), reverse=True)
            return hls[0]["url"]
    return None


def find_mp4(url, on_stage=None):
    """Returns (mp4_url or None, note). note = failure reason or a short hint on how it was found."""
    stage = on_stage or (lambda s: None)
    if is_mp4_url(url):
        return url, "direct mp4 link"

    stage("loading page")
    html, reason = fetch_page(url, stage)
    if stop_event.is_set():
        return None, "stopped"

    if html is not None:
        stage("searching for mp4")
        ranked = rank_candidates(collect_candidates(html, url))
        last_bad = ""
        for cand in ranked[:CFG.max_verify]:
            if CFG.verify:
                stage("checking mp4")
                ok, why = verify_mp4(cand.url, url)
                if ok is False:
                    last_bad = why
                    continue
                note = "unverified (%s)" % why if ok is None else cand.label
            else:
                note = cand.label
            return cand.url, note
        if ranked:
            reason = "mp4 found but unusable (%s)" % (last_bad or "unreachable")
        else:
            reason = "no mp4 in page"

    # permanent "gone" pages are not worth a second tool
    if reason.startswith("page not found"):
        return None, reason

    if yt_dlp is not None and CFG.use_ytdlp:
        stage("trying yt-dlp")
        direct = ytdlp_extract(url)
        if direct:
            return direct, "yt-dlp"
        reason += "; yt-dlp found nothing"
    return None, reason


# ==========================================================================
# Shared state for the dashboard
# ==========================================================================
class State(object):
    def __init__(self):
        self.lock = threading.RLock()
        self.mode = "idle"                 # idle | running | stopping
        self.batch_total = 0
        self.batch_done = 0
        self.batch_started = 0.0
        self.session_ok = 0
        self.session_skip = 0
        self.session_fail = 0
        self.active = {}                   # thread id -> [url, stage, started]
        self.logs = deque(maxlen=300)
        self.started = time.time()
        self.queue_file_count = 0
        self.output_count = 0
        self.memory_count = 0
        self.clipboard = "off"
        self.invalid_links = 0

    def log(self, kind, text):
        with self.lock:
            self.logs.append((time.time(), kind, text))
        if not UI.fancy:
            tag = {"ok": "+", "skip": "~", "fail": "-", "info": "*", "warn": "!"}.get(kind, "*")
            sys.stdout.write("[%s] [%s] %s\n" % (now_hms(), tag, re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", text)))
            sys.stdout.flush()


S = State()


# ==========================================================================
# Per-link worker
# ==========================================================================
def process_url(url, mem, out):
    tid = threading.get_ident()
    with S.lock:
        S.active[tid] = [url, "starting", time.time()]

    def stage(text):
        with S.lock:
            if tid in S.active:
                S.active[tid][1] = text

    try:
        if stop_event.is_set():
            return
        if mem.is_done(url):
            with S.lock:
                S.session_skip += 1
            S.log("skip", "already in memory  " + short(url, 70))
            return

        mp4, note = find_mp4(url, stage)
        if stop_event.is_set() and not mp4:
            return
        if mp4:
            new = out.add(mp4)
            mem.record_ok(url, mp4)
            with S.lock:
                S.session_ok += 1
                S.output_count = len(out.urls)
                S.memory_count = len(mem.done)
            S.log("ok", "%s  →  %s%s" % (short(url, 34), short(mp4, 52), "" if new else "  (duplicate)"))
        else:
            mem.record_fail(url, note)
            with S.lock:
                S.session_fail += 1
            S.log("fail", "%s  ·  %s" % (short(url, 38), note))
    except Exception as e:                                  # never let one link kill the batch
        try:
            mem.record_fail(url, "internal error: %s" % type(e).__name__)
        except Exception:
            pass
        with S.lock:
            S.session_fail += 1
        S.log("fail", "%s  ·  internal error: %s" % (short(url, 38), e))
    finally:
        with S.lock:
            S.batch_done += 1
            S.active.pop(tid, None)


def run_batch(urls, mem, out, workers):
    with S.lock:
        S.mode = "running"
        S.batch_total = len(urls)
        S.batch_done = 0
        S.batch_started = time.time()
    ex = concurrent.futures.ThreadPoolExecutor(max_workers=workers)
    futs = [ex.submit(process_url, u, mem, out) for u in urls]
    try:
        for f in concurrent.futures.as_completed(futs):
            f.result()
    except KeyboardInterrupt:
        stop_event.set()
        ex.shutdown(wait=False, cancel_futures=True)
        raise
    ex.shutdown(wait=True)
    with S.lock:
        S.mode = "idle"
        S.active.clear()


# ==========================================================================
# Clipboard monitor (optional)
# ==========================================================================
def clipboard_monitor(mem):
    if pyperclip is None:
        S.clipboard = "unavailable (pip install pyperclip)"
        return
    S.clipboard = "watching"
    last = ""
    read_fails = 0
    last_err = None
    while not stop_event.is_set():
        # 1) read the clipboard. A single failure is normal (another app holds the clipboard
        #    for a moment while you copy), so only report it after it keeps failing.
        cur = None
        try:
            cur = (pyperclip.paste() or "").strip()
        except Exception as e:
            read_fails += 1
            msg = "%s: %s" % (type(e).__name__, one_line(e, 120))
            if read_fails >= 3:
                S.clipboard = "cannot read clipboard"
                if msg != last_err:
                    S.log("warn", "clipboard read failed - " + msg)
                    last_err = msg
        else:
            if read_fails >= 3:
                S.log("info", "clipboard is readable again")
            read_fails, last_err = 0, None
            S.clipboard = "watching"

        # 2) queue any new URLs into links.txt (errors here are reported, never hidden)
        if cur and cur != last:
            last = cur
            try:
                added = 0
                known, _ = read_links(CFG.links)
                known = set(known)
                for raw in re.findall(r"https?://[^\s,\"'<>]+", cur, re.I):
                    if not is_valid_url(raw):
                        continue
                    u = normalize_url(raw)
                    if u in known or mem.is_done(u):
                        continue
                    append_to_links(CFG.links, u)
                    known.add(u)
                    added += 1
                if added:
                    S.log("info", "clipboard: queued %d new link%s" % (added, "" if added == 1 else "s"))
            except Exception as e:
                S.log("warn", "clipboard: could not write to %s - %s: %s" % (CFG.links, type(e).__name__, e))
        if sleep_or_stop(1):
            break


# ==========================================================================
# Terminal UI
# ==========================================================================
ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")


def vlen(s):
    return len(ANSI_RE.sub("", s))


def fit(s, width):
    """Truncate to `width` visible chars (ANSI-safe) and pad with spaces."""
    out, vis, i = [], 0, 0
    while i < len(s) and vis < width:
        m = ANSI_RE.match(s, i)
        if m:
            out.append(m.group(0))
            i = m.end()
        else:
            out.append(s[i])
            vis += 1
            i += 1
    res = "".join(out)
    if i < len(s):                                          # was cut: close any colour
        res += "\x1b[0m"
    return res + " " * (width - vis)


def fmt_dur(sec):
    sec = int(max(0, sec))
    h, r = divmod(sec, 3600)
    m, s = divmod(r, 60)
    return "%d:%02d:%02d" % (h, m, s) if h else "%02d:%02d" % (m, s)


class UI(object):
    fancy = False

    def __init__(self):
        self.thread = None
        self.stop = threading.Event()
        self.color = (not os.environ.get("NO_COLOR")) and sys.stdout.isatty()
        self.ascii = CFG.ascii
        self.spin = list("|/-\\") if self.ascii else list("⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏")
        self.g = (dict(tl="+", tr="+", bl="+", br="+", h="-", v="|", full="#", empty=".", ok="+", fail="x",
                       skip="~", info="*", warn="!", dot="*", arrow="->")
                  if self.ascii else
                  dict(tl="╭", tr="╮", bl="╰", br="╯", h="─", v="│", full="█", empty="░", ok="✔", fail="✖",
                       skip="↷", info="•", warn="!", dot="●", arrow="→"))

    # ---- colour
    def c(self, code, text):
        return "\x1b[%sm%s\x1b[0m" % (code, text) if self.color else text

    # ---- lifecycle
    def start(self):
        if os.name == "nt":
            os.system("")                                   # enables ANSI on Windows 10+
        UI.fancy = True
        sys.stdout.write("\x1b[?1049h\x1b[?25l\x1b[2J")     # alt screen, hide cursor
        sys.stdout.flush()
        self.thread = threading.Thread(target=self._loop, daemon=True)
        self.thread.start()

    def close(self):
        if not UI.fancy:
            return
        self.stop.set()
        if self.thread:
            self.thread.join(timeout=2)
        UI.fancy = False
        sys.stdout.write("\x1b[?25h\x1b[?1049l")            # show cursor, leave alt screen
        sys.stdout.flush()

    def _loop(self):
        i = 0
        while not self.stop.is_set():
            try:
                frame = self.render(i)
                sys.stdout.write("\x1b[H" + "\x1b[K\n".join(frame) + "\x1b[K\x1b[J")
                sys.stdout.flush()
            except Exception:
                pass
            i += 1
            time.sleep(0.1)

    # ---- drawing
    def render(self, tick):
        size = shutil.get_terminal_size((100, 30))
        W = max(60, min(size.columns - 1, 112))
        H = size.lines
        g, c = self.g, self.c
        spin = self.spin[tick % len(self.spin)]
        with S.lock:
            mode = S.mode
            total, done = S.batch_total, S.batch_done
            active = list(S.active.values())
            logs = list(S.logs)
            ok, skip, fail = S.session_ok, S.session_skip, S.session_fail
            bstart = S.batch_started
            clip = S.clipboard
            out_n, mem_n = S.output_count, S.memory_count
            inv = S.invalid_links
        elapsed = time.time() - S.started
        lines = []

        def boxed(content):
            return c("36", g["v"]) + " " + fit(content, W - 4) + " " + c("36", g["v"])

        title = " xxxfollow · MP4 Link Extractor "
        lines.append(c("36", g["tl"] + g["h"]) + c("1;36", title) +
                     c("36", g["h"] * max(0, W - 3 - len(title)) + g["tr"]))
        if mode == "running":
            status = c("1;32", "%s RUNNING" % spin)
        elif mode == "stopping":
            status = c("1;33", "%s STOPPING" % spin)
        else:
            status = c("1;34", "%s WAITING FOR LINKS" % spin)
        lines.append(boxed("%s   workers %s   up %s   clipboard %s" % (
            status, c("1", str(CFG.workers)), c("1", fmt_dur(elapsed)),
            c("32" if clip == "watching" else ("33" if clip.startswith("cannot") else "90"), clip))))
        lines.append(c("36", g["bl"] + g["h"] * (W - 2) + g["br"]))

        # progress
        pct = (done / float(total)) if total else 0.0
        bw = max(10, W - 38)
        filled = int(round(bw * pct))
        bar = c("32", g["full"] * filled) + c("90", g["empty"] * (bw - filled))
        rate = (done / ((time.time() - bstart) / 60.0)) if (total and done and bstart and time.time() - bstart > 2) else 0
        eta = ((total - done) / rate * 60) if rate else 0
        lines.append("")
        lines.append(" %s %s %s %s" % (
            c("1", "Batch"), bar, c("1", "%d/%d" % (done, total)),
            c("36", "%5.1f%%" % (pct * 100))) +
            (c("90", "   %.0f/min   ETA %s" % (rate, fmt_dur(eta))) if rate and mode == "running" else ""))
        lines.append("")
        lines.append(" %s %s    %s %s    %s %s    %s %s" % (
            c("32", g["ok"]), c("1;32", "%d extracted" % ok),
            c("33", g["skip"]), c("33", "%d skipped" % skip),
            c("31", g["fail"]), c("1;31" if fail else "31", "%d failed" % fail),
            c("90", g["dot"]), c("90", "output: %d mp4 links" % out_n)))

        # active workers
        lines.append("")
        lines.append(" " + c("1;35", "Active workers") + c("90", "  (%d)" % len(active)))
        max_workers_rows = max(3, min(CFG.workers, (H - 18) // 2))
        active.sort(key=lambda a: a[2])
        for url, stg, t0 in active[:max_workers_rows]:
            lines.append("  %s %s %s %s" % (
                c("35", self.spin[(tick + len(url)) % len(self.spin)]),
                fit(short(url, W - 42), W - 42), fit(c("33", stg), 20), c("90", "%4.1fs" % (time.time() - t0))))
        if len(active) > max_workers_rows:
            lines.append(c("90", "  … and %d more" % (len(active) - max_workers_rows)))
        if not active:
            lines.append(c("90", "  idle"))

        # logs
        lines.append("")
        lines.append(" " + c("1;35", "Recent activity"))
        room = max(4, H - len(lines) - 4)
        colors = {"ok": "32", "skip": "33", "fail": "31", "info": "36", "warn": "33"}
        icon = {"ok": g["ok"], "skip": g["skip"], "fail": g["fail"], "info": g["info"], "warn": g["warn"]}
        for ts, kind, text in logs[-room:]:
            lines.append("  %s %s %s" % (c("90", datetime.fromtimestamp(ts).strftime("%H:%M:%S")),
                                         c(colors.get(kind, "0"), icon.get(kind, g["info"])), text))
        if not logs:
            lines.append(c("90", "  nothing yet"))

        # footer
        lines.append("")
        foot = " %s %s   %s %s   %s %s" % (
            c("90", "in:"), CFG.links, c("90", "out:"), CFG.out, c("90", "memory:"), "%s (%d done)" % (CFG.memory, mem_n))
        if inv:
            foot += c("33", "   %d invalid link(s) ignored" % inv)
        lines.append(foot)
        lines.append(c("90", " Ctrl+C to stop - progress is saved, nothing is lost"))
        return [fit(l, W) for l in lines[:max(5, H - 1)]]


# ==========================================================================
# Probe mode: debug a single page
# ==========================================================================
def probe(url):
    url = normalize_url(url)
    print("Probing %s\n" % url)
    if is_mp4_url(url):
        print("That's already a direct mp4 link.")
        return 0
    html, reason = fetch_page(url)
    if html is None:
        print("Could not load the page: %s" % reason)
        return 1
    print("Page loaded: %d bytes" % len(html))
    cands = collect_candidates(html, url)
    ranked = rank_candidates(cands)
    if not ranked:
        print("\nNo .mp4 URL anywhere in the page HTML.")
        if len(html) < 20000 or "__NEXT_DATA__" in html or "id=\"root\"" in html or "id=\"app\"" in html:
            print("This looks like a JavaScript-rendered page: the video link is probably loaded after the page")
            print("opens, so plain HTTP can't see it. Install yt-dlp (pip install yt-dlp) to use it as fallback,")
            print("or tell me what the browser DevTools > Network tab shows for the .mp4 request.")
        return 1
    print("\n%d candidate(s), best first:\n" % len(ranked))
    for i, c in enumerate(ranked, 1):
        flag = " (preview/thumbnail - ranked last)" if is_preview(c.url) else ""
        print(" %2d. [tier %d · %-9s · q=%-4d]%s\n     %s" % (i, c.tier, c.label, quality_score(c.url), flag, c.url))
    if CFG.verify:
        best = ranked[0]
        ok, why = verify_mp4(best.url, url)
        print("\nReachability of #1: %s" % ({True: "OK", False: "FAILED - " + why, None: "unknown - " + why}[ok]))
    return 0


# ==========================================================================
# Main
# ==========================================================================
def parse_args():
    p = argparse.ArgumentParser(
        description="Extract raw .mp4 links from the page links in links.txt.",
        formatter_class=argparse.ArgumentDefaultsHelpFormatter)
    p.add_argument("--links", default=LINKS_FILE, help="file with page URLs (comma / space / newline separated)")
    p.add_argument("--out", default=OUTPUT_FILE, help="file to write mp4 links to")
    p.add_argument("--memory", default=MEMORY_FILE, help="memory file (remembers done / failed links)")
    p.add_argument("-w", "--workers", type=int, default=MAX_SESSIONS, help="parallel workers")
    p.add_argument("--once", action="store_true", help="process the queue once, then exit (default: keep watching)")
    p.add_argument("--retry-failed", action="store_true", help="retry links that failed in earlier runs, even past the attempt limit")
    p.add_argument("--max-attempts", type=int, default=MAX_ATTEMPTS, help="runs a failing link is retried before being parked")
    p.add_argument("--reexport", action="store_true", help="rebuild the output file from memory.txt, then exit")
    p.add_argument("--probe", metavar="URL", help="debug one page: list every mp4 candidate and how it ranks")
    p.add_argument("--retries", type=int, default=2, help="extra tries for temporary network errors")
    p.add_argument("--timeout", type=int, default=20, help="network timeout in seconds")
    p.add_argument("--sep", choices=["newline", "comma"], default="newline", help="separator in the output file")
    p.add_argument("--no-verify", dest="verify", action="store_false", help="skip checking that the mp4 URL is reachable")
    p.add_argument("--max-verify", type=int, default=4, help="how many candidates to try verifying per page")
    p.add_argument("--no-ytdlp", dest="use_ytdlp", action="store_false", help="don't use yt-dlp as fallback")
    p.add_argument("--allow-m3u8", action="store_true", help="accept .m3u8 streams from yt-dlp when no mp4 exists")
    p.add_argument("--no-clipboard", dest="clipboard", action="store_false", help="don't watch the clipboard")
    p.add_argument("--ascii", action="store_true", help="plain ASCII symbols (old terminals)")
    p.add_argument("--plain", action="store_true", help="no dashboard, just log lines")
    a = p.parse_args()
    a.workers = max(1, min(a.workers, 64))
    return a


def main():
    global CFG
    CFG = parse_args()

    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

    if CFG.probe:
        sys.exit(probe(CFG.probe))

    for path in (CFG.links, CFG.memory, CFG.out):
        if not os.path.exists(path):
            open(path, "w", encoding="utf-8").close()

    mem = Memory(CFG.memory)
    out = Output(CFG.out, CFG.sep)

    if CFG.reexport:
        urls = list(dict.fromkeys(mem.done.values()))
        out.rewrite(urls)
        print("Rebuilt %s from memory: %d mp4 links." % (CFG.out, len(urls)))
        return

    if CFG.retry_failed:
        mem.fails.clear()

    S.output_count, S.memory_count = len(out.urls), len(mem.done)
    ui = UI()
    if sys.stdout.isatty() and not CFG.plain:
        ui.start()
    else:
        print("xxxfollow mp4 extractor - %d workers, watching %s" % (CFG.workers, CFG.links))

    if CFG.clipboard and not CFG.once:
        threading.Thread(target=clipboard_monitor, args=(mem,), daemon=True).start()
    else:
        S.clipboard = "off"

    tried = set()                           # links already attempted in THIS run (no hammering)
    exit_code = 0
    try:
        S.log("info", "ready - %d mp4 links on file, %d sources in memory" % (len(out.urls), len(mem.done)))
        while True:
            links, bad = read_links(CFG.links)
            S.invalid_links = bad
            pending, parked = [], 0
            for u in links:
                if u in tried or mem.is_done(u):
                    continue
                if mem.attempts(u) >= CFG.max_attempts:
                    parked += 1
                    continue
                pending.append(u)
            if parked and not getattr(main, "_parked_said", False):
                S.log("warn", "%d link(s) failed %d times before and are parked (use --retry-failed)"
                      % (parked, CFG.max_attempts))
                main._parked_said = True

            if pending:
                tried.update(pending)
                S.log("info", "batch started: %d link(s)" % len(pending))
                run_batch(pending, mem, out, CFG.workers)
                S.log("info", "batch finished")
                if CFG.once:
                    break
            else:
                if CFG.once:
                    S.log("info", "nothing to do - every link in %s is already done" % CFG.links)
                    break
                if sleep_or_stop(1.5):
                    break
    except KeyboardInterrupt:
        exit_code = 130
    finally:
        stop_event.set()
        ui.close()

    ok, skip, fail = S.session_ok, S.session_skip, S.session_fail
    print("")
    print("%s  extracted %d   skipped %d   failed %d   (%s)" % (
        "Interrupted." if exit_code else "Done.", ok, skip, fail, fmt_dur(time.time() - S.started)))
    print("mp4 links: %s (%d total)   memory: %s" % (CFG.out, len(out.urls), CFG.memory))
    if fail:
        print("Failed links are recorded in %s with the reason; run again to retry them." % CFG.memory)
    sys.stdout.flush()
    if exit_code:
        os._exit(exit_code)                 # don't wait for in-flight network calls
    sys.exit(0)


if __name__ == "__main__":
    main()