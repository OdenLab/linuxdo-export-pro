// ==UserScript==
// @name         Linux.do 帖子导出 Pro
// @namespace    https://linux.do/
// @version      3.0.1
// @author       OdenLab
// @license      MIT
// @homepageURL  https://github.com/OdenLab/linuxdo-export-pro
// @supportURL   https://github.com/OdenLab/linuxdo-export-pro/issues
// @downloadURL  https://raw.githubusercontent.com/OdenLab/linuxdo-export-pro/main/linuxdo-export-pro.user.js
// @updateURL    https://raw.githubusercontent.com/OdenLab/linuxdo-export-pro/main/linuxdo-export-pro.user.js
// @description  Linux.do 帖子离线导出。三套排版：原版经典（与 v2.1 原版导出完全一致）/ 现代卡片 / 纸质书页；导出时选择的样式与配色即首次打开时的样式。基于全站 481 楼实测结构深度适配 Linux.do（Discourse 2026）：完整支持 Boosts 贴贴气泡、新版 GitHub/通用 Onebox 预览卡、多选解决方案、图片网格、灯箱、引用跳楼、投票、剧透、脚注、表格、代码高亮、视频/音频、附件、本地时间、勾选框、系统小提示、密语、已删除帖、iOS App 标识等。SPA 无刷新切换帖子可连续导出；下载三重兜底（GM_download / 浏览器直下 / 手动保存 / 新标签打开）；任务可暂停、立即导出、随时取消，网络卡住也不会锁死面板。支持 Markdown、原生 .md、JSON、AI 文本（含原版格式）分片复制与下载。
// @match        https://linux.do/*
// @match        https://*.linux.do/*
// @run-at       document-idle
// @noframes
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_download
// @grant        GM_xmlhttpRequest
// @grant        GM_setClipboard
// @grant        GM_registerMenuCommand
// @connect      linux.do
// @connect      ldstatic.com
// @connect      *
// ==/UserScript==

(function () {
  'use strict';

  /* ==========================================================================
   * 0. 常量与配置
   * ======================================================================== */
  const VERSION = '3.0.1';
  const CFG_KEY = 'ld_export_pro_v6_cfg';
  const LEGACY_V5_KEY = 'ld_export_pro_v5_cfg';
  const FAB_KEYS = { mobile: 'ld_export_pro_v6_fab_m', desktop: 'ld_export_pro_v6_fab_d' };
  const STYLES = ['classic', 'modern', 'paper'];
  const STYLE_NAMES = { classic: '原版经典', modern: '现代卡片', paper: '纸质书页' };

  const DEFAULT_CONFIG = {
    // 范围与筛选
    rangeMode: 'all',
    startPost: 1,
    endPost: 999999,
    onlyOP: false,
    onlyWithImages: false,
    onlyWithCode: false,
    onlySolved: false,
    skipSmallActions: true,
    skipDeleted: false,
    minLikes: 0,
    minLength: 0,
    filterUsers: '',
    includeKeywords: '',
    excludeKeywords: '',
    keywordRegex: false,

    // HTML 排版
    exportStyle: 'classic', // classic | modern | paper
    exportTheme: 'auto', // auto | light | dark
    readerFontSize: 16,
    readerWidth: 'normal', // narrow | normal | wide
    codeHighlight: true,
    includeReactions: true,
    includeBoosts: true,
    includePolls: true,
    includeReplyLinks: true,
    includeReplyTree: true,
    includeSolutionBox: true,
    includeSignatures: false,

    // 图片
    offlineMode: true,
    offlineEmojis: true,
    offlineAvatars: true,
    imageQuality: 'optimized', // optimized | original
    compressImages: false,
    compressMaxWidth: 1600,
    compressQuality: 0.82,
    mediaConcurrency: 4,
    mediaTimeout: 30,

    // 文本 / AI
    aiFormat: 'markdown', // markdown | txt | xml | classic
    aiUseRaw: true,
    aiIncludeHeader: true,
    aiIncludeMeta: true,
    aiIncludeImages: true,
    aiIncludeQuotes: true,
    aiIncludeCode: true,
    aiIncludePolls: true,
    aiIncludeBoosts: true,
    aiChunkSize: 0,
    aiMaxPosts: 0,

    // 下载
    downloadMode: 'auto', // auto | gm | anchor
    filenameTemplate: '{title}_{id}',

    // 面板
    uiTheme: 'auto',
    activeTab: 'export',
  };

  const REACTION_MAP = {
    heart: '❤️', '+1': '👍', thumbsup: '👍', '-1': '👎', thumbsdown: '👎', laughing: '😆', joy: '😂',
    rofl: '🤣', open_mouth: '😮', astonished: '😲', clap: '👏', confetti_ball: '🎊', tada: '🎉', hugs: '🤗',
    distorted_face: '🫠', melting_face: '🫠', thinking: '🤔', fire: '🔥', rocket: '🚀', eyes: '👀', 100: '💯',
    cry: '😢', sob: '😭', pray: '🙏', star_struck: '🤩', heart_eyes: '😍', smile: '😄', grinning: '😀',
    slightly_smiling_face: '🙂', upside_down_face: '🙃', rage: '😡', angry: '😠', scream: '😱', sweat_smile: '😅',
    sweat: '😓', ok_hand: '👌', muscle: '💪', raised_hands: '🙌', star: '⭐', sparkles: '✨', white_check_mark: '✅',
    x: '❌', bulb: '💡', point_up: '☝️', cat: '🐱', dog: '🐶', doge: '🐶', partying_face: '🥳', face_with_monocle: '🧐',
    tieba_087: '滑稽', bili_057: '吃瓜',
  };

  const ACTION_CODE_MAP = {
    'closed.enabled': '关闭了话题', 'closed.disabled': '重新打开了话题',
    'autoclosed.enabled': '话题已自动关闭', 'autoclosed.disabled': '话题已自动打开',
    'archived.enabled': '归档了话题', 'archived.disabled': '取消归档',
    'pinned.enabled': '置顶了话题', 'pinned.disabled': '取消置顶',
    'pinned_globally.enabled': '全站置顶了话题', 'pinned_globally.disabled': '取消全站置顶',
    'banner.enabled': '设为横幅', 'banner.disabled': '取消横幅',
    'visible.enabled': '公开了话题', 'visible.disabled': '隐藏了话题',
    split_topic: '拆分了话题', invited_user: '邀请了用户', invited_group: '邀请了群组',
    user_left: '离开了对话', removed_user: '移除了用户', removed_group: '移除了群组',
    public_topic: '将话题设为公开', open_topic: '将话题转为公开', private_topic: '转为私信',
    autobumped: '话题被自动顶起', forwarded: '转发了邮件', category_changed: '更改了分类', tags_changed: '更改了标签',
  };

  function gmGet(key, fallback) {
    try {
      if (typeof GM_getValue === 'function') {
        const v = GM_getValue(key, undefined);
        if (v !== undefined) return v;
      }
    } catch (_) {}
    try {
      const s = localStorage.getItem(key);
      return s ? JSON.parse(s) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function gmSet(key, val) {
    try {
      if (typeof GM_setValue === 'function') {
        GM_setValue(key, val);
        return;
      }
    } catch (_) {}
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function migrateLegacyConfig() {
    const out = {};
    const v5 = gmGet(LEGACY_V5_KEY, null);
    if (v5 && typeof v5 === 'object') {
      for (const k of Object.keys(v5)) {
        if (k in DEFAULT_CONFIG && !['exportStyle', 'readerFontSize', 'activeTab', 'endPost'].includes(k)) out[k] = v5[k];
      }
      if (v5.exportStyle === 'paper') out.exportStyle = 'paper';
      else if (v5.exportStyle === 'modern') out.exportStyle = 'modern';
      return out;
    }
    // v2.x 原版独立键
    const g = (k) => gmGet(k, undefined);
    if (g('ld_export_offline') !== undefined) out.offlineMode = !!g('ld_export_offline');
    if (g('ld_export_concurrency') !== undefined) out.mediaConcurrency = Math.max(1, Math.min(8, parseInt(g('ld_export_concurrency'), 10) || 4));
    if (g('ld_export_range_mode') !== undefined) out.rangeMode = g('ld_export_range_mode') === 'range' ? 'range' : 'all';
    if (g('ld_export_range_start') !== undefined) out.startPost = parseInt(g('ld_export_range_start'), 10) || 1;
    if (g('ld_export_range_end') !== undefined) out.endPost = parseInt(g('ld_export_range_end'), 10) || 999999;
    if (g('ld_export_html_theme') !== undefined) out.exportTheme = ['auto', 'light', 'dark'].includes(g('ld_export_html_theme')) ? g('ld_export_html_theme') : 'auto';
    if (g('ld_export_filter_only_op') !== undefined) out.onlyOP = !!g('ld_export_filter_only_op');
    if (g('ld_export_filter_only_img') !== undefined) out.onlyWithImages = !!g('ld_export_filter_only_img');
    if (g('ld_export_filter_users') !== undefined) out.filterUsers = String(g('ld_export_filter_users') || '');
    if (g('ld_export_filter_include') !== undefined) out.includeKeywords = String(g('ld_export_filter_include') || '');
    if (g('ld_export_filter_exclude') !== undefined) out.excludeKeywords = String(g('ld_export_filter_exclude') || '');
    if (g('ld_export_filter_minlen') !== undefined) out.minLength = parseInt(g('ld_export_filter_minlen'), 10) || 0;
    return out;
  }

  function loadConfig() {
    let saved = gmGet(CFG_KEY, null);
    if (!saved || typeof saved !== 'object') saved = migrateLegacyConfig();
    const cfg = { ...DEFAULT_CONFIG, ...saved };
    if (!STYLES.includes(cfg.exportStyle)) cfg.exportStyle = 'classic';
    if (!['auto', 'light', 'dark'].includes(cfg.exportTheme)) cfg.exportTheme = 'auto';
    if (!['narrow', 'normal', 'wide'].includes(cfg.readerWidth)) cfg.readerWidth = 'normal';
    return cfg;
  }

  let CONFIG = loadConfig();
  let saveTimer = null;
  function saveConfig() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => gmSet(CFG_KEY, CONFIG), 120);
  }

  /* ==========================================================================
   * 1. 通用工具
   * ======================================================================== */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function parseTopicIdFromUrl(urlStr) {
    const str = String(urlStr || location.href);
    let path = str;
    try {
      path = new URL(str, location.origin).pathname;
    } catch (_) {}
    const m = path.match(/^\/t\/(?:[^/]+\/)?(\d+)(?:\/\d+)?\/?$/) || path.match(/^\/t\/(?:[^/]+\/)?(\d+)(?:\/|$)/);
    return m ? m[1] : null;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeXml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function safeJsonForScript(obj) {
    return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  }

  function sanitizeFilename(name, maxLen = 90) {
    const cleaned = String(name || 'linuxdo-topic')
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[._ ]+|[._ ]+$/g, '');
    return (cleaned || 'linuxdo-topic').slice(0, maxLen);
  }

  function buildFilename(meta, ext, suffix = '') {
    const pad = (n) => String(n).padStart(2, '0');
    const d = new Date();
    const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    const time = `${pad(d.getHours())}${pad(d.getMinutes())}`;
    const tpl = String(CONFIG.filenameTemplate || '{title}_{id}');
    const base = tpl
      .replace(/\{title\}/g, sanitizeFilename(meta.title || 'topic', 70))
      .replace(/\{id\}/g, String(meta.id || ''))
      .replace(/\{date\}/g, date)
      .replace(/\{time\}/g, time)
      .replace(/\{style\}/g, STYLE_NAMES[CONFIG.exportStyle] || '')
      .replace(/\{op\}/g, sanitizeFilename(meta.opUsername || '', 30));
    return `${sanitizeFilename(base, 120)}${suffix}.${ext}`;
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function formatCount(n) {
    const v = Number(n) || 0;
    if (v >= 10000) return `${(v / 10000).toFixed(v >= 100000 ? 0 : 1)}万`;
    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
    return String(v);
  }

  function toAbs(url, base) {
    if (!url) return '';
    const s = String(url).trim();
    if (!s || /^(data:|blob:|javascript:|mailto:|tel:|#)/i.test(s)) return s;
    if (s.startsWith('//')) return 'https:' + s;
    try {
      return new URL(s, base || location.origin).href;
    } catch (_) {
      return s;
    }
  }

  function isImageUrl(u) {
    return /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic|ico)(\?|#|$)/i.test(String(u || '')) || /\/(uploads|optimized|original)\//i.test(String(u || ''));
  }

  function guessMime(url) {
    const m = String(url || '').toLowerCase().match(/\.([a-z0-9]+)(?:\?|#|$)/);
    const ext = m ? m[1] : '';
    return (
      { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif', ico: 'image/x-icon' }[ext] ||
      'image/png'
    );
  }

  function normalizeTags(rawTags) {
    if (!Array.isArray(rawTags)) return [];
    return rawTags
      .map((t) => {
        if (!t) return '';
        if (typeof t === 'string') return t.trim();
        if (typeof t === 'object') return String(t.name || t.slug || t.text || '').trim();
        return String(t).trim();
      })
      .filter(Boolean);
  }

  function normalizeListInput(s) {
    return String(s || '')
      .split(/[\s,，;；]+/g)
      .map((x) => x.trim())
      .filter(Boolean);
  }

  function clampInt(n, min, max, fallback) {
    const x = parseInt(String(n), 10);
    if (Number.isNaN(x)) return fallback;
    return Math.max(min, Math.min(max, x));
  }

  function estimateTokens(text) {
    const s = String(text || '');
    let cjk = 0;
    let other = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if ((c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3400 && c <= 0x4dbf) || (c >= 0x3000 && c <= 0x303f) || (c >= 0xff00 && c <= 0xffef)) cjk++;
      else other++;
    }
    return Math.ceil(cjk * 0.72 + other * 0.27);
  }

  function splitTextIntoChunks(text, maxChars) {
    const full = String(text || '');
    const limit = Number(maxChars) || 0;
    if (!limit || full.length <= limit) return [full];
    const chunks = [];
    let cursor = 0;
    while (cursor < full.length) {
      if (cursor + limit >= full.length) {
        chunks.push(full.slice(cursor));
        break;
      }
      let cut = full.lastIndexOf('\n\n', cursor + limit);
      if (cut <= cursor + Math.floor(limit * 0.45)) cut = full.lastIndexOf('\n', cursor + limit);
      if (cut <= cursor + Math.floor(limit * 0.3)) cut = cursor + limit;
      chunks.push(full.slice(cursor, cut).trimEnd());
      cursor = cut;
      while (cursor < full.length && (full[cursor] === '\n' || full[cursor] === '\r')) cursor++;
    }
    return chunks.filter(Boolean);
  }

  function getPostLikeCount(post) {
    if (!post) return 0;
    let likes = 0;
    if (Array.isArray(post.actions_summary)) {
      const a = post.actions_summary.find((x) => x && x.id === 2);
      if (a && typeof a.count === 'number') likes = a.count;
    }
    if (typeof post.like_count === 'number') likes = Math.max(likes, post.like_count);
    if (typeof post.reaction_users_count === 'number') likes = Math.max(likes, post.reaction_users_count);
    if (Array.isArray(post.reactions)) {
      likes = Math.max(likes, post.reactions.reduce((acc, r) => acc + (Number(r.count) || 0), 0));
    }
    return likes;
  }

  function isEmojiImgElement(img) {
    if (!img) return false;
    const cls = (img.getAttribute('class') || '').toLowerCase();
    const src = (img.getAttribute('src') || '').toLowerCase();
    if (/\b(emoji|twemoji)\b/.test(cls)) return true;
    if (/\/images\/emoji\//.test(src)) return true;
    if (/\/uploads\/default\/original\/.*\/(bili|lark|tieba|xhs|qq|wx|doge)_/i.test(src)) return true;
    const w = parseInt(img.getAttribute('width') || '0', 10);
    const hgt = parseInt(img.getAttribute('height') || '0', 10);
    if (w > 0 && hgt > 0 && w <= 32 && hgt <= 32 && !img.closest('.lightbox-wrapper,.onebox,aside.onebox')) return true;
    return false;
  }

  function postHasContentImage(cooked) {
    if (!cooked) return false;
    if (/class="[^"]*lightbox-wrapper/i.test(cooked)) return true;
    const tags = String(cooked).match(/<img\b[^>]*>/gi) || [];
    for (const tag of tags) {
      if (/class="[^"]*(?:emoji|twemoji|avatar|site-icon)/i.test(tag)) continue;
      if (/\/images\/emoji\//i.test(tag)) continue;
      return true;
    }
    return false;
  }

  function postHasCode(cooked, raw) {
    if (cooked && /<pre\b/i.test(cooked)) return true;
    if (raw && /```/.test(raw)) return true;
    return false;
  }

  function stripHtmlToPlainText(html) {
    if (!html) return '';
    return String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  function decodeEntities(str) {
    const el = INERT_DOC.createElement('textarea');
    el.innerHTML = str || '';
    return el.value;
  }

  // 惰性文档：解析 cooked 时不会触发任何图片/资源加载
  const INERT_DOC = typeof document !== 'undefined' && document.implementation ? document.implementation.createHTMLDocument('ld-export') : null;
  function parseInert(html) {
    const d = INERT_DOC.createElement('div');
    d.innerHTML = html || '';
    return d;
  }

  function isMobileLayout() {
    const cls = document.documentElement.className || '';
    if (cls.includes('mobile-view')) return true;
    return window.innerWidth <= 720;
  }

  function detectHostDarkMode() {
    if (CONFIG.uiTheme === 'dark') return true;
    if (CONFIG.uiTheme === 'light') return false;
    try {
      const setup = document.getElementById('data-discourse-setup');
      const flag = setup && setup.getAttribute('data-color-scheme-is-dark');
      if (flag === 'true') return true;
      if (flag === 'false') {
        // 仍可能使用自动深色方案
        if (!document.querySelector('link.dark-scheme[media="(prefers-color-scheme: dark)"]')) return false;
      }
      const sec = getComputedStyle(document.documentElement).getPropertyValue('--secondary').trim();
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(sec)) {
        const hex = sec.slice(1);
        const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
        const r = parseInt(full.slice(0, 2), 16);
        const g = parseInt(full.slice(2, 4), 16);
        const b = parseInt(full.slice(4, 6), 16);
        return 0.299 * r + 0.587 * g + 0.114 * b < 128;
      }
      const bg = getComputedStyle(document.body).backgroundColor;
      const m = bg && bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (m && (m[4] === undefined || parseFloat(m[4]) > 0.2)) return 0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3] < 128;
    } catch (_) {}
    return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  /* ==========================================================================
   * 2. 任务控制器（暂停 / 继续 / 立即导出 / 取消 —— 任何卡死的请求都可被打断）
   * ======================================================================== */
  class CancelError extends Error {
    constructor() {
      super('USER_CANCELLED');
      this.name = 'CancelError';
    }
  }

  let TASK_SEQ = 0;
  function createTask(kind, label) {
    const t = {
      id: ++TASK_SEQ,
      kind,
      label,
      paused: false,
      finishNow: false,
      cancelled: false,
      lastBeat: Date.now(),
      _waiters: [],
      _cancelFns: new Set(),
    };
    t.cancelPromise = new Promise((_, rej) => {
      t._reject = rej;
    });
    t.cancelPromise.catch(() => {});
    t.beat = () => {
      t.lastBeat = Date.now();
    };
    t.onCancel = (fn) => t._cancelFns.add(fn);
    t.offCancel = (fn) => t._cancelFns.delete(fn);
    t.resume = () => {
      t.paused = false;
      t._waiters.splice(0).forEach((f) => f());
    };
    t.pause = () => {
      t.paused = true;
    };
    t.finish = () => {
      t.finishNow = true;
      t.resume();
    };
    t.cancel = () => {
      if (t.cancelled) return;
      t.cancelled = true;
      t._cancelFns.forEach((fn) => {
        try {
          fn();
        } catch (_) {}
      });
      t._reject(new CancelError());
      t.resume();
    };
    t.checkpoint = async () => {
      if (t.cancelled) throw new CancelError();
      while (t.paused && !t.cancelled && !t.finishNow) {
        await new Promise((r) => t._waiters.push(r));
      }
      if (t.cancelled) throw new CancelError();
    };
    t.race = (p, ms, label2) => {
      let timer = null;
      const arr = [p, t.cancelPromise];
      if (ms) {
        arr.push(
          new Promise((_, rej) => {
            timer = setTimeout(() => rej(new Error(`${label2 || '请求'}超时`)), ms);
          })
        );
      }
      return Promise.race(arr).finally(() => timer && clearTimeout(timer));
    };
    t.sleep = (ms) => t.race(sleep(ms));
    return t;
  }

  /* ==========================================================================
   * 3. 网络层（超时 + 退避重试 + 可取消）
   * ======================================================================== */
  function csrfToken() {
    const m = document.querySelector('meta[name="csrf-token"]');
    return m ? m.getAttribute('content') : '';
  }

  async function fetchWithTimeout(url, opts, ms, task) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    const onCancel = () => ctrl.abort();
    if (task) task.onCancel(onCancel);
    try {
      const p = fetch(url, { ...opts, signal: ctrl.signal });
      return await (task ? task.race(p) : p);
    } catch (e) {
      if (task && task.cancelled) throw new CancelError();
      if (e && e.name === 'AbortError') throw new Error('请求超时');
      throw e;
    } finally {
      clearTimeout(timer);
      if (task) task.offCancel(onCancel);
    }
  }

  async function fetchJson(url, task, { retries = 4, onRetry = null, timeout = 30000 } = {}) {
    let attempt = 0;
    for (;;) {
      await task.checkpoint();
      let res;
      try {
        const headers = { Accept: 'application/json, text/javascript, */*; q=0.01', 'X-Requested-With': 'XMLHttpRequest' };
        const csrf = csrfToken();
        if (csrf) headers['X-CSRF-Token'] = csrf;
        res = await fetchWithTimeout(url, { credentials: 'include', headers }, timeout, task);
      } catch (e) {
        if (e instanceof CancelError) throw e;
        if (attempt < retries) {
          attempt++;
          const w = Math.min(15, 2 ** attempt);
          if (onRetry) onRetry('网络异常', w, attempt, retries);
          await task.sleep(w * 1000);
          continue;
        }
        throw e;
      }
      task.beat();
      if (res.ok) return await task.race(res.json(), timeout, '解析');
      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        attempt++;
        let w = parseInt(res.headers.get('Retry-After') || '0', 10);
        if (!w || Number.isNaN(w)) w = Math.min(20, 2 ** attempt);
        if (onRetry) onRetry(`HTTP ${res.status}`, w, attempt, retries);
        await task.sleep(w * 1000);
        continue;
      }
      let detail = '';
      try {
        const j = await res.json();
        if (j && Array.isArray(j.errors) && j.errors.length) detail = `：${j.errors[0]}`;
      } catch (_) {}
      throw new Error(`请求失败 HTTP ${res.status}${detail}`);
    }
  }

  function gmFetchBlob(url, ms) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('GM_xmlhttpRequest 不可用'));
        return;
      }
      let done = false;
      const guard = setTimeout(() => {
        if (!done) {
          done = true;
          reject(new Error('GM 请求超时（若弹出跨域授权请允许）'));
        }
      }, ms + 1500);
      try {
        GM_xmlhttpRequest({
          method: 'GET',
          url,
          responseType: 'blob',
          timeout: ms,
          onload: (resp) => {
            if (done) return;
            done = true;
            clearTimeout(guard);
            if (resp.status >= 200 && resp.status < 300 && resp.response) resolve(resp.response);
            else reject(new Error(`GM HTTP ${resp.status}`));
          },
          onerror: () => {
            if (done) return;
            done = true;
            clearTimeout(guard);
            reject(new Error('GM 网络错误'));
          },
          ontimeout: () => {
            if (done) return;
            done = true;
            clearTimeout(guard);
            reject(new Error('GM 超时'));
          },
        });
      } catch (e) {
        done = true;
        clearTimeout(guard);
        reject(e);
      }
    });
  }

  /* ==========================================================================
   * 4. 帖子数据采集
   * ======================================================================== */
  const STATE = {
    topicId: null,
    topicCache: new Map(),
    categories: null,
    task: null,
    panelOpen: false,
    chunkList: [],
    chunkIndex: 0,
    outputs: [],
  };

  function loadCategoriesFromPreloaded() {
    if (STATE.categories) return STATE.categories;
    const map = new Map();
    try {
      const preEl = document.getElementById('data-preloaded');
      if (preEl) {
        const outer = JSON.parse(preEl.getAttribute('data-preloaded') || '{}');
        if (outer.site) {
          const site = typeof outer.site === 'string' ? JSON.parse(outer.site) : outer.site;
          for (const c of site.categories || []) {
            if (c && c.id != null) {
              map.set(Number(c.id), {
                id: Number(c.id),
                name: c.name || '',
                color: c.color || '',
                textColor: c.text_color || '',
                parentId: c.parent_category_id ? Number(c.parent_category_id) : null,
              });
            }
          }
        }
      }
    } catch (_) {}
    STATE.categories = map;
    return map;
  }

  async function resolveCategory(categoryId, task) {
    const map = loadCategoriesFromPreloaded();
    const id = Number(categoryId);
    if (!id) return { name: '', color: '', textColor: '' };
    if (!map.has(id)) {
      try {
        const j = await fetchJson(`${location.origin}/c/${id}/show.json`, task, { retries: 0, timeout: 8000 });
        const c = j && j.category;
        if (c) {
          map.set(id, { id, name: c.name || '', color: c.color || '', textColor: c.text_color || '', parentId: c.parent_category_id ? Number(c.parent_category_id) : null });
          if (c.parent_category_id && !map.has(Number(c.parent_category_id))) {
            try {
              const pj = await fetchJson(`${location.origin}/c/${c.parent_category_id}/show.json`, task, { retries: 0, timeout: 8000 });
              const pc = pj && pj.category;
              if (pc) map.set(Number(pc.id), { id: Number(pc.id), name: pc.name || '', color: pc.color || '', textColor: pc.text_color || '', parentId: null });
            } catch (e) {
              if (e instanceof CancelError) throw e;
            }
          }
        }
      } catch (e) {
        if (e instanceof CancelError) throw e;
      }
    }
    const cat = map.get(id);
    if (cat) {
      const parent = cat.parentId && map.get(cat.parentId);
      return { name: parent ? `${parent.name} / ${cat.name}` : cat.name, color: cat.color, textColor: cat.textColor };
    }
    const badge = document.querySelector('#topic-title .badge-category__name, .topic-category .badge-category__name');
    return { name: badge ? badge.textContent.trim() : '', color: '', textColor: '' };
  }

  async function fetchFullTopicData(topicId, task, { forceRefresh = false, onProgress = null } = {}) {
    if (!forceRefresh && STATE.topicCache.has(topicId)) {
      const c = STATE.topicCache.get(topicId);
      if (Date.now() - c.fetchedAt < 10 * 60 * 1000) return c;
    }
    const origin = location.origin;
    const report = (text, pct) => onProgress && onProgress(text, pct);
    report('正在读取帖子信息…', 3);

    const topicJson = await fetchJson(`${origin}/t/${topicId}.json`, task, {
      onRetry: (st, sec, a, r) => report(`读取受限（${st}），${sec}s 后重试 ${a}/${r}`, 3),
    });

    let allIds = topicJson.post_stream && Array.isArray(topicJson.post_stream.stream) ? topicJson.post_stream.stream.slice() : [];
    if (allIds.length < (Number(topicJson.posts_count) || 0)) {
      try {
        const extra = await fetchJson(`${origin}/t/${topicId}/post_ids.json?post_number=0&limit=99999`, task, { retries: 2 });
        if (extra && Array.isArray(extra.post_ids) && extra.post_ids.length) allIds = Array.from(new Set([...allIds, ...extra.post_ids]));
      } catch (e) {
        if (e instanceof CancelError) throw e;
      }
    }

    const postsMap = new Map();
    for (const p of (topicJson.post_stream && topicJson.post_stream.posts) || []) {
      if (p && p.id != null) postsMap.set(p.id, p);
    }
    const missing = allIds.filter((id) => !postsMap.has(id));
    const CHUNK = 100;
    const batches = [];
    for (let i = 0; i < missing.length; i += CHUNK) batches.push(missing.slice(i, i + CHUNK));
    let done = 0;
    let next = 0;
    const total = allIds.length || postsMap.size;

    async function worker() {
      while (next < batches.length) {
        await task.checkpoint();
        if (task.finishNow) break;
        const idx = next++;
        const q = batches[idx].map((id) => `post_ids[]=${encodeURIComponent(id)}`).join('&');
        const data = await fetchJson(`${origin}/t/${topicId}/posts.json?${q}&include_raw=true&include_suggested=false`, task, {
          onRetry: (st, sec, a, r) => report(`第 ${idx + 1}/${batches.length} 批受限（${st}），${sec}s 后重试 ${a}/${r}`, 8 + (done / Math.max(1, batches.length)) * 86),
        });
        for (const p of (data && data.post_stream && data.post_stream.posts) || []) {
          if (p && p.id != null) postsMap.set(p.id, p);
        }
        done++;
        task.beat();
        report(`已获取 ${postsMap.size} / ${total} 楼`, 8 + (done / Math.max(1, batches.length)) * 86);
      }
    }
    if (batches.length) await Promise.all(Array.from({ length: Math.min(2, batches.length) }, () => worker()));

    const acceptedMap = new Map();
    const acceptedAnswers = Array.isArray(topicJson.accepted_answers) ? topicJson.accepted_answers : [];
    for (const a of acceptedAnswers) if (a && a.post_number != null) acceptedMap.set(Number(a.post_number), a);
    if (topicJson.accepted_answer && topicJson.accepted_answer.post_number) acceptedMap.set(Number(topicJson.accepted_answer.post_number), topicJson.accepted_answer);

    const posts = Array.from(postsMap.values())
      .map((p) => (!p.accepted_answer && acceptedMap.has(Number(p.post_number)) ? { ...p, accepted_answer: true } : p))
      .sort((a, b) => (Number(a.post_number) || 0) - (Number(b.post_number) || 0));

    const details = topicJson.details || {};
    const createdBy = details.created_by || {};
    const opUsername = createdBy.username || (posts[0] && posts[0].username) || '';
    const cat = await resolveCategory(topicJson.category_id, task);
    const title = topicJson.title || document.title.replace(/\s*-\s*LINUX DO.*$/i, '').trim() || `Topic ${topicId}`;

    const meta = {
      id: String(topicJson.id || topicId),
      title,
      slug: topicJson.slug || 'topic',
      url: `${origin}/t/${topicJson.slug || 'topic'}/${topicJson.id || topicId}`,
      categoryId: topicJson.category_id,
      categoryName: cat.name,
      categoryColor: cat.color,
      categoryTextColor: cat.textColor,
      tags: normalizeTags(topicJson.tags),
      createdAt: topicJson.created_at || (posts[0] && posts[0].created_at) || '',
      lastPostedAt: topicJson.last_posted_at || '',
      views: Number(topicJson.views) || 0,
      likeCount: Number(topicJson.like_count) || 0,
      postsCount: Number(topicJson.posts_count) || posts.length,
      participantCount: Number(topicJson.participant_count) || 0,
      wordCount: Number(topicJson.word_count) || 0,
      closed: !!topicJson.closed,
      archived: !!topicJson.archived,
      pinned: !!(topicJson.pinned || topicJson.pinned_globally),
      sharedIssueCount: Number(topicJson.shared_issue_count) || 0,
      opUsername,
      opName: createdBy.name || '',
      opAvatarTemplate: createdBy.avatar_template || (posts[0] && posts[0].avatar_template) || '',
      participants: (details.participants || []).map((u) => ({ username: u.username, name: u.name || '', avatarTemplate: u.avatar_template || '', count: Number(u.post_count) || 0 })),
      acceptedAnswers: Array.from(acceptedMap.values()).map((a) => ({
        postNumber: Number(a.post_number) || 0,
        username: a.username || '',
        name: a.name || '',
        snippet: stripHtmlToPlainText(a.excerpt || a.cooked || '').slice(0, 80),
      })),
      hasAcceptedAnswer: !!(topicJson.has_accepted_answer || acceptedMap.size || posts.some((p) => p.accepted_answer)),
      exportedAt: new Date().toISOString(),
    };

    const record = { meta, posts, partial: task.finishNow && done < batches.length, fetchedAt: Date.now() };
    if (!record.partial) STATE.topicCache.set(topicId, record);
    report(`读取完成，共 ${posts.length} 楼`, 100);
    return record;
  }

  async function fetchFullNativeMarkdown(topicId, task, onProgress) {
    const origin = location.origin;
    const pages = [];
    for (let page = 1; page <= 100; page++) {
      await task.checkpoint();
      if (task.finishNow) break;
      const url = page === 1 ? `${origin}/t/topic/${topicId}.md` : `${origin}/t/topic/${topicId}.md?page=${page}`;
      if (onProgress) onProgress(`正在拉取原生 Markdown 第 ${page} 页…`, Math.min(94, page * 8));
      const res = await fetchWithTimeout(url, { credentials: 'include', headers: { Accept: 'text/markdown, text/plain, */*' } }, 30000, task);
      if (res.status === 404 && page > 1) break;
      if (!res.ok) {
        if (page === 1) throw new Error(`原生 .md 请求失败 HTTP ${res.status}`);
        break;
      }
      const text = await task.race(res.text());
      if (!text || /^\s*<!DOCTYPE html/i.test(text)) {
        if (page === 1) throw new Error('该帖子未返回 Markdown 内容');
        break;
      }
      pages.push(text.trim());
      const m = text.match(/\*\*Posts on this page:\*\*\s*(\d+)/i);
      const count = m ? parseInt(m[1], 10) : 0;
      if (!count || count < 20) break;
      await task.sleep(200);
    }
    return pages.join('\n\n---\n\n');
  }

  /* ==========================================================================
   * 5. 楼层筛选
   * ======================================================================== */
  function filterPosts(posts, meta, cfg) {
    if (!Array.isArray(posts)) return [];
    const opLower = String((meta && meta.opUsername) || '').toLowerCase();
    const userSet = new Set(normalizeListInput(cfg.filterUsers).map((u) => u.replace(/^@/, '').toLowerCase()));
    const makeMatcher = (raw) => {
      const s = String(raw || '').trim();
      if (!s) return null;
      if (cfg.keywordRegex) {
        try {
          const re = new RegExp(s, 'i');
          return (t) => re.test(t);
        } catch (_) {
          return null;
        }
      }
      const terms = normalizeListInput(s).map((x) => x.toLowerCase());
      return (t) => {
        const low = t.toLowerCase();
        return terms.some((k) => low.includes(k));
      };
    };
    const inc = makeMatcher(cfg.includeKeywords);
    const exc = makeMatcher(cfg.excludeKeywords);
    const startN = Math.max(1, parseInt(cfg.startPost, 10) || 1);
    const endN = Math.max(startN, parseInt(cfg.endPost, 10) || 999999);
    const minLikes = Math.max(0, parseInt(cfg.minLikes, 10) || 0);
    const minLen = Math.max(0, parseInt(cfg.minLength, 10) || 0);

    return posts.filter((p) => {
      if (!p) return false;
      const num = Number(p.post_number) || 0;
      if (cfg.skipSmallActions && Number(p.post_type) === 3) return false;
      if (cfg.skipDeleted && (p.deleted_at || p.user_deleted)) return false;
      if (cfg.rangeMode === 'range' && (num < startN || num > endN)) return false;
      const u = String(p.username || '').toLowerCase();
      if (cfg.onlyOP && opLower && u !== opLower) return false;
      if (userSet.size && !userSet.has(u)) return false;
      if (cfg.onlySolved && !p.accepted_answer) return false;
      if (cfg.onlyWithImages && !postHasContentImage(p.cooked)) return false;
      if (cfg.onlyWithCode && !postHasCode(p.cooked, p.raw)) return false;
      if (minLikes > 0 && getPostLikeCount(p) < minLikes) return false;
      if (minLen > 0 || inc || exc) {
        const plain = stripHtmlToPlainText(p.cooked || p.raw || '');
        if (minLen > 0 && plain.replace(/\s+/g, '').length < minLen) return false;
        if (inc && !inc(plain)) return false;
        if (exc && exc(plain)) return false;
      }
      return true;
    });
  }

  function buildFilterSummary(cfg, meta) {
    const parts = [];
    parts.push(cfg.rangeMode === 'range' ? `范围=${cfg.startPost}-${cfg.endPost}` : '范围=全部');
    if (cfg.onlyOP) parts.push(`只楼主=@${meta.opUsername || 'OP'}`);
    if (cfg.onlyWithImages) parts.push('只含图');
    if (String(cfg.filterUsers || '').trim()) parts.push(`用户=${String(cfg.filterUsers).trim()}`);
    if (String(cfg.includeKeywords || '').trim()) parts.push(`包含=${String(cfg.includeKeywords).trim()}`);
    if (String(cfg.excludeKeywords || '').trim()) parts.push(`排除=${String(cfg.excludeKeywords).trim()}`);
    if ((parseInt(cfg.minLength, 10) || 0) > 0) parts.push(`最短=${cfg.minLength}`);
    if (cfg.onlySolved) parts.push('只解决方案');
    if (cfg.onlyWithCode) parts.push('只含代码');
    if ((parseInt(cfg.minLikes, 10) || 0) > 0) parts.push(`赞≥${cfg.minLikes}`);
    return parts.join('；');
  }

  /* ==========================================================================
   * 6. 媒体下载（同源 fetch → GM 兜底 → 超时跳过，绝不卡死）
   * ======================================================================== */
  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.readAsDataURL(blob);
    });
  }

  async function compressBlobIfNeeded(blob, cfg, isSmall) {
    if (!cfg.compressImages || isSmall || !blob) return blob;
    const type = String(blob.type || '').toLowerCase();
    if (!/^image\/(jpeg|jpg|png|webp)$/.test(type) || blob.size < 80 * 1024) return blob;
    try {
      const bitmap = await createImageBitmap(blob);
      const maxW = Number(cfg.compressMaxWidth) || 1600;
      const scale = bitmap.width > maxW ? maxW / bitmap.width : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      if (bitmap.close) bitmap.close();
      const out = await new Promise((r) => canvas.toBlob(r, 'image/webp', Number(cfg.compressQuality) || 0.82));
      return out && out.size < blob.size * 0.92 ? out : blob;
    } catch (_) {
      return blob;
    }
  }

  async function fetchAssetAsDataUrl(url, cfg, task, isSmall) {
    const ms = Math.max(8, Number(cfg.mediaTimeout) || 30) * 1000;
    let blob = null;
    let sameOrigin = false;
    try {
      sameOrigin = new URL(url).origin === location.origin;
    } catch (_) {}
    try {
      const res = await fetchWithTimeout(url, { credentials: sameOrigin ? 'include' : 'omit', mode: 'cors', cache: 'force-cache' }, ms, task);
      if (res.ok) blob = await task.race(res.blob(), ms, '图片');
    } catch (e) {
      if (e instanceof CancelError) throw e;
    }
    if (!blob || !blob.size) blob = await task.race(gmFetchBlob(url, ms), ms + 3000, '图片');
    if (!blob.type || /octet-stream|text\/plain/i.test(blob.type)) blob = new Blob([blob], { type: guessMime(url) });
    const raw = blob.size;
    const finalBlob = await compressBlobIfNeeded(blob, cfg, isSmall);
    const dataUrl = await blobToDataUrl(finalBlob);
    return { dataUrl, saved: Math.max(0, raw - finalBlob.size) };
  }

  // items: Map<url, {small:boolean}>
  async function downloadAssets(items, cfg, task, onProgress) {
    const map = new Map();
    const list = Array.from(items.entries()).filter(([u]) => /^https?:/i.test(u));
    const stats = { total: list.length, ok: 0, fail: 0, savedBytes: 0, skipped: 0 };
    if (!list.length) return { map, stats };
    let idx = 0;
    let doneCount = 0;
    const conc = Math.max(1, Math.min(8, parseInt(cfg.mediaConcurrency, 10) || 4));
    async function worker() {
      while (idx < list.length) {
        await task.checkpoint();
        if (task.finishNow) break;
        const [url, info] = list[idx++];
        try {
          const r = await fetchAssetAsDataUrl(url, cfg, task, info && info.small);
          if (r.dataUrl && r.dataUrl.startsWith('data:')) {
            map.set(url, r.dataUrl);
            stats.ok++;
            stats.savedBytes += r.saved;
          } else stats.fail++;
        } catch (e) {
          if (e instanceof CancelError) throw e;
          stats.fail++;
        } finally {
          doneCount++;
          task.beat();
          if (onProgress) onProgress({ ...stats, done: doneCount, pct: (doneCount / list.length) * 100 });
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(conc, list.length) }, () => worker()));
    stats.skipped = list.length - doneCount;
    return { map, stats };
  }

  function avatarUrlFromTemplate(tpl, size = 96) {
    if (!tpl) return '';
    return toAbs(String(tpl).replace(/\{size\}/g, String(size)));
  }

  /* ==========================================================================
   * 7. 文本导出：Markdown / TXT / XML / 原版 AI 文本 / JSON / 资源清单
   * ======================================================================== */
  function cookedHtmlToMarkdownText(html, opts = {}) {
    if (!html) return '';
    const root = parseInert(html);
    root.querySelectorAll('div[style*="-9999px"], .lightbox-wrapper .meta, button, .codeblock-buttons, .copy-codeblocks, .quote-controls, a.anchor, svg').forEach((n) => n.remove());

    function kids(node) {
      return Array.from(node.childNodes).map(walk).join('');
    }
    function walk(node) {
      if (!node) return '';
      if (node.nodeType === 3) return node.nodeValue || '';
      if (node.nodeType !== 1) return '';
      const tag = node.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'noscript') return '';
      if (tag === 'br') return '\n';
      if (tag === 'hr') return '\n---\n';
      if (tag === 'img') {
        if (isEmojiImgElement(node)) return node.getAttribute('alt') || node.getAttribute('title') || '';
        if (node.classList.contains('avatar') || node.classList.contains('site-icon')) return '';
        if (opts.includeImages === false) return '';
        const a = node.closest('a.lightbox');
        const src = (a && a.getAttribute('href')) || node.getAttribute('src') || '';
        const alt = (node.getAttribute('alt') || '').trim() || 'image';
        return src ? ` ![${alt}](${toAbs(src)}) ` : '';
      }
      if (tag === 'iframe') {
        const src = toAbs(node.getAttribute('src') || '');
        return src ? `\n[嵌入内容](${src})\n` : '';
      }
      if (tag === 'video' || tag === 'audio') {
        const src = toAbs(node.getAttribute('src') || (node.querySelector('source') && node.querySelector('source').getAttribute('src')) || '');
        return src ? `\n[${tag === 'video' ? '视频' : '音频'}](${src})\n` : '';
      }
      if (node.classList.contains('video-placeholder-container')) {
        const src = toAbs(node.getAttribute('data-video-src') || '');
        return src ? `\n[视频](${src})\n` : '';
      }
      if (tag === 'pre') {
        if (opts.includeCode === false) return '\n[代码块已省略]\n';
        const codeEl = node.querySelector('code');
        const cls = (codeEl && codeEl.getAttribute('class')) || '';
        const lang = (cls.match(/lang(?:uage)?-([a-z0-9_+#-]+)/i) || [])[1] || '';
        const text = (codeEl ? codeEl.textContent : node.textContent) || '';
        return `\n\`\`\`${lang === 'auto' ? '' : lang}\n${text.replace(/\n$/, '')}\n\`\`\`\n\n`;
      }
      if (tag === 'code') return `\`${node.textContent || ''}\``;
      if (tag === 'aside' && node.classList.contains('quote')) {
        if (opts.includeQuotes === false) return '';
        const who = node.getAttribute('data-username') || '';
        const pn = node.getAttribute('data-post') || '';
        const bq = node.querySelector('blockquote');
        const inner = (bq ? kids(bq) : kids(node)).trim();
        if (!inner) return '';
        const head = who ? `> **@${who}${pn ? ` #${pn}` : ''}：**\n` : '';
        return '\n' + head + inner.split('\n').map((l) => `> ${l}`).join('\n') + '\n\n';
      }
      if (tag === 'aside' && node.classList.contains('onebox')) {
        const link = node.querySelector('header a, h3 a, a');
        const href = toAbs((node.getAttribute('data-onebox-src') || (link && link.getAttribute('href')) || '').trim());
        const title = ((node.querySelector('h3, h4') || link || {}).textContent || '').trim();
        return href ? `\n[${title || href}](${href})\n\n` : '';
      }
      if (tag === 'blockquote') {
        if (opts.includeQuotes === false) return '';
        const inner = kids(node).trim();
        return inner ? '\n' + inner.split('\n').map((l) => `> ${l}`).join('\n') + '\n\n' : '';
      }
      if (tag === 'a') {
        const href = toAbs(node.getAttribute('href') || '');
        const text = kids(node).trim();
        if (node.classList.contains('mention')) return text;
        if (!href || href.startsWith('javascript:') || href.startsWith('#')) return text;
        if (node.querySelector('img') && text.includes('![')) return text;
        if (!text || text === href) return href;
        return `[${text}](${href})`;
      }
      if (/^h[1-6]$/.test(tag)) {
        const inner = kids(node).trim();
        return inner ? `\n${'#'.repeat(Math.min(6, parseInt(tag[1], 10) + 1))} ${inner}\n\n` : '';
      }
      if (tag === 'li') {
        const box = node.querySelector('.chcklst-box');
        const mark = box ? (box.classList.contains('checked') || /check/.test(box.className) && !/square-o/.test(box.className) ? '[x] ' : '[ ] ') : '';
        const inner = kids(node).trim();
        return inner ? `- ${mark}${inner}\n` : '';
      }
      if (node.classList && node.classList.contains('chcklst-box')) return '';
      if (tag === 'ul' || tag === 'ol') return `\n${kids(node)}\n`;
      if (tag === 'del' || tag === 's') return `~~${kids(node)}~~`;
      if (tag === 'strong' || tag === 'b') {
        const t = kids(node);
        return t.trim() ? `**${t}**` : t;
      }
      if (tag === 'em' || tag === 'i') {
        const t = kids(node);
        return t.trim() ? `*${t}*` : t;
      }
      if (node.classList && (node.classList.contains('spoiler') || node.classList.contains('spoiled'))) return `[剧透]${kids(node)}[/剧透]`;
      if (tag === 'summary') {
        const inner = kids(node).trim();
        return inner ? `【折叠】${inner}\n` : '';
      }
      if (tag === 'table') {
        const rows = Array.from(node.querySelectorAll('tr'));
        if (!rows.length) return '';
        const md = rows.map((tr) => `| ${Array.from(tr.querySelectorAll('th,td')).map((c) => walk(c).replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim()).join(' | ')} |`);
        const cols = rows[0].querySelectorAll('th,td').length || 1;
        md.splice(1, 0, `| ${Array(cols).fill('---').join(' | ')} |`);
        return `\n${md.join('\n')}\n\n`;
      }
      if (['p', 'div', 'section', 'article', 'details', 'aside', 'figure'].includes(tag)) {
        const inner = kids(node).trim();
        return inner ? `${inner}\n\n` : '';
      }
      return kids(node);
    }
    return walk(root).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // 原版 v2 的 AI 文本序列化（保持输出格式完全一致）
  function cookedToAiTextClassic(cookedHtml, opts) {
    const { includeImages, includeQuotes } = opts;
    const root = parseInert(cookedHtml || '');
    function serialize(node, inPre = false) {
      if (!node) return '';
      if (node.nodeType === 3) return node.nodeValue || '';
      if (node.nodeType !== 1) return '';
      const el = node;
      const tag = el.tagName.toLowerCase();
      if (tag === 'br') return '\n';
      if (tag === 'img') {
        if (!includeImages) return '';
        const src = el.getAttribute('src') || el.getAttribute('data-src') || '';
        const full = toAbs(src);
        if (!full) return '';
        return `\n[图片] ${full}\n`;
      }
      if (tag === 'a') {
        const hasImg = el.querySelector('img');
        const href = el.getAttribute('href') || '';
        if (hasImg) return Array.from(el.childNodes).map((c) => serialize(c, inPre)).join('');
        const text = Array.from(el.childNodes).map((c) => serialize(c, inPre)).join('').trim();
        const link = toAbs(href);
        if (!link) return text;
        if (!text) return link;
        if (text === link) return text;
        return `${text}（${link}）`;
      }
      if (tag === 'pre') {
        const codeEl = el.querySelector('code');
        const langClass = (codeEl && codeEl.getAttribute('class')) || '';
        const lang = (langClass.match(/lang(?:uage)?-([a-z0-9_+-]+)/i) || [])[1] || '';
        const code = (codeEl ? codeEl.textContent : el.textContent) || '';
        return `\n\`\`\`${lang}\n${code.replace(/\n+$/g, '')}\n\`\`\`\n\n`;
      }
      if (tag === 'code') {
        if (inPre) return el.textContent || '';
        const t = (el.textContent || '').replace(/\n/g, ' ');
        return t ? `\`${t}\`` : '';
      }
      if (tag === 'blockquote') {
        if (!includeQuotes) {
          const inner = (el.textContent || '').trim();
          return inner ? '\n(引用已省略)\n' : '';
        }
        const inner = Array.from(el.childNodes).map((c) => serialize(c, inPre)).join('');
        return `\n【引用开始】\n${inner.trim()}\n【引用结束】\n\n`;
      }
      if (/^h[1-6]$/.test(tag)) {
        const inner = (el.textContent || '').trim();
        return inner ? `\n${inner}\n\n` : '';
      }
      if (tag === 'li') {
        const inner = Array.from(el.childNodes).map((c) => serialize(c, inPre)).join('').trim();
        return inner ? `- ${inner}\n` : '';
      }
      if (tag === 'ul' || tag === 'ol') return `\n${Array.from(el.childNodes).map((c) => serialize(c, inPre)).join('')}\n`;
      if (tag === 'p') {
        const inner = Array.from(el.childNodes).map((c) => serialize(c, inPre)).join('').trim();
        return inner ? `${inner}\n\n` : '\n';
      }
      const nextInPre = inPre || tag === 'pre';
      return Array.from(el.childNodes).map((c) => serialize(c, nextInPre)).join('');
    }
    let text = Array.from(root.childNodes).map((n) => serialize(n, false)).join('');
    text = decodeEntities(text);
    text = text.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return text;
  }

  function formatPollsToText(polls) {
    if (!Array.isArray(polls) || !polls.length) return '';
    return polls
      .map((poll) => {
        const voters = Number(poll.voters) || 0;
        const opts = (poll.options || [])
          .map((o) => {
            const v = Number(o.votes) || 0;
            return `  - ${stripHtmlToPlainText(o.html || '')}: ${v} 票 (${voters > 0 ? Math.round((v / voters) * 100) : 0}%)`;
          })
          .join('\n');
        return `【投票：${poll.title || poll.name || '投票'}（共 ${voters} 人）】\n${opts}`;
      })
      .join('\n\n');
  }

  function formatReactionsSummary(post) {
    if (!Array.isArray(post.reactions) || !post.reactions.length) return '';
    return post.reactions.map((r) => `${REACTION_MAP[r.id] || `:${r.id}:`}×${r.count}`).join(' ');
  }
  function normalizeBoostItem(b) {
    if (!b || typeof b !== 'object') return null;
    const u = b.user && typeof b.user === 'object' ? b.user : b;
    const username = u.username || b.username || '';
    const name = u.name || b.name || username || '匿名';
    const avatarTemplate = u.avatar_template || b.avatar_template || '';
    const cooked = typeof b.cooked === 'string' && b.cooked.trim() ? b.cooked.trim() : '';
    const raw = typeof b.raw === 'string' && b.raw.trim()
      ? b.raw.trim()
      : typeof b.content === 'string' && b.content.trim()
      ? b.content.trim()
      : '';
    const plain = raw || stripHtmlToPlainText(cooked);
    if (!plain && !cooked) return null;
    return { id: b.id || '', username, name, avatarTemplate, cooked, plain, createdAt: b.created_at || '' };
  }

  function formatBoostsToText(boosts) {
    if (!Array.isArray(boosts) || !boosts.length) return '';
    const items = boosts.map(normalizeBoostItem).filter(Boolean);
    if (!items.length) return '';
    return `【Boosts 贴贴 (${items.length})】\n` + items.map((it) => `  - @${it.username || it.name}: ${it.plain}`).join('\n');
  }


  function formatReplyLabel(post) {
    if (!post || !post.reply_to_post_number) return '';
    const ru = post.reply_to_user;
    const name = ru ? ru.name || ru.username || '' : '';
    return name ? `回复 #${post.reply_to_post_number} ${name}` : `回复 #${post.reply_to_post_number}`;
  }

  function postBodyText(p, cfg) {
    if (Number(p.post_type) === 3) return `（系统：${ACTION_CODE_MAP[p.action_code] || p.action_code || '操作'}）`;
    if (cfg.aiUseRaw && typeof p.raw === 'string' && p.raw.trim()) return p.raw.trim();
    return cookedHtmlToMarkdownText(p.cooked, { includeImages: cfg.aiIncludeImages, includeQuotes: cfg.aiIncludeQuotes, includeCode: cfg.aiIncludeCode });
  }

  function buildClassicAiText(meta, posts, cfg) {
    const summary = buildFilterSummary(cfg, meta);
    const head = cfg.aiIncludeHeader
      ? [
          `【主题】${meta.title}`,
          `【链接】${meta.url}`,
          `【主题ID】${meta.id}`,
          `【楼主】@${meta.opUsername || ''}`,
          `【导出时间】${new Date().toLocaleString('zh-CN')}`,
          `【过滤/范围】${summary || '无'}`,
          `【楼层数】${posts.length}`,
          `—— 正文开始 ——\n`,
        ].join('\n')
      : '';
    const blocks = [];
    const maxPosts = parseInt(cfg.aiMaxPosts, 10) || 0;
    let n = 0;
    for (const p of posts) {
      n++;
      if (maxPosts > 0 && n > maxPosts) break;
      const createdAt = p.created_at ? new Date(p.created_at).toLocaleString('zh-CN') : '';
      const replyInfo = p.reply_to_post_number ? `\n- 回复[${p.reply_to_post_number}楼]` : '';
      const body = cookedToAiTextClassic(p.cooked || '', { includeImages: !!cfg.aiIncludeImages, includeQuotes: !!cfg.aiIncludeQuotes });
      const one = [`[${p.post_number}楼] ${p.name ? `${p.name}（${p.username}）` : p.username}${createdAt ? `  ${createdAt}` : ''}`, replyInfo || '', body || '']
        .filter(Boolean)
        .join('\n');
      blocks.push(one.trim());
    }
    return head + blocks.join('\n\n');
  }

  function buildAiExportText(meta, postsIn, cfg) {
    const format = cfg.aiFormat || 'markdown';
    const maxPosts = parseInt(cfg.aiMaxPosts, 10) || 0;
    const posts = maxPosts > 0 ? postsIn.slice(0, maxPosts) : postsIn;
    if (format === 'classic') return buildClassicAiText(meta, postsIn, cfg);
    const lines = [];
    const opL = String(meta.opUsername || '').toLowerCase();

    if (format === 'xml') {
      lines.push(`<topic id="${escapeXml(meta.id)}" url="${escapeXml(meta.url)}">`);
      if (cfg.aiIncludeHeader) {
        lines.push(`  <title>${escapeXml(meta.title)}</title>`);
        if (meta.categoryName) lines.push(`  <category>${escapeXml(meta.categoryName)}</category>`);
        if (meta.tags.length) lines.push(`  <tags>${escapeXml(meta.tags.join(', '))}</tags>`);
        lines.push(`  <author>${escapeXml(meta.opUsername)}</author>`);
        lines.push(`  <stats posts="${posts.length}" total_posts="${meta.postsCount}" views="${meta.views}" likes="${meta.likeCount}" solutions="${meta.acceptedAnswers.length}" />`);
      }
      lines.push('  <posts>');
      for (const p of posts) {
        const pollTxt = cfg.aiIncludePolls ? formatPollsToText(p.polls) : '';
        const boostTxt = cfg.aiIncludeBoosts ? formatBoostsToText(p.boosts) : '';
        const body = [postBodyText(p, cfg), pollTxt, boostTxt].filter(Boolean).join('\n\n');
        const attrs = [
          `number="${p.post_number}"`,
          `author="${escapeXml(p.username || '')}"`,
          String(p.username || '').toLowerCase() === opL ? 'is_op="true"' : '',
          p.accepted_answer ? 'solved="true"' : '',
          p.reply_to_post_number ? `reply_to="${p.reply_to_post_number}"` : '',
          `likes="${getPostLikeCount(p)}"`,
          `created_at="${escapeXml(formatDateTime(p.created_at))}"`,
        ]
          .filter(Boolean)
          .join(' ');
        lines.push(`    <post ${attrs}>`);
        lines.push(`<![CDATA[\n${body.replace(/\]\]>/g, ']]]]><![CDATA[>')}\n]]>`);
        lines.push('    </post>');
      }
      lines.push('  </posts>', '</topic>');
      return lines.join('\n');
    }

    if (format === 'txt') {
      if (cfg.aiIncludeHeader) {
        lines.push(`标题：${meta.title}`, `链接：${meta.url}`);
        if (meta.categoryName) lines.push(`分类：${meta.categoryName}`);
        if (meta.tags.length) lines.push(`标签：${meta.tags.join(', ')}`);
        lines.push(`楼主：@${meta.opUsername} | 楼层：${posts.length}/${meta.postsCount} | 浏览：${meta.views}`);
        if (meta.acceptedAnswers.length) lines.push(`解决方案：${meta.acceptedAnswers.map((a) => `#${a.postNumber}`).join(', ')}`);
        lines.push('='.repeat(60), '');
      }
      for (const p of posts) {
        const tags = [];
        if (String(p.username || '').toLowerCase() === opL) tags.push('楼主');
        if (p.accepted_answer) tags.push('解决方案');
        const rep = formatReplyLabel(p);
        if (rep) tags.push(rep);
        const likes = getPostLikeCount(p);
        const react = formatReactionsSummary(p);
        const metaPart = cfg.aiIncludeMeta ? ` | ${formatDateTime(p.created_at)}${likes ? ` | 赞:${likes}` : ''}${react ? ` | ${react}` : ''}` : '';
        lines.push(`[#${p.post_number}] @${p.username}${tags.length ? ` (${tags.join(' · ')})` : ''}${metaPart}`);
        lines.push(postBodyText(p, cfg));
        const pollTxt = cfg.aiIncludePolls ? formatPollsToText(p.polls) : '';
        if (pollTxt) lines.push('\n' + pollTxt);
        const boostTxt = cfg.aiIncludeBoosts ? formatBoostsToText(p.boosts) : '';
        if (boostTxt) lines.push('\n' + boostTxt);
        lines.push('\n' + '-'.repeat(40) + '\n');
      }
      return lines.join('\n').trim();
    }

    if (cfg.aiIncludeHeader) {
      lines.push(`# ${meta.title}`, '');
      lines.push(`- **原文**：${meta.url}`);
      if (meta.categoryName) lines.push(`- **分类**：${meta.categoryName}`);
      if (meta.tags.length) lines.push(`- **标签**：${meta.tags.map((t) => `\`${t}\``).join(' ')}`);
      lines.push(`- **楼主**：@${meta.opUsername} · **楼层**：${posts.length} / ${meta.postsCount} · **浏览**：${meta.views} · **赞**：${meta.likeCount}`);
      if (meta.acceptedAnswers.length) lines.push(`- **已采纳解决方案 (${meta.acceptedAnswers.length})**：${meta.acceptedAnswers.map((a) => `#${a.postNumber} @${a.username}`).join('、')}`);
      lines.push('', '---', '');
    }
    for (const p of posts) {
      const badges = [];
      if (String(p.username || '').toLowerCase() === opL) badges.push('`楼主`');
      if (p.accepted_answer) badges.push('`✓ 解决方案`');
      const rep = formatReplyLabel(p);
      if (rep) badges.push(`↩ ${rep}`);
      lines.push(`### [#${p.post_number}] @${p.username} ${badges.join(' ')}`.trim());
      if (cfg.aiIncludeMeta) {
        const likes = getPostLikeCount(p);
        const sub = [formatDateTime(p.created_at), likes ? `❤️ ${likes}` : '', formatReactionsSummary(p)].filter(Boolean).join(' · ');
        if (sub) lines.push(`> ${sub}`);
      }
      lines.push('', postBodyText(p, cfg));
      const pollTxt = cfg.aiIncludePolls ? formatPollsToText(p.polls) : '';
      if (pollTxt) lines.push('', pollTxt);
      const boostTxt = cfg.aiIncludeBoosts ? formatBoostsToText(p.boosts) : '';
      if (boostTxt) lines.push('', boostTxt);
      lines.push('', '---', '');
    }
    return lines.join('\n').trim();
  }

  function extractTopicResources(meta, posts) {
    const linksMap = new Map();
    const images = new Set();
    const codeBlocks = [];
    for (const p of posts) {
      if (!p.cooked) continue;
      const root = parseInert(p.cooked);
      root.querySelectorAll('a[href]').forEach((a) => {
        const href = toAbs(a.getAttribute('href') || '');
        if (!/^https?:/.test(href)) return;
        if (/^https?:\/\/(?:[^/]*\.)?linux\.do\/(u|t|tag|tags|c|uploads|badges|g)\//i.test(href)) return;
        if (a.classList.contains('lightbox') || a.classList.contains('mention') || a.classList.contains('hashtag-cooked')) return;
        if (!linksMap.has(href)) linksMap.set(href, { url: href, text: (a.textContent || '').trim().slice(0, 80) || href, postNumber: p.post_number });
      });
      root.querySelectorAll('img').forEach((img) => {
        if (isEmojiImgElement(img) || img.classList.contains('avatar') || img.classList.contains('site-icon')) return;
        const a = img.closest('a.lightbox');
        const src = toAbs((a && a.getAttribute('href')) || img.getAttribute('src') || '');
        if (/^https?:/.test(src)) images.add(src);
      });
      root.querySelectorAll('pre').forEach((pre) => {
        const c = pre.querySelector('code');
        const cls = (c && c.getAttribute('class')) || '';
        const lang = (cls.match(/lang(?:uage)?-([a-z0-9_+#-]+)/i) || [])[1] || '';
        const text = (c ? c.textContent : pre.textContent) || '';
        if (text.trim()) codeBlocks.push({ postNumber: p.post_number, username: p.username, lang: lang === 'auto' ? '' : lang, code: text.trim() });
      });
    }
    const links = Array.from(linksMap.values());
    const repo = links.filter((l) => /github\.com|gitlab\.com|gitee\.com|huggingface\.co/i.test(l.url));
    const other = links.filter((l) => !/github\.com|gitlab\.com|gitee\.com|huggingface\.co/i.test(l.url));
    const md = [];
    md.push(`# 链接与代码汇总：${meta.title}`, `> 原帖：${meta.url} · 范围：${posts.length} 楼`, '');
    md.push(`## 仓库 / 模型链接 (${repo.length})`, repo.length ? repo.map((l) => `- [#${l.postNumber}] [${l.text}](${l.url})`).join('\n') : '- 无', '');
    md.push(`## 其他外链 (${other.length})`, other.length ? other.map((l) => `- [#${l.postNumber}] [${l.text}](${l.url})`).join('\n') : '- 无', '');
    md.push(`## 图片地址 (${images.size})`, images.size ? Array.from(images).map((u, i) => `${i + 1}. ${u}`).join('\n') : '- 无', '');
    md.push(`## 代码块 (${codeBlocks.length})`);
    codeBlocks.forEach((b, i) => {
      md.push(`### #${i + 1}（第 ${b.postNumber} 楼 · @${b.username}）`, `\`\`\`${b.lang}\n${b.code}\n\`\`\``, '');
    });
    return { markdown: md.join('\n'), counts: { links: links.length, images: images.size, code: codeBlocks.length } };
  }

  function buildJsonExport(meta, posts) {
    return JSON.stringify(
      {
        generator: `Linux.do Export Pro v${VERSION}`,
        exported_at: meta.exportedAt,
        topic: meta,
        posts: posts.map((p) => ({
          id: p.id,
          post_number: p.post_number,
          post_type: p.post_type,
          action_code: p.action_code || null,
          username: p.username,
          name: p.name || '',
          user_title: p.user_title || '',
          created_at: p.created_at,
          updated_at: p.updated_at,
          reply_to_post_number: p.reply_to_post_number || null,
          reply_to_user: p.reply_to_user ? { username: p.reply_to_user.username, name: p.reply_to_user.name } : null,
          accepted_answer: !!p.accepted_answer,
          likes: getPostLikeCount(p),
          reactions: p.reactions || [],
          boosts: p.boosts || [],
          polls: p.polls || [],
          raw: typeof p.raw === 'string' ? p.raw : null,
          cooked: p.cooked || '',
        })),
      },
      null,
      2
    );
  }

  /* ==========================================================================
   * 8. 原版经典样式（与 v2.1.0 原版导出 HTML 完全一致）
   *    唯一行为修正：主题记忆按「每次导出」独立保存，保证首次打开 = 导出时所选
   * ======================================================================== */
  function collectClassicAssets(posts, cfg) {
    const items = new Map();
    for (const p of posts) {
      const root = parseInert(p.cooked || '');
      root.querySelectorAll('img').forEach((img) => {
        const plan = planImage(img, cfg || {});
        if (plan.kind === 'emoji' && cfg && !cfg.offlineEmojis) return;
        if (plan.kind === 'avatar' && cfg && !cfg.offlineAvatars) return;
        if (/^https?:/.test(plan.url)) {
          items.set(plan.url, { small: plan.kind === 'emoji' || plan.kind === 'avatar' || plan.kind === 'icon' });
        }
      });
      if (!cfg || cfg.offlineAvatars) {
        if (p.avatar_template) {
          const av = avatarUrlFromTemplate(p.avatar_template, 96);
          if (/^https?:/.test(av)) items.set(av, { small: true });
        }
        if (p.reply_to_user && p.reply_to_user.avatar_template) {
          const rav = avatarUrlFromTemplate(p.reply_to_user.avatar_template, 48);
          if (/^https?:/.test(rav)) items.set(rav, { small: true });
        }
      }
      if ((!cfg || cfg.includeBoosts) && Array.isArray(p.boosts)) {
        for (const rawB of p.boosts) {
          const b = normalizeBoostItem(rawB);
          if (!b) continue;
          if ((!cfg || cfg.offlineAvatars) && b.avatarTemplate) {
            const bav = avatarUrlFromTemplate(b.avatarTemplate, 48);
            if (/^https?:/.test(bav)) items.set(bav, { small: true });
          }
          if ((!cfg || cfg.offlineEmojis) && b.cooked) {
            const br = parseInert(b.cooked);
            br.querySelectorAll('img').forEach((im) => {
              const s = toAbs(im.getAttribute('src') || '');
              if (/^https?:/.test(s)) items.set(s, { small: true });
            });
          }
        }
      }
      if ((!cfg || cfg.includePolls) && Array.isArray(p.polls)) {
        for (const pl of p.polls) {
          for (const opt of pl.options || []) {
            if (!opt || !opt.html || !/<img/i.test(opt.html)) continue;
            const pr = parseInert(opt.html);
            pr.querySelectorAll('img').forEach((im) => {
              const isEm = isEmojiImgElement(im);
              if (isEm && cfg && !cfg.offlineEmojis) return;
              const s = toAbs(im.getAttribute('src') || im.getAttribute('data-src') || '');
              if (/^https?:/.test(s)) items.set(s, { small: isEm });
            });
          }
        }
      }
      if (cfg && cfg.includeSignatures) {
        const sig = p.user_signature || (p.user_custom_fields && p.user_custom_fields.signature_cooked) || '';
        if (sig && /<img/i.test(sig)) {
          const sr = parseInert(sig);
          sr.querySelectorAll('img').forEach((im) => {
            const s = toAbs(im.getAttribute('src') || im.getAttribute('data-src') || '');
            if (/^https?:/.test(s)) items.set(s, { small: true });
          });
        }
      }
    }
    return items;
  }

  function processPostHtmlClassic(rawHtml, imgMap, offline, cfg, post, topicId, exportedSet) {
    const div = parseInert(rawHtml || '');
    const doc = div.ownerDocument || INERT_DOC;
    const pn = Number(post && post.post_number) || 0;
    const pref = `p${pn}-`;

    div.querySelectorAll('div[style*="-9999px"], .codeblock-buttons, .copy-codeblocks, .quote-controls, .cooked-selection-barrier, a.anchor, .lightbox-wrapper .meta, script, style, noscript, .spoiler-blurred-placeholder').forEach((n) => n.remove());

    // 雪碧图图标在离线文件中无法显示：移除避免空方块，其余内联 SVG 限尺寸
    div.querySelectorAll('svg').forEach((svg) => {
      const use = svg.querySelector('use');
      const href = use ? use.getAttribute('href') || use.getAttribute('xlink:href') || '' : '';
      if (use && (href.startsWith('#') || href.includes('svg-sprite'))) svg.remove();
      else {
        svg.setAttribute('width', svg.getAttribute('width') || '16');
        svg.setAttribute('height', svg.getAttribute('height') || '16');
        svg.classList.add('ld-svg');
      }
    });

    // id 加楼层前缀，防止脚注/标题锚点跨楼冲突
    div.querySelectorAll('[id]').forEach((el) => {
      el.id = pref + el.id;
    });

    // 链接绝对化 + 同帖链接跳楼
    div.querySelectorAll('a[href]').forEach((a) => {
      const raw = a.getAttribute('href') || '';
      if (!raw) return;
      if (raw.startsWith('#')) {
        if (raw.length > 1) a.setAttribute('href', `#${pref}${raw.slice(1)}`);
        return;
      }
      if (/^javascript:/i.test(raw)) {
        a.removeAttribute('href');
        return;
      }
      const abs = toAbs(raw);
      a.setAttribute('href', abs);
      if (topicId && exportedSet) {
        const m = abs.match(/^https?:\/\/(?:[^/]*\.)?linux\.do\/t\/(?:[^/?#]+\/)?(\d+)(?:\/(\d+))?/i);
        if (m && m[1] === String(topicId) && exportedSet.has(Number(m[2] || 1))) {
          a.setAttribute('data-jump', String(Number(m[2] || 1)));
        }
      }
      if (!a.classList.contains('lightbox')) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
      if (a.classList.contains('mention')) a.setAttribute('title', `用户 ${a.textContent.trim()}`);
    });

    // iframe 嵌入（B 站 / YouTube / Vimeo / 其他）→ 离线卡片
    div.querySelectorAll('iframe').forEach((f) => {
      const src = toAbs(f.getAttribute('src') || f.getAttribute('data-src') || '');
      if (!src) {
        f.remove();
        return;
      }
      f.replaceWith(makeEmbedCard(doc, src, f.getAttribute('title') || '', '嵌入视频 / 页面'));
    });

    // Discourse 视频占位 & video/audio
    div.querySelectorAll('.video-placeholder-container').forEach((box) => {
      const src = toAbs(box.getAttribute('data-video-src') || '');
      if (!src) return;
      const wrap = doc.createElement('div');
      wrap.className = 'ld-video';
      const v = doc.createElement('video');
      v.setAttribute('controls', '');
      v.setAttribute('preload', 'metadata');
      v.setAttribute('playsinline', '');
      v.setAttribute('src', src);
      const link = doc.createElement('a');
      link.className = 'ld-video-link';
      link.href = src;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = '视频需联网播放 · 在新标签打开 ↗';
      wrap.appendChild(v);
      wrap.appendChild(link);
      box.replaceWith(wrap);
    });
    div.querySelectorAll('video, audio').forEach((m) => {
      if (m.getAttribute('src')) m.setAttribute('src', toAbs(m.getAttribute('src')));
      m.querySelectorAll('source[src]').forEach((s) => s.setAttribute('src', toAbs(s.getAttribute('src'))));
      m.setAttribute('controls', '');
      m.setAttribute('preload', 'metadata');
      if (m.tagName.toLowerCase() === 'video' && !m.closest('.ld-video')) {
        const wrap = doc.createElement('div');
        wrap.className = 'ld-video';
        m.parentNode.insertBefore(wrap, m);
        wrap.appendChild(m);
      }
    });
    div.querySelectorAll('.lazy-video-container, .youtube-onebox').forEach((box) => box.classList.add('ld-vcard'));

    // 表格横向滚动包裹
    div.querySelectorAll('table').forEach((t) => {
      const p = t.parentElement;
      if (p && p.classList.contains('md-table')) {
        p.classList.add('ld-table-wrap');
        return;
      }
      const wrap = doc.createElement('div');
      wrap.className = 'ld-table-wrap';
      t.parentNode.insertBefore(wrap, t);
      wrap.appendChild(t);
    });

    // 代码语言标签
    div.querySelectorAll('pre').forEach((pre) => {
      const code = pre.querySelector('code');
      const cls = (code && code.getAttribute('class')) || pre.getAttribute('class') || '';
      let lang = (cls.match(/lang(?:uage)?-([a-z0-9_+#.-]+)/i) || [])[1] || '';
      if (/^(auto|nohighlight|plaintext)$/i.test(lang)) lang = lang.toLowerCase() === 'plaintext' ? 'text' : '';
      if (pre.classList.contains('onebox')) pre.setAttribute('data-onebox', '1');
      if (lang) pre.setAttribute('data-lang', lang);
    });

    // 剧透、本地时间、勾选框、图片网格、引用跳楼、Onebox
    div.querySelectorAll('.spoiler, .spoiled, .spoiler-blurred').forEach((sp) => {
      sp.classList.add('ld-spoiler');
      sp.setAttribute('title', '点击展开 / 隐藏剧透');
    });
    div.querySelectorAll('.discourse-local-date').forEach((el) => {
      const date = el.getAttribute('data-date') || '';
      const time = el.getAttribute('data-time') || '';
      const tz = el.getAttribute('data-timezone') || '';
      let d = new Date((el.textContent || '').trim());
      if (Number.isNaN(d.getTime()) && date) d = new Date(`${date}T${time || '00:00:00'}`);
      el.textContent = Number.isNaN(d.getTime()) ? `${date}${time ? ' ' + time : ''}` : time ? formatDateTime(d) : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      el.classList.add('ld-date');
      if (tz) el.setAttribute('title', tz);
    });
    div.querySelectorAll('.chcklst-box').forEach((box) => {
      const ck = box.classList.contains('checked') || /check-square|fa-check/.test(box.className);
      box.setAttribute('data-ck', ck ? '1' : '0');
      box.textContent = '';
    });
    div.querySelectorAll('.d-image-grid').forEach((g) => g.classList.add('ld-grid'));
    div.querySelectorAll('aside.quote').forEach((q) => {
      const t = q.getAttribute('data-topic');
      const n = Number(q.getAttribute('data-post') || 0);
      if ((!t || t === String(topicId)) && n && exportedSet && exportedSet.has(n)) {
        q.setAttribute('data-quote-post', String(n));
        const ti = q.querySelector('.title');
        if (ti) ti.setAttribute('title', `点击跳转到第 ${n} 楼`);
      }
      if (t && topicId && t !== String(topicId)) q.classList.add('ld-quote-ext');
    });
    div.querySelectorAll('aside.onebox').forEach((o) => o.classList.add('ld-onebox'));

    // 投票：用 API 实时票数替换静态投票占位
    const usedPolls = new Set();
    if (cfg && cfg.includePolls && post && Array.isArray(post.polls) && post.polls.length) {
      const byName = new Map(post.polls.map((pl) => [pl.name, pl]));
      div.querySelectorAll('.poll[data-poll-name]').forEach((pl) => {
        const name = pl.getAttribute('data-poll-name');
        const poll = byName.get(name);
        if (poll) {
          const holder = doc.createElement('div');
          holder.innerHTML = renderPollHtml(poll, imgMap, offline);
          pl.replaceWith(holder.firstElementChild || holder);
          usedPolls.add(name);
        }
      });
    }

    // 图片（统一走 planImage，精准区分 emoji / avatar / icon / thumb / content）
    div.querySelectorAll('img').forEach((img) => {
      const plan = planImage(img, cfg || {});
      img.setAttribute('data-original', plan.full || plan.url || '');
      ['srcset', 'data-src', 'sizes', 'data-base62-sha1', 'data-dominant-color', 'data-thumbnail'].forEach((k) => img.removeAttribute(k));
      if (offline && plan.url && imgMap.get(plan.url)) img.setAttribute('src', imgMap.get(plan.url));
      else if (plan.url) img.setAttribute('src', plan.url);
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');

      if (plan.kind === 'content') {
        const a = img.closest('a');
        if (a && (a.classList.contains('lightbox') || (a.querySelector('img') === img && !a.closest('aside.onebox')))) {
          const href = a.getAttribute('href') || '';
          if (href) a.setAttribute('data-original-href', toAbs(href));
          a.setAttribute('href', 'javascript:void(0)');
          a.removeAttribute('target');
          a.classList.add('ld-export-img-link');
        }
        img.classList.add('ld-export-image');
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
      } else {
        img.classList.add(`ld-${plan.kind}`);
      }
    });

    // 空段落清理
    div.querySelectorAll('p').forEach((p) => {
      if (!p.textContent.trim() && !p.querySelector('img,video,audio,iframe,br,svg,.ld-embed')) p.remove();
    });

    return { html: div.innerHTML, usedPolls };
  }

  function prepareClassicRows(meta, posts, imgMap, offline, cfg) {
    const opL = String(meta.opUsername || '').toLowerCase();
    const exportedSet = new Set(posts.map((p) => Number(p.post_number) || 0));
    const repliedBy = new Map();
    for (const p of posts) {
      const r = Number(p.reply_to_post_number) || 0;
      if (r && exportedSet.has(r)) {
        if (!repliedBy.has(r)) repliedBy.set(r, []);
        repliedBy.get(r).push(Number(p.post_number));
      }
    }
    for (const arr of repliedBy.values()) arr.sort((a, b) => a - b);

    return posts.map((p) => {
      const n = Number(p.post_number) || 0;
      const dateObj = p.created_at ? new Date(p.created_at) : null;
      const isAction = Number(p.post_type) === 3;
      const isWhisper = Number(p.post_type) === 4;
      const isDeleted = !!(p.deleted_at || p.user_deleted);

      if (isAction) {
        const label = ACTION_CODE_MAP[p.action_code] || p.action_code || '系统操作';
        return {
          postNumber: n,
          username: p.username || 'system',
          name: p.name || '',
          isAction: true,
          actionLabel: label,
          dateFormatted: dateObj ? dateObj.toLocaleString('zh-CN') : '',
          snippet: `系统 · ${label}`,
          hasImg: '0',
          hasCode: '0',
          isOp: '0',
          isSolved: '0',
        };
      }

      const avatarUrl = p.avatar_template ? avatarUrlFromTemplate(p.avatar_template, 96) : '';
      const avatarSrc = offline && avatarUrl && imgMap.get(avatarUrl) ? imgMap.get(avatarUrl) : avatarUrl;
      const proc = processPostHtmlClassic(p.cooked || '', imgMap, offline, cfg, p, meta.id, exportedSet);

      // Boosts
      let boostsHtml = '';
      if ((!cfg || cfg.includeBoosts) && Array.isArray(p.boosts) && p.boosts.length) {
        const bList = p.boosts.map(normalizeBoostItem).filter(Boolean);
        if (bList.length) {
          const MAX_B = 16;
          const pills = bList.map((b, idx) => {
            const bavRaw = b.avatarTemplate ? avatarUrlFromTemplate(b.avatarTemplate, 48) : '';
            const bav = offline && bavRaw && imgMap.get(bavRaw) ? imgMap.get(bavRaw) : bavRaw;
            const avEl = bav
              ? `<img class="cl-boost-av" src="${escapeHtml(bav)}" alt="" loading="lazy">`
              : `<span class="cl-boost-av cl-boost-av-fb" style="background:${avatarColor(b.username || b.name)}">${escapeHtml((b.name || b.username || '?').charAt(0).toUpperCase())}</span>`;
            let inner = escapeHtml(b.plain);
            if (b.cooked && INERT_DOC) {
              const br = parseInert(b.cooked);
              br.querySelectorAll('img').forEach((im) => {
                const s = toAbs(im.getAttribute('src') || '');
                if (s) im.setAttribute('src', (offline && imgMap.get(s)) || s);
                im.classList.add('emoji');
              });
              inner = br.innerHTML;
            }
            const tip = [b.username ? `@${b.username}` : b.name, formatDateTime(b.createdAt)].filter(Boolean).join(' · ');
            return `<span class="cl-boost${idx >= MAX_B ? ' is-extra' : ''}" title="${escapeHtml(tip)}">${avEl}<span class="cl-boost-txt">${inner}</span></span>`;
          }).join('');
          const moreBtn = bList.length > MAX_B ? `<button type="button" class="cl-boost-more">展开全部 ${bList.length} 条</button>` : '';
          boostsHtml = `<div class="cl-boosts" data-bcount="${bList.length}">${pills}${moreBtn}</div>`;
        }
      }

      // Reactions
      let reactionsHtml = '';
      if (!cfg || cfg.includeReactions) {
        const rs = Array.isArray(p.reactions) ? p.reactions.filter((r) => Number(r.count) > 0) : [];
        const likes = getPostLikeCount(p);
        if (rs.length) {
          reactionsHtml = rs.map((r) => `<span class="cl-react" title=":${escapeHtml(r.id)}:">${REACTION_MAP[r.id] || `:${escapeHtml(r.id)}:`} <b>${Number(r.count) || 0}</b></span>`).join('');
        } else if (likes > 0) {
          reactionsHtml = `<span class="cl-react">❤️ <b>${likes}</b></span>`;
        }
      }

      // Polls (remaining ones not inline in cooked)
      let pollsHtml = '';
      if ((!cfg || cfg.includePolls) && Array.isArray(p.polls)) {
        pollsHtml = p.polls.filter((pl) => !proc.usedPolls.has(pl.name)).map((pl) => renderPollHtml(pl, imgMap, offline)).join('');
      }

      // Signatures (absolutize links/images & use offline cache)
      let sigHtml = '';
      if (cfg && cfg.includeSignatures) {
        const sig = p.user_signature || (p.user_custom_fields && p.user_custom_fields.signature_cooked) || '';
        if (sig) {
          let sigBody = escapeHtml(sig);
          if (/<[a-z][\s\S]*>/i.test(sig) && INERT_DOC) {
            const sr = parseInert(sig);
            sr.querySelectorAll('script, style').forEach((el) => el.remove());
            sr.querySelectorAll('a[href]').forEach((a) => {
              const abs = toAbs(a.getAttribute('href') || '');
              if (abs) {
                a.setAttribute('href', abs);
                a.setAttribute('target', '_blank');
                a.setAttribute('rel', 'noopener noreferrer');
              }
            });
            sr.querySelectorAll('img').forEach((im) => {
              const s = toAbs(im.getAttribute('src') || im.getAttribute('data-src') || '');
              if (s) im.setAttribute('src', (offline && imgMap.get(s)) || s);
              im.setAttribute('loading', 'lazy');
            });
            sigBody = sr.innerHTML;
          }
          sigHtml = `<div class="cl-sig">${sigBody}</div>`;
        }
      }

      // Reply-to chip
      let replyChip = '';
      if ((!cfg || cfg.includeReplyLinks) && p.reply_to_post_number) {
        const tn = Number(p.reply_to_post_number);
        const ru = p.reply_to_user || {};
        const rName = ru.name || ru.username || '';
        const inDoc = exportedSet.has(tn);
        const ravRaw = ru.avatar_template ? avatarUrlFromTemplate(ru.avatar_template, 48) : '';
        const rav = offline && ravRaw && imgMap.get(ravRaw) ? imgMap.get(ravRaw) : ravRaw;
        const mini = rav ? `<img class="cl-reply-av" src="${escapeHtml(rav)}" alt="">` : '';
        replyChip = `<a class="cl-reply-chip${inDoc ? '' : ' missing'}" href="#post-${tn}" data-jump="${tn}" title="${inDoc ? `跳转到第 ${tn} 楼` : `第 ${tn} 楼不在本次导出范围内`}">${mini}↩ 回复 #${tn}${rName ? ' ' + escapeHtml(rName) : ''}</a>`;
      }

      // Reply tree (可展开 Discourse 风格回复面板，旧的在前)
      let repliesHtml = '';
      let repliesPanelHtml = '';
      if ((!cfg || cfg.includeReplyTree) && repliedBy.has(n)) {
        const list = repliedBy.get(n);
        repliesHtml = `<button type="button" class="ld-replies-btn" data-replies-toggle="${n}" data-reply-nums="${list.join(',')}" aria-expanded="false"><span>${list.length} 个回复</span><svg class="ld-replies-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg></button>`;
        repliesPanelHtml = `<div class="ld-replies-panel" id="replies-of-${n}" data-parent-post="${n}" hidden></div>`;
      }

      const notices = [];
      if (p.hidden) notices.push('该帖子已被社区标记隐藏');
      if (isDeleted) notices.push('该帖子已被删除');

      return {
        postNumber: n,
        username: p.username || '匿名',
        name: p.name || '',
        userTitle: p.user_title || '',
        isAdmin: !!p.admin,
        isMod: !!(p.moderator || p.group_moderator),
        isWhisper,
        isDeleted,
        isEdited: Number(p.version) > 1,
        updatedFormatted: p.updated_at ? formatDateTime(p.updated_at) : '',
        notices,
        viaIosApp: !!p.via_ios_app,
        iosDeviceName: p.ios_device_name || '',
        dateFormatted: dateObj ? dateObj.toLocaleString('zh-CN') : '',
        avatarUrl,
        avatarSrc,
        contentHtml: proc.html,
        pollsHtml,
        sigHtml,
        reactionsHtml,
        repliesHtml,
        repliesPanelHtml,
        boostsHtml,
        replyChip,
        snippet: stripHtmlToPlainText(p.cooked || '').slice(0, 72),
        hasImg: postHasContentImage(p.cooked) ? '1' : '0',
        hasCode: postHasCode(p.cooked, p.raw) ? '1' : '0',
        isOp: opL && String(p.username || '').toLowerCase() === opL ? '1' : '0',
        isSolved: p.accepted_answer ? '1' : '0',
      };
    });
  }

  // 原版导出页内脚本（保留原版交互，补齐全部新功能）
  function classicReaderScript(THEME_KEY, FS_KEY, BM_KEY, INIT_FS) {
    const $$ = (s, el = document) => el.querySelector(s);
    const $$$ = (s, el = document) => Array.from(el.querySelectorAll(s));

    // theme
    const themeBtn = $$('#btnTheme');
    const themeOrder = ['auto', 'dark', 'light'];
    function getTheme() {
      return document.documentElement.getAttribute('data-theme') || 'auto';
    }
    function setTheme(v) {
      document.documentElement.setAttribute('data-theme', v);
      try { localStorage.setItem(THEME_KEY, v); } catch (e) {}
    }
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved && themeOrder.includes(saved)) document.documentElement.setAttribute('data-theme', saved);
    } catch (e) {}
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const idx = themeOrder.indexOf(getTheme());
        setTheme(themeOrder[(idx + 1) % themeOrder.length]);
      });
    }

    // print
    const btnPrint = $$('#btnPrint');
    if (btnPrint) btnPrint.addEventListener('click', () => window.print());

    // font size A- / A+
    let curFs = INIT_FS || 15;
    const fsVal = $$('#clFsVal');
    function applyFs(px, save) {
      curFs = Math.max(12, Math.min(24, parseInt(px, 10) || 15));
      document.documentElement.style.setProperty('--cl-fs', curFs + 'px');
      if (fsVal) fsVal.textContent = curFs + 'px';
      if (save) { try { localStorage.setItem(FS_KEY, String(curFs)); } catch (e) {} }
    }
    try { const sf = localStorage.getItem(FS_KEY); if (sf) applyFs(sf, false); } catch (e) {}
    const fsDec = $$('#clFsDec');
    const fsInc = $$('#clFsInc');
    if (fsDec) fsDec.addEventListener('click', () => applyFs(curFs - 1, true));
    if (fsInc) fsInc.addEventListener('click', () => applyFs(curFs + 1, true));

    // bookmarks
    const bmSet = new Set();
    try {
      const raw = JSON.parse(localStorage.getItem(BM_KEY) || '[]');
      if (Array.isArray(raw)) raw.forEach((x) => bmSet.add(String(x)));
    } catch (e) {}
    function saveBm() {
      try { localStorage.setItem(BM_KEY, JSON.stringify(Array.from(bmSet))); } catch (e) {}
    }
    function syncBmUi() {
      $$$('.cl-bm').forEach((btn) => {
        const n = btn.getAttribute('data-bm');
        const on = bmSet.has(n);
        btn.classList.toggle('on', on);
        btn.textContent = on ? '★' : '☆';
        const post = btn.closest('.post');
        if (post) post.setAttribute('data-bm', on ? '1' : '0');
      });
    }
    syncBmUi();

    function jumpFloor(num) {
      const cleaned = String(num || '').replace(/[^0-9]/g, '');
      const n = parseInt(cleaned, 10);
      if (!n) return false;
      const el = document.getElementById('post-' + n);
      if (el) {
        el.style.display = '';
        const h = document.querySelector('.header');
        const off = h ? h.getBoundingClientRect().height + 16 : 180;
        window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - off), behavior: 'smooth' });
        el.classList.remove('flash');
        void el.offsetWidth;
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1500);
        return true;
      }
      alert('该楼层未在导出内容中（可能被过滤/范围排除）');
      return false;
    }

    // code copy buttons
    $$$('.post-content pre').forEach((pre) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cl-copy-btn';
      btn.textContent = '复制';
      btn.addEventListener('click', async () => {
        const c = pre.querySelector('code');
        const txt = (c ? c.textContent : pre.textContent) || '';
        try { await navigator.clipboard.writeText(txt); btn.textContent = '已复制'; } catch (_) { btn.textContent = '失败'; }
        setTimeout(() => { btn.textContent = '复制'; }, 1300);
      });
      pre.appendChild(btn);
    });

    // reading progress & back-to-top
    const progBar = $$('#clProgress');
    const topBtn = $$('#clTopBtn');
    function updateScrollUi() {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
      if (progBar) progBar.style.width = pct.toFixed(1) + '%';
      if (topBtn) topBtn.classList.toggle('show', window.scrollY > 420);
    }
    window.addEventListener('scroll', updateScrollUi, { passive: true });
    updateScrollUi();
    if (topBtn) topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

    // 可展开楼层回复面板（多楼层独立展开、旧的在前、跳到帖子 & 返回原楼层不影响面板状态）
    const returnBar = $$('#ldReturnBar');
    const returnGo = $$('#ldReturnGo');
    const returnX = $$('#ldReturnX');
    let returnTarget = null;
    function showReturnBar(parentNo) {
      if (!returnBar || !returnGo) return;
      returnTarget = String(parentNo);
      returnGo.textContent = '↩ 返回 #' + returnTarget;
      returnBar.hidden = false;
    }
    if (returnGo) {
      returnGo.addEventListener('click', () => {
        if (returnTarget) jumpFloor(returnTarget);
      });
    }
    if (returnX) {
      returnX.addEventListener('click', () => {
        returnTarget = null;
        if (returnBar) returnBar.hidden = true;
      });
    }
    function buildClassicReplyCard(replyNo, parentNo, isLast) {
      const src = document.getElementById('post-' + replyNo);
      if (!src) return null;
      const item = document.createElement('div');
      item.className = 'ld-reply-item';
      item.setAttribute('data-reply-post', String(replyNo));

      const avWrap = document.createElement('div');
      avWrap.className = 'ld-reply-av';
      const srcAvImg = src.querySelector('.avatar img');
      if (srcAvImg) {
        const im = document.createElement('img');
        im.src = srcAvImg.getAttribute('src') || '';
        im.alt = srcAvImg.getAttribute('alt') || '';
        im.loading = 'lazy';
        avWrap.appendChild(im);
      } else {
        const fb = document.createElement('span');
        fb.className = 'ld-reply-av-fb';
        fb.textContent = (src.getAttribute('data-user') || '?').charAt(0).toUpperCase();
        avWrap.appendChild(fb);
      }

      const main = document.createElement('div');
      main.className = 'ld-reply-main';

      const head = document.createElement('div');
      head.className = 'ld-reply-head';
      const dName = src.getAttribute('data-display-name') || src.getAttribute('data-user') || '';
      const uName = src.getAttribute('data-user') || '';
      const uTitle = src.getAttribute('data-utitle') || '';
      const dt = src.getAttribute('data-date') || '';
      const nameEl = document.createElement('span');
      nameEl.className = 'ld-reply-name';
      nameEl.textContent = dName;
      head.appendChild(nameEl);
      if (uName && uName !== dName) {
        const uEl = document.createElement('span');
        uEl.className = 'ld-reply-uname';
        uEl.textContent = uName;
        head.appendChild(uEl);
      }
      if (uTitle) {
        const tEl = document.createElement('span');
        tEl.className = 'ld-reply-utitle';
        tEl.textContent = uTitle;
        head.appendChild(tEl);
      }
      const metaEl = document.createElement('span');
      metaEl.className = 'ld-reply-meta';
      metaEl.textContent = '#' + replyNo + (dt ? ' · ' + dt : '');
      head.appendChild(metaEl);

      const body = document.createElement('div');
      body.className = 'ld-reply-body post-content';
      const srcBody = src.querySelector('.post-content');
      if (srcBody) {
        const cloned = srcBody.cloneNode(true);
        cloned.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
        cloned.querySelectorAll('.cl-copy-btn').forEach((el) => el.remove());
        cloned.querySelectorAll('mark.ld-mark').forEach((m) => {
          m.replaceWith(document.createTextNode(m.textContent || ''));
        });
        while (cloned.firstChild) body.appendChild(cloned.firstChild);
      }

      const acts = document.createElement('div');
      acts.className = 'ld-reply-acts';
      if (isLast) {
        const colBtn = document.createElement('button');
        colBtn.type = 'button';
        colBtn.className = 'ld-reply-collapse';
        colBtn.setAttribute('data-replies-close', String(parentNo));
        colBtn.title = '收起回复';
        colBtn.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 10 4-4 4 4"/></svg>';
        acts.appendChild(colBtn);
      }
      const jmpBtn = document.createElement('button');
      jmpBtn.type = 'button';
      jmpBtn.className = 'ld-reply-jump';
      jmpBtn.setAttribute('data-jump-reply', String(replyNo));
      jmpBtn.setAttribute('data-return-to', String(parentNo));
      const arrowPath = Number(replyNo) < Number(parentNo) ? 'M8 13V3m0 0-3.5 3.5M8 3l3.5 3.5' : 'M8 3v10m0 0-3.5-3.5M8 13l3.5-3.5';
      jmpBtn.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + arrowPath + '"/></svg><span>跳到帖子</span>';
      acts.appendChild(jmpBtn);

      main.appendChild(head);
      main.appendChild(body);
      main.appendChild(acts);
      item.appendChild(avWrap);
      item.appendChild(main);
      return item;
    }
    function setClassicRepliesOpen(parentNo, open) {
      const panel = document.getElementById('replies-of-' + parentNo);
      const btn = document.querySelector('[data-replies-toggle="' + parentNo + '"]');
      if (!panel || !btn) return;
      if (open && !panel.getAttribute('data-built')) {
        const nums = (btn.getAttribute('data-reply-nums') || '')
          .split(',')
          .map((x) => parseInt(x, 10))
          .filter((x) => x > 0)
          .sort((a, b) => a - b);
        const frag = document.createDocumentFragment();
        nums.forEach((rn, idx) => {
          const card = buildClassicReplyCard(rn, parentNo, idx === nums.length - 1);
          if (card) frag.appendChild(card);
        });
        panel.appendChild(frag);
        panel.setAttribute('data-built', '1');
      }
      panel.hidden = !open;
      panel.classList.toggle('is-open', !!open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.classList.toggle('is-open', !!open);
    }

    // delegated clicks: replies toggle/close/jump, boosts expand, spoiler toggle, bookmark, reply/solution/quote jump
    document.addEventListener('click', (e) => {
      const repToggle = e.target.closest && e.target.closest('[data-replies-toggle]');
      if (repToggle) {
        const pno = repToggle.getAttribute('data-replies-toggle');
        const isOpen = repToggle.getAttribute('aria-expanded') === 'true';
        setClassicRepliesOpen(pno, !isOpen);
        return;
      }
      const repClose = e.target.closest && e.target.closest('[data-replies-close]');
      if (repClose) {
        setClassicRepliesOpen(repClose.getAttribute('data-replies-close'), false);
        return;
      }
      const repJump = e.target.closest && e.target.closest('[data-jump-reply]');
      if (repJump) {
        e.preventDefault();
        const targetNo = repJump.getAttribute('data-jump-reply');
        const retNo = repJump.getAttribute('data-return-to');
        if (retNo) showReturnBar(retNo);
        jumpFloor(targetNo);
        return;
      }
      const bmBtn = e.target.closest && e.target.closest('.cl-bm');
      if (bmBtn) {
        const n = bmBtn.getAttribute('data-bm');
        if (bmSet.has(n)) bmSet.delete(n);
        else bmSet.add(n);
        saveBm();
        syncBmUi();
        return;
      }
      const bm = e.target.closest && e.target.closest('.cl-boost-more');
      if (bm) {
        const wrap = bm.closest('.cl-boosts');
        if (wrap) {
          const exp = wrap.classList.toggle('expanded');
          bm.textContent = exp ? '收起' : ('展开全部 ' + wrap.getAttribute('data-bcount') + ' 条');
        }
        return;
      }
      const sp = e.target.closest && e.target.closest('.ld-spoiler');
      if (sp) { sp.classList.toggle('revealed'); return; }
      const jmp = e.target.closest && e.target.closest('[data-jump]');
      if (jmp && !e.target.closest('#toc')) {
        e.preventDefault();
        jumpFloor(jmp.getAttribute('data-jump'));
        return;
      }
      const qt = e.target.closest && e.target.closest('aside.quote[data-quote-post] > .title');
      if (qt && !e.target.closest('a[href]')) {
        e.preventDefault();
        jumpFloor(qt.parentNode.getAttribute('data-quote-post'));
      }
    });

    // drawer & toc
    const drawer = $$('#drawer');
    const btnDrawer = $$('#btnDrawer');
    const btnCloseDrawer = $$('#btnCloseDrawer');
    const toc = $$('#toc');
    const posts = $$$('.post');
    function openDrawer() { drawer.style.display = 'block'; }
    function closeDrawer() { drawer.style.display = 'none'; }
    btnDrawer.addEventListener('click', openDrawer);
    btnCloseDrawer.addEventListener('click', closeDrawer);
    drawer.addEventListener('click', (e) => { if (e.target === drawer) closeDrawer(); });

    toc.innerHTML = posts
      .map((p) => {
        const no = p.getAttribute('data-postno');
        const user = p.getAttribute('data-user') || '';
        const op = p.getAttribute('data-is-op') === '1' ? ' <b class="toc-op">OP</b>' : '';
        const sol = p.getAttribute('data-solved') === '1' ? ' <b class="toc-sol">解</b>' : '';
        const snip = p.getAttribute('data-snippet') || '';
        return '<a class="item" href="#post-' + no + '" data-jump="' + no + '">' +
          '<div class="toc-row"><span><b>#' + no + '</b> <span class="muted">@' + user + '</span>' + op + sol + '</span><span class="muted">→</span></div>' +
          (snip ? '<div class="toc-snip">' + snip.replace(/</g, '&lt;') + '</div>' : '') +
          '</a>';
      })
      .join('');
    toc.addEventListener('click', (e) => {
      const a = e.target.closest('a.item');
      if (!a) return;
      e.preventDefault();
      closeDrawer();
      jumpFloor(a.getAttribute('data-jump'));
    });

    // lightbox
    const lb = $$('#lightbox');
    const lbImg = $$('#lbImg');
    const lbClose = $$('#lbClose');
    const lbOpen = $$('#lbOpen');
    let lbOriginal = '';
    function openLb(src, original) {
      lbImg.src = src || '';
      lbOriginal = original || '';
      lb.style.display = 'flex';
    }
    function closeLb() {
      lb.style.display = 'none';
      lbImg.src = '';
      lbOriginal = '';
    }
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t) return;
      if (t.classList && t.classList.contains('ld-export-image')) {
        e.preventDefault();
        e.stopPropagation();
        const link = t.closest('a');
        const original = t.getAttribute('data-original') || (link ? link.getAttribute('data-original-href') : '') || '';
        openLb(t.src, original);
      }
    });
    lb.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });
    lbClose.addEventListener('click', closeLb);
    lbOpen.addEventListener('click', () => { if (lbOriginal) window.open(lbOriginal, '_blank'); });

    // search highlight (debounced input + Enter runs search first if changed)
    const q = $$('#q');
    const btnPrev = $$('#btnPrev');
    const btnNext = $$('#btnNext');
    const hitInfo = $$('#hitInfo');
    let hitMarks = [];
    let hitIndex = -1;
    let lastQuery = '';
    let searchTimer = null;

    function clearMarks() {
      $$$('mark.ld-mark').forEach((m) => {
        const parent = m.parentNode;
        if (!parent) return;
        parent.replaceChild(document.createTextNode(m.textContent || ''), m);
        parent.normalize();
      });
      posts.forEach((p) => p.classList.remove('ld-hit'));
      hitMarks = [];
      hitIndex = -1;
      hitInfo.textContent = '0 命中';
    }
    function shouldSkip(node) {
      const p = node.parentElement;
      if (!p) return false;
      return !!p.closest('pre,code,script,style,.cl-copy-btn,.ld-replies-panel');
    }
    function markIn(el, query) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          if (!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          if (shouldSkip(n)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      const qlow = query.toLowerCase();
      for (const textNode of nodes) {
        const val = textNode.nodeValue;
        if (val.toLowerCase().indexOf(qlow) === -1) continue;
        let start = 0;
        const frag = document.createDocumentFragment();
        for (;;) {
          const i = val.toLowerCase().indexOf(qlow, start);
          if (i === -1) {
            frag.appendChild(document.createTextNode(val.slice(start)));
            break;
          }
          if (i > start) frag.appendChild(document.createTextNode(val.slice(start, i)));
          const m = document.createElement('mark');
          m.className = 'ld-mark';
          m.textContent = val.slice(i, i + query.length);
          frag.appendChild(m);
          start = i + query.length;
        }
        textNode.parentNode.replaceChild(frag, textNode);
      }
    }
    function scrollToHit(i) {
      if (i < 0 || i >= hitMarks.length) return;
      hitMarks.forEach((m, idx) => m.classList.toggle('cur', idx === i));
      hitInfo.textContent = (i + 1) + ' / ' + hitMarks.length + ' 命中';
      hitMarks[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    function doSearch(autoJump = true) {
      clearMarks();
      const query = (q.value || '').trim();
      lastQuery = query;
      if (!query) return;
      posts.forEach((p) => {
        if (p.style.display === 'none') return;
        const content = p.querySelector('.post-content');
        if (content) markIn(content, query);
      });
      hitMarks = $$$('mark.ld-mark');
      hitMarks.forEach((m) => {
        const post = m.closest('.post');
        if (post) post.classList.add('ld-hit');
      });
      if (hitMarks.length) {
        hitIndex = 0;
        hitInfo.textContent = '1 / ' + hitMarks.length + ' 命中';
        if (autoJump) scrollToHit(0);
      } else {
        hitInfo.textContent = '0 命中';
      }
    }
    function nextHit() {
      const curQ = (q.value || '').trim();
      if (curQ !== lastQuery) { doSearch(true); return; }
      if (!hitMarks.length) return;
      hitIndex = (hitIndex + 1) % hitMarks.length;
      scrollToHit(hitIndex);
    }
    function prevHit() {
      const curQ = (q.value || '').trim();
      if (curQ !== lastQuery) { doSearch(true); return; }
      if (!hitMarks.length) return;
      hitIndex = (hitIndex - 1 + hitMarks.length) % hitMarks.length;
      scrollToHit(hitIndex);
    }
    q.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => doSearch(false), 180);
    });
    q.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) prevHit();
        else nextHit();
      }
    });
    btnNext.addEventListener('click', nextHit);
    btnPrev.addEventListener('click', prevHit);

    // jump
    const jump = $$('#jump');
    const btnGo = $$('#btnGo');
    function go() {
      const raw = (jump.value || '').trim();
      if (!raw) return;
      const cleaned = raw.replace(/[^0-9]/g, '');
      if (!cleaned) {
        alert('请输入有效楼层数字（例如 233）');
        return;
      }
      jumpFloor(cleaned);
    }
    btnGo.addEventListener('click', go);
    jump.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        go();
      }
    });

    // drawer filters (display only)
    const fOp = $$('#fOp');
    const fImg = $$('#fImg');
    const fCode = $$('#fCode');
    const fSol = $$('#fSol');
    const fBm = $$('#fBm');
    const fUser = $$('#fUser');
    const fInfo = $$('#fInfo');
    const btnApply = $$('#btnApply');
    const btnReset = $$('#btnReset');
    function applyDisplayFilter() {
      const onlyOp = !!(fOp && fOp.checked);
      const onlyImg = !!(fImg && fImg.checked);
      const onlyCode = !!(fCode && fCode.checked);
      const onlySol = !!(fSol && fSol.checked);
      const onlyBm = !!(fBm && fBm.checked);
      const user = ((fUser && fUser.value) || '').trim().toLowerCase().replace(/^@/, '');
      let shown = 0;
      posts.forEach((p) => {
        const isOp = p.getAttribute('data-is-op') === '1';
        const hasImg = p.getAttribute('data-has-img') === '1';
        const hasCode = p.getAttribute('data-has-code') === '1';
        const isSol = p.getAttribute('data-solved') === '1';
        const isBm = p.getAttribute('data-bm') === '1';
        const u = (p.getAttribute('data-user') || '').toLowerCase();
        let ok = true;
        if (onlyOp && !isOp) ok = false;
        if (onlyImg && !hasImg) ok = false;
        if (onlyCode && !hasCode) ok = false;
        if (onlySol && !isSol) ok = false;
        if (onlyBm && !isBm) ok = false;
        if (user && u !== user) ok = false;
        p.style.display = ok ? '' : 'none';
        if (ok) shown++;
      });
      fInfo.textContent = '显示 ' + shown + ' / ' + posts.length + ' 楼';
    }
    function resetDisplay() {
      [fOp, fImg, fCode, fSol, fBm].forEach((c) => { if (c) c.checked = false; });
      if (fUser) fUser.value = '';
      posts.forEach((p) => (p.style.display = ''));
      fInfo.textContent = '显示 ' + posts.length + ' 楼';
    }
    btnApply.addEventListener('click', applyDisplayFilter);
    btnReset.addEventListener('click', resetDisplay);

    // shortcuts (/, g, t, j/k, Esc)
    function stepPost(dir) {
      const vis = posts.filter((p) => p.style.display !== 'none');
      if (!vis.length) return;
      const h = document.querySelector('.header');
      const off = h ? h.getBoundingClientRect().height + 20 : 180;
      let idx = vis.findIndex((p) => p.getBoundingClientRect().top >= off - 10);
      if (idx === -1) idx = vis.length - 1;
      const next = Math.max(0, Math.min(vis.length - 1, idx + dir));
      jumpFloor(vis[next].getAttribute('data-postno'));
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeDrawer();
        closeLb();
        return;
      }
      const tag = ((document.activeElement && document.activeElement.tagName) || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (e.key === '/') {
        e.preventDefault();
        q.focus();
        q.select();
      } else if (k === 'g') {
        e.preventDefault();
        jump.focus();
        jump.select();
      } else if (k === 't') {
        setTheme(themeOrder[(themeOrder.indexOf(getTheme()) + 1) % themeOrder.length]);
      } else if (k === 'j') {
        e.preventDefault();
        stepPost(1);
      } else if (k === 'k') {
        e.preventDefault();
        stepPost(-1);
      }
    });
  }

  const CLASSIC_CSS = `
:root{
  --bg:#0b1220;
  --panel:rgba(2,6,23,.78);
  --card:rgba(2,6,23,.86);
  --border:rgba(148,163,184,.22);
  --text:#e5e7eb;
  --muted:#94a3b8;
  --muted2:#9ca3af;
  --accent:#6366f1;
  --accent2:#22c55e;
  --link:#60a5fa;
  --shadow:0 16px 45px rgba(2,6,23,0.55);
  --shadow2:0 12px 30px rgba(2,6,23,.45);
  --codebg:rgba(2,6,23,0.75);
  --quote:rgba(99,102,241,0.18);
  --glass:blur(14px);
  --cl-fs:15px;
}
html[data-theme="light"]{
  --bg:#f7f8fc;
  --panel:rgba(255,255,255,.86);
  --card:rgba(255,255,255,.92);
  --border:rgba(30,41,59,.14);
  --text:#0f172a;
  --muted:#475569;
  --muted2:#64748b;
  --link:#2563eb;
  --shadow:0 16px 45px rgba(15,23,42,0.10);
  --shadow2:0 12px 30px rgba(15,23,42,0.08);
  --codebg:rgba(15,23,42,0.06);
  --quote:rgba(99,102,241,0.09);
}
@media (prefers-color-scheme: light){
  html[data-theme="auto"]{
    --bg:#f7f8fc;
    --panel:rgba(255,255,255,.86);
    --card:rgba(255,255,255,.92);
    --border:rgba(30,41,59,.14);
    --text:#0f172a;
    --muted:#475569;
    --muted2:#64748b;
    --link:#2563eb;
    --shadow:0 16px 45px rgba(15,23,42,0.10);
    --shadow2:0 12px 30px rgba(15,23,42,0.08);
    --codebg:rgba(15,23,42,0.06);
    --quote:rgba(99,102,241,0.09);
  }
}
*{box-sizing:border-box}
body{
  margin:0;
  padding:20px;
  background:var(--bg);
  color:var(--text);
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
}
a{color:var(--link);text-decoration:none}
a:hover{text-decoration:underline}
.cl-progress{position:fixed;top:0;left:0;right:0;height:3px;z-index:60;pointer-events:none;background:transparent;}
.cl-progress i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--accent),var(--accent2));transition:width .08s linear;}
.wrapper{max-width:1100px;margin:0 auto}
.header{
  position:sticky; top:0; z-index:20;
  background:var(--panel);
  border:1px solid var(--border);
  border-radius:18px;
  padding:16px 16px 12px;
  box-shadow:var(--shadow);
  backdrop-filter: var(--glass);
}
.header > .title{
  display:flex;align-items:flex-start;justify-content:space-between;gap:10px;
}
.header > .title h1{margin:0;font-size:20px;line-height:1.28}
.pills{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.category{
  display:inline-block;
  padding:2px 10px;border-radius:999px;
  background:rgba(99,102,241,0.16);
  border:1px solid rgba(99,102,241,0.22);
  color:var(--text);
  font-size:12px;
}
.tag{
  display:inline-block;
  padding:2px 10px;border-radius:999px;
  background:rgba(148,163,184,0.12);
  border:1px solid rgba(148,163,184,0.18);
  color:var(--muted);
  font-size:12px;
}
.tstatus{
  display:inline-block;
  padding:2px 9px;border-radius:999px;
  font-size:11.5px;font-weight:700;
  background:rgba(148,163,184,0.14);
  border:1px solid var(--border);
  color:var(--muted);
}
.tstatus.ok{background:rgba(34,197,94,0.16);border-color:rgba(34,197,94,0.34);color:#22c55e;}
.tstatus.pin{background:rgba(99,102,241,0.16);border-color:rgba(99,102,241,0.32);color:var(--link);}
.meta{
  margin-top:10px;
  font-size:12px;color:var(--muted2);
  line-height:1.55;
}
.toolbar{
  margin-top:12px;
  display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;
}
.tools{
  display:flex;flex-wrap:wrap;gap:8px;align-items:center;
}
.input, .btn, .select{
  border:1px solid var(--border);
  background:rgba(2,6,23,0.12);
  color:var(--text);
  border-radius:12px;
  padding:8px 10px;
  font-size:12px;
  outline:none;
}
html[data-theme="light"] .input{ background:#ffffff; border-color:rgba(30,41,59,.24); color:#0f172a; }
html[data-theme="light"] .btn, html[data-theme="light"] .select, html[data-theme="light"] .btn.ghost, html[data-theme="light"] .fs-ctrl{ background:#eef2f7; border-color:rgba(30,41,59,.22); color:#0f172a; }
@media (prefers-color-scheme: light){
  html[data-theme="auto"] .input{ background:#ffffff; border-color:rgba(30,41,59,.24); color:#0f172a; }
  html[data-theme="auto"] .btn, html[data-theme="auto"] .select, html[data-theme="auto"] .btn.ghost, html[data-theme="auto"] .fs-ctrl{ background:#eef2f7; border-color:rgba(30,41,59,.22); color:#0f172a; }
}
.btn{
  cursor:pointer;
  user-select:none;
  display:inline-flex;align-items:center;gap:6px;
}
.btn.primary{
  background:linear-gradient(135deg, rgba(99,102,241,.92), rgba(34,197,94,.84))!important;
  border:0!important;
  color:#ffffff!important;
  font-weight:800;
}
.btn.ghost{ background:transparent; }
.small{font-size:11px;color:var(--muted2)}
.content{margin-top:14px}

.post{
  background:var(--card);
  border-radius:18px;
  padding:14px 16px;
  margin-bottom:12px;
  box-shadow:var(--shadow2);
  border:1px solid var(--border);
  scroll-margin-top:210px;
}
.post.is-solved{ border-left:3.5px solid #22c55e; }
.post.is-whisper{ border-style:dashed; opacity:.92; }
.post.is-deleted{ opacity:.72; }
.post.flash{ outline:2px solid var(--accent); box-shadow:0 0 0 4px rgba(99,102,241,.22), var(--shadow2); }
.post.cl-action{
  padding:9px 14px;
  font-size:12px;
  color:var(--muted);
  display:flex;align-items:center;justify-content:space-between;gap:10px;
  background:rgba(148,163,184,.08);
}
.post-header{display:flex;align-items:center;gap:12px;margin-bottom:10px}
.avatar{
  width:42px;height:42px;border-radius:50%;
  overflow:hidden;flex-shrink:0;
  border:1px solid rgba(148,163,184,0.22);
  background:rgba(148,163,184,0.10);
}
.avatar img{width:100%;height:100%;object-fit:cover}
.pmeta{flex:1;min-width:0}
.uname{font-weight:900;font-size:13px;display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.uname .op{font-size:10px;padding:2px 8px;border-radius:999px;background:rgba(34,197,94,0.14);border:1px solid rgba(34,197,94,0.22);color:var(--text)}
.uname .solved-tag{ font-size:10.5px; padding:2px 8px; border-radius:999px; background:rgba(34,197,94,.18); border:1px solid rgba(34,197,94,.35); color:#22c55e; font-weight:800; }
.uname .mod-tag{ font-size:10.5px; padding:2px 7px; border-radius:999px; background:rgba(99,102,241,.18); border:1px solid rgba(99,102,241,.32); color:var(--link); font-weight:700; }
.uname .whisper-tag{ font-size:10.5px; padding:2px 7px; border-radius:999px; background:rgba(245,158,11,.16); border:1px solid rgba(245,158,11,.32); color:#f59e0b; font-weight:700; }
.uname .utitle{ font-size:10.5px; padding:1px 7px; border-radius:6px; background:rgba(148,163,184,.14); color:var(--muted); font-weight:500; }
.udate{font-size:11px;color:var(--muted2);margin-top:2px;display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.cl-edited{font-size:10.5px;padding:0 6px;border-radius:6px;background:rgba(148,163,184,.12);color:var(--muted2)}
.pacts{display:flex;align-items:center;gap:6px;flex-shrink:0}
.badge{
  font-weight:900;font-size:12px;
  padding:4px 10px;border-radius:999px;
  background:rgba(99,102,241,0.14);
  border:1px solid rgba(99,102,241,0.22);
  color:var(--text);
  text-decoration:none;
}
.badge:hover{text-decoration:none;background:rgba(99,102,241,0.24)}
.cl-bm{
  border:1px solid var(--border);
  background:transparent;
  color:var(--muted2);
  border-radius:999px;
  width:28px;height:28px;
  cursor:pointer;
  font-size:14px;
  display:inline-grid;place-items:center;
}
.cl-bm.on{color:#f59e0b;border-color:rgba(245,158,11,.4);background:rgba(245,158,11,.12)}
.cl-notice{
  margin-bottom:10px;padding:7px 11px;border-radius:10px;
  background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.28);
  color:#f59e0b;font-size:12px;
}

.post-content{
  font-size:var(--cl-fs);
  line-height:1.85;
  color:var(--text);
  word-break:break-word;
}
.post-content p { margin:0 0 10px; }
.post-content ul, .post-content ol{ margin:8px 0 10px; padding-left:22px; }
.post-content li{ margin:3px 0; }
.post-content hr{ border:0; border-top:1px solid var(--border); margin:14px 0; }
.post-content pre{
  position:relative;
  background:var(--codebg);
  border:1px solid rgba(148,163,184,0.22);
  border-radius:12px;
  padding:12px;
  overflow:auto;
  margin:10px 0;
}
.post-content pre[data-lang]{ padding-top:32px; }
.post-content pre[data-lang]::before{
  content:attr(data-lang);
  position:absolute; top:7px; left:11px;
  font-size:10.5px; font-weight:700; text-transform:uppercase;
  color:var(--muted2); letter-spacing:.04em;
}
.post-content code{
  font-family:SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace;
  font-size:.88em;
}
.post-content :not(pre) > code{
  padding:1px 6px;
  border-radius:6px;
  background:var(--codebg);
  border:1px solid var(--border);
}
.post-content kbd{
  display:inline-block;
  padding:1px 6px;
  font-size:.84em;
  border-radius:5px;
  border:1px solid var(--border);
  background:rgba(148,163,184,.14);
  box-shadow:inset 0 -1px 0 var(--border);
}
.post-content blockquote{
  margin:10px 0;
  padding:10px 12px;
  background:var(--quote);
  border-left:4px solid rgba(99,102,241,0.65);
  border-radius:12px;
  color:var(--muted);
}
.post-content details{
  margin:10px 0;
  padding:9px 12px;
  border-radius:12px;
  border:1px solid var(--border);
  background:rgba(148,163,184,.07);
}
.post-content details > summary{
  cursor:pointer;
  font-weight:700;
  color:var(--text);
}
.post-content a.mention, .post-content a.mention-group, .post-content a.hashtag-cooked{
  padding:1px 6px;
  border-radius:6px;
  background:rgba(99,102,241,.13);
  font-weight:600;
}
.post-content .ld-table-wrap{
  overflow-x:auto;
  margin:10px 0;
  border:1px solid var(--border);
  border-radius:10px;
}
.post-content table{
  width:100%;
  border-collapse:collapse;
  font-size:.92em;
}
.post-content th, .post-content td{
  padding:7px 10px;
  border-bottom:1px solid var(--border);
  text-align:left;
}
.post-content th{
  background:rgba(148,163,184,.12);
  font-weight:700;
}
.post-content tr:last-child td{ border-bottom:0; }

.post-content img.emoji{ display:inline-block!important; width:1.3em!important; height:1.3em!important; margin:0 1px!important; box-shadow:none!important; border-radius:0!important; vertical-align:-.22em; cursor:default!important; }
.post-content img.emoji.only-emoji{ width:2.1em!important; height:2.1em!important; }
.post-content svg.ld-svg, svg.d-icon, svg.svg-icon, .d-icon svg, .svg-icon svg{
  width:1em; height:1em; max-width:1em; max-height:1em; vertical-align:-0.125em;
}

/* Onebox 链接预览卡片 */
.post-content aside.onebox{
  border:1px solid var(--border);
  border-radius:12px;
  padding:12px 14px;
  margin:10px 0;
  background:rgba(148,163,184,.08);
  overflow:hidden;
}
.post-content aside.onebox::after{ content:""; display:table; clear:both; }
.post-content aside.onebox header.source{ display:flex; align-items:center; gap:6px; margin-bottom:6px; font-size:12px; color:var(--muted); }
.post-content aside.onebox img.site-icon{ width:16px!important; height:16px!important; margin:0!important; box-shadow:none!important; border-radius:3px!important; display:inline-block!important; }
.post-content aside.onebox h3, .post-content aside.onebox h4{ margin:2px 0 6px; font-size:1em; line-height:1.4; }
.post-content aside.onebox p{ margin:0 0 6px; font-size:.92em; color:var(--muted); }
.post-content aside.onebox p:last-child{ margin-bottom:0; }
.post-content aside.onebox img.thumbnail, .post-content aside.onebox img.onebox-avatar, .post-content aside.onebox .aspect-image img, .post-content aside.onebox .aspect-image-full-size img, .post-content aside.onebox .github-row img.thumbnail{
  float:right;
  max-width:128px!important;
  max-height:92px!important;
  width:auto!important;
  height:auto!important;
  object-fit:contain;
  margin:0 0 6px 12px!important;
  box-shadow:none!important;
  border-radius:8px!important;
}
.post-content aside.github-onebox .github-onebox__header{ display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px; }
.post-content aside.github-onebox .github-onebox__label, .post-content aside.github-onebox .github-onebox__repo{ display:inline-flex; align-items:center; gap:4px; }
.post-content aside.github-onebox svg{ width:15px!important; height:15px!important; fill:currentColor; }
.post-content a.inline-onebox{ padding:1px 6px; border-radius:6px; background:rgba(148,163,184,.12); border:1px solid var(--border); }

/* 嵌入视频 / 离线卡片 */
.post-content .ld-embed{
  display:flex;align-items:center;gap:12px;
  padding:11px 14px;margin:10px 0;
  border-radius:12px;border:1px solid var(--border);
  background:rgba(148,163,184,.08);color:var(--text);text-decoration:none;
}
.post-content .ld-embed:hover{background:rgba(99,102,241,.12);text-decoration:none;}
.post-content .ld-embed-ico{width:34px;height:34px;border-radius:10px;background:rgba(99,102,241,.18);color:var(--link);display:grid;place-items:center;flex-shrink:0;font-size:14px;}
.post-content .ld-embed-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
.post-content .ld-embed-main b{font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.post-content .ld-embed-main i{font-style:normal;font-size:11.5px;color:var(--muted2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.post-content .ld-embed-go{color:var(--link);font-weight:700;flex-shrink:0;}
.post-content .ld-video{margin:10px 0;border-radius:12px;overflow:hidden;border:1px solid var(--border);background:rgba(2,6,23,.25);}
.post-content .ld-video video{display:block;width:100%;max-height:480px;background:#000;}
.post-content .ld-video-link{display:block;padding:7px 12px;font-size:12px;color:var(--link);background:rgba(148,163,184,.08);}
.post-content audio{max-width:100%;margin:8px 0;}

.ld-export-image{
  margin:10px 0;
  cursor:pointer;
  border-radius:12px;
  box-shadow:0 12px 35px rgba(2,6,23,0.35);
  transition: transform .12s ease;
}
.ld-export-image:hover{ transform: translateY(-1px); }
.footer{
  margin:18px 0 6px;
  text-align:center;
  font-size:11px;
  color:var(--muted2);
  line-height:1.6;
  opacity:.95;
}

/* drawer */
.drawer{
  position:fixed; inset:0;
  background:rgba(2,6,23,0.72);
  display:none;
  z-index:99;
}
.drawer .panel{
  position:absolute;
  right:16px; top:16px; bottom:16px;
  width:min(420px, calc(100vw - 32px));
  background:var(--panel);
  border:1px solid var(--border);
  border-radius:18px;
  box-shadow:var(--shadow);
  backdrop-filter:var(--glass);
  padding:14px;
  display:flex;
  flex-direction:column;
  gap:12px;
}
.drawer h2{margin:0;font-size:14px}
.drawer .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.drawer .list{flex:1;overflow:auto;border:1px solid var(--border);border-radius:14px;padding:8px;background:rgba(2,6,23,0.10);}
.drawer a.item{
  display:flex;flex-direction:column;gap:3px;
  padding:8px 10px;border-radius:12px;
  color:var(--text);
}
.drawer a.item:hover{background:rgba(99,102,241,0.12);text-decoration:none}
.drawer .toc-row{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12.5px}
.drawer .toc-snip{font-size:11px;color:var(--muted2);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.drawer .toc-op{font-size:10px;padding:1px 5px;border-radius:4px;background:rgba(34,197,94,.18);color:#22c55e}
.drawer .toc-sol{font-size:10px;padding:1px 5px;border-radius:4px;background:rgba(34,197,94,.22);color:#22c55e}
.drawer .muted{color:var(--muted2);font-size:11px}

/* lightbox */
#lightbox{
  position:fixed; inset:0;
  background:rgba(2,6,23,0.92);
  display:none;
  align-items:center;
  justify-content:center;
  z-index:999;
}
#lightbox img{
  max-width:92vw;
  max-height:92vh;
  border-radius:16px;
  box-shadow:0 24px 70px rgba(0,0,0,0.75);
}
#lightbox .top{
  position:absolute;
  top:14px; left:14px; right:14px;
  display:flex;align-items:center;justify-content:space-between;gap:10px;
  pointer-events:none;
}
#lightbox .top .hint{
  pointer-events:none;
  color:#e5e7eb;
  font-size:12px;
  opacity:.88;
}
#lightbox .top .actions{
  pointer-events:auto;
  display:flex;gap:8px;
}
#lightbox .top .actions button{
  border:1px solid rgba(148,163,184,0.25);
  background:rgba(15,23,42,0.55);
  color:#e5e7eb;
  border-radius:12px;
  padding:8px 10px;
  cursor:pointer;
  font-size:12px;
}
mark.ld-mark{
  padding:0 2px;
  border-radius:4px;
  background:rgba(34,197,94,0.35);
  color:inherit;
}
mark.ld-mark.cur{
  background:#f59e0b;
  color:#0f172a;
}
.post.ld-hit{
  outline:2px solid rgba(34,197,94,0.35);
}
.cl-top-btn{
  position:fixed;right:20px;bottom:22px;z-index:50;
  width:40px;height:40px;border-radius:50%;
  border:1px solid var(--border);
  background:var(--panel);color:var(--text);
  box-shadow:var(--shadow2);backdrop-filter:var(--glass);
  cursor:pointer;font-size:16px;font-weight:800;
  opacity:0;pointer-events:none;transform:translateY(8px);
  transition:opacity .18s, transform .18s;
}
.cl-top-btn.show{opacity:1;pointer-events:auto;transform:translateY(0);}

.badge-category__wrapper, .badge-category{
  display:inline-flex;align-items:center;gap:6px;vertical-align:middle;
}
.badge-category{
  padding:2px 8px;border-radius:999px;line-height:1.2;font-size:12px;
  background:var(--category-badge-color, rgba(148,163,184,0.12));
  color:var(--category-badge-text-color, var(--text));
  border:1px solid rgba(148,163,184,0.18);
}
.badge-category svg, .badge-category svg svg{
  width:1em;height:1em;max-width:1em;max-height:1em;flex:0 0 1em;
}
.badge-category svg path{ fill:currentColor; }

/* 字号、解决方案汇总、回复、Boosts、Reactions、投票、签名、工具 */
.fs-ctrl{ display:inline-flex; align-items:center; border:1px solid var(--border); border-radius:12px; overflow:hidden; }
.fs-ctrl button{ border:0; background:transparent; color:var(--text); padding:6px 8px; font-size:12px; cursor:pointer; }
.fs-ctrl span{ font-size:11px; color:var(--muted2); padding:0 4px; min-width:30px; text-align:center; }
.cl-sol-box{ margin-top:12px; background:var(--card); border:1px solid rgba(34,197,94,.38); border-left:4px solid #22c55e; border-radius:16px; padding:12px 15px; box-shadow:var(--shadow2); }
.cl-sol-box summary{ cursor:pointer; font-weight:800; font-size:13px; color:#22c55e; }
.cl-sol-list{ display:flex; flex-direction:column; gap:5px; margin-top:9px; }
.cl-sol-item{ display:flex; align-items:center; gap:8px; padding:6px 10px; border-radius:10px; background:rgba(34,197,94,.08); color:var(--text); font-size:12.5px; text-decoration:none; }
.cl-sol-item:hover{ background:rgba(34,197,94,.16); text-decoration:none; }
.cl-sol-item b{ color:#22c55e; flex-shrink:0; }
.cl-sol-item i{ font-style:normal; color:var(--muted2); overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
.cl-reply-chip{ display:inline-flex; align-items:center; gap:4px; color:var(--link); background:rgba(99,102,241,.14); padding:1px 8px; border-radius:999px; font-size:11px; font-weight:600; text-decoration:none; }
.cl-reply-chip.missing{ opacity:.6; }
.cl-reply-av{ width:15px; height:15px; border-radius:50%; object-fit:cover; }
.cl-foot{ display:flex; flex-wrap:wrap; align-items:center; gap:7px; margin-top:12px; padding-top:9px; border-top:1px dashed var(--border); }
.cl-react{ display:inline-flex; align-items:center; gap:4px; padding:2px 9px; border-radius:999px; background:rgba(148,163,184,.12); border:1px solid var(--border); font-size:12px; color:var(--text); }
.ld-replies-btn{ display:inline-flex; align-items:center; gap:5px; padding:4px 11px; border-radius:8px; border:1px solid var(--border); background:rgba(148,163,184,.14); color:var(--muted); font-size:12px; font-weight:600; cursor:pointer; transition:background .15s,color .15s,border-color .15s; }
.ld-replies-btn:hover, .ld-replies-btn.is-open{ background:rgba(148,163,184,.24); color:var(--text); border-color:var(--border); }
.ld-replies-chev{ width:14px; height:14px; transition:transform .18s ease; flex-shrink:0; }
.ld-replies-btn.is-open .ld-replies-chev{ transform:rotate(180deg); }
.ld-replies-panel{ position:relative; margin-top:10px; padding-left:4px; }
.ld-replies-panel::before{ content:""; position:absolute; left:21px; top:0; bottom:14px; width:1.5px; background:var(--border); }
.ld-reply-item{ position:relative; display:flex; align-items:flex-start; gap:12px; padding:12px 0 8px; }
.ld-reply-item + .ld-reply-item{ border-top:1px dashed var(--border); }
.ld-reply-av{ position:relative; z-index:1; width:36px; height:36px; border-radius:50%; overflow:hidden; flex-shrink:0; border:1px solid var(--border); background:var(--card); display:grid; place-items:center; }
.ld-reply-av img{ width:100%; height:100%; object-fit:cover; display:block; }
.ld-reply-av-fb{ font-size:13px; font-weight:800; color:var(--text); }
.ld-reply-main{ flex:1; min-width:0; }
.ld-reply-head{ display:flex; flex-wrap:wrap; align-items:baseline; gap:6px; margin-bottom:5px; font-size:12.5px; }
.ld-reply-name{ font-weight:800; color:var(--text); }
.ld-reply-uname, .ld-reply-utitle{ color:var(--muted2); font-size:12px; }
.ld-reply-meta{ margin-left:auto; color:var(--muted2); font-size:11px; }
.ld-reply-body{ font-size:calc(var(--cl-fs) * 0.96); line-height:1.72; color:var(--text); }
.ld-reply-body p:last-child{ margin-bottom:0; }
.ld-reply-acts{ display:flex; align-items:center; gap:10px; margin-top:10px; }
.ld-reply-collapse{ position:relative; z-index:1; width:30px; height:30px; border-radius:8px; border:1px solid var(--border); background:var(--card); color:var(--muted); display:inline-grid; place-items:center; cursor:pointer; margin-left:-44px; margin-right:6px; transition:background .15s,color .15s; }
.ld-reply-collapse:hover{ background:rgba(148,163,184,.2); color:var(--text); }
.ld-reply-collapse svg{ width:15px; height:15px; }
.ld-reply-jump{ display:inline-flex; align-items:center; gap:5px; padding:4px 9px; border-radius:8px; border:0; background:transparent; color:var(--muted2); font-size:12.5px; font-weight:600; cursor:pointer; transition:background .15s,color .15s; }
.ld-reply-jump:hover{ background:rgba(99,102,241,.14); color:var(--link); }
.ld-reply-jump svg{ width:14px; height:14px; }
.ld-return-bar{ position:fixed; left:50%; bottom:22px; transform:translateX(-50%); z-index:80; display:inline-flex; align-items:center; gap:4px; padding:5px 6px 5px 12px; border-radius:999px; background:var(--panel); border:1px solid var(--border); box-shadow:var(--shadow); backdrop-filter:var(--glass); }
.ld-return-bar[hidden]{ display:none!important; }
.ld-return-go{ border:0; background:transparent; color:var(--link); font-size:12.5px; font-weight:700; cursor:pointer; padding:3px 6px; }
.ld-return-go:hover{ text-decoration:underline; }
.ld-return-x{ border:0; background:transparent; color:var(--muted2); width:24px; height:24px; border-radius:50%; cursor:pointer; font-size:12px; display:inline-grid; place-items:center; }
.ld-return-x:hover{ background:rgba(148,163,184,.2); color:var(--text); }
.cl-boosts{ display:flex; flex-wrap:wrap; gap:6px 7px; margin-top:10px; align-items:center; }
.cl-boost{ display:inline-flex; align-items:center; gap:6px; max-width:100%; padding:3px 10px 3px 4px; border-radius:999px; background:rgba(148,163,184,.12); border:1px solid var(--border); font-size:12px; line-height:1.35; color:var(--text); }
.cl-boost.is-extra{ display:none; }
.cl-boosts.expanded .cl-boost.is-extra{ display:inline-flex; }
.cl-boost-av{ width:20px; height:20px; border-radius:50%; object-fit:cover; flex-shrink:0; display:inline-grid; place-items:center; }
.cl-boost-av-fb{ background:var(--accent); color:#fff; font-size:10px; font-weight:700; }
.cl-boost-txt p{ display:inline; margin:0; }
.cl-boost-txt img{ display:inline-block!important; width:1.2em!important; height:1.2em!important; margin:0 1px!important; box-shadow:none!important; border-radius:0!important; }
.cl-boost-more{ border:1px dashed var(--border); background:transparent; color:var(--link); border-radius:999px; padding:3px 10px; font-size:11.5px; cursor:pointer; }
.cl-sig{ margin-top:10px; padding-top:8px; border-top:1px dashed var(--border); font-size:11.5px; color:var(--muted2); }
.cl-sig img{ max-height:60px; max-width:100%; vertical-align:middle; }
.cl-copy-btn{ position:absolute; top:6px; right:7px; border:1px solid var(--border); background:rgba(148,163,184,.18); color:var(--text); border-radius:7px; padding:2px 8px; font-size:11px; cursor:pointer; }
.post-content .ld-spoiler{ filter:blur(6px); cursor:pointer; transition:filter .18s; user-select:none; }
.post-content .ld-spoiler.revealed{ filter:none; user-select:auto; }
.post-content .ld-date{ display:inline-block; padding:0 6px; border-radius:6px; background:rgba(148,163,184,.14); font-size:.92em; }
.post-content a.attachment{ display:inline-flex; align-items:center; gap:5px; padding:3px 10px; border-radius:8px; background:rgba(148,163,184,.12); border:1px solid var(--border); font-weight:600; }
.post-content a.attachment::before{ content:"📎"; }
.post-content .chcklst-box{ position:relative; display:inline-block; width:1em; height:1em; margin-right:5px; vertical-align:-.14em; border-radius:3px; border:1.5px solid var(--muted); }
.post-content .chcklst-box[data-ck="1"]{ background:#22c55e; border-color:#22c55e; }
.post-content .chcklst-box[data-ck="1"]::after{ content:"✓"; position:absolute; inset:0; display:grid; place-items:center; color:#fff; font-size:.78em; font-weight:900; line-height:1; }
.post-content .ld-grid{ display:flex; gap:8px; margin:8px 0; }
.post-content .d-image-grid-column{ flex:1; min-width:0; display:flex; flex-direction:column; gap:8px; }

/* 帖子引用卡片：头像、标题、分类徽章与正文融为一体 */
.post-content aside.quote{
  margin:12px 0;
  border-radius:14px;
  border:1px solid var(--border);
  border-left:3.5px solid var(--accent);
  background:var(--quote);
  overflow:hidden;
}
.post-content aside.quote > .title{
  display:flex;
  align-items:center;
  justify-content:flex-start;
  flex-wrap:wrap;
  gap:8px;
  padding:8px 12px;
  background:rgba(99,102,241,.07);
  border-bottom:1px solid var(--border);
  font-size:13px;
  font-weight:600;
  line-height:1.4;
  color:var(--text);
}
html[data-theme="light"] .post-content aside.quote > .title{
  background:rgba(99,102,241,.06);
}
.post-content aside.quote > .title img.avatar{
  width:22px!important;
  height:22px!important;
  min-width:22px;
  border-radius:50%!important;
  object-fit:cover;
  margin:0!important;
  padding:0!important;
  box-shadow:none!important;
  border:1px solid var(--border);
  flex-shrink:0;
  cursor:default!important;
}
.post-content aside.quote > .title .quote-title__text-content{
  display:flex;
  align-items:center;
  flex-wrap:wrap;
  gap:6px;
  min-width:0;
  flex:1;
}
.post-content aside.quote > .title a{
  color:var(--text);
  font-weight:700;
}
.post-content aside.quote > .title a:hover{
  color:var(--link);
}
.post-content aside.quote > .title .badge-category{
  font-size:11px;
  padding:1px 7px;
  line-height:1.35;
}
.post-content aside.quote[data-quote-post] > .title{
  cursor:pointer;
}
.post-content aside.quote[data-quote-post] > .title::after{
  content:"↗ 跳楼";
  margin-left:auto;
  font-size:11px;
  font-weight:700;
  color:var(--link);
  flex-shrink:0;
}
.post-content aside.quote > blockquote{
  margin:0!important;
  padding:10px 14px!important;
  border:0!important;
  border-radius:0!important;
  background:transparent!important;
  font-size:.94em;
  line-height:1.72;
  color:var(--muted);
}
.post-content aside.quote > blockquote p:last-child{
  margin-bottom:0;
}

.ld-poll{ margin:10px 0; padding:12px 14px; border-radius:12px; border:1px solid var(--border); background:rgba(148,163,184,.08); }
.ld-poll-head{ display:flex; align-items:center; gap:8px; font-weight:700; font-size:13px; }
.ld-poll-title{ flex:1; }
.ld-poll-tag{ font-size:11px; padding:1px 8px; border-radius:999px; background:rgba(34,197,94,.16); color:#22c55e; }
.ld-poll-tag.closed{ background:rgba(148,163,184,.16); color:var(--muted2); }
.ld-poll-sub{ font-size:11.5px; color:var(--muted2); margin:3px 0 9px; }
.ld-poll-opt{ margin-bottom:8px; }
.ld-poll-opt:last-child{ margin-bottom:0; }
.ld-poll-row{ display:flex; align-items:flex-start; justify-content:space-between; gap:10px; font-size:12.5px; line-height:1.5; margin-bottom:4px; }
.ld-poll-label{ flex:1; min-width:0; }
.ld-poll-label p{ margin:0; display:inline; }
.ld-poll-val{ flex-shrink:0; white-space:nowrap; color:var(--muted2); font-variant-numeric:tabular-nums; }
.ld-poll img.emoji, .ld-poll img.ld-emoji{ display:inline-block!important; width:1.25em!important; height:1.25em!important; max-width:1.25em!important; max-height:1.25em!important; vertical-align:-0.2em!important; margin:0 4px 0 0!important; border:0!important; box-shadow:none!important; border-radius:0!important; }
.ld-poll-bar{ height:6px; border-radius:999px; background:rgba(148,163,184,.2); overflow:hidden; }
.ld-poll-bar i{ display:block; height:100%; background:var(--accent); border-radius:999px; }
.ld-poll-opt.lead .ld-poll-label{ font-weight:700; }

@media (max-width:768px){
  body{padding:12px}
  .header{padding:12px}
  .header > .title{flex-direction:column;align-items:stretch}
}
@media print{
  body{padding:0;background:#fff!important;color:#111!important}
  .header{position:static;box-shadow:none;backdrop-filter:none}
  .header .tools, .header .toolbar, .drawer, #lightbox, .cl-copy-btn, .cl-top-btn, .cl-bm, .cl-progress{display:none!important}
  .post{break-inside:avoid;box-shadow:none;background:#fff!important;border:1px solid #ddd!important}
}
`;

  function buildClassicHtml(meta, rows, cfg, mediaInfo, exportId) {
    const escapedTitle = escapeHtml(meta.title || '');
    const tagsHtml = (meta.tags || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('');
    const statusHtml = [
      meta.hasAcceptedAnswer ? '<span class="tstatus ok">✓ 已解决</span>' : '',
      meta.closed ? '<span class="tstatus">🔒 已关闭</span>' : '',
      meta.archived ? '<span class="tstatus">🗄 已归档</span>' : '',
      meta.pinned ? '<span class="tstatus pin">📌 置顶</span>' : '',
    ].join('');
    const now = new Date().toLocaleString('zh-CN');
    const op = escapeHtml(meta.opUsername || '');
    const summary = escapeHtml(buildFilterSummary(cfg, meta));
    const theme = ['auto', 'dark', 'light'].includes(cfg.exportTheme) ? cfg.exportTheme : 'auto';
    const initFs = clampInt(cfg.readerFontSize, 12, 24, 15);
    const solvedRows = rows.filter((r) => r.isSolved === '1');
    const solBoxHtml =
      cfg.includeSolutionBox && solvedRows.length
        ? `<details class="cl-sol-box"${solvedRows.length <= 5 ? ' open' : ''}><summary>✓ 已采纳解决方案（共 ${solvedRows.length} 条，点击直达楼层）</summary><div class="cl-sol-list">${solvedRows
            .map((s) => `<a class="cl-sol-item" href="#post-${s.postNumber}" data-jump="${s.postNumber}"><b>#${s.postNumber}</b><span>@${escapeHtml(s.username)}</span><i>${escapeHtml(s.snippet || '')}</i></a>`)
            .join('')}</div></details>`
        : '';
    const themeKey = `ld_export_theme_${exportId}`;
    const fsKey = `ld_export_fs_${exportId}`;
    const bmKey = `ld_export_bm_${exportId}`;
    const script = `(${classicReaderScript.toString()})(${safeJsonForScript(themeKey)}, ${safeJsonForScript(fsKey)}, ${safeJsonForScript(bmKey)}, ${initFs});`;

    return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="${escapeHtml(theme)}" style="--cl-fs:${initFs}px">
<head>
<meta charset="UTF-8">
<title>${escapedTitle} - Linux.do 导出</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Linux.do Export Pro v${VERSION} (classic)">
<style>${CLASSIC_CSS}</style>
</head>
<body>
<div class="cl-progress"><i id="clProgress"></i></div>
<div class="wrapper">
  <div class="header" id="top">
    <div class="title">
      <h1>${escapedTitle}</h1>
      <div class="tools">
        <div class="fs-ctrl" title="调节字号"><button type="button" id="clFsDec">A-</button><span id="clFsVal">${initFs}px</span><button type="button" id="clFsInc">A+</button></div>
        <button class="btn ghost" id="btnPrint" title="打印 / 另存 PDF">🖨 打印</button>
        <button class="btn ghost" id="btnDrawer" title="目录/过滤">☰ 目录</button>
        <button class="btn ghost" id="btnTheme" title="切换主题">🌓 主题</button>
      </div>
    </div>

    <div class="pills">
      ${meta.categoryName ? `<span class="category">${escapeHtml(meta.categoryName)}</span>` : ''}
      ${tagsHtml}
      ${statusHtml}
    </div>

    <div class="meta">
      主题 ID：${escapeHtml(meta.id)} ・ 导出楼层数：${rows.length} ・ 导出时间：${escapeHtml(now)}<br>
      原始链接：<a href="${escapeHtml(meta.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(meta.url)}</a><br>
      楼主：<b>@${op || '未知'}</b> ・ 过滤：<span class="small">${summary || '无'}</span><br>
      离线资源：${mediaInfo.offline ? '已尝试 base64（离线可看）' : '关闭（图片保持在线）'} ・ 图片总数：${mediaInfo.imgTotal} ・ 失败：${mediaInfo.imgFailed}
    </div>

    <div class="toolbar">
      <div class="tools">
        <input class="input" id="q" placeholder="搜索（/ 聚焦，Enter 下一处，Shift+Enter 上一处）" style="width:min(360px, 70vw)"/>
        <button class="btn" id="btnPrev">⬆ 上一处</button>
        <button class="btn" id="btnNext">⬇ 下一处</button>
        <span class="small" id="hitInfo">0 命中</span>
      </div>
      <div class="tools">
        <input class="input" id="jump" placeholder="跳转楼层 #例如 233" style="width:160px"/>
        <button class="btn primary" id="btnGo">Go</button>
      </div>
    </div>
  </div>

  ${solBoxHtml}
  <div class="content" id="posts">
    ${rows
      .map((p) => {
        if (p.isAction) {
          return `<div class="post cl-action" id="post-${p.postNumber}" data-postno="${p.postNumber}" data-user="${escapeHtml(p.username || '')}" data-is-op="0" data-has-img="0" data-has-code="0" data-solved="0" data-bm="0" data-snippet="${escapeHtml(p.snippet || '')}"><span>⚙ <b>@${escapeHtml(p.username || '')}</b> ${escapeHtml(p.actionLabel || '')}</span><span class="small">${escapeHtml(p.dateFormatted || '')} · #${p.postNumber}</span></div>`;
        }
        return `
      <div class="post${p.isSolved === '1' ? ' is-solved' : ''}${p.isWhisper ? ' is-whisper' : ''}${p.isDeleted ? ' is-deleted' : ''}" id="post-${p.postNumber}"
        data-postno="${p.postNumber}"
        data-user="${escapeHtml(p.username || '')}"
        data-is-op="${p.isOp}"
        data-has-img="${p.hasImg}"
        data-has-code="${p.hasCode}"
        data-solved="${p.isSolved || '0'}"
        data-bm="0"
        data-display-name="${escapeHtml(p.name || p.username || '')}"
        data-utitle="${escapeHtml(p.userTitle || '')}"
        data-date="${escapeHtml(p.dateFormatted || '')}"
        data-snippet="${escapeHtml(p.snippet || '')}">
        <div class="post-header">
          <div class="avatar">${p.avatarSrc ? `<img src="${p.avatarSrc}" data-original="${escapeHtml(p.avatarUrl || '')}" alt="${escapeHtml(p.username || '')}">` : ''}</div>
          <div class="pmeta">
            <div class="uname">
              <span>${escapeHtml(p.name || p.username || '')}${p.name && p.username ? ` <span class="small">(@${escapeHtml(p.username)})</span>` : ''}</span>
              ${p.isOp === '1' ? `<span class="op">OP</span>` : ''}
              ${p.isSolved === '1' ? `<span class="solved-tag">✓ 解决方案</span>` : ''}
              ${p.isAdmin ? `<span class="mod-tag">管理员</span>` : p.isMod ? `<span class="mod-tag">版主</span>` : ''}
              ${p.isWhisper ? `<span class="whisper-tag">密语</span>` : ''}
              ${p.userTitle ? `<span class="utitle">${escapeHtml(p.userTitle)}</span>` : ''}
              ${p.viaIosApp ? `<span class="utitle" title="来自官方 iOS App">📱 ${escapeHtml(p.iosDeviceName || 'iOS App')}</span>` : ''}
            </div>
            <div class="udate"><span>${escapeHtml(p.dateFormatted || '')}</span>${p.isEdited ? `<span class="cl-edited" title="最后编辑于 ${escapeHtml(p.updatedFormatted || '')}">已编辑</span>` : ''}${p.replyChip || ''}</div>
          </div>
          <div class="pacts">
            <a class="badge" href="#post-${p.postNumber}" data-jump="${p.postNumber}">#${p.postNumber}</a>
            <button type="button" class="cl-bm" data-bm="${p.postNumber}" title="收藏书签">☆</button>
          </div>
        </div>
        ${p.notices && p.notices.length ? `<div class="cl-notice">${p.notices.map(escapeHtml).join(' · ')}</div>` : ''}
        <div class="post-content">
          ${p.contentHtml}
        </div>
        ${p.pollsHtml || ''}${p.sigHtml || ''}
        ${p.reactionsHtml || p.repliesHtml ? `<div class="cl-foot">${p.reactionsHtml || ''}${p.repliesHtml || ''}</div>` : ''}
        ${p.repliesPanelHtml || ''}
        ${p.boostsHtml || ''}
      </div>
    `;
      })
      .join('')}

    <div class="footer">
      由「Linux.do 导出 Pro v${VERSION}」生成：离线可阅读、可搜索、可按楼主/含图/含代码/解决方案/书签/用户过滤、可一键切主题与字号；支持图片 Lightbox 预览。<br>
      图片元素保留 <code>data-original</code>（原始链接），右键复制即可。
    </div>
  </div>
</div>

<button type="button" class="cl-top-btn" id="clTopBtn" title="回到顶部">↑</button>
<div class="ld-return-bar" id="ldReturnBar" hidden><button type="button" class="ld-return-go" id="ldReturnGo">↩ 返回</button><button type="button" class="ld-return-x" id="ldReturnX" title="关闭">✕</button></div>

<!-- Drawer -->
<div class="drawer" id="drawer">
  <div class="panel">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
      <h2>目录 / 过滤</h2>
      <button class="btn" id="btnCloseDrawer">关闭 ✕</button>
    </div>

    <div class="row">
      <label class="btn" style="gap:6px;"><input type="checkbox" id="fOp" />只看楼主</label>
      <label class="btn" style="gap:6px;"><input type="checkbox" id="fImg" />只看含图</label>
      <label class="btn" style="gap:6px;"><input type="checkbox" id="fCode" />只看含代码</label>
      <label class="btn" style="gap:6px;"><input type="checkbox" id="fSol" />只看解决方案</label>
      <label class="btn" style="gap:6px;"><input type="checkbox" id="fBm" />只看书签</label>
      <input class="input" id="fUser" placeholder="只看某用户（username）" style="flex:1;min-width:160px;" />
    </div>

    <div class="row">
      <button class="btn" id="btnApply">应用过滤</button>
      <button class="btn" id="btnReset">还原显示</button>
      <span class="muted" id="fInfo">显示 ${rows.length} 楼</span>
    </div>

    <div class="list" id="toc"></div>

    <div class="muted">
      快捷键：<b>/</b> 搜索・<b>Enter</b> 下一处・<b>Shift+Enter</b> 上一处・<b>g</b> 跳转・<b>j/k</b> 上下楼・<b>t</b> 主题・<b>Esc</b> 关闭弹窗
    </div>
  </div>
</div>

<!-- Lightbox -->
<div id="lightbox">
  <div class="top">
    <div class="hint">点击空白处或按 Esc 关闭</div>
    <div class="actions">
      <button id="lbOpen">打开原图</button>
      <button id="lbClose">关闭 ✕</button>
    </div>
  </div>
  <img id="lbImg" src="" alt="">
</div>

<script>
${script}
</script>
</body>
</html>`;
  }

  /* ==========================================================================
   * 9. 现代 / 纸质排版：Discourse cooked 全结构适配器
   * ======================================================================== */
  function planImage(img, cfg) {
    const src = toAbs(img.getAttribute('src') || img.getAttribute('data-src') || '');
    const cls = img.getAttribute('class') || '';
    let kind = 'content';
    if (isEmojiImgElement(img)) kind = 'emoji';
    else if (/\bavatar\b|onebox-avatar/.test(cls) || img.closest('aside.quote .title')) kind = 'avatar';
    else if (/site-icon|favicon/.test(cls) || img.closest('header.source')) kind = 'icon';
    else if (img.closest('aside.onebox, .onebox, .lazy-video-container, .video-onebox, .youtube-onebox, .onebox-body')) kind = 'thumb';
    let full = src;
    let url = src;
    if (kind === 'content') {
      const a = img.closest('a');
      const href = a ? toAbs(a.getAttribute('href') || '') : '';
      if (a && a.classList.contains('lightbox') && /^https?:/.test(href)) full = href;
      else if (/^https?:/.test(href) && /\.(png|jpe?g|gif|webp|avif|bmp)(\?|#|$)/i.test(href)) full = href;
      if (cfg.imageQuality === 'original' && /^https?:/.test(full)) url = full;
    }
    return { kind, url, full };
  }

  function embedTargetUrl(src) {
    try {
      const u = new URL(src);
      const host = u.hostname.replace(/^www\./, '');
      if (/player\.bilibili\.com$/.test(u.hostname)) {
        const bv = u.searchParams.get('bvid');
        const aid = u.searchParams.get('aid');
        if (bv) return `https://www.bilibili.com/video/${bv}`;
        if (aid) return `https://www.bilibili.com/video/av${aid}`;
      }
      if (/youtube(-nocookie)?\.com$/.test(host) && u.pathname.startsWith('/embed/')) return `https://www.youtube.com/watch?v=${u.pathname.split('/')[2]}`;
      if (host === 'player.vimeo.com') return `https://vimeo.com/${u.pathname.split('/').pop()}`;
      return src;
    } catch (_) {
      return src;
    }
  }

  function makeEmbedCard(doc, src, title, kindLabel) {
    const href = embedTargetUrl(src);
    let host = '';
    try {
      host = new URL(href).hostname.replace(/^www\./, '');
    } catch (_) {}
    const a = doc.createElement('a');
    a.className = 'ld-embed';
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const ico = doc.createElement('span');
    ico.className = 'ld-embed-ico';
    ico.textContent = '▶';
    const main = doc.createElement('span');
    main.className = 'ld-embed-main';
    const b = doc.createElement('b');
    b.textContent = title || kindLabel || '嵌入内容';
    const i = doc.createElement('i');
    i.textContent = host ? `${host} · 离线不可播放，点击在线打开` : href;
    main.appendChild(b);
    main.appendChild(i);
    const go = doc.createElement('span');
    go.className = 'ld-embed-go';
    go.textContent = '↗';
    a.appendChild(ico);
    a.appendChild(main);
    a.appendChild(go);
    return a;
  }

  function renderPollHtml(poll, media, offline = true) {
    if (!poll) return '';
    const voters = Number(poll.voters) || 0;
    const title = escapeHtml(poll.title || '');
    const closed = poll.status === 'closed';
    const typeLabel = poll.type === 'multiple' ? '多选' : poll.type === 'number' ? '数值' : '单选';
    const opts = poll.options || [];
    const maxVotes = Math.max(0, ...opts.map((o) => Number(o.votes) || 0));
    const hidden = opts.every((o) => o.votes == null);
    const cleanOptHtml = (raw) => {
      if (!raw) return '';
      if (!INERT_DOC || !/<[a-z]/i.test(raw)) return escapeHtml(raw);
      const box = parseInert(raw);
      box.querySelectorAll('script, style').forEach((n) => n.remove());
      box.querySelectorAll('a[href]').forEach((a) => {
        const abs = toAbs(a.getAttribute('href') || '');
        if (abs) {
          a.setAttribute('href', abs);
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
        }
      });
      box.querySelectorAll('img').forEach((im) => {
        const abs = toAbs(im.getAttribute('src') || im.getAttribute('data-src') || '');
        const resolved = offline && media && abs && media.get(abs) ? media.get(abs) : abs;
        if (resolved) im.setAttribute('src', resolved);
        ['srcset', 'data-src', 'sizes'].forEach((k) => im.removeAttribute(k));
        if (isEmojiImgElement(im)) {
          im.classList.add('emoji', 'ld-emoji');
          im.removeAttribute('width');
          im.removeAttribute('height');
        }
        im.setAttribute('loading', 'lazy');
      });
      return box.innerHTML;
    };
    const rows = opts
      .map((opt) => {
        const votes = Number(opt.votes) || 0;
        const pct = voters > 0 ? Math.round((votes / voters) * 100) : 0;
        const lead = votes > 0 && votes === maxVotes;
        return `<div class="ld-poll-opt${lead ? ' lead' : ''}"><div class="ld-poll-row"><span class="ld-poll-label">${cleanOptHtml(opt.html || '')}</span>${hidden ? '' : `<span class="ld-poll-val">${votes} 票 · ${pct}%</span>`}</div><div class="ld-poll-bar"><i style="width:${hidden ? 0 : pct}%"></i></div></div>`;
      })
      .join('');
    const closeAt = poll.close ? ` · 截止 ${escapeHtml(formatDateTime(poll.close))}` : '';
    return `<div class="ld-poll"><div class="ld-poll-head"><span class="ld-poll-ico">▤</span><span class="ld-poll-title">${title || '投票'}</span><span class="ld-poll-tag${closed ? ' closed' : ''}">${closed ? '已结束' : '进行中'}</span></div><div class="ld-poll-sub">${typeLabel} · ${voters} 人参与${closeAt}${hidden ? ' · 结果暂不可见' : ''}</div>${rows}</div>`;
  }

  // 第一步：解析 + 规划图片（不改 src），收集需要离线化的资源
  function prepareReaderDocs(meta, posts, cfg) {
    const items = new Map();
    const add = (url, small) => {
      if (/^https?:/.test(url)) items.set(url, { small: !!small });
    };
    const docs = posts.map((post) => {
      const root = parseInert(post.cooked || '');
      root.querySelectorAll('img').forEach((img) => {
        const plan = planImage(img, cfg);
        img.__ldPlan = plan;
        if (!cfg.offlineMode) return;
        if (plan.kind === 'content' || plan.kind === 'thumb') add(plan.url, false);
        else if (plan.kind === 'emoji' && cfg.offlineEmojis) add(plan.url, true);
        else if ((plan.kind === 'avatar' || plan.kind === 'icon') && cfg.offlineAvatars) add(plan.url, true);
      });
      if (cfg.includeBoosts && Array.isArray(post.boosts)) {
        for (const rawB of post.boosts) {
          const b = normalizeBoostItem(rawB);
          if (!b) continue;
          if (cfg.offlineMode && cfg.offlineAvatars && b.avatarTemplate) add(avatarUrlFromTemplate(b.avatarTemplate, 48), true);
          if (cfg.offlineMode && cfg.offlineEmojis && b.cooked) {
            const broot = parseInert(b.cooked);
            broot.querySelectorAll('img').forEach((im) => {
              const s = toAbs(im.getAttribute('src') || '');
              if (/^https?:/.test(s)) add(s, true);
            });
          }
        }
      }
      if (cfg.offlineMode && cfg.includePolls && Array.isArray(post.polls)) {
        for (const pl of post.polls) {
          for (const opt of pl.options || []) {
            if (!opt || !opt.html || !/<img/i.test(opt.html)) continue;
            const proot = parseInert(opt.html);
            proot.querySelectorAll('img').forEach((im) => {
              const isEm = isEmojiImgElement(im);
              if (isEm && !cfg.offlineEmojis) return;
              const s = toAbs(im.getAttribute('src') || im.getAttribute('data-src') || '');
              if (/^https?:/.test(s)) add(s, isEm);
            });
          }
        }
      }
      if (cfg.offlineMode && cfg.includeSignatures) {
        const sig = post.user_signature || (post.user_custom_fields && post.user_custom_fields.signature_cooked) || '';
        if (sig && /<img/i.test(sig)) {
          const sroot = parseInert(sig);
          sroot.querySelectorAll('img').forEach((im) => {
            const s = toAbs(im.getAttribute('src') || im.getAttribute('data-src') || '');
            if (/^https?:/.test(s)) add(s, true);
          });
        }
      }
      if (cfg.offlineMode && cfg.offlineAvatars) {
        if (post.avatar_template) add(avatarUrlFromTemplate(post.avatar_template, 96), true);
        if (post.reply_to_user && post.reply_to_user.avatar_template) add(avatarUrlFromTemplate(post.reply_to_user.avatar_template, 96), true);
      }
      return { post, root };
    });
    if (cfg.offlineMode && cfg.offlineAvatars) {
      if (meta.opAvatarTemplate) add(avatarUrlFromTemplate(meta.opAvatarTemplate, 96), true);
      for (const u of (meta.participants || []).slice(0, 12)) if (u.avatarTemplate) add(avatarUrlFromTemplate(u.avatarTemplate, 96), true);
    }
    return { docs, items };
  }

  // 第二步：结构规整 + 回填离线资源
  function finalizeReaderDoc(root, post, ctx) {
    const doc = root.ownerDocument;
    const pn = Number(post.post_number) || 0;
    const pref = `p${pn}-`;
    const usedPolls = new Set();

    root.querySelectorAll('div[style*="-9999px"], .codeblock-buttons, .copy-codeblocks, .quote-controls, .cooked-selection-barrier, a.anchor, .lightbox-wrapper .meta, script, style, noscript, .spoiler-blurred-placeholder').forEach((n) => n.remove());

    // 雪碧图图标在离线文件中无法显示：直接移除，避免出现空白大方块
    root.querySelectorAll('svg').forEach((svg) => {
      const use = svg.querySelector('use');
      const href = use ? use.getAttribute('href') || use.getAttribute('xlink:href') || '' : '';
      if (use && (href.startsWith('#') || href.includes('svg-sprite'))) svg.remove();
      else {
        svg.setAttribute('width', svg.getAttribute('width') || '16');
        svg.setAttribute('height', svg.getAttribute('height') || '16');
        svg.classList.add('ld-svg');
      }
    });

    // id 加楼层前缀，防止脚注/标题锚点跨楼冲突
    root.querySelectorAll('[id]').forEach((el) => {
      el.id = pref + el.id;
    });

    // 链接
    root.querySelectorAll('a[href]').forEach((a) => {
      const raw = a.getAttribute('href') || '';
      if (raw.startsWith('#')) {
        if (raw.length > 1) a.setAttribute('href', `#${pref}${raw.slice(1)}`);
        return;
      }
      if (/^javascript:/i.test(raw)) {
        a.removeAttribute('href');
        return;
      }
      const abs = toAbs(raw);
      a.setAttribute('href', abs);
      const m = abs.match(/^https?:\/\/(?:[^/]*\.)?linux\.do\/t\/(?:[^/?#]+\/)?(\d+)(?:\/(\d+))?/i);
      if (m && m[1] === String(ctx.topicId)) {
        const n = Number(m[2] || 1);
        if (ctx.exported.has(n)) a.setAttribute('data-jump', String(n));
      }
      if (!a.classList.contains('lightbox')) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
      if (a.classList.contains('mention')) a.setAttribute('title', `用户 ${a.textContent.trim()}`);
    });

    // 图片
    root.querySelectorAll('img').forEach((img) => {
      const plan = img.__ldPlan || planImage(img, ctx.cfg);
      const data = ctx.media.get(plan.url);
      img.setAttribute('src', data || plan.url);
      ['srcset', 'data-src', 'sizes', 'data-base62-sha1', 'data-dominant-color', 'data-thumbnail'].forEach((k) => img.removeAttribute(k));
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
      if (plan.kind === 'content') {
        img.classList.add('ld-img');
        img.setAttribute('data-full', plan.full || plan.url);
        const a = img.closest('a');
        if (a) {
          a.classList.add('ld-img-link');
          if (a.classList.contains('lightbox')) a.setAttribute('href', plan.full || plan.url);
          a.removeAttribute('target');
        }
      } else {
        img.classList.add(`ld-${plan.kind}`);
      }
    });

    // 图片网格
    root.querySelectorAll('.d-image-grid').forEach((g) => g.classList.add('ld-grid'));

    // iframe 嵌入（B 站 / YouTube / 其他）→ 离线卡片
    root.querySelectorAll('iframe').forEach((f) => {
      const src = toAbs(f.getAttribute('src') || f.getAttribute('data-src') || '');
      if (!src) {
        f.remove();
        return;
      }
      f.replaceWith(makeEmbedCard(doc, src, f.getAttribute('title') || '', '嵌入视频 / 页面'));
    });

    // Discourse 视频占位
    root.querySelectorAll('.video-placeholder-container').forEach((box) => {
      const src = toAbs(box.getAttribute('data-video-src') || '');
      if (!src) return;
      const wrap = doc.createElement('div');
      wrap.className = 'ld-video';
      const v = doc.createElement('video');
      v.setAttribute('controls', '');
      v.setAttribute('preload', 'metadata');
      v.setAttribute('playsinline', '');
      v.setAttribute('src', src);
      const link = doc.createElement('a');
      link.className = 'ld-video-link';
      link.href = src;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = '视频需联网播放 · 在新标签打开 ↗';
      wrap.appendChild(v);
      wrap.appendChild(link);
      box.replaceWith(wrap);
    });
    root.querySelectorAll('video, audio').forEach((m) => {
      if (m.getAttribute('src')) m.setAttribute('src', toAbs(m.getAttribute('src')));
      m.querySelectorAll('source[src]').forEach((s) => s.setAttribute('src', toAbs(s.getAttribute('src'))));
      m.setAttribute('controls', '');
      m.setAttribute('preload', 'metadata');
      if (m.tagName.toLowerCase() === 'video' && !m.closest('.ld-video')) {
        const wrap = doc.createElement('div');
        wrap.className = 'ld-video';
        m.parentNode.insertBefore(wrap, m);
        wrap.appendChild(m);
      }
    });
    root.querySelectorAll('.lazy-video-container, .youtube-onebox').forEach((box) => box.classList.add('ld-vcard'));

    // 本地时间
    root.querySelectorAll('.discourse-local-date').forEach((el) => {
      const date = el.getAttribute('data-date') || '';
      const time = el.getAttribute('data-time') || '';
      const tz = el.getAttribute('data-timezone') || '';
      let d = new Date((el.textContent || '').trim());
      if (Number.isNaN(d.getTime()) && date) d = new Date(`${date}T${time || '00:00:00'}`);
      el.textContent = Number.isNaN(d.getTime()) ? `${date}${time ? ' ' + time : ''}` : time ? formatDateTime(d) : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      el.classList.add('ld-date');
      if (tz) el.setAttribute('title', tz);
    });

    // 勾选框
    root.querySelectorAll('.chcklst-box').forEach((box) => {
      const checked = box.classList.contains('checked') || /check-square|fa-check/.test(box.className);
      box.setAttribute('data-ck', checked ? '1' : '0');
      box.textContent = '';
    });

    // 剧透
    root.querySelectorAll('.spoiler, .spoiled').forEach((sp) => {
      sp.classList.add('ld-spoiler');
      sp.setAttribute('title', '点击显示 / 隐藏剧透');
    });

    // 表格横向滚动
    root.querySelectorAll('table').forEach((t) => {
      const p = t.parentElement;
      if (p && p.classList.contains('md-table')) {
        p.classList.add('ld-table-wrap');
        return;
      }
      const wrap = doc.createElement('div');
      wrap.className = 'ld-table-wrap';
      t.parentNode.insertBefore(wrap, t);
      wrap.appendChild(t);
    });

    // 代码语言
    root.querySelectorAll('pre').forEach((pre) => {
      const code = pre.querySelector('code');
      const cls = (code && code.getAttribute('class')) || pre.getAttribute('class') || '';
      let lang = (cls.match(/lang(?:uage)?-([a-z0-9_+#.-]+)/i) || [])[1] || '';
      if (/^(auto|nohighlight|plaintext)$/i.test(lang)) lang = lang.toLowerCase() === 'plaintext' ? 'text' : '';
      if (pre.classList.contains('onebox')) pre.setAttribute('data-onebox', '1');
      pre.setAttribute('data-lang', lang);
    });

    // 引用：同帖可跳楼
    root.querySelectorAll('aside.quote').forEach((q) => {
      const t = q.getAttribute('data-topic');
      const n = Number(q.getAttribute('data-post') || 0);
      if ((!t || t === String(ctx.topicId)) && n && ctx.exported.has(n)) {
        q.setAttribute('data-quote-post', String(n));
        const title = q.querySelector('.title');
        if (title) title.setAttribute('title', `跳转到第 ${n} 楼`);
      }
      if (t && t !== String(ctx.topicId)) q.classList.add('ld-quote-ext');
    });

    // Onebox
    root.querySelectorAll('aside.onebox').forEach((o) => o.classList.add('ld-onebox'));

    // 投票：用 API 结果替换 cooked 内的静态投票
    root.querySelectorAll('.poll[data-poll-name]').forEach((pl) => {
      const name = pl.getAttribute('data-poll-name');
      const poll = ctx.pollsByName.get(name);
      if (poll && ctx.cfg.includePolls) {
        const holder = doc.createElement('div');
        holder.innerHTML = renderPollHtml(poll, ctx.media, !!ctx.cfg.offlineMode);
        pl.replaceWith(holder.firstElementChild || holder);
        usedPolls.add(name);
      } else {
        pl.classList.add('ld-poll-static');
      }
    });

    // 空段落清理
    root.querySelectorAll('p').forEach((p) => {
      if (!p.textContent.trim() && !p.querySelector('img,video,audio,iframe,br,svg,.ld-embed')) p.remove();
    });

    return { html: root.innerHTML, usedPolls };
  }

  /* ==========================================================================
   * 10. 现代卡片 / 纸质书页 —— 阅读器样式
   * ======================================================================== */
  const READER_CSS = `
:root{
  --fs:16px; --lh:1.8; --col:760px; --side-w:296px; --bar-h:60px;
  --font:"Inter","PingFang SC","Hiragino Sans GB","Microsoft YaHei UI","Microsoft YaHei","Noto Sans SC","Source Han Sans SC",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
  --font-title:var(--font);
  --mono:"JetBrains Mono","Fira Code","Cascadia Code","SFMono-Regular",ui-monospace,Menlo,Consolas,"Liberation Mono",monospace;
  --bg:#f4f6fa; --bg-deco:radial-gradient(1100px 520px at 12% -8%,rgba(64,112,244,.09),transparent 62%),radial-gradient(900px 480px at 96% -4%,rgba(139,92,246,.07),transparent 60%);
  --surface:#ffffff; --surface-2:#f4f6fa; --surface-3:#eaeef5; --hover:rgba(15,23,42,.045);
  --line:#e6e9f0; --line-2:#d6dbe5;
  --text:#151a23; --text-2:#465064; --text-3:#7c8597;
  --brand:#3366f0; --brand-2:#7c4dff; --brand-soft:rgba(51,102,240,.09); --brand-line:rgba(51,102,240,.30);
  --op:#7c4dff; --op-soft:rgba(124,77,255,.10);
  --ok:#14955a; --ok-soft:rgba(20,149,90,.10); --ok-line:rgba(20,149,90,.32);
  --warn:#c77700; --warn-soft:rgba(199,119,0,.10);
  --danger:#d93c3c; --danger-soft:rgba(217,60,60,.08);
  --mark:#ffe58a; --mark-cur:#ff9f43;
  --code-bg:#f6f8fc; --code-bar:#eef2f8; --code-line:#e1e6ef; --code-text:#1f2633;
  --tk-c:#8b95a7; --tk-s:#0f7b52; --tk-k:#7c3aed; --tk-n:#c2410c; --tk-f:#1d5fe0; --tk-add:#0f7b52; --tk-del:#c62828;
  --shadow-sm:0 1px 2px rgba(16,24,40,.05);
  --shadow:0 1px 2px rgba(16,24,40,.04),0 6px 22px -10px rgba(16,24,40,.14);
  --shadow-lg:0 24px 60px -24px rgba(16,24,40,.38);
  --radius:16px; --radius-sm:10px;
  --bar-bg:rgba(255,255,255,.78);
  --post-pad:20px 22px;
  color-scheme:light;
}
html[data-theme="dark"]{
  --bg:#0e1116; --bg-deco:radial-gradient(1100px 520px at 12% -8%,rgba(90,130,255,.10),transparent 62%),radial-gradient(900px 480px at 96% -4%,rgba(150,110,255,.08),transparent 60%);
  --surface:#151a21; --surface-2:#1a2029; --surface-3:#212833; --hover:rgba(255,255,255,.05);
  --line:#252c37; --line-2:#323a47;
  --text:#e7eaf0; --text-2:#aab3c2; --text-3:#7d8798;
  --brand:#7aa2ff; --brand-2:#a78bfa; --brand-soft:rgba(122,162,255,.13); --brand-line:rgba(122,162,255,.38);
  --op:#b59bff; --op-soft:rgba(181,155,255,.14);
  --ok:#3ccf8e; --ok-soft:rgba(60,207,142,.12); --ok-line:rgba(60,207,142,.36);
  --warn:#f2b44b; --warn-soft:rgba(242,180,75,.12);
  --danger:#ff7676; --danger-soft:rgba(255,118,118,.10);
  --mark:#8a6d00; --mark-cur:#e8730c;
  --code-bg:#0f141b; --code-bar:#151b24; --code-line:#232b37; --code-text:#d8dee9;
  --tk-c:#6c7789; --tk-s:#7ee0a8; --tk-k:#c4a5ff; --tk-n:#ffb27a; --tk-f:#8ab4ff; --tk-add:#7ee0a8; --tk-del:#ff8f8f;
  --shadow-sm:0 1px 2px rgba(0,0,0,.3);
  --shadow:0 1px 2px rgba(0,0,0,.35),0 10px 30px -14px rgba(0,0,0,.6);
  --shadow-lg:0 26px 70px -24px rgba(0,0,0,.8);
  --bar-bg:rgba(16,20,26,.78);
  color-scheme:dark;
}
html[data-style="paper"]{
  --fs-paper:calc(var(--fs) + 1px);
  --font:"Source Han Serif SC","Noto Serif SC","Songti SC","STSong","SimSun",Georgia,"Times New Roman",serif;
  --font-title:"Source Han Serif SC","Noto Serif SC","Songti SC",Georgia,serif;
  --bg:#f3ede2; --bg-deco:none;
  --surface:#faf6ee; --surface-2:#f1eadc; --surface-3:#e9dfcc; --hover:rgba(90,60,20,.05);
  --line:#e3d8c4; --line-2:#d3c5aa;
  --text:#2a2219; --text-2:#5b4c39; --text-3:#8d7d65;
  --brand:#9c4a1a; --brand-2:#b8742f; --brand-soft:rgba(156,74,26,.08); --brand-line:rgba(156,74,26,.30);
  --op:#8a3f74; --op-soft:rgba(138,63,116,.09);
  --ok:#2f7d4a; --ok-soft:rgba(47,125,74,.09); --ok-line:rgba(47,125,74,.30);
  --mark:#f5d97a; --mark-cur:#e88a3a;
  --code-bg:#f1eadb; --code-bar:#e9e0cd; --code-line:#ddd0b6; --code-text:#3a2f22;
  --tk-c:#9a8a70; --tk-s:#46783f; --tk-k:#8a3f74; --tk-n:#b5541a; --tk-f:#2f5f8a;
  --shadow-sm:none; --shadow:0 1px 0 rgba(90,60,20,.04); --shadow-lg:0 24px 60px -24px rgba(60,40,10,.35);
  --bar-bg:rgba(243,237,226,.86);
  --radius:6px; --radius-sm:6px; --col:700px; --lh:1.95;
}
html[data-style="paper"][data-theme="dark"]{
  --bg:#1a1712; --surface:#211d17; --surface-2:#28231c; --surface-3:#302a21; --hover:rgba(255,240,210,.05);
  --line:#382f24; --line-2:#463b2d;
  --text:#e9e0cf; --text-2:#c2b49c; --text-3:#8f826c;
  --brand:#e3a35f; --brand-2:#d6b07a; --brand-soft:rgba(227,163,95,.12); --brand-line:rgba(227,163,95,.34);
  --op:#e2a6cf; --op-soft:rgba(226,166,207,.12);
  --ok:#8fcf9b; --ok-soft:rgba(143,207,155,.10); --ok-line:rgba(143,207,155,.32);
  --mark:#7a5d10; --mark-cur:#d9781f;
  --code-bg:#17140f; --code-bar:#1e1a14; --code-line:#2f281e; --code-text:#e2d8c4;
  --tk-c:#857862; --tk-s:#a9d18e; --tk-k:#e2a6cf; --tk-n:#f0a96a; --tk-f:#9fc3e6;
  --bar-bg:rgba(26,23,18,.86);
}
html[data-width="narrow"]{--col:660px}
html[data-width="wide"]{--col:980px}
html[data-style="paper"][data-width="narrow"]{--col:600px}
html[data-style="paper"][data-width="wide"]{--col:880px}

*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%;scroll-padding-top:calc(var(--bar-h) + 16px)}
body{margin:0;background:var(--bg);background-image:var(--bg-deco);background-attachment:fixed;color:var(--text);font-family:var(--font);font-size:var(--fs);line-height:var(--lh);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
html[data-style="paper"] body{font-size:var(--fs-paper)}
a{color:var(--brand);text-decoration:none}
button{font:inherit;color:inherit}
::selection{background:var(--brand-soft)}

/* 顶栏 */
.rd-progress{position:fixed;left:0;top:0;right:0;height:3px;z-index:120;pointer-events:none}
.rd-progress i{display:block;height:100%;width:100%;transform-origin:0 50%;transform:scaleX(0);background:linear-gradient(90deg,var(--brand),var(--brand-2))}
.rd-bar{position:sticky;top:0;z-index:100;height:var(--bar-h);display:flex;align-items:center;gap:10px;padding:0 16px;background:var(--bar-bg);backdrop-filter:saturate(1.6) blur(16px);-webkit-backdrop-filter:saturate(1.6) blur(16px);border-bottom:1px solid var(--line)}
.rd-ib{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;min-width:36px;padding:0 10px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--text-2);cursor:pointer;font-size:13px;font-weight:600;transition:background .15s,color .15s,border-color .15s}
.rd-ib:hover{background:var(--hover);color:var(--text)}
.rd-ib.on{background:var(--brand-soft);color:var(--brand)}
.rd-ib svg{width:18px;height:18px;flex:none}
.rd-bar-title{display:flex;align-items:center;gap:10px;min-width:0;flex:1}
.rd-logo{flex:none;width:30px;height:30px;border-radius:9px;display:grid;place-items:center;font:800 12px/1 var(--mono);color:#fff;background:linear-gradient(135deg,var(--brand),var(--brand-2));box-shadow:0 6px 16px -6px var(--brand)}
html[data-style="paper"] .rd-logo{border-radius:50%;font-family:var(--font-title);font-size:14px;box-shadow:none}
.rd-bar-text{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:700;font-size:14.5px;color:var(--text);opacity:0;transform:translateY(4px);transition:opacity .2s,transform .2s}
html.scrolled .rd-bar-text{opacity:1;transform:none}
.rd-bar-site{font-weight:700;font-size:14px;color:var(--text-2);white-space:nowrap;transition:opacity .2s}
html.scrolled .rd-bar-site{display:none}
.rd-search{display:flex;align-items:center;gap:4px;width:min(360px,34vw);height:38px;padding:0 6px 0 12px;border-radius:12px;border:1px solid var(--line);background:var(--surface);transition:border-color .15s,box-shadow .15s}
.rd-search:focus-within{border-color:var(--brand-line);box-shadow:0 0 0 4px var(--brand-soft)}
.rd-search svg{width:16px;height:16px;color:var(--text-3);flex:none}
.rd-search input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--text);font:inherit;font-size:13.5px}
.rd-search .rd-cnt{font-size:12px;color:var(--text-3);white-space:nowrap;font-variant-numeric:tabular-nums}
.rd-search .rd-ib{height:28px;min-width:28px;padding:0 6px;border-radius:8px}
.rd-kbd{font:600 11px/1 var(--mono);padding:3px 6px;border-radius:6px;border:1px solid var(--line-2);color:var(--text-3);background:var(--surface-2)}

/* 设置浮层 */
.rd-settings{position:fixed;top:calc(var(--bar-h) + 8px);right:14px;z-index:110;width:320px;max-width:calc(100vw - 24px);padding:16px;border-radius:16px;border:1px solid var(--line);background:var(--surface);box-shadow:var(--shadow-lg);opacity:0;transform:translateY(-6px) scale(.98);pointer-events:none;transition:opacity .16s,transform .16s}
.rd-settings.open{opacity:1;transform:none;pointer-events:auto}
.rd-set-row{margin-bottom:14px}
.rd-set-row:last-child{margin-bottom:0}
.rd-set-label{font-size:12px;font-weight:700;color:var(--text-3);letter-spacing:.04em;margin-bottom:7px;display:flex;justify-content:space-between}
.rd-seg{display:flex;padding:3px;gap:3px;border-radius:11px;background:var(--surface-2);border:1px solid var(--line)}
.rd-seg button{flex:1;height:32px;border:0;border-radius:8px;background:transparent;color:var(--text-2);font-size:13px;font-weight:600;cursor:pointer}
.rd-seg button.on{background:var(--surface);color:var(--text);box-shadow:var(--shadow-sm),0 0 0 1px var(--line)}
.rd-fs{display:flex;align-items:center;gap:8px}
.rd-fs button{width:40px;height:34px;border-radius:9px;border:1px solid var(--line);background:var(--surface-2);cursor:pointer;font-weight:700}
.rd-fs b{flex:1;text-align:center;font-variant-numeric:tabular-nums}
.rd-set-foot{display:flex;gap:8px;margin-top:14px;padding-top:12px;border-top:1px dashed var(--line)}
.rd-set-foot button{flex:1;height:34px;border-radius:9px;border:1px solid var(--line);background:var(--surface-2);cursor:pointer;font-size:12.5px;font-weight:600;color:var(--text-2)}
.rd-set-foot button:hover{color:var(--text);border-color:var(--line-2)}
.rd-keys{margin-top:10px;font-size:12px;color:var(--text-3);line-height:1.9}
.rd-keys .rd-kbd{margin-right:3px}

/* 布局 */
.rd-layout{display:grid;grid-template-columns:var(--side-w) minmax(0,1fr);gap:0;max-width:calc(var(--side-w) + var(--col) + 140px);margin:0 auto}
html.side-hidden .rd-layout{grid-template-columns:0 minmax(0,1fr)}
html.side-hidden .rd-side{visibility:hidden;opacity:0}
.rd-main{min-width:0;padding:28px 28px 80px;width:100%;max-width:calc(var(--col) + 56px);margin:0 auto}
.rd-side{position:sticky;top:var(--bar-h);height:calc(100vh - var(--bar-h));display:flex;flex-direction:column;padding:18px 0 14px 16px;transition:opacity .2s}
.rd-side-card{display:flex;flex-direction:column;min-height:0;height:100%;border-radius:var(--radius);border:1px solid var(--line);background:var(--surface);box-shadow:var(--shadow-sm);overflow:hidden}
.rd-side-head{padding:14px 14px 10px;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:10px}
.rd-side-top{display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:700}
.rd-side-top span:last-child{font-weight:500;color:var(--text-3);font-size:12px;font-variant-numeric:tabular-nums}
.rd-chips{display:flex;flex-wrap:wrap;gap:6px}
.rd-chip{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 10px;border-radius:999px;border:1px solid var(--line);background:var(--surface-2);color:var(--text-2);font-size:12px;font-weight:600;cursor:pointer;user-select:none;transition:all .15s}
.rd-chip:hover{border-color:var(--line-2);color:var(--text)}
.rd-chip.on{background:var(--brand);border-color:var(--brand);color:#fff}
.rd-chip em{font-style:normal;opacity:.7;font-weight:500}
.rd-select,.rd-input{width:100%;height:34px;padding:0 10px;border-radius:9px;border:1px solid var(--line);background:var(--surface-2);color:var(--text);font:inherit;font-size:12.5px;outline:0}
.rd-select:focus,.rd-input:focus{border-color:var(--brand-line)}
.rd-jump{display:flex;gap:6px}
.rd-jump button{flex:none;height:34px;padding:0 12px;border-radius:9px;border:0;background:var(--brand);color:#fff;font-weight:700;font-size:12.5px;cursor:pointer}
.rd-toc{flex:1;overflow-y:auto;padding:8px;scrollbar-width:thin;overscroll-behavior:contain}
.rd-toc-item{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2px 9px;align-items:baseline;padding:8px 10px;border-radius:10px;color:inherit;text-decoration:none;transition:background .12s}
.rd-toc-item:hover{background:var(--hover)}
.rd-toc-item.active{background:var(--brand-soft)}
.rd-toc-item.active::before{content:"";position:absolute;left:0;top:9px;bottom:9px;width:3px;border-radius:3px;background:var(--brand)}
.rd-toc-n{font:700 11.5px/1.4 var(--mono);color:var(--text-3);min-width:26px}
.rd-toc-item.active .rd-toc-n{color:var(--brand)}
.rd-toc-u{font-size:12.5px;font-weight:700;color:var(--text);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rd-toc-l{font-size:11px;color:var(--text-3);font-variant-numeric:tabular-nums}
.rd-toc-s{grid-column:2/4;font-size:12px;color:var(--text-3);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;line-height:1.5}
.rd-tag{display:inline-block;margin-left:5px;padding:0 6px;border-radius:5px;font-size:10.5px;font-weight:700;line-height:17px;vertical-align:1px;background:var(--op-soft);color:var(--op)}
.rd-tag.ok{background:var(--ok-soft);color:var(--ok)}
.rd-tag.mod{background:var(--warn-soft);color:var(--warn)}

/* 头部 Hero */
.rd-hero{position:relative;padding:28px 30px 22px;margin-bottom:18px;border-radius:calc(var(--radius) + 4px);border:1px solid var(--line);background:var(--surface);box-shadow:var(--shadow);overflow:hidden}
.rd-hero::before{content:"";position:absolute;inset:0 0 auto 0;height:4px;background:linear-gradient(90deg,var(--cat,var(--brand)),var(--brand-2))}
.rd-hero-top{display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin-bottom:12px}
.rd-cat{display:inline-flex;align-items:center;gap:7px;height:26px;padding:0 11px 0 9px;border-radius:999px;font-size:12.5px;font-weight:700;color:var(--text);background:var(--surface-2);border:1px solid var(--line)}
.rd-cat i{width:9px;height:9px;border-radius:3px;background:var(--cat,var(--brand))}
.rd-htag{display:inline-flex;align-items:center;height:26px;padding:0 10px;border-radius:999px;font-size:12px;color:var(--text-2);background:transparent;border:1px dashed var(--line-2)}
.rd-status{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 10px;border-radius:999px;font-size:12px;font-weight:700}
.rd-status.ok{background:var(--ok-soft);color:var(--ok)}
.rd-status.lock{background:var(--surface-3);color:var(--text-2)}
.rd-status.pin{background:var(--warn-soft);color:var(--warn)}
.rd-title{margin:0 0 18px;font-family:var(--font-title);font-size:calc(var(--fs) * 1.75);line-height:1.32;font-weight:800;letter-spacing:-.01em;word-break:break-word}
.rd-hero-author{display:flex;align-items:center;gap:12px;margin-bottom:18px}
.rd-hero-author img,.rd-hero-author .rd-av-fb{width:44px;height:44px;border-radius:50%;object-fit:cover;border:2px solid var(--surface);box-shadow:0 0 0 1px var(--line)}
.rd-hero-author b{font-size:14.5px}
.rd-hero-author span{display:block;font-size:12.5px;color:var(--text-3)}
.rd-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:16px}
.rd-stat{padding:11px 12px;border-radius:12px;background:var(--surface-2);border:1px solid var(--line)}
.rd-stat b{display:block;font-size:18px;line-height:1.2;font-variant-numeric:tabular-nums;font-family:var(--font)}
.rd-stat span{font-size:11.5px;color:var(--text-3);font-weight:600}
.rd-people{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12.5px;color:var(--text-3)}
.rd-stack{display:flex}
.rd-stack img,.rd-stack .rd-av-fb{width:26px;height:26px;border-radius:50%;object-fit:cover;border:2px solid var(--surface);margin-left:-7px;background:var(--surface-3)}
.rd-stack img:first-child,.rd-stack .rd-av-fb:first-child{margin-left:0}
.rd-hero-foot{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;margin-top:16px;padding-top:14px;border-top:1px dashed var(--line);font-size:12px;color:var(--text-3)}
.rd-hero-foot a{font-weight:700}
.rd-hero-foot .sep{opacity:.4}

/* 解决方案汇总 */
.rd-sol{margin-bottom:18px;border-radius:var(--radius);border:1px solid var(--ok-line);background:linear-gradient(180deg,var(--ok-soft),transparent 140%),var(--surface);overflow:hidden}
.rd-sol summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:10px;padding:13px 16px;font-weight:800;font-size:14px;color:var(--ok)}
.rd-sol summary::-webkit-details-marker{display:none}
.rd-sol summary .rd-sol-ico{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:var(--ok);color:#fff;font-size:13px}
.rd-sol summary .rd-sol-arrow{margin-left:auto;transition:transform .2s;opacity:.7}
.rd-sol[open] summary .rd-sol-arrow{transform:rotate(180deg)}
.rd-sol-list{padding:0 10px 10px;display:flex;flex-direction:column;gap:4px}
.rd-sol-item{display:grid;grid-template-columns:auto auto minmax(0,1fr);gap:10px;align-items:center;padding:9px 10px;border-radius:10px;color:var(--text);font-size:13px}
.rd-sol-item:hover{background:var(--ok-soft)}
.rd-sol-item b{font:700 12px var(--mono);color:var(--ok)}
.rd-sol-item span{color:var(--text-2);font-weight:600}
.rd-sol-item i{font-style:normal;color:var(--text-3);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}

/* 帖子 */
.rd-posts{display:flex;flex-direction:column;gap:14px}
.rd-post{position:relative;display:grid;grid-template-columns:48px minmax(0,1fr);gap:0 14px;padding:var(--post-pad);border-radius:var(--radius);border:1px solid var(--line);background:var(--surface);box-shadow:var(--shadow);transition:box-shadow .25s,border-color .25s}
.rd-post.is-op{border-color:color-mix(in srgb,var(--op) 26%,var(--line))}
.rd-post.is-solved{border-color:var(--ok-line);box-shadow:0 0 0 1px var(--ok-line),var(--shadow)}
.rd-post.is-whisper{border-style:dashed;background:repeating-linear-gradient(135deg,transparent 0 14px,var(--hover) 14px 15px),var(--surface)}
.rd-post.is-deleted{opacity:.72}
.rd-post.is-deleted .rd-body{color:var(--text-3)}
.rd-post.flash{box-shadow:0 0 0 3px var(--brand-line),var(--shadow);border-color:var(--brand)}
.rd-item.is-hidden{display:none!important}
.rd-avatar,.rd-av-fb{width:48px;height:48px;border-radius:50%;object-fit:cover;display:block;background:var(--surface-3);border:1px solid var(--line)}
.rd-av-fb{display:grid;place-items:center;font-weight:800;color:#fff;font-size:18px;border:0}
.rd-post-side{position:relative}
.rd-post-side::after{content:"";position:absolute;left:23px;top:58px;bottom:-4px;width:2px;border-radius:2px;background:linear-gradient(var(--line),transparent)}
.rd-post-main{min-width:0}
.rd-post-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 10px;margin-bottom:10px;min-height:48px}
.rd-names{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;min-width:0}
.rd-name{font-weight:800;font-size:15px;color:var(--text)}
.rd-user{font-size:13px;color:var(--text-3)}
.rd-utitle{font-size:11.5px;color:var(--text-3);padding:1px 8px;border-radius:6px;background:var(--surface-2);border:1px solid var(--line)}
.rd-badge{display:inline-flex;align-items:center;gap:3px;height:21px;padding:0 8px;border-radius:999px;font-size:11.5px;font-weight:700}
.rd-badge.op{background:var(--op-soft);color:var(--op)}
.rd-badge.ok{background:var(--ok);color:#fff}
.rd-badge.mod{background:var(--warn-soft);color:var(--warn)}
.rd-badge.whisper{background:var(--surface-3);color:var(--text-2)}
.rd-post-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;font-size:12.5px;color:var(--text-3)}
.rd-post-meta time{font-variant-numeric:tabular-nums}
.rd-edited{font-size:11.5px;padding:0 7px;border-radius:6px;background:var(--surface-2)}
.rd-reply-to{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px 0 4px;border-radius:999px;background:var(--brand-soft);color:var(--brand);font-size:12px;font-weight:700;cursor:pointer}
.rd-reply-to:hover{background:var(--brand);color:#fff}
.rd-reply-to img,.rd-reply-to .rd-av-mini{width:18px;height:18px;border-radius:50%;object-fit:cover;background:var(--surface-3)}
.rd-reply-to .rd-av-mini{display:inline-grid;place-items:center;font-size:10px;color:#fff}
.rd-reply-to.missing{opacity:.6}
.rd-floor{font:700 12px var(--mono);color:var(--text-3);padding:2px 8px;border-radius:7px;background:var(--surface-2)}
.rd-floor:hover{color:var(--brand)}
.rd-bm{width:28px;height:28px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--text-3);cursor:pointer;font-size:15px;line-height:1}
.rd-bm:hover{background:var(--hover);color:var(--warn)}
.rd-bm.on{color:#f5a623}
.rd-post-foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:14px}
.rd-react{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:999px;background:var(--surface-2);border:1px solid var(--line);font-size:13px}
.rd-react b{font-size:12px;color:var(--text-2);font-variant-numeric:tabular-nums}
.ld-replies-btn{display:inline-flex;align-items:center;gap:5px;padding:5px 12px;border-radius:8px;border:1px solid var(--line);background:var(--surface-2);color:var(--text-2);font-size:12.5px;font-weight:600;cursor:pointer;transition:background .15s,color .15s,border-color .15s}
.ld-replies-btn:hover,.ld-replies-btn.is-open{background:var(--surface-3);color:var(--text);border-color:var(--line-2)}
.ld-replies-chev{width:14px;height:14px;transition:transform .18s ease;flex-shrink:0}
.ld-replies-btn.is-open .ld-replies-chev{transform:rotate(180deg)}
.ld-replies-panel{position:relative;margin-top:10px;padding-left:4px}
.ld-replies-panel::before{content:"";position:absolute;left:21px;top:0;bottom:14px;width:1.5px;background:var(--line)}
.ld-reply-item{position:relative;display:flex;align-items:flex-start;gap:12px;padding:12px 0 8px}
.ld-reply-item + .ld-reply-item{border-top:1px dashed var(--line)}
.ld-reply-av{position:relative;z-index:1;width:36px;height:36px;border-radius:50%;overflow:hidden;flex-shrink:0;border:1px solid var(--line);background:var(--surface);display:grid;place-items:center}
.ld-reply-av img{width:100%;height:100%;object-fit:cover;display:block}
.ld-reply-av-fb{width:100%;height:100%;display:grid;place-items:center;font-size:13px;font-weight:800;color:#fff}
.ld-reply-main{flex:1;min-width:0}
.ld-reply-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:7px;margin-bottom:5px;font-size:13px}
.ld-reply-name{font-weight:800;color:var(--text)}
.ld-reply-uname,.ld-reply-utitle{color:var(--text-3);font-size:12.5px}
.ld-reply-meta{margin-left:auto;color:var(--text-3);font-size:11.5px}
.ld-reply-body{font-size:calc(var(--fs) * 0.96);line-height:var(--lh);color:var(--text);word-break:break-word;overflow-wrap:anywhere}
.ld-reply-body>*:first-child{margin-top:0}
.ld-reply-body>*:last-child{margin-bottom:0}
.ld-reply-acts{display:flex;align-items:center;gap:10px;margin-top:10px}
.ld-reply-collapse{position:relative;z-index:1;width:30px;height:30px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--text-2);display:inline-grid;place-items:center;cursor:pointer;margin-left:-44px;margin-right:6px;transition:background .15s,color .15s}
.ld-reply-collapse:hover{background:var(--surface-2);color:var(--text)}
.ld-reply-collapse svg{width:15px;height:15px}
.ld-reply-jump{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:8px;border:0;background:transparent;color:var(--text-3);font-size:12.5px;font-weight:600;cursor:pointer;transition:background .15s,color .15s}
.ld-reply-jump:hover{background:var(--brand-soft);color:var(--brand)}
.ld-reply-jump svg{width:14px;height:14px}
.ld-return-bar{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:120;display:inline-flex;align-items:center;gap:4px;padding:5px 7px 5px 13px;border-radius:999px;background:var(--surface);border:1px solid var(--line-2);box-shadow:var(--shadow)}
.ld-return-bar[hidden]{display:none!important}
.ld-return-go{border:0;background:transparent;color:var(--brand);font-size:12.5px;font-weight:700;cursor:pointer;padding:3px 6px}
.ld-return-go:hover{text-decoration:underline}
.ld-return-x{border:0;background:transparent;color:var(--text-3);width:24px;height:24px;border-radius:50%;cursor:pointer;font-size:12px;display:inline-grid;place-items:center}
.ld-return-x:hover{background:var(--hover);color:var(--text)}
.rd-sig{margin-top:14px;padding-top:10px;border-top:1px dashed var(--line);font-size:12.5px;color:var(--text-3)}
.rd-sig img{max-height:80px}
.rd-notice{margin-bottom:10px;padding:8px 12px;border-radius:10px;font-size:13px;background:var(--danger-soft);color:var(--danger)}

/* 系统小提示 */
.rd-action{display:flex;align-items:center;justify-content:center;gap:8px;padding:6px 0;font-size:12.5px;color:var(--text-3)}
.rd-action::before,.rd-action::after{content:"";flex:1;height:1px;background:var(--line)}
.rd-action span{display:inline-flex;align-items:center;gap:6px;padding:3px 12px;border-radius:999px;background:var(--surface);border:1px solid var(--line)}
.rd-action b{color:var(--text-2)}

/* 正文排版 */
.rd-body{font-size:var(--fs);line-height:var(--lh);color:var(--text);word-break:break-word;overflow-wrap:anywhere}
html[data-style="paper"] .rd-body{font-size:var(--fs-paper)}
.rd-body>*:first-child{margin-top:0}
.rd-body>*:last-child{margin-bottom:0}
.rd-body p{margin:0 0 .95em}
.rd-body h1,.rd-body h2,.rd-body h3,.rd-body h4,.rd-body h5,.rd-body h6{font-family:var(--font-title);line-height:1.4;margin:1.4em 0 .6em;font-weight:800}
.rd-body h1{font-size:1.42em}.rd-body h2{font-size:1.28em;padding-bottom:.3em;border-bottom:1px solid var(--line)}.rd-body h3{font-size:1.15em}.rd-body h4{font-size:1.05em}.rd-body h5,.rd-body h6{font-size:1em;color:var(--text-2)}
.rd-body a{color:var(--brand);text-decoration:underline;text-decoration-color:var(--brand-line);text-underline-offset:3px;text-decoration-thickness:1px}
.rd-body a:hover{text-decoration-color:currentColor}
.rd-body a.ld-img-link,.rd-body a.mention,.rd-body a.hashtag-cooked,.rd-body .ld-onebox a,.rd-body a.ld-embed,.rd-body .ld-vcard a{text-decoration:none}
.rd-body ul,.rd-body ol{margin:0 0 1em;padding-left:1.6em}
.rd-body li{margin:.25em 0}
.rd-body li::marker{color:var(--text-3)}
.rd-body hr{border:0;height:1px;background:var(--line);margin:1.6em 0}
html[data-style="paper"] .rd-body hr{height:auto;background:none;text-align:center;color:var(--text-3)}
html[data-style="paper"] .rd-body hr::after{content:"❦";font-size:1.1em}
.rd-body strong{font-weight:750}
.rd-body mark{background:var(--mark);color:inherit;padding:0 .15em;border-radius:3px}
.rd-body kbd{font:600 .82em var(--mono);padding:.1em .45em;border-radius:6px;border:1px solid var(--line-2);border-bottom-width:2px;background:var(--surface-2)}
.rd-body del,.rd-body s{color:var(--text-3)}
.rd-body ins{text-decoration:none;background:var(--ok-soft);border-radius:3px;padding:0 .15em}
.rd-body sup,.rd-body sub{font-size:.75em}
.rd-body img{max-width:100%;height:auto;vertical-align:middle}
.rd-body img.ld-img{display:inline-block;border-radius:12px;border:1px solid var(--line);cursor:zoom-in;background:var(--surface-2);transition:transform .2s,box-shadow .2s}
.rd-body img.ld-img:hover{box-shadow:var(--shadow)}
.rd-body .lightbox-wrapper{display:inline-block;max-width:100%;margin:.35em 0;vertical-align:top}
.rd-body .lightbox-wrapper a{display:block}
.rd-body img.ld-emoji,.rd-body img.emoji{display:inline-block!important;width:1.35em!important;height:1.35em!important;max-width:none;vertical-align:-.28em;margin:0 .05em;border:0!important;border-radius:0;box-shadow:none;background:none;cursor:default}
.rd-body p>img.ld-emoji:only-child,.rd-body p>img.emoji:only-child{width:2.2em!important;height:2.2em!important}
.rd-body img.ld-avatar{width:20px!important;height:20px!important;border-radius:50%;vertical-align:-4px;margin-right:4px}
.rd-body img.ld-icon{width:16px!important;height:16px!important;border-radius:3px;vertical-align:-3px;margin-right:5px}
.rd-body .ld-svg{width:1em;height:1em;max-width:18px;max-height:18px;vertical-align:-.15em;fill:currentColor}
.rd-body .ld-grid,.rd-body .d-image-grid{display:flex;gap:8px;margin:.6em 0;align-items:flex-start}
.rd-body .d-image-grid-column{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}
.rd-body .ld-grid .lightbox-wrapper,.rd-body .ld-grid img.ld-img{margin:0;width:100%}
.rd-body .ld-grid img.ld-img{width:100%;object-fit:cover}
.rd-body .ld-grid>p{margin:0;flex:1}
.rd-body blockquote{margin:1em 0;padding:.75em 1em;border-left:3px solid var(--brand-line);border-radius:0 12px 12px 0;background:var(--surface-2);color:var(--text-2)}
.rd-body blockquote>*:last-child{margin-bottom:0}
html[data-style="paper"] .rd-body blockquote{background:transparent;border-left:2px solid var(--brand);font-style:italic;padding:.2em 1.1em}
.rd-body aside.quote{margin:1em 0;border-radius:13px;border:1px solid var(--line);border-left:3.5px solid var(--brand);background:var(--surface-2);overflow:hidden}
.rd-body aside.quote .title{display:flex;align-items:center;gap:8px;padding:9px 13px;font-size:.88em;font-weight:700;color:var(--text);border-bottom:1px solid var(--line);background:var(--hover)}
.rd-body aside.quote .title img.avatar,.rd-body aside.quote .title img.ld-avatar{width:22px!important;height:22px!important;min-width:22px;border-radius:50%!important;object-fit:cover;margin:0!important;float:none!important;flex:none;border:1px solid var(--line)}
.rd-body aside.quote .title .quote-title__text-content{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0;flex:1}
.rd-body aside.quote[data-quote-post] .title{cursor:pointer}
.rd-body aside.quote[data-quote-post] .title::after{content:"↗ 跳转";margin-left:auto;font-size:11px;font-weight:700;color:var(--brand);opacity:.8}
.rd-body aside.quote .title a{color:var(--text-2)}
.rd-body aside.quote blockquote{margin:0;border:0;border-radius:0;background:transparent;padding:10px 14px;font-style:normal}
.rd-body .quote-title__text-content{display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center}
.rd-body [data-callout-type],.rd-body .callout{border-left-color:var(--brand)}
.rd-body [data-callout-type="warning"],.rd-body [data-callout-type="caution"],.rd-body .callout-warning{border-left-color:var(--warn);background:var(--warn-soft)}
.rd-body [data-callout-type="danger"],.rd-body [data-callout-type="error"],.rd-body [data-callout-type="bug"],.rd-body .callout-danger{border-left-color:var(--danger);background:var(--danger-soft)}
.rd-body [data-callout-type="tip"],.rd-body [data-callout-type="success"],.rd-body [data-callout-type="done"],.rd-body .callout-tip{border-left-color:var(--ok);background:var(--ok-soft)}
.rd-body code{font-family:var(--mono);font-size:.86em}
.rd-body :not(pre)>code{padding:.15em .42em;border-radius:6px;background:var(--surface-3);color:var(--text);border:1px solid var(--line)}
.rd-code{position:relative;margin:1em 0;border-radius:12px;border:1px solid var(--code-line);background:var(--code-bg);overflow:hidden}
.rd-code-bar{display:flex;align-items:center;gap:6px;height:34px;padding:0 6px 0 12px;background:var(--code-bar);border-bottom:1px solid var(--code-line);font:600 11.5px var(--mono);color:var(--text-3);text-transform:lowercase}
.rd-code-bar .dots{display:inline-flex;gap:5px;margin-right:6px}
.rd-code-bar .dots i{width:9px;height:9px;border-radius:50%;background:var(--line-2)}
html[data-style="modern"] .rd-code-bar .dots i:nth-child(1){background:#ff6058}
html[data-style="modern"] .rd-code-bar .dots i:nth-child(2){background:#ffbd2e}
html[data-style="modern"] .rd-code-bar .dots i:nth-child(3){background:#28ca41}
.rd-code-sp{flex:1}
.rd-code-btn{height:24px;padding:0 9px;border-radius:7px;border:1px solid transparent;background:transparent;color:var(--text-3);font:600 11.5px var(--font);cursor:pointer}
.rd-code-btn:hover{background:var(--hover);color:var(--text)}
.rd-code pre,.rd-body pre{margin:0;padding:14px 16px;overflow:auto;font-family:var(--mono);font-size:.84em;line-height:1.65;color:var(--code-text);background:transparent;tab-size:4}
.rd-body pre:not(.rd-code pre){margin:1em 0;border-radius:12px;border:1px solid var(--code-line);background:var(--code-bg)}
.rd-code pre code{font-size:1em;background:none;border:0;padding:0;color:inherit}
.rd-code.is-wrap pre{white-space:pre-wrap;word-break:break-all}
.rd-code.is-collapsed pre{max-height:440px;overflow:hidden;-webkit-mask:linear-gradient(#000 70%,transparent);mask:linear-gradient(#000 70%,transparent)}
.rd-code-more{display:block;width:100%;height:34px;border:0;border-top:1px solid var(--code-line);background:var(--code-bar);color:var(--brand);font-weight:700;font-size:12.5px;cursor:pointer}
.rd-code:not(.is-collapsed) .rd-code-more{display:none}
.rd-code.is-long:not(.is-collapsed) .rd-code-more.fold{display:block}
.tk-c{color:var(--tk-c);font-style:italic}.tk-s{color:var(--tk-s)}.tk-k{color:var(--tk-k);font-weight:600}.tk-n{color:var(--tk-n)}.tk-f{color:var(--tk-f)}.tk-add{color:var(--tk-add);background:var(--ok-soft);display:inline-block;width:100%}.tk-del{color:var(--tk-del);background:var(--danger-soft);display:inline-block;width:100%}.tk-hunk{color:var(--brand)}
.rd-body pre.onebox ol,.rd-body pre[data-onebox] ol{margin:0;padding-left:3em}
.rd-body .ld-table-wrap{margin:1em 0;overflow-x:auto;border-radius:12px;border:1px solid var(--line)}
.rd-body table{width:100%;border-collapse:collapse;font-size:.92em}
.rd-body th,.rd-body td{padding:9px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
.rd-body th{background:var(--surface-2);font-weight:700;white-space:nowrap}
.rd-body tr:last-child td{border-bottom:0}
.rd-body tbody tr:nth-child(even) td{background:var(--hover)}
.rd-body details{margin:1em 0;border-radius:12px;border:1px solid var(--line);background:var(--surface-2);overflow:hidden}
.rd-body details>summary{cursor:pointer;padding:10px 14px;font-weight:700;list-style:none;display:flex;align-items:center;gap:8px}
.rd-body details>summary::-webkit-details-marker{display:none}
.rd-body details>summary::before{content:"▸";color:var(--text-3);transition:transform .15s}
.rd-body details[open]>summary::before{transform:rotate(90deg)}
.rd-body details[open]>summary{border-bottom:1px solid var(--line)}
.rd-body details>*:not(summary){margin-left:14px;margin-right:14px}
.rd-body details>*:last-child{margin-bottom:12px}
.rd-body details>summary+*{margin-top:12px}
.rd-body .ld-spoiler{filter:blur(7px);cursor:pointer;transition:filter .2s;user-select:none;border-radius:4px;background:var(--surface-3)}
.rd-body .ld-spoiler.revealed{filter:none;user-select:auto;background:transparent}
.rd-body a.mention,.rd-body a.mention-group{display:inline-block;padding:0 .4em;border-radius:6px;background:var(--brand-soft);color:var(--brand);font-weight:700;font-size:.94em}
.rd-body a.hashtag-cooked{display:inline-flex;align-items:center;gap:2px;padding:0 .45em;border-radius:6px;background:var(--surface-3);color:var(--text);font-weight:600;font-size:.94em}
.rd-body a.hashtag-cooked::before{content:"#";color:var(--text-3)}
.rd-body a.hashtag-cooked .hashtag-icon-placeholder{display:none}
.rd-body a.attachment{display:inline-flex;align-items:center;gap:6px;padding:4px 12px;border-radius:10px;background:var(--surface-2);border:1px solid var(--line);font-weight:600;text-decoration:none}
.rd-body a.attachment::before{content:"📎"}
.rd-body .ld-date{display:inline-flex;align-items:center;gap:4px;padding:0 .45em;border-radius:6px;background:var(--surface-3);font-size:.94em;font-variant-numeric:tabular-nums}
.rd-body .ld-date::before{content:"🕒";font-size:.9em}
.rd-body .chcklst-box{display:inline-block;width:1.05em;height:1.05em;margin-right:.45em;vertical-align:-.15em;border-radius:4px;border:1.6px solid var(--line-2);background:var(--surface);position:relative}
.rd-body .chcklst-box[data-ck="1"]{background:var(--ok);border-color:var(--ok)}
.rd-body .chcklst-box[data-ck="1"]::after{content:"";position:absolute;left:30%;top:8%;width:30%;height:55%;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}
.rd-body li:has(>.chcklst-box),.rd-body ul:has(>li>.chcklst-box){list-style:none}
.rd-body ul:has(>li>.chcklst-box){padding-left:.4em}
.rd-body .math{font-family:var(--mono);font-size:.92em;padding:.1em .4em;border-radius:6px;background:var(--surface-3)}
.rd-body div.math{display:block;margin:1em 0;padding:12px 14px;overflow-x:auto;text-align:center}
.rd-body .footnotes-sep{margin-top:2em}
.rd-body .footnotes-list{font-size:.88em;color:var(--text-2)}
.rd-body .footnote-ref a{text-decoration:none;font-weight:700}

/* Onebox / 嵌入 / 视频 */
.rd-body aside.onebox,.rd-body .ld-onebox{margin:1em 0;padding:14px 16px;border-radius:14px;border:1px solid var(--line);background:var(--surface-2);overflow:hidden;font-size:.92em;line-height:1.6}
.rd-body aside.onebox header.source{display:flex;align-items:center;gap:6px;font-size:.86em;color:var(--text-3);margin-bottom:8px}
.rd-body aside.onebox header.source a{color:var(--text-3);font-weight:600}
.rd-body aside.onebox .onebox-body{overflow:hidden}
.rd-body aside.onebox h3,.rd-body aside.onebox h4{margin:0 0 6px;font-size:1.06em;border:0;padding:0}
.rd-body aside.onebox h3 a,.rd-body aside.onebox h4 a{color:var(--text)}
.rd-body aside.onebox p{margin:0 0 .4em;color:var(--text-2)}
.rd-body aside.onebox header.source img.site-icon,.rd-body aside.onebox header.source img.ld-icon{width:16px!important;height:16px!important;max-width:16px!important;max-height:16px!important;margin:0!important;border-radius:3px!important;float:none!important}
.rd-body aside.onebox .aspect-image,.rd-body aside.onebox .aspect-image-full-size{float:right;max-width:140px;max-height:96px;margin:0 0 8px 14px}
.rd-body aside.onebox .aspect-image img,.rd-body aside.onebox .aspect-image-full-size img{max-width:140px!important;max-height:96px!important;width:auto!important;height:auto!important;float:none!important;margin:0!important;border-radius:8px;object-fit:cover}
.rd-body aside.onebox img.ld-thumb,.rd-body aside.onebox .thumbnail{float:right;max-width:120px;max-height:96px;margin:0 0 8px 14px;border-radius:10px;object-fit:contain;background:#fff;padding:3px;border:1px solid var(--line)}
.rd-body aside.onebox .onebox-avatar,.rd-body aside.onebox img.ld-avatar{width:56px!important;height:56px!important;float:left;margin:0 12px 6px 0;border-radius:10px;object-fit:contain;background:#fff;padding:3px;border:1px solid var(--line)}
.rd-body aside.github-onebox .github-onebox__header{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rd-body aside.github-onebox .github-onebox__label{display:inline-flex;align-items:center;gap:4px;font-weight:700;color:var(--text-2)}
.rd-body aside.github-onebox .github-onebox__repo{display:inline-flex;align-items:center;gap:4px;color:var(--brand);font-weight:600}
.rd-body aside.github-onebox svg{width:15px!important;height:15px!important;fill:currentColor;flex:none}
.rd-body aside.github-onebox .github-row{overflow:hidden}
.rd-body aside.github-onebox .github-row img.thumbnail{float:right;max-width:148px;max-height:84px;margin:0 0 6px 14px;border-radius:8px;object-fit:cover;padding:0}
.rd-body a.inline-onebox{padding:1px 6px;border-radius:6px;background:var(--surface-2);border:1px solid var(--line);font-weight:600;text-decoration:none}
/* Boosts 贴贴短评气泡 */
.rd-boosts{display:flex;flex-wrap:wrap;gap:6px 7px;margin-top:12px;align-items:center}
.rd-boost{display:inline-flex;align-items:center;gap:6px;max-width:100%;padding:3px 10px 3px 4px;border-radius:999px;background:var(--surface-2);border:1px solid var(--line);font-size:12.5px;line-height:1.35;color:var(--text)}
.rd-boost.is-extra{display:none}
.rd-boosts.expanded .rd-boost.is-extra{display:inline-flex}
.rd-boost-av{width:20px;height:20px;border-radius:50%;object-fit:cover;flex:none;display:inline-grid;place-items:center}
.rd-boost-av-fb{color:#fff;font-size:10.5px;font-weight:700}
.rd-boost-txt{word-break:break-word}
.rd-boost-txt p{display:inline;margin:0}
.rd-boost-txt img,.rd-boost-txt img.ld-emoji{display:inline-block!important;width:1.2em!important;height:1.2em!important;vertical-align:-.2em;margin:0 1px!important;border:0!important}
.rd-boost-more{border:1px dashed var(--line-2);background:transparent;color:var(--brand);border-radius:999px;padding:3px 10px;font-size:12px;font-weight:600;cursor:pointer}
.rd-body aside.onebox::after{content:"";display:block;clear:both}
.rd-body aside.onebox .github-info,.rd-body aside.onebox .onebox-metadata{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:.86em;color:var(--text-3);clear:both}
.rd-body aside.onebox pre{margin:8px 0 0;max-height:320px}
.rd-body .ld-embed{display:flex;align-items:center;gap:12px;margin:1em 0;padding:12px 14px;border-radius:14px;border:1px solid var(--line);background:var(--surface-2);color:var(--text);text-decoration:none}
.rd-body .ld-embed:hover{border-color:var(--brand-line)}
.rd-body .ld-embed-ico{flex:none;width:42px;height:42px;border-radius:12px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#ff5f6d,#ffc371);font-size:15px}
.rd-body .ld-embed-main{flex:1;min-width:0;display:flex;flex-direction:column}
.rd-body .ld-embed-main b{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rd-body .ld-embed-main i{font-style:normal;font-size:.82em;color:var(--text-3);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rd-body .ld-embed-go{color:var(--text-3);font-weight:700}
.rd-body .ld-vcard{position:relative;margin:1em 0;border-radius:14px;overflow:hidden;border:1px solid var(--line);background:#000;max-width:640px}
.rd-body .ld-vcard a{display:block;color:#fff}
.rd-body .ld-vcard img{display:block;width:100%;height:auto;opacity:.85;border:0;border-radius:0}
.rd-body .ld-vcard .video-title,.rd-body .ld-vcard .title-link{position:absolute;left:0;right:0;bottom:0;padding:24px 14px 10px;background:linear-gradient(transparent,rgba(0,0,0,.75));color:#fff;font-weight:700;font-size:.92em}
.rd-body .ld-vcard .icon{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(0,0,0,.55)}
.rd-body .ld-vcard .icon::after{content:"";position:absolute;left:22px;top:17px;border-style:solid;border-width:11px 0 11px 18px;border-color:transparent transparent transparent #fff}
.rd-body .ld-video{margin:1em 0}
.rd-body .ld-video video{display:block;width:100%;max-height:520px;border-radius:12px;background:#000}
.rd-body .ld-video-link{display:inline-block;margin-top:6px;font-size:.82em;color:var(--text-3)}
.rd-body audio{width:100%;margin:.5em 0}

/* 投票 */
.ld-poll{margin:1em 0;padding:14px 16px;border-radius:14px;border:1px solid var(--line);background:var(--surface-2)}
.ld-poll-head{display:flex;align-items:center;gap:8px;font-weight:800}
.ld-poll-ico{color:var(--brand)}
.ld-poll-title{flex:1}
.ld-poll-tag{font-size:11px;padding:2px 8px;border-radius:999px;background:var(--ok-soft);color:var(--ok)}
.ld-poll-tag.closed{background:var(--surface-3);color:var(--text-3)}
.ld-poll-sub{font-size:12px;color:var(--text-3);margin:2px 0 12px}
.ld-poll-opt{margin-bottom:10px}
.ld-poll-opt:last-child{margin-bottom:0}
.ld-poll-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;font-size:.92em;line-height:1.5;margin-bottom:5px}
.ld-poll-label{flex:1;min-width:0}
.ld-poll-label p{margin:0;display:inline}
.ld-poll img.emoji,.ld-poll img.ld-emoji{display:inline-block!important;width:1.25em!important;height:1.25em!important;max-width:1.25em!important;max-height:1.25em!important;vertical-align:-0.2em!important;margin:0 4px 0 0!important;border:0!important;box-shadow:none!important;border-radius:0!important;background:none!important}
.ld-poll-val{flex:none;white-space:nowrap;color:var(--text-3);font-variant-numeric:tabular-nums;font-size:.92em}
.ld-poll-bar{height:8px;border-radius:999px;background:var(--surface-3);overflow:hidden}
.ld-poll-bar i{display:block;height:100%;border-radius:999px;background:var(--line-2)}
.ld-poll-opt.lead .ld-poll-bar i{background:linear-gradient(90deg,var(--brand),var(--brand-2))}
.ld-poll-opt.lead .ld-poll-label{font-weight:700}
.rd-body .ld-poll-static{padding:10px 14px;border-radius:12px;border:1px dashed var(--line-2)}

/* 搜索高亮 */
mark.rd-hl{background:var(--mark);color:inherit;border-radius:3px;padding:0 1px}
mark.rd-hl.cur{background:var(--mark-cur);color:#fff;box-shadow:0 0 0 2px var(--mark-cur)}

/* 页脚 */
.rd-foot{margin-top:28px;text-align:center;font-size:12px;color:var(--text-3);line-height:1.9}
.rd-foot a{font-weight:700}

/* 悬浮按钮 / 遮罩 / Toast */
.rd-fabs{position:fixed;right:20px;bottom:22px;z-index:90;display:flex;flex-direction:column;gap:8px}
.rd-fab{width:44px;height:44px;border-radius:14px;border:1px solid var(--line);background:var(--surface);color:var(--text-2);box-shadow:var(--shadow);cursor:pointer;display:grid;place-items:center;opacity:0;transform:translateY(8px);pointer-events:none;transition:all .2s}
.rd-fab.show{opacity:1;transform:none;pointer-events:auto}
.rd-fab:hover{color:var(--brand);border-color:var(--brand-line)}
.rd-fab svg{width:20px;height:20px}
.rd-scrim{position:fixed;inset:0;z-index:94;background:rgba(10,14,20,.42);backdrop-filter:blur(2px);opacity:0;pointer-events:none;transition:opacity .2s}
.rd-toast{position:fixed;left:50%;bottom:28px;z-index:300;transform:translate(-50%,10px);padding:9px 16px;border-radius:999px;background:#1d2330;color:#fff;font-size:13px;box-shadow:var(--shadow-lg);opacity:0;pointer-events:none;transition:all .2s;max-width:calc(100vw - 32px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rd-toast.show{opacity:1;transform:translate(-50%,0)}

/* 灯箱 */
.rd-lb{position:fixed;inset:0;z-index:400;display:none;background:rgba(8,10,14,.94);user-select:none;-webkit-user-select:none}
.rd-lb.open{display:block}
.rd-lb-stage{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none;cursor:grab}
.rd-lb-stage:active{cursor:grabbing}
.rd-lb-img{max-width:94vw;max-height:86vh;border-radius:8px;transform-origin:center;will-change:transform;box-shadow:0 30px 80px rgba(0,0,0,.6)}
.rd-lb-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:8px;padding:12px 14px;background:linear-gradient(rgba(0,0,0,.55),transparent);color:#fff;z-index:2}
.rd-lb-top .sp{flex:1}
.rd-lb-btn{height:36px;min-width:36px;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.1);color:#fff;font-size:13px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;text-decoration:none}
.rd-lb-btn:hover{background:rgba(255,255,255,.2)}
.rd-lb-count{font:600 13px var(--mono);opacity:.85}
.rd-lb-nav{position:absolute;top:50%;z-index:2;width:46px;height:64px;margin-top:-32px;border:0;border-radius:12px;background:rgba(255,255,255,.08);color:#fff;font-size:24px;cursor:pointer}
.rd-lb-nav:hover{background:rgba(255,255,255,.18)}
.rd-lb-prev{left:14px}.rd-lb-next{right:14px}
html.lb-open,html.lb-open body{overflow:hidden}

/* 纸质书页：去卡片、书页化 */
html[data-style="paper"] .rd-layout{max-width:calc(var(--side-w) + var(--col) + 160px)}
html[data-style="paper"] .rd-hero{text-align:center;padding:44px 40px 30px;border:0;border-top:3px double var(--line-2);border-bottom:3px double var(--line-2);border-radius:0;background:transparent;box-shadow:none}
html[data-style="paper"] .rd-hero::before{display:none}
html[data-style="paper"] .rd-hero-top,html[data-style="paper"] .rd-hero-author,html[data-style="paper"] .rd-people,html[data-style="paper"] .rd-hero-foot{justify-content:center}
html[data-style="paper"] .rd-hero-author{flex-direction:column;gap:8px}
html[data-style="paper"] .rd-hero-author div{text-align:center}
html[data-style="paper"] .rd-title{font-size:calc(var(--fs) * 2);font-weight:700;letter-spacing:.02em}
html[data-style="paper"] .rd-stats{max-width:520px;margin-left:auto;margin-right:auto}
html[data-style="paper"] .rd-stat{background:transparent;border:0;border-right:1px solid var(--line);border-radius:0;text-align:center}
html[data-style="paper"] .rd-stat:last-child{border-right:0}
html[data-style="paper"] .rd-cat,html[data-style="paper"] .rd-htag{background:transparent;border-radius:3px}
html[data-style="paper"] .rd-posts{gap:0}
html[data-style="paper"] .rd-post{grid-template-columns:40px minmax(0,1fr);padding:30px 4px 28px;border:0;border-bottom:1px solid var(--line);border-radius:0;background:transparent;box-shadow:none}
html[data-style="paper"] .rd-post.is-solved{box-shadow:none;background:linear-gradient(90deg,var(--ok-soft),transparent 60%)}
html[data-style="paper"] .rd-post.is-op .rd-name{color:var(--op)}
html[data-style="paper"] .rd-post.flash{box-shadow:none;background:var(--brand-soft)}
html[data-style="paper"] .rd-avatar,html[data-style="paper"] .rd-post .rd-av-fb{width:40px;height:40px;filter:saturate(.75) sepia(.12)}
html[data-style="paper"] .rd-post-side::after{display:none}
html[data-style="paper"] .rd-post-head{min-height:40px}
html[data-style="paper"] .rd-name{font-family:var(--font-title);font-size:16px}
html[data-style="paper"] .rd-floor{background:transparent;font-family:var(--font-title);font-style:italic;font-size:13px}
html[data-style="paper"] .rd-post.is-first .rd-body>p:first-child::first-letter{float:left;font-size:3.1em;line-height:.95;margin:.06em .12em 0 0;color:var(--brand);font-family:var(--font-title);font-weight:700}
html[data-style="paper"] .rd-side-card{background:transparent;border-color:var(--line);box-shadow:none}
html[data-style="paper"] .rd-chip.on{background:var(--brand);border-color:var(--brand)}
html[data-style="paper"] .rd-body img.ld-img{border-radius:4px;box-shadow:0 1px 0 var(--line)}
html[data-style="paper"] .rd-code,html[data-style="paper"] .rd-body aside.quote,html[data-style="paper"] .rd-body details,html[data-style="paper"] .ld-poll,html[data-style="paper"] .rd-body aside.onebox{border-radius:6px}
html[data-style="paper"] .rd-action span{background:var(--bg)}
html[data-style="paper"] .rd-sol{border-radius:6px;background:transparent}

/* 响应式 */
@media (max-width:1179px){
  .rd-layout,html.side-hidden .rd-layout{grid-template-columns:minmax(0,1fr)}
  html.side-hidden .rd-side{visibility:visible;opacity:1}
  .rd-side{position:fixed;left:0;top:0;bottom:0;z-index:95;width:min(340px,88vw);height:100%;padding:10px;transform:translateX(-104%);transition:transform .24s cubic-bezier(.2,.8,.2,1)}
  html.side-open .rd-side{transform:none}
  html.side-open .rd-scrim{opacity:1;pointer-events:auto}
  .rd-side-card{box-shadow:var(--shadow-lg)}
  html[data-style="paper"] .rd-side-card{background:var(--surface)}
}
@media (max-width:760px){
  :root{--bar-h:54px;--post-pad:14px 14px}
  .rd-bar{padding:0 8px;gap:4px}
  .rd-bar-site{display:none}
  .rd-bar-text{opacity:1;transform:none;font-size:14px}
  .rd-search{position:fixed;left:8px;right:8px;top:calc(var(--bar-h) + 6px);width:auto;z-index:105;display:none;box-shadow:var(--shadow-lg)}
  html.search-open .rd-search{display:flex}
  .rd-search .rd-kbd{display:none}
  .rd-main{padding:14px 10px 70px}
  .rd-hero{padding:22px 16px 16px;border-radius:16px}
  .rd-title{font-size:calc(var(--fs) * 1.42)}
  .rd-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
  .rd-post{grid-template-columns:minmax(0,1fr)}
  .rd-post-side{display:none}
  .rd-post-head{min-height:0}
  .rd-names .rd-av-inline{display:inline-block}
  .rd-replies{margin-left:0}
  html[data-style="paper"] .rd-post{grid-template-columns:minmax(0,1fr);padding:22px 2px}
  html[data-style="paper"] .rd-hero{padding:30px 10px 22px}
  .rd-lb-nav{display:none}
  .rd-settings{right:8px;left:8px;width:auto}
}
.rd-av-inline{display:none;width:28px;height:28px;border-radius:50%;object-fit:cover;vertical-align:middle}
span.rd-av-inline{display:none}
@media (max-width:760px){span.rd-av-inline{display:inline-grid;place-items:center;font-size:12px;color:#fff;font-weight:800}}
@media (min-width:761px){.rd-only-m{display:none!important}}

/* 打印 */
@media print{
  .rd-bar,.rd-side,.rd-progress,.rd-fabs,.rd-lb,.rd-scrim,.rd-toast,.rd-settings,.rd-bm,.rd-code-btn,.rd-code-more{display:none!important}
  body{background:#fff!important;color:#000}
  .rd-layout{display:block}
  .rd-main{max-width:100%;padding:0}
  .rd-post,.rd-hero{box-shadow:none!important;break-inside:avoid-page}
  .rd-code.is-collapsed pre{max-height:none;-webkit-mask:none;mask:none}
  .rd-item.is-hidden{display:block!important}
}
`;

  /* ==========================================================================
   * 11. 现代 / 纸质排版 —— HTML 结构生成
   * ======================================================================== */
  const ICONS = {
    toc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h13"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>',
  };

  function avatarColor(name) {
    let h = 0;
    const s = String(name || '?');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return `hsl(${h % 360} 55% 52%)`;
  }

  function avatarTag(src, name, cls) {
    if (src) return `<img class="${cls}" src="${escapeHtml(src)}" alt="${escapeHtml(name || '')}" loading="lazy" decoding="async">`;
    return `<span class="${cls} rd-av-fb" style="background:${avatarColor(name)}">${escapeHtml(String(name || '?').charAt(0).toUpperCase())}</span>`;
  }

  function readerBoot(B) {
    var h = document.documentElement;
    var k = 'ldr6:' + B.exportId + ':';
    function g(n, d) {
      try {
        var v = localStorage.getItem(k + n);
        return v == null ? d : v;
      } catch (e) {
        return d;
      }
    }
    var th = g('theme', B.theme);
    var dark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    h.setAttribute('data-style', g('style', B.style));
    h.setAttribute('data-theme-pref', th);
    h.setAttribute('data-theme', th === 'auto' ? (dark ? 'dark' : 'light') : th);
    h.setAttribute('data-width', g('width', B.width));
    h.style.setProperty('--fs', (parseInt(g('fs', B.fs), 10) || B.fs) + 'px');
    if (g('sideHidden', '0') === '1') h.classList.add('side-hidden');
  }

  function buildReaderHtml(meta, entries, cfg, stats, exportId, media) {
    const style = cfg.exportStyle === 'paper' ? 'paper' : 'modern';
    const theme = ['auto', 'light', 'dark'].includes(cfg.exportTheme) ? cfg.exportTheme : 'auto';
    const fs = clampInt(cfg.readerFontSize, 12, 24, 16);
    const width = ['narrow', 'normal', 'wide'].includes(cfg.readerWidth) ? cfg.readerWidth : 'normal';
    const opL = String(meta.opUsername || '').toLowerCase();
    const av = (tpl) => {
      const u = avatarUrlFromTemplate(tpl, 96);
      return u ? media.get(u) || u : '';
    };

    const exported = new Set(entries.map((e) => Number(e.post.post_number) || 0));
    const repliedBy = new Map();
    for (const e of entries) {
      const r = Number(e.post.reply_to_post_number) || 0;
      if (r && exported.has(r)) {
        if (!repliedBy.has(r)) repliedBy.set(r, []);
        repliedBy.get(r).push(Number(e.post.post_number));
      }
    }
    for (const arr of repliedBy.values()) arr.sort((a, b) => a - b);

    const userCounts = new Map();
    const solved = [];
    let imgCount = 0;
    let codeCount = 0;
    const toc = [];
    let firstPostDone = false;

    const postsHtml = entries
      .map(({ post: p, html, usedPolls }) => {
        const n = Number(p.post_number) || 0;
        const uname = p.username || '匿名';
        const isOp = !!opL && uname.toLowerCase() === opL;
        const isAction = Number(p.post_type) === 3;
        const plain = stripHtmlToPlainText(p.cooked || '');

        if (isAction) {
          const label = ACTION_CODE_MAP[p.action_code] || p.action_code || '操作';
          toc.push(`<a class="rd-toc-item" href="#post-${n}" data-toc="${n}"><span class="rd-toc-n">${n}</span><span class="rd-toc-u">系统 · ${escapeHtml(label)}</span><span class="rd-toc-l"></span></a>`);
          return `<div class="rd-item rd-action" id="post-${n}" data-post="${n}" data-user="${escapeHtml(uname.toLowerCase())}" data-op="0" data-img="0" data-code="0" data-solved="0"><span>⚙ <b>@${escapeHtml(uname)}</b> ${escapeHtml(label)} · ${escapeHtml(formatDateTime(p.created_at))}</span></div>`;
        }

        const isSolved = !!p.accepted_answer;
        const isWhisper = Number(p.post_type) === 4;
        const isDeleted = !!(p.deleted_at || p.user_deleted);
        const hasImg = postHasContentImage(p.cooked);
        const hasCode = postHasCode(p.cooked, p.raw);
        const likes = getPostLikeCount(p);
        const snippet = plain.slice(0, 64) || (hasImg ? '[图片]' : hasCode ? '[代码]' : '…');
        if (isSolved) solved.push({ n, uname, snippet: plain.slice(0, 90) });
        if (hasImg) imgCount++;
        if (hasCode) codeCount++;
        userCounts.set(uname, (userCounts.get(uname) || 0) + 1);

        const tags = [];
        if (isOp) tags.push('<i class="rd-tag">楼主</i>');
        if (isSolved) tags.push('<i class="rd-tag ok">解</i>');
        toc.push(
          `<a class="rd-toc-item" href="#post-${n}" data-toc="${n}"><span class="rd-toc-n">${n}</span><span class="rd-toc-u">${escapeHtml(p.name || uname)}${tags.join('')}</span><span class="rd-toc-l">${likes ? '♥ ' + likes : ''}</span><span class="rd-toc-s">${escapeHtml(snippet)}</span></a>`
        );

        const avatarSrc = av(p.avatar_template);
        const badges = [];
        if (isOp) badges.push('<span class="rd-badge op">楼主</span>');
        if (isSolved) badges.push('<span class="rd-badge ok">✓ 解决方案</span>');
        if (p.admin) badges.push('<span class="rd-badge mod">管理员</span>');
        else if (p.moderator || p.group_moderator) badges.push('<span class="rd-badge mod">版主</span>');
        if (isWhisper) badges.push('<span class="rd-badge whisper">密语</span>');
        if (p.user_title) badges.push(`<span class="rd-utitle">${escapeHtml(p.user_title)}</span>`);
        if (p.via_ios_app) badges.push(`<span class="rd-utitle" title="来自官方 iOS App">📱 ${escapeHtml(p.ios_device_name || 'iOS App')}</span>`);

        let replyChip = '';
        if (cfg.includeReplyLinks && p.reply_to_post_number) {
          const t = Number(p.reply_to_post_number);
          const ru = p.reply_to_user || {};
          const inDoc = exported.has(t);
          const ruName = ru.name || ru.username || '';
          const mini = ru.avatar_template ? `<img src="${escapeHtml(av(ru.avatar_template))}" alt="">` : `<span class="rd-av-mini" style="background:${avatarColor(ruName)}">${escapeHtml((ruName || '#').charAt(0).toUpperCase())}</span>`;
          replyChip = `<a class="rd-reply-to${inDoc ? '' : ' missing'}" href="#post-${t}" data-jump="${t}" title="${inDoc ? `跳转到第 ${t} 楼` : `第 ${t} 楼不在本次导出范围内`}">${mini}↩ ${escapeHtml(ruName)} #${t}</a>`;
        }

        const edited = Number(p.version) > 1 ? `<span class="rd-edited" title="最后编辑于 ${escapeHtml(formatDateTime(p.updated_at))}">已编辑</span>` : '';
        const notices = [];
        if (p.hidden) notices.push('该帖子已被社区标记隐藏');
        if (isDeleted) notices.push('该帖子已被删除');

        let reactionsHtml = '';
        if (cfg.includeReactions) {
          const rs = Array.isArray(p.reactions) ? p.reactions.filter((r) => Number(r.count) > 0) : [];
          if (rs.length) reactionsHtml = rs.map((r) => `<span class="rd-react" title=":${escapeHtml(r.id)}:">${REACTION_MAP[r.id] || `:${escapeHtml(r.id)}:`}<b>${Number(r.count) || 0}</b></span>`).join('');
          else if (likes) reactionsHtml = `<span class="rd-react">❤️<b>${likes}</b></span>`;
        }
        let repliesHtml = '';
        let repliesPanelHtml = '';
        if (cfg.includeReplyTree && repliedBy.has(n)) {
          const list = repliedBy.get(n);
          repliesHtml = `<button type="button" class="ld-replies-btn" data-replies-toggle="${n}" data-reply-nums="${list.join(',')}" aria-expanded="false"><span>${list.length} 个回复</span><svg class="ld-replies-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg></button>`;
          repliesPanelHtml = `<div class="ld-replies-panel" id="replies-of-${n}" data-parent-post="${n}" hidden></div>`;
        }
        let pollsHtml = '';
        if (cfg.includePolls && Array.isArray(p.polls)) {
          pollsHtml = p.polls
            .filter((pl) => !usedPolls.has(pl.name))
            .map((pl) => renderPollHtml(pl, media, !!cfg.offlineMode))
            .join('');
        }
        let sigHtml = '';
        if (cfg.includeSignatures) {
          const sig = p.user_signature || (p.user_custom_fields && p.user_custom_fields.signature_cooked) || '';
          if (sig) sigHtml = `<div class="rd-sig">${/<[a-z][\s\S]*>/i.test(sig) ? sig : escapeHtml(sig)}</div>`;
        }
        let boostsHtml = '';
        if (cfg.includeBoosts && Array.isArray(p.boosts) && p.boosts.length) {
          const bList = p.boosts.map(normalizeBoostItem).filter(Boolean);
          if (bList.length) {
            const MAX_B = 16;
            const pills = bList.map((b, idx) => {
              const bav = b.avatarTemplate ? (media.get(avatarUrlFromTemplate(b.avatarTemplate, 48)) || avatarUrlFromTemplate(b.avatarTemplate, 48)) : '';
              const avEl = bav
                ? `<img class="rd-boost-av" src="${escapeHtml(bav)}" alt="" loading="lazy">`
                : `<span class="rd-boost-av rd-boost-av-fb" style="background:${avatarColor(b.username || b.name)}">${escapeHtml((b.name || b.username || '?').charAt(0).toUpperCase())}</span>`;
              let innerHtml = escapeHtml(b.plain);
              if (b.cooked && INERT_DOC) {
                const br = parseInert(b.cooked);
                br.querySelectorAll('img').forEach((im) => {
                  const s = toAbs(im.getAttribute('src') || '');
                  if (s) im.setAttribute('src', media.get(s) || s);
                  im.classList.add('ld-emoji');
                });
                innerHtml = br.innerHTML;
              }
              const tip = [b.username ? `@${b.username}` : b.name, formatDateTime(b.createdAt)].filter(Boolean).join(' · ');
              return `<span class="rd-boost${idx >= MAX_B ? ' is-extra' : ''}" title="${escapeHtml(tip)}">${avEl}<span class="rd-boost-txt">${innerHtml}</span></span>`;
            }).join('');
            const moreBtn = bList.length > MAX_B ? `<button type="button" class="rd-boost-more">展开全部 ${bList.length} 条</button>` : '';
            boostsHtml = `<div class="rd-boosts" data-bcount="${bList.length}">${pills}${moreBtn}</div>`;
          }
        }
        const foot = reactionsHtml || repliesHtml ? `<footer class="rd-post-foot">${reactionsHtml}${repliesHtml}</footer>` : '';
        const isFirst = !firstPostDone;
        firstPostDone = true;

        return `<article class="rd-item rd-post${isOp ? ' is-op' : ''}${isSolved ? ' is-solved' : ''}${isWhisper ? ' is-whisper' : ''}${isDeleted ? ' is-deleted' : ''}${isFirst && n === 1 ? ' is-first' : ''}" id="post-${n}" data-post="${n}" data-user="${escapeHtml(uname.toLowerCase())}" data-op="${isOp ? 1 : 0}" data-img="${hasImg ? 1 : 0}" data-code="${hasCode ? 1 : 0}" data-solved="${isSolved ? 1 : 0}" data-likes="${likes}" data-uname="${escapeHtml(uname)}" data-display-name="${escapeHtml(p.name || uname)}" data-utitle="${escapeHtml(p.user_title || '')}" data-date="${escapeHtml(formatDateTime(p.created_at))}">
<div class="rd-post-side">${avatarTag(avatarSrc, uname, 'rd-avatar')}</div>
<div class="rd-post-main">
<header class="rd-post-head"><div class="rd-names">${avatarTag(avatarSrc, uname, 'rd-av-inline')}<span class="rd-name">${escapeHtml(p.name || uname)}</span>${p.name && p.name !== uname ? `<span class="rd-user">@${escapeHtml(uname)}</span>` : ''}${badges.join('')}</div>
<div class="rd-post-meta">${replyChip}<time datetime="${escapeHtml(p.created_at || '')}" title="${escapeHtml(p.created_at ? new Date(p.created_at).toLocaleString('zh-CN') : '')}">${escapeHtml(formatDateTime(p.created_at))}</time>${edited}<a class="rd-floor" href="#post-${n}" data-jump="${n}">#${n}</a><button class="rd-bm" type="button" data-bm="${n}" title="书签">☆</button></div></header>
${notices.length ? `<div class="rd-notice">${notices.map(escapeHtml).join(' · ')}</div>` : ''}
<div class="rd-body cooked">${html}</div>
${pollsHtml}${sigHtml}${foot}${repliesPanelHtml}${boostsHtml}
</div>
</article>`;
      })
      .join('\n');

    const solvedHtml =
      cfg.includeSolutionBox && solved.length
        ? `<details class="rd-sol"${solved.length <= 6 ? ' open' : ''}><summary><span class="rd-sol-ico">✓</span>已采纳解决方案 · ${solved.length} 条<span class="rd-sol-arrow">▾</span></summary><div class="rd-sol-list">${solved
            .map((s) => `<a class="rd-sol-item" href="#post-${s.n}" data-jump="${s.n}"><b>#${s.n}</b><span>@${escapeHtml(s.uname)}</span><i>${escapeHtml(s.snippet)}</i></a>`)
            .join('')}</div></details>`
        : '';

    const userOptions = Array.from(userCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 60)
      .map(([u, c]) => `<option value="${escapeHtml(u.toLowerCase())}">@${escapeHtml(u)}（${c}）</option>`)
      .join('');

    const catColor = /^[0-9a-f]{3,8}$/i.test(meta.categoryColor || '') ? `#${meta.categoryColor}` : '';
    const statusHtml = [
      meta.hasAcceptedAnswer ? '<span class="rd-status ok">✓ 已解决</span>' : '',
      meta.closed ? '<span class="rd-status lock">🔒 已关闭</span>' : '',
      meta.archived ? '<span class="rd-status lock">🗄 已归档</span>' : '',
      meta.pinned ? '<span class="rd-status pin">📌 置顶</span>' : '',
    ].join('');
    const opAvatar = av(meta.opAvatarTemplate);
    const people = (meta.participants || []).slice(0, 10);
    const peopleHtml = people.length
      ? `<div class="rd-people"><div class="rd-stack">${people.map((u) => avatarTag(av(u.avatarTemplate), u.username, 'rd-stack-av').replace('class="rd-stack-av"', `class="rd-stack-av" title="@${escapeHtml(u.username)} · ${u.count} 帖"`)).join('')}</div><span>${meta.participantCount || userCounts.size} 位参与者</span></div>`
      : '';
    const mediaNote = cfg.offlineMode ? `离线资源 ${stats.ok}/${stats.total}${stats.fail ? `（失败 ${stats.fail}）` : ''}${stats.savedBytes > 0 ? ` · 压缩省 ${formatBytes(stats.savedBytes)}` : ''}` : '图片为在线链接';
    const summary = buildFilterSummary(cfg, meta);
    const realPosts = entries.filter((e) => Number(e.post.post_type) !== 3).length;

    const boot = { exportId, topicId: meta.id, style, theme, fs, width, hl: !!cfg.codeHighlight, total: entries.length };
    const bootJson = safeJsonForScript(boot);

    return `<!DOCTYPE html>
<html lang="zh-CN" data-style="${style}" data-theme="${theme === 'dark' ? 'dark' : 'light'}" data-theme-pref="${theme}" data-width="${width}" style="--fs:${fs}px">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="generator" content="Linux.do Export Pro v${VERSION} (${style})">
<title>${escapeHtml(meta.title)} - LINUX DO</title>
<script>(${readerBoot.toString()})(${bootJson});</script>
<style>${READER_CSS}</style>
</head>
<body>
<div class="rd-progress"><i id="rdProgress"></i></div>
<header class="rd-bar">
  <button class="rd-ib" id="rdTocBtn" type="button" title="目录与筛选 (T)">${ICONS.toc}</button>
  <div class="rd-bar-title"><span class="rd-logo">${style === 'paper' ? '书' : 'LD'}</span><span class="rd-bar-site">LINUX DO</span><span class="rd-bar-text">${escapeHtml(meta.title)}</span></div>
  <label class="rd-search" id="rdSearch">${ICONS.search}<input id="rdQ" type="search" placeholder="搜索正文" autocomplete="off"><span class="rd-cnt" id="rdQCount"></span><span class="rd-kbd">/</span><button class="rd-ib" id="rdQPrev" type="button" title="上一处 (Shift+Enter)">${ICONS.prev}</button><button class="rd-ib" id="rdQNext" type="button" title="下一处 (Enter)">${ICONS.down}</button></label>
  <button class="rd-ib rd-only-m" id="rdSearchBtn" type="button" title="搜索">${ICONS.search}</button>
  <button class="rd-ib" id="rdSetBtn" type="button" title="阅读设置"><b style="font-family:Georgia,serif;font-size:15px">Aa</b></button>
</header>

<div class="rd-settings" id="rdSettings">
  <div class="rd-set-row"><div class="rd-set-label">排版</div><div class="rd-seg"><button type="button" data-set="style" data-val="modern">现代卡片</button><button type="button" data-set="style" data-val="paper">纸质书页</button></div></div>
  <div class="rd-set-row"><div class="rd-set-label">配色</div><div class="rd-seg"><button type="button" data-set="theme" data-val="auto">跟随系统</button><button type="button" data-set="theme" data-val="light">浅色</button><button type="button" data-set="theme" data-val="dark">深色</button></div></div>
  <div class="rd-set-row"><div class="rd-set-label">字号</div><div class="rd-fs"><button type="button" id="rdFsDec">A−</button><b id="rdFsVal">${fs}</b><button type="button" id="rdFsInc">A+</button></div></div>
  <div class="rd-set-row"><div class="rd-set-label">版心宽度</div><div class="rd-seg"><button type="button" data-set="width" data-val="narrow">窄</button><button type="button" data-set="width" data-val="normal">标准</button><button type="button" data-set="width" data-val="wide">宽</button></div></div>
  <div class="rd-set-foot"><button type="button" id="rdReset">恢复导出时设置</button><button type="button" id="rdPrint">打印 / PDF</button></div>
  <div class="rd-keys"><span class="rd-kbd">/</span>搜索 <span class="rd-kbd">T</span>目录 <span class="rd-kbd">G</span>跳楼 <span class="rd-kbd">J</span><span class="rd-kbd">K</span>上下楼 <span class="rd-kbd">Esc</span>关闭</div>
</div>

<div class="rd-layout">
  <aside class="rd-side" id="rdSide">
    <div class="rd-side-card">
      <div class="rd-side-head">
        <div class="rd-side-top"><span>目录与筛选</span><span id="rdVisible">${entries.length} / ${entries.length} 楼</span></div>
        <div class="rd-chips">
          <span class="rd-chip" data-flag="op">仅楼主</span>
          ${solved.length ? `<span class="rd-chip" data-flag="solved">解决方案 <em>${solved.length}</em></span>` : ''}
          <span class="rd-chip" data-flag="img">含图 <em>${imgCount}</em></span>
          <span class="rd-chip" data-flag="code">含代码 <em>${codeCount}</em></span>
          <span class="rd-chip" data-flag="bm">★ 书签</span>
        </div>
        <select class="rd-select" id="rdUser"><option value="">全部作者（${userCounts.size} 人）</option>${userOptions}</select>
        <div class="rd-jump"><input class="rd-input" id="rdJump" type="number" min="1" placeholder="跳转到楼层号…"><button type="button" id="rdJumpGo">跳转</button></div>
      </div>
      <nav class="rd-toc" id="rdToc">${toc.join('')}</nav>
    </div>
  </aside>

  <main class="rd-main">
    <section class="rd-hero"${catColor ? ` style="--cat:${catColor}"` : ''}>
      <div class="rd-hero-top">${meta.categoryName ? `<span class="rd-cat"><i></i>${escapeHtml(meta.categoryName)}</span>` : ''}${(meta.tags || []).map((t) => `<span class="rd-htag">#${escapeHtml(t)}</span>`).join('')}${statusHtml}</div>
      <h1 class="rd-title">${escapeHtml(meta.title)}</h1>
      <div class="rd-hero-author">${avatarTag(opAvatar, meta.opUsername, 'rd-hero-av')}<div><b>${escapeHtml(meta.opName || meta.opUsername || '未知')}</b>${meta.opName && meta.opName !== meta.opUsername ? ` <span style="display:inline">@${escapeHtml(meta.opUsername)}</span>` : ''}<span>发布于 ${escapeHtml(formatDateTime(meta.createdAt))}${meta.lastPostedAt ? ` · 最后回复 ${escapeHtml(formatDateTime(meta.lastPostedAt))}` : ''}</span></div></div>
      <div class="rd-stats">
        <div class="rd-stat"><b>${realPosts}<small style="font-size:12px;color:var(--text-3);font-weight:600"> / ${meta.postsCount}</small></b><span>导出楼层</span></div>
        <div class="rd-stat"><b>${formatCount(meta.views)}</b><span>浏览</span></div>
        <div class="rd-stat"><b>${formatCount(meta.likeCount)}</b><span>点赞</span></div>
        <div class="rd-stat"><b>${meta.participantCount || userCounts.size}</b><span>参与者</span></div>
      </div>
      ${peopleHtml}
      <div class="rd-hero-foot"><span>导出于 ${escapeHtml(formatDateTime(meta.exportedAt))}</span><span class="sep">|</span><span>${escapeHtml(mediaNote)}</span>${summary && summary !== '范围=全部' ? `<span class="sep">|</span><span>筛选：${escapeHtml(summary)}</span>` : ''}<span class="sep">|</span><a href="${escapeHtml(meta.url)}" target="_blank" rel="noopener noreferrer">查看原帖 ↗</a></div>
    </section>
    ${solvedHtml}
    <section class="rd-posts" id="rdPosts">${postsHtml}</section>
    <footer class="rd-foot">— 完 —<br>由 Linux.do 导出 Pro v${VERSION} 生成 · ${STYLE_NAMES[style]} · 离线可读、可搜索、可筛选<br><a href="${escapeHtml(meta.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(meta.url)}</a></footer>
  </main>
</div>

<div class="rd-scrim" id="rdScrim"></div>
<div class="rd-fabs"><button class="rd-fab" id="rdTop" type="button" title="回到顶部">${ICONS.up}</button></div>
<div class="rd-lb" id="rdLb">
  <div class="rd-lb-top"><span class="rd-lb-count" id="rdLbCount">1 / 1</span><span class="sp"></span><button class="rd-lb-btn" id="rdLbOut" type="button">−</button><button class="rd-lb-btn" id="rdLbIn" type="button">＋</button><button class="rd-lb-btn" id="rdLbFit" type="button">1:1</button><a class="rd-lb-btn" id="rdLbSave" download="image">保存</a><a class="rd-lb-btn" id="rdLbOrig" target="_blank" rel="noopener noreferrer">原图 ↗</a><button class="rd-lb-btn" id="rdLbClose" type="button">✕</button></div>
  <button class="rd-lb-nav rd-lb-prev" id="rdLbPrev" type="button">‹</button>
  <div class="rd-lb-stage" id="rdLbStage"><img class="rd-lb-img" id="rdLbImg" alt=""></div>
  <button class="rd-lb-nav rd-lb-next" id="rdLbNext" type="button">›</button>
</div>
<div class="rd-toast" id="rdToast"></div>
<div class="ld-return-bar" id="ldReturnBar" hidden><button type="button" class="ld-return-go" id="ldReturnGo">↩ 返回</button><button type="button" class="ld-return-x" id="ldReturnX" title="关闭">✕</button></div>
<script>(${readerMain.toString()})(${bootJson});</script>
</body>
</html>`;
  }

  /* ==========================================================================
   * 12. 现代 / 纸质排版 —— 页内交互脚本（独立运行，无外部依赖）
   * ======================================================================== */
  function readerMain(B) {
    var d = document;
    var h = d.documentElement;
    var KEY = 'ldr6:' + B.exportId + ':';
    function sget(n, def) {
      try {
        var v = localStorage.getItem(KEY + n);
        return v == null ? def : v;
      } catch (e) {
        return def;
      }
    }
    function sset(n, v) {
      try {
        localStorage.setItem(KEY + n, String(v));
      } catch (e) {}
    }
    function sdel(n) {
      try {
        localStorage.removeItem(KEY + n);
      } catch (e) {}
    }
    function $(id) {
      return d.getElementById(id);
    }
    function qsa(s, r) {
      return Array.prototype.slice.call((r || d).querySelectorAll(s));
    }
    var toastEl = $('rdToast');
    var toastTimer = null;
    function toast(m) {
      toastEl.textContent = m;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toastEl.classList.remove('show');
      }, 2200);
    }
    var mqDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    var mqWide = window.matchMedia ? window.matchMedia('(min-width: 1180px)') : null;
    function isWide() {
      return mqWide ? mqWide.matches : window.innerWidth >= 1180;
    }
    function barH() {
      var b = d.querySelector('.rd-bar');
      return b ? b.offsetHeight : 60;
    }

    /* ---------- 阅读设置（仅对本次导出文件生效，首次打开 = 导出时设置） ---------- */
    var S = {
      style: sget('style', B.style),
      theme: sget('theme', B.theme),
      fs: parseInt(sget('fs', B.fs), 10) || B.fs,
      width: sget('width', B.width),
    };
    function applyTheme() {
      var r = S.theme === 'auto' ? (mqDark && mqDark.matches ? 'dark' : 'light') : S.theme;
      h.setAttribute('data-theme', r);
      h.setAttribute('data-theme-pref', S.theme);
    }
    function syncSet() {
      qsa('[data-set]').forEach(function (b) {
        b.classList.toggle('on', String(S[b.getAttribute('data-set')]) === b.getAttribute('data-val'));
      });
      $('rdFsVal').textContent = S.fs;
    }
    function applyAll() {
      h.setAttribute('data-style', S.style);
      applyTheme();
      h.setAttribute('data-width', S.width);
      h.style.setProperty('--fs', S.fs + 'px');
      syncSet();
    }
    function setPref(k, v) {
      S[k] = v;
      sset(k, v);
      applyAll();
    }
    if (mqDark) {
      var onScheme = function () {
        if (S.theme === 'auto') applyTheme();
      };
      if (mqDark.addEventListener) mqDark.addEventListener('change', onScheme);
      else if (mqDark.addListener) mqDark.addListener(onScheme);
    }
    applyAll();
    $('rdFsDec').onclick = function () {
      setPref('fs', Math.max(12, S.fs - 1));
    };
    $('rdFsInc').onclick = function () {
      setPref('fs', Math.min(24, S.fs + 1));
    };
    $('rdReset').onclick = function () {
      ['style', 'theme', 'fs', 'width'].forEach(sdel);
      S = { style: B.style, theme: B.theme, fs: B.fs, width: B.width };
      applyAll();
      toast('已恢复为导出时的样式');
    };
    $('rdPrint').onclick = function () {
      qsa('.rd-code.is-collapsed').forEach(function (c) {
        c.classList.remove('is-collapsed');
      });
      setBox.classList.remove('open');
      setTimeout(function () {
        window.print();
      }, 60);
    };
    var setBox = $('rdSettings');
    $('rdSetBtn').onclick = function (e) {
      e.stopPropagation();
      setBox.classList.toggle('open');
    };

    /* ---------- 目录侧栏 ---------- */
    function toggleSide(force) {
      if (isWide()) {
        var hidden = force == null ? !h.classList.contains('side-hidden') : !force;
        h.classList.toggle('side-hidden', hidden);
        sset('sideHidden', hidden ? '1' : '0');
      } else {
        var open = force == null ? !h.classList.contains('side-open') : !!force;
        h.classList.toggle('side-open', open);
      }
    }
    $('rdTocBtn').onclick = function () {
      toggleSide();
    };
    $('rdScrim').onclick = function () {
      h.classList.remove('side-open');
    };
    $('rdSearchBtn').onclick = function () {
      h.classList.toggle('search-open');
      if (h.classList.contains('search-open')) $('rdQ').focus();
    };

    /* ---------- 滚动进度 / 回到顶部 / 当前楼层高亮 ---------- */
    var prog = $('rdProgress');
    var topBtn = $('rdTop');
    var hero = d.querySelector('.rd-hero');
    var ticking = false;
    function onScroll() {
      ticking = false;
      var max = h.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      prog.style.transform = 'scaleX(' + p + ')';
      topBtn.classList.toggle('show', window.scrollY > 700);
      h.classList.toggle('scrolled', window.scrollY > (hero ? hero.offsetTop + hero.offsetHeight - 80 : 240));
    }
    window.addEventListener(
      'scroll',
      function () {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(onScroll);
        }
      },
      { passive: true }
    );
    onScroll();
    topBtn.onclick = function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    var tocList = $('rdToc');
    var tocMap = {};
    qsa('.rd-toc-item').forEach(function (a) {
      tocMap[a.getAttribute('data-toc')] = a;
    });
    var curToc = null;
    function markToc(n) {
      var a = tocMap[n];
      if (!a || a === curToc) return;
      if (curToc) curToc.classList.remove('active');
      a.classList.add('active');
      curToc = a;
      var lr = tocList.getBoundingClientRect();
      var ar = a.getBoundingClientRect();
      if (ar.top < lr.top + 8 || ar.bottom > lr.bottom - 8) tocList.scrollTop += ar.top - lr.top - lr.height / 2 + ar.height / 2;
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(
        function (ents) {
          ents.forEach(function (en) {
            if (en.isIntersecting) markToc(en.target.getAttribute('data-post'));
          });
        },
        { rootMargin: '-18% 0px -72% 0px' }
      );
      qsa('.rd-item').forEach(function (el) {
        io.observe(el);
      });
    }

    /* ---------- 楼层跳转 ---------- */
    function flash(el) {
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
      setTimeout(function () {
        el.classList.remove('flash');
      }, 1600);
    }
    function jumpTo(n, smooth) {
      var el = $('post-' + n);
      if (!el) {
        toast('第 ' + n + ' 楼不在本次导出范围内');
        return false;
      }
      if (el.classList.contains('is-hidden')) el.classList.remove('is-hidden');
      var y = el.getBoundingClientRect().top + window.scrollY - barH() - 14;
      window.scrollTo({ top: Math.max(0, y), behavior: smooth === false ? 'auto' : 'smooth' });
      flash(el);
      markToc(String(n));
      if (!isWide()) h.classList.remove('side-open');
      try {
        history.replaceState(null, '', '#post-' + n);
      } catch (e) {}
      return true;
    }
    function doJumpInput() {
      var v = parseInt(String($('rdJump').value || '').replace(/^#/, ''), 10);
      if (v) jumpTo(v);
    }
    $('rdJumpGo').onclick = doJumpInput;
    $('rdJump').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        doJumpInput();
      }
    });
    var items = qsa('.rd-item');
    function stepPost(dir) {
      var top = barH() + 20;
      var idx = -1;
      for (var i = 0; i < items.length; i++) {
        if (items[i].classList.contains('is-hidden')) continue;
        if (items[i].getBoundingClientRect().top <= top + 2) idx = i;
      }
      var i2 = idx + dir;
      while (i2 >= 0 && i2 < items.length && items[i2].classList.contains('is-hidden')) i2 += dir;
      if (i2 >= 0 && i2 < items.length) jumpTo(items[i2].getAttribute('data-post'));
    }

    /* ---------- 书签 ---------- */
    var bmKey = 'ldr6:bm:' + B.topicId;
    var bms = {};
    try {
      (JSON.parse(localStorage.getItem(bmKey) || '[]') || []).forEach(function (n) {
        bms[n] = 1;
      });
    } catch (e) {}
    function saveBm() {
      try {
        localStorage.setItem(bmKey, JSON.stringify(Object.keys(bms)));
      } catch (e) {}
    }
    function paintBm() {
      qsa('.rd-bm').forEach(function (b) {
        var on = !!bms[b.getAttribute('data-bm')];
        b.classList.toggle('on', on);
        b.textContent = on ? '★' : '☆';
      });
    }
    paintBm();

    /* ---------- 筛选 ---------- */
    var flags = { op: false, img: false, code: false, solved: false, bm: false };
    var userSel = $('rdUser');
    function applyFilters() {
      var u = userSel.value;
      var vis = 0;
      items.forEach(function (p) {
        var n = p.getAttribute('data-post');
        var show = true;
        if (flags.op && p.getAttribute('data-op') !== '1') show = false;
        if (flags.img && p.getAttribute('data-img') !== '1') show = false;
        if (flags.code && p.getAttribute('data-code') !== '1') show = false;
        if (flags.solved && p.getAttribute('data-solved') !== '1') show = false;
        if (flags.bm && !bms[n]) show = false;
        if (u && p.getAttribute('data-user') !== u) show = false;
        p.classList.toggle('is-hidden', !show);
        var t = tocMap[n];
        if (t) t.style.display = show ? '' : 'none';
        if (show) vis++;
      });
      $('rdVisible').textContent = vis + ' / ' + items.length + ' 楼';
    }
    qsa('.rd-chip[data-flag]').forEach(function (c) {
      c.addEventListener('click', function () {
        var f = c.getAttribute('data-flag');
        flags[f] = !flags[f];
        c.classList.toggle('on', flags[f]);
        applyFilters();
      });
    });
    userSel.addEventListener('change', applyFilters);

    /* ---------- 代码块：工具栏 / 折叠 / 复制 / 高亮 ---------- */
    var KW = {};
    ('abstract and as assert async await auto bool boolean break byte case catch char class const constexpr continue def default defer del delete do done double dyn elif else elsif end enum esac except export extends extern false fi final finally float fn for foreach from func function global go goto if impl implements import in inline instanceof int interface is lambda let long loop match mod module mut namespace native new nil none not null of or override package pass private protected pub public raise readonly ref return select self short signed sizeof static string struct super switch synchronized template then this throw throws trait true try type typedef typeof undefined union unsafe unsigned use using val var virtual void volatile when where while with yield None True False echo local sudo export alias SELECT FROM WHERE INSERT INTO UPDATE DELETE JOIN LEFT RIGHT INNER OUTER ON GROUP BY ORDER HAVING LIMIT OFFSET AS AND OR NOT NULL CREATE TABLE VALUES SET DROP ALTER INDEX PRIMARY KEY DISTINCT UNION').split(' ').forEach(function (k) {
      KW[k] = 1;
    });
    var HASH_LANG = /^(py|python|python3|sh|bash|shell|zsh|fish|console|yaml|yml|toml|ini|conf|cfg|dockerfile|docker|r|rb|ruby|perl|pl|makefile|make|nginx|ps1|powershell|properties|env|dotenv|cmake|nim|elixir|ex|coffee|tcl|gitignore|apache|crystal|julia)$/i;
    var PLAIN_LANG = /^(text|txt|plain|plaintext|log|md|markdown|csv|tsv|nohighlight)$/i;
    var STR_RE = /"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/.source;
    var NUM_RE = /\b(?:0x[\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/.source;
    var ID_RE = /[A-Za-z_$][\w$]*/.source;
    var BLOCK_C = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/.source;
    function esc(s) {
      return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
    function buildRe(lang) {
      var cm;
      if (HASH_LANG.test(lang)) cm = '#[^\\n]*';
      else {
        cm = BLOCK_C + '|(?:^|[^:\\w"\'])(?=\\/\\/)\\/\\/[^\\n]*';
        if (/^(sql|lua|hs|haskell|ada|plsql|psql|mysql)$/i.test(lang)) cm += '|--[^\\n]*';
        if (!lang || lang === 'auto') cm += '|(?:^|\\n)[ \\t]*#(?![!\\[{])[^\\n]*';
      }
      try {
        return new RegExp('(' + cm + ')|(' + STR_RE + ')|(' + NUM_RE + ')|(' + ID_RE + ')', 'g');
      } catch (e) {
        return null;
      }
    }
    function highlightDiff(code, src) {
      code.innerHTML = src
        .split('\n')
        .map(function (l) {
          var c = /^\+/.test(l) ? 'tk-add' : /^-/.test(l) ? 'tk-del' : /^@@/.test(l) ? 'tk-hunk' : '';
          return c ? '<span class="' + c + '">' + esc(l) + '</span>' : esc(l);
        })
        .join('\n');
    }
    function highlight(code, lang) {
      var src = code.textContent || '';
      if (!src || src.length > 120000) return;
      lang = (lang || '').toLowerCase();
      if (/^(diff|patch)$/.test(lang)) return highlightDiff(code, src);
      if (PLAIN_LANG.test(lang)) return;
      var re = buildRe(lang);
      if (!re) return;
      var out = '';
      var last = 0;
      var m;
      while ((m = re.exec(src))) {
        if (!m[0]) {
          re.lastIndex++;
          continue;
        }
        var start = m.index;
        var t = m[0];
        if (m[1]) {
          var lead = t.match(/^[^/#<-]*/);
          var pre = lead ? lead[0] : '';
          if (pre && !/^\s*$/.test(pre)) {
            out += esc(src.slice(last, start)) + esc(pre);
            out += '<span class="tk-c">' + esc(t.slice(pre.length)) + '</span>';
          } else {
            out += esc(src.slice(last, start)) + esc(pre) + '<span class="tk-c">' + esc(t.slice(pre.length)) + '</span>';
          }
        } else {
          out += esc(src.slice(last, start));
          if (m[2]) out += '<span class="tk-s">' + esc(t) + '</span>';
          else if (m[3]) out += '<span class="tk-n">' + t + '</span>';
          else if (KW[t]) out += '<span class="tk-k">' + esc(t) + '</span>';
          else if (src.charAt(re.lastIndex) === '(') out += '<span class="tk-f">' + esc(t) + '</span>';
          else out += esc(t);
        }
        last = re.lastIndex;
      }
      out += esc(src.slice(last));
      code.innerHTML = out;
    }
    qsa('.rd-body pre').forEach(function (pre) {
      if (pre.closest('aside.onebox')) return;
      var code = pre.querySelector('code');
      var lang = (pre.getAttribute('data-lang') || '').trim();
      var wrap = d.createElement('div');
      wrap.className = 'rd-code';
      var bar = d.createElement('div');
      bar.className = 'rd-code-bar';
      bar.innerHTML = '<span class="dots"><i></i><i></i><i></i></span><span class="rd-code-lang"></span><span class="rd-code-sp"></span><button type="button" class="rd-code-btn" data-act="wrap">自动换行</button><button type="button" class="rd-code-btn" data-act="copy">复制</button>';
      bar.querySelector('.rd-code-lang').textContent = lang || 'code';
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(bar);
      wrap.appendChild(pre);
      var lines = (pre.textContent || '').split('\n').length;
      if (lines > 24) {
        wrap.classList.add('is-long', 'is-collapsed');
        var more = d.createElement('button');
        more.type = 'button';
        more.className = 'rd-code-more';
        more.textContent = '展开全部 ' + lines + ' 行 ▾';
        wrap.appendChild(more);
      }
      if (B.hl && code && !code.children.length) {
        try {
          highlight(code, lang);
        } catch (e) {}
      }
    });
    function copyText(text, btn) {
      function ok() {
        if (btn) {
          var o = btn.textContent;
          btn.textContent = '已复制 ✓';
          setTimeout(function () {
            btn.textContent = o;
          }, 1300);
        } else toast('已复制');
      }
      function fallback() {
        var ta = d.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0;left:-9999px';
        d.body.appendChild(ta);
        ta.select();
        try {
          d.execCommand('copy');
          ok();
        } catch (e) {
          toast('复制失败，请手动选择');
        }
        ta.remove();
      }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
      else fallback();
    }

    /* ---------- 可展开楼层回复面板（多楼层独立展开、旧的在前、跳到帖子 & 返回原楼层不影响面板） ---------- */
    var returnBar = $('ldReturnBar');
    var returnGo = $('ldReturnGo');
    var returnX = $('ldReturnX');
    var returnTarget = null;
    function showReturnBar(parentNo) {
      if (!returnBar || !returnGo) return;
      returnTarget = String(parentNo);
      returnGo.textContent = '↩ 返回 #' + returnTarget;
      returnBar.hidden = false;
    }
    if (returnGo) {
      returnGo.onclick = function () {
        if (returnTarget) jumpTo(returnTarget);
      };
    }
    if (returnX) {
      returnX.onclick = function () {
        returnTarget = null;
        if (returnBar) returnBar.hidden = true;
      };
    }
    function buildReaderReplyCard(replyNo, parentNo, isLast) {
      var src = $('post-' + replyNo);
      if (!src) return null;
      var item = d.createElement('div');
      item.className = 'ld-reply-item';
      item.setAttribute('data-reply-post', String(replyNo));

      var avWrap = d.createElement('div');
      avWrap.className = 'ld-reply-av';
      var srcAv = src.querySelector('.rd-post-side img, .rd-post-side .rd-av-fb');
      if (srcAv) {
        var clonedAv = srcAv.cloneNode(true);
        if (clonedAv.tagName === 'SPAN') clonedAv.className = 'ld-reply-av-fb';
        avWrap.appendChild(clonedAv);
      }

      var main = d.createElement('div');
      main.className = 'ld-reply-main';

      var head = d.createElement('div');
      head.className = 'ld-reply-head';
      var dName = src.getAttribute('data-display-name') || src.getAttribute('data-uname') || '';
      var uName = src.getAttribute('data-uname') || '';
      var uTitle = src.getAttribute('data-utitle') || '';
      var dt = src.getAttribute('data-date') || '';
      var nameEl = d.createElement('span');
      nameEl.className = 'ld-reply-name';
      nameEl.textContent = dName;
      head.appendChild(nameEl);
      if (uName && uName !== dName) {
        var uEl = d.createElement('span');
        uEl.className = 'ld-reply-uname';
        uEl.textContent = uName;
        head.appendChild(uEl);
      }
      if (uTitle) {
        var tEl = d.createElement('span');
        tEl.className = 'ld-reply-utitle';
        tEl.textContent = uTitle;
        head.appendChild(tEl);
      }
      var metaEl = d.createElement('span');
      metaEl.className = 'ld-reply-meta';
      metaEl.textContent = '#' + replyNo + (dt ? ' · ' + dt : '');
      head.appendChild(metaEl);

      var body = d.createElement('div');
      body.className = 'ld-reply-body rd-body cooked';
      var srcBody = src.querySelector('.rd-body');
      if (srcBody) {
        var cloned = srcBody.cloneNode(true);
        qsa('[id]', cloned).forEach(function (el) { el.removeAttribute('id'); });
        qsa('mark.rd-hl', cloned).forEach(function (m) {
          m.parentNode.replaceChild(d.createTextNode(m.textContent || ''), m);
        });
        while (cloned.firstChild) body.appendChild(cloned.firstChild);
      }

      var acts = d.createElement('div');
      acts.className = 'ld-reply-acts';
      if (isLast) {
        var colBtn = d.createElement('button');
        colBtn.type = 'button';
        colBtn.className = 'ld-reply-collapse';
        colBtn.setAttribute('data-replies-close', String(parentNo));
        colBtn.title = '收起回复';
        colBtn.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m4 10 4-4 4 4"/></svg>';
        acts.appendChild(colBtn);
      }
      var jmpBtn = d.createElement('button');
      jmpBtn.type = 'button';
      jmpBtn.className = 'ld-reply-jump';
      jmpBtn.setAttribute('data-jump-reply', String(replyNo));
      jmpBtn.setAttribute('data-return-to', String(parentNo));
      var arrowPath = Number(replyNo) < Number(parentNo) ? 'M8 13V3m0 0-3.5 3.5M8 3l3.5 3.5' : 'M8 3v10m0 0-3.5-3.5M8 13l3.5-3.5';
      jmpBtn.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + arrowPath + '"/></svg><span>跳到帖子</span>';
      acts.appendChild(jmpBtn);

      main.appendChild(head);
      main.appendChild(body);
      main.appendChild(acts);
      item.appendChild(avWrap);
      item.appendChild(main);
      return item;
    }
    function setReaderRepliesOpen(parentNo, open) {
      var panel = $('replies-of-' + parentNo);
      var btn = d.querySelector('[data-replies-toggle="' + parentNo + '"]');
      if (!panel || !btn) return;
      if (open && !panel.getAttribute('data-built')) {
        var nums = (btn.getAttribute('data-reply-nums') || '')
          .split(',')
          .map(function (x) { return parseInt(x, 10); })
          .filter(function (x) { return x > 0; })
          .sort(function (a, b) { return a - b; });
        var frag = d.createDocumentFragment();
        nums.forEach(function (rn, idx) {
          var card = buildReaderReplyCard(rn, parentNo, idx === nums.length - 1);
          if (card) frag.appendChild(card);
        });
        panel.appendChild(frag);
        panel.setAttribute('data-built', '1');
      }
      panel.hidden = !open;
      panel.classList.toggle('is-open', !!open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.classList.toggle('is-open', !!open);
    }

    /* ---------- 全局点击委托 ---------- */
    d.addEventListener('click', function (e) {
      var t = e.target;
      var repToggle = t.closest && t.closest('[data-replies-toggle]');
      if (repToggle) {
        var pno = repToggle.getAttribute('data-replies-toggle');
        var isOpen = repToggle.getAttribute('aria-expanded') === 'true';
        setReaderRepliesOpen(pno, !isOpen);
        return;
      }
      var repClose = t.closest && t.closest('[data-replies-close]');
      if (repClose) {
        setReaderRepliesOpen(repClose.getAttribute('data-replies-close'), false);
        return;
      }
      var repJump = t.closest && t.closest('[data-jump-reply]');
      if (repJump) {
        e.preventDefault();
        var targetNo = repJump.getAttribute('data-jump-reply');
        var retNo = repJump.getAttribute('data-return-to');
        if (retNo) showReturnBar(retNo);
        jumpTo(targetNo);
        return;
      }
      if (setBox.classList.contains('open') && !t.closest('#rdSettings') && !t.closest('#rdSetBtn')) setBox.classList.remove('open');
      var setBtn = t.closest('[data-set]');
      if (setBtn) {
        setPref(setBtn.getAttribute('data-set'), setBtn.getAttribute('data-val'));
        return;
      }
      var act = t.closest('.rd-code-btn');
      if (act) {
        var cw = act.closest('.rd-code');
        if (act.getAttribute('data-act') === 'copy') copyText(cw.querySelector('pre').textContent || '', act);
        else {
          cw.classList.toggle('is-wrap');
          act.classList.toggle('on');
        }
        return;
      }
      var bmore = t.closest('.rd-boost-more');
      if (bmore) {
        var bw = bmore.closest('.rd-boosts');
        if (bw) {
          var exp = bw.classList.toggle('expanded');
          bmore.textContent = exp ? '收起' : ('展开全部 ' + bw.getAttribute('data-bcount') + ' 条');
        }
        return;
      }
      var more = t.closest('.rd-code-more');
      if (more) {
        more.closest('.rd-code').classList.remove('is-collapsed');
        return;
      }
      var bm = t.closest('.rd-bm');
      if (bm) {
        var bn = bm.getAttribute('data-bm');
        if (bms[bn]) delete bms[bn];
        else bms[bn] = 1;
        saveBm();
        paintBm();
        toast(bms[bn] ? '已加入书签' : '已移除书签');
        if (flags.bm) applyFilters();
        return;
      }
      var toc = t.closest('.rd-toc-item');
      if (toc) {
        e.preventDefault();
        jumpTo(toc.getAttribute('data-toc'));
        return;
      }
      var jmp = t.closest('[data-jump]');
      if (jmp && !t.closest('.ld-img-link')) {
        e.preventDefault();
        jumpTo(jmp.getAttribute('data-jump'));
        return;
      }
      var qt = t.closest('aside.quote[data-quote-post] > .title');
      if (qt && !t.closest('a[href]:not([data-jump])')) {
        e.preventDefault();
        jumpTo(qt.parentNode.getAttribute('data-quote-post'));
        return;
      }
      var sp = t.closest('.ld-spoiler');
      if (sp && !sp.classList.contains('revealed')) {
        e.preventDefault();
        sp.classList.add('revealed');
        return;
      }
      if (sp && !t.closest('a')) {
        sp.classList.remove('revealed');
        return;
      }
      var img = t.closest('img.ld-img');
      if (img) {
        e.preventDefault();
        openLb(img);
      }
    });

    /* ---------- 全文搜索高亮 ---------- */
    var qIn = $('rdQ');
    var qCnt = $('rdQCount');
    var hits = [];
    var hi = -1;
    function clearHL() {
      qsa('mark.rd-hl').forEach(function (m) {
        var p = m.parentNode;
        if (!p) return;
        p.replaceChild(d.createTextNode(m.textContent || ''), m);
        p.normalize();
      });
      hits = [];
      hi = -1;
      qCnt.textContent = '';
    }
    function goHit(i) {
      if (!hits.length) return;
      if (hi >= 0 && hits[hi]) hits[hi].classList.remove('cur');
      hi = ((i % hits.length) + hits.length) % hits.length;
      var m = hits[hi];
      m.classList.add('cur');
      var cw = m.closest('.rd-code.is-collapsed');
      if (cw) cw.classList.remove('is-collapsed');
      var det = m.closest('details:not([open])');
      if (det) det.open = true;
      var y = m.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      qCnt.textContent = hi + 1 + '/' + hits.length;
    }
    function runSearch(q) {
      clearHL();
      var s = (q || '').trim();
      if (!s) return;
      var low = s.toLowerCase();
      qsa('.rd-item:not(.is-hidden) .rd-body').forEach(function (body) {
        var w = d.createTreeWalker(body, NodeFilter.SHOW_TEXT, null);
        var nodes = [];
        var n;
        while ((n = w.nextNode())) {
          if (n.nodeValue && n.nodeValue.toLowerCase().indexOf(low) !== -1 && !(n.parentNode && n.parentNode.closest('.rd-code-bar'))) nodes.push(n);
        }
        nodes.forEach(function (tn) {
          var val = tn.nodeValue;
          var lv = val.toLowerCase();
          var frag = d.createDocumentFragment();
          var pos = 0;
          var idx;
          while ((idx = lv.indexOf(low, pos)) !== -1) {
            if (idx > pos) frag.appendChild(d.createTextNode(val.slice(pos, idx)));
            var mk = d.createElement('mark');
            mk.className = 'rd-hl';
            mk.textContent = val.slice(idx, idx + s.length);
            frag.appendChild(mk);
            hits.push(mk);
            pos = idx + s.length;
          }
          if (pos < val.length) frag.appendChild(d.createTextNode(val.slice(pos)));
          tn.parentNode.replaceChild(frag, tn);
        });
      });
      if (hits.length) goHit(0);
      else qCnt.textContent = '0';
    }
    var st = null;
    qIn.addEventListener('input', function () {
      clearTimeout(st);
      st = setTimeout(function () {
        runSearch(qIn.value);
      }, 220);
    });
    qIn.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        goHit(e.shiftKey ? hi - 1 : hi + 1);
      } else if (e.key === 'Escape') {
        qIn.value = '';
        clearHL();
        qIn.blur();
        h.classList.remove('search-open');
      }
    });
    $('rdQPrev').onclick = function (e) {
      e.preventDefault();
      goHit(hi - 1);
    };
    $('rdQNext').onclick = function (e) {
      e.preventDefault();
      goHit(hi + 1);
    };

    /* ---------- 灯箱（缩放 / 拖拽 / 滑动切换） ---------- */
    var lb = $('rdLb');
    var lbImg = $('rdLbImg');
    var stage = $('rdLbStage');
    var gal = [];
    var gi = 0;
    var sc = 1;
    var tx = 0;
    var ty = 0;
    function lbApply() {
      lbImg.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')';
    }
    function lbShow(i) {
      if (!gal.length) return;
      gi = (i + gal.length) % gal.length;
      var im = gal[gi];
      sc = 1;
      tx = ty = 0;
      lbApply();
      lbImg.src = im.currentSrc || im.src;
      $('rdLbCount').textContent = gi + 1 + ' / ' + gal.length;
      var full = im.getAttribute('data-full') || '';
      var orig = $('rdLbOrig');
      if (/^https?:/.test(full)) {
        orig.href = full;
        orig.style.display = '';
      } else orig.style.display = 'none';
      var save = $('rdLbSave');
      save.href = im.src;
      var ext = (/^data:image\/([a-z0-9+]+)/i.exec(im.src) || [])[1] || 'png';
      save.setAttribute('download', 'linuxdo-' + B.topicId + '-' + (gi + 1) + '.' + ext.replace('svg+xml', 'svg').replace('jpeg', 'jpg'));
      lb.classList.add('open');
      h.classList.add('lb-open');
    }
    function openLb(img) {
      gal = qsa('.rd-item:not(.is-hidden) img.ld-img');
      lbShow(Math.max(0, gal.indexOf(img)));
    }
    function lbClose() {
      lb.classList.remove('open');
      h.classList.remove('lb-open');
    }
    function zoom(f, cx, cy) {
      var ns = Math.max(0.4, Math.min(8, sc * f));
      if (cx != null) {
        var r = stage.getBoundingClientRect();
        var ox = cx - r.left - r.width / 2;
        var oy = cy - r.top - r.height / 2;
        tx = ox - ((ox - tx) * ns) / sc;
        ty = oy - ((oy - ty) * ns) / sc;
      }
      sc = ns;
      if (sc <= 1.001) {
        tx = ty = 0;
      }
      lbApply();
    }
    $('rdLbClose').onclick = lbClose;
    $('rdLbPrev').onclick = function () {
      lbShow(gi - 1);
    };
    $('rdLbNext').onclick = function () {
      lbShow(gi + 1);
    };
    $('rdLbIn').onclick = function () {
      zoom(1.4);
    };
    $('rdLbOut').onclick = function () {
      zoom(1 / 1.4);
    };
    $('rdLbFit').onclick = function () {
      if (sc === 1) {
        var nat = lbImg.naturalWidth / Math.max(1, lbImg.getBoundingClientRect().width);
        zoom(nat > 1 ? nat : 2);
      } else {
        sc = 1;
        tx = ty = 0;
        lbApply();
      }
    };
    stage.addEventListener(
      'wheel',
      function (e) {
        e.preventDefault();
        zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
      },
      { passive: false }
    );
    stage.addEventListener('dblclick', function (e) {
      if (sc > 1) {
        sc = 1;
        tx = ty = 0;
        lbApply();
      } else zoom(2.2, e.clientX, e.clientY);
    });
    var drag = null;
    stage.addEventListener('pointerdown', function (e) {
      drag = { x: e.clientX, y: e.clientY, tx: tx, ty: ty, moved: false, t: Date.now(), onImg: e.target === lbImg };
      try {
        stage.setPointerCapture(e.pointerId);
      } catch (er) {}
    });
    stage.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (sc > 1) {
        tx = drag.tx + dx;
        ty = drag.ty + dy;
        lbApply();
      }
    });
    stage.addEventListener('pointerup', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      var quick = Date.now() - drag.t < 500;
      if (sc <= 1 && quick && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) lbShow(gi + (dx < 0 ? 1 : -1));
      else if (!drag.moved && !drag.onImg) lbClose();
      drag = null;
    });

    /* ---------- 快捷键 ---------- */
    d.addEventListener('keydown', function (e) {
      if (lb.classList.contains('open')) {
        if (e.key === 'Escape') lbClose();
        else if (e.key === 'ArrowLeft') lbShow(gi - 1);
        else if (e.key === 'ArrowRight') lbShow(gi + 1);
        else if (e.key === '+' || e.key === '=') zoom(1.25);
        else if (e.key === '-') zoom(0.8);
        return;
      }
      var tag = ((e.target && e.target.tagName) || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '/') {
        e.preventDefault();
        h.classList.add('search-open');
        qIn.focus();
        qIn.select();
      } else if (e.key === 't' || e.key === 'T') toggleSide();
      else if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        if (!isWide()) toggleSide(true);
        else toggleSide(true);
        $('rdJump').focus();
      } else if (e.key === 'j' || e.key === 'J') stepPost(1);
      else if (e.key === 'k' || e.key === 'K') stepPost(-1);
      else if (e.key === 'Escape') {
        h.classList.remove('side-open', 'search-open');
        setBox.classList.remove('open');
      }
    });

    /* ---------- 首次定位到锚点楼层 ---------- */
    var hm = /^#post-(\d+)$/.exec(location.hash || '');
    if (hm) {
      setTimeout(function () {
        jumpTo(hm[1], false);
      }, 60);
    }
  }

  /* ==========================================================================
   * 13. 下载管理器（GM_download → 浏览器直下 → 手动保存 / 新标签打开）
   *     SPA 下 Chrome 会拦截“无用户手势的第二次下载”，因此：
   *       - 默认优先走扩展级 GM_download（不受页面多文件下载限制）
   *       - 失败自动回退 <a download>
   *       - 结果卡片永远提供「保存」按钮（用户点击 = 用户手势，必定可下）
   * ======================================================================== */
  const OUT_STATUS = {
    saving: '正在交给浏览器保存…',
    gm: '已保存（扩展下载）',
    auto: '已触发浏览器下载',
    unknown: '未确认是否已下载，没看到文件请点「保存」',
    failed: '自动下载失败，请点「保存」',
    manual: '请点「保存」手动下载',
    saved: '已手动保存',
  };

  function registerOutput(content, filename, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const out = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), blob, url, filename, size: blob.size, mime, status: 'saving', time: Date.now() };
    STATE.outputs.unshift(out);
    while (STATE.outputs.length > 8) {
      const old = STATE.outputs.pop();
      setTimeout(() => {
        try {
          URL.revokeObjectURL(old.url);
        } catch (_) {}
      }, 120000);
    }
    return out;
  }

  function anchorSave(out) {
    const a = document.createElement('a');
    a.href = out.url;
    a.download = out.filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    (document.body || document.documentElement).appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 3000);
  }

  function deliverOutput(out, onUpdate) {
    const mode = CONFIG.downloadMode;
    const set = (s) => {
      out.status = s;
      if (onUpdate) onUpdate(out);
    };
    const fallback = () => {
      try {
        anchorSave(out);
        set('auto');
      } catch (_) {
        set('manual');
      }
    };
    if (mode === 'anchor' || typeof GM_download !== 'function') {
      fallback();
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        set('unknown');
      }
    }, 15000);
    set('saving');
    try {
      GM_download({
        url: out.url,
        name: out.filename,
        saveAs: false,
        onload: () => {
          settled = true;
          clearTimeout(timer);
          set('gm');
        },
        onerror: () => {
          if (out.status === 'gm') return;
          settled = true;
          clearTimeout(timer);
          if (mode === 'auto') fallback();
          else set('failed');
        },
        ontimeout: () => {
          settled = true;
          clearTimeout(timer);
          if (mode === 'auto') fallback();
          else set('failed');
        },
      });
    } catch (_) {
      settled = true;
      clearTimeout(timer);
      if (mode === 'auto') fallback();
      else set('failed');
    }
  }

  async function copyTextToClipboard(text) {
    try {
      if (typeof GM_setClipboard === 'function') {
        GM_setClipboard(text, 'text');
        return true;
      }
    } catch (_) {}
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) throw new Error('复制失败');
    return true;
  }

  /* ==========================================================================
   * 14. 导出面板 UI（Shadow DOM，挂载在 <html> 上，SPA 切换永不丢失）
   * ======================================================================== */
  const UI_ICONS = {
    dl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
    theme: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="m10 13-2 2 2 2M14 13l2 2-2 2"/></svg>',
  };

  const PANEL_CSS = `
:host{all:initial;
  --bg:#ffffff;--bg-2:#f5f7fb;--bg-3:#eceff5;--line:#e5e8ef;--line-2:#d3d8e2;
  --text:#141821;--text-2:#4a5263;--text-3:#808899;
  --accent:#3366f0;--accent-2:#7c4dff;--accent-soft:rgba(51,102,240,.10);--accent-line:rgba(51,102,240,.32);
  --ok:#14955a;--ok-soft:rgba(20,149,90,.10);--warn:#c77700;--warn-soft:rgba(199,119,0,.10);--danger:#d93c3c;--danger-soft:rgba(217,60,60,.09);
  --shadow:0 24px 64px -20px rgba(16,24,40,.35),0 2px 6px rgba(16,24,40,.06);
  --font:"Inter","PingFang SC","Hiragino Sans GB","Microsoft YaHei UI","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif;
  font-family:var(--font);color:var(--text)}
:host(.dark){
  --bg:#161a21;--bg-2:#1c212a;--bg-3:#252b36;--line:#2a313d;--line-2:#39414f;
  --text:#e9ecf2;--text-2:#aeb6c4;--text-3:#7f8899;
  --accent:#7aa2ff;--accent-2:#a78bfa;--accent-soft:rgba(122,162,255,.14);--accent-line:rgba(122,162,255,.4);
  --ok:#3ccf8e;--ok-soft:rgba(60,207,142,.12);--warn:#f2b44b;--warn-soft:rgba(242,180,75,.12);--danger:#ff7676;--danger-soft:rgba(255,118,118,.1);
  --shadow:0 26px 70px -20px rgba(0,0,0,.75),0 2px 6px rgba(0,0,0,.3)}
*{box-sizing:border-box;font-family:var(--font);-webkit-tap-highlight-color:transparent}
button{font:inherit;color:inherit;cursor:pointer}
svg{display:block}

/* 悬浮球 */
.fab{position:fixed;z-index:10;display:flex;align-items:center;gap:8px;height:44px;padding:0 15px 0 5px;border-radius:999px;background:var(--bg);color:var(--text);border:1px solid var(--line);box-shadow:var(--shadow);user-select:none;-webkit-user-select:none;touch-action:none;cursor:pointer;transition:transform .18s,box-shadow .18s,opacity .2s}
.fab:hover{transform:translateY(-1px)}
.fab.dragging{transform:scale(1.05);opacity:.92;transition:none;cursor:grabbing}
.fab.hidden{display:none}
.fab-ico{position:relative;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,var(--accent),var(--accent-2));box-shadow:0 6px 14px -6px var(--accent)}
.fab-ico svg{width:18px;height:18px}
.fab-ico::before{content:"";position:absolute;inset:-4px;border-radius:50%;background:conic-gradient(var(--accent) calc(var(--p,0)*1%),transparent 0);-webkit-mask:radial-gradient(circle,transparent 19px,#000 20px);mask:radial-gradient(circle,transparent 19px,#000 20px);opacity:0;transition:opacity .2s}
.fab.running .fab-ico::before{opacity:1}
.fab.running .fab-ico{animation:pulse 1.6s ease-in-out infinite}
.fab.done .fab-ico{background:linear-gradient(135deg,#16a34a,#22c55e)}
@keyframes pulse{50%{box-shadow:0 0 0 6px var(--accent-soft)}}
.fab-txt{font-size:13.5px;font-weight:750;letter-spacing:.02em;white-space:nowrap;font-variant-numeric:tabular-nums}

/* Toast */
.toast{position:fixed;left:50%;bottom:84px;z-index:50;transform:translate(-50%,12px);display:flex;align-items:center;gap:10px;max-width:calc(100vw - 24px);padding:9px 9px 9px 16px;border-radius:999px;background:#151a23;color:#fff;font-size:13px;box-shadow:0 16px 40px -10px rgba(0,0,0,.5);opacity:0;pointer-events:none;transition:all .22s}
.toast.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}
.toast-dot{width:8px;height:8px;border-radius:50%;background:#7aa2ff;flex:none}
.toast.ok .toast-dot{background:#3ccf8e}.toast.err .toast-dot{background:#ff7676}
#toastText{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:62vw}
#toastBtn{display:none;flex:none;height:28px;padding:0 12px;border-radius:999px;border:0;background:#fff;color:#151a23;font-weight:750;font-size:12.5px}
.toast.has-act #toastBtn{display:block}
.toast.has-act{padding-right:6px}

/* 遮罩与面板 */
.scrim{position:fixed;inset:0;z-index:20;background:rgba(8,12,20,.38);opacity:0;pointer-events:none;transition:opacity .2s}
.scrim.open{opacity:1;pointer-events:auto}
.panel{position:fixed;z-index:30;top:14px;right:14px;bottom:14px;width:420px;max-width:calc(100vw - 20px);display:flex;flex-direction:column;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:20px;box-shadow:var(--shadow);overflow:hidden;opacity:0;transform:translateX(16px) scale(.985);pointer-events:none;transition:opacity .2s,transform .22s cubic-bezier(.2,.8,.2,1)}
.panel.open{opacity:1;transform:none;pointer-events:auto}
.panel.mobile{top:auto;left:0;right:0;bottom:0;width:100vw;max-width:100vw;height:min(88vh,760px);border-radius:22px 22px 0 0;border-bottom:0;transform:translateY(24px);padding-bottom:env(safe-area-inset-bottom,0px)}
.panel.mobile.open{transform:none}
.grab{display:none;width:40px;height:5px;margin:8px auto 0;border-radius:999px;background:var(--line-2);flex:none}
.panel.mobile .grab{display:block}

.hd{display:flex;align-items:center;gap:10px;padding:14px 14px 10px 16px;flex:none}
.logo{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,var(--accent),var(--accent-2));box-shadow:0 8px 18px -8px var(--accent);flex:none}
.logo svg{width:20px;height:20px}
.hd-txt{flex:1;min-width:0}
.hd-t{font-size:15.5px;font-weight:800;display:flex;align-items:center;gap:6px}
.ver{font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;background:var(--accent-soft);color:var(--accent)}
.hd-s{font-size:12px;color:var(--text-3);margin-top:1px}
.ib{width:34px;height:34px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--text-3);display:grid;place-items:center;flex:none;transition:all .15s}
.ib:hover{background:var(--bg-2);color:var(--text);border-color:var(--line)}
.ib svg{width:17px;height:17px}
.ib.spin svg{animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}

.topic{margin:0 14px 10px;padding:11px 13px;border-radius:14px;background:var(--bg-2);border:1px solid var(--line);flex:none}
.topic-t{font-size:13.5px;font-weight:750;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.topic-m{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}
.pill{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:999px;font-size:11.5px;font-weight:650;background:var(--bg);border:1px solid var(--line);color:var(--text-2)}
.pill.ac{background:var(--accent-soft);border-color:transparent;color:var(--accent)}
.pill.ok{background:var(--ok-soft);border-color:transparent;color:var(--ok)}
.pill.warn{background:var(--warn-soft);border-color:transparent;color:var(--warn)}

.tabs{position:relative;display:flex;gap:2px;margin:0 14px;padding:4px;border-radius:13px;background:var(--bg-2);border:1px solid var(--line);flex:none}
.tabs button{position:relative;z-index:1;flex:1;height:32px;border:0;border-radius:9px;background:transparent;color:var(--text-3);font-size:12.5px;font-weight:700;transition:color .15s}
.tabs button.on{color:var(--text)}
.tab-ink{position:absolute;z-index:0;top:4px;bottom:4px;left:4px;border-radius:9px;background:var(--bg);box-shadow:0 1px 3px rgba(16,24,40,.1),0 0 0 1px var(--line);transition:transform .22s cubic-bezier(.2,.8,.2,1),width .22s}

.bd{flex:1;min-height:0;overflow-y:auto;padding:12px 14px 14px;overscroll-behavior:contain;scrollbar-width:thin}
.pane{display:none;animation:fade .18s ease}
.pane.on{display:block}
@keyframes fade{from{opacity:0;transform:translateY(4px)}}
.sec{margin-bottom:12px;padding:13px;border-radius:15px;border:1px solid var(--line);background:var(--bg)}
.sec-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;font-size:12.5px;font-weight:800;color:var(--text-2);letter-spacing:.02em}
.hint{font-size:11.5px;font-weight:500;color:var(--text-3)}
.note{margin-top:10px;padding:9px 11px;border-radius:10px;background:var(--bg-2);font-size:11.5px;line-height:1.6;color:var(--text-3)}

/* 风格卡片 */
.styles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}
.style-card{display:flex;flex-direction:column;align-items:stretch;gap:3px;padding:7px 7px 9px;border-radius:13px;border:1.5px solid var(--line);background:var(--bg);text-align:left;transition:all .15s}
.style-card:hover{border-color:var(--line-2)}
.style-card.on{border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
.style-card b{font-size:12.5px;padding:0 2px;margin-top:3px}
.style-card small{font-size:10.5px;color:var(--text-3);padding:0 2px}
.pv{position:relative;display:block;height:58px;border-radius:9px;overflow:hidden;border:1px solid var(--line)}
.pv i{position:absolute;display:block;border-radius:4px}
.pv-classic{background:#0b1220}
.pv-classic i:nth-child(1){left:6px;right:6px;top:6px;height:15px;border-radius:6px;background:rgba(2,6,23,.9);border:1px solid rgba(148,163,184,.3)}
.pv-classic i:nth-child(2){left:6px;right:6px;top:25px;height:12px;border-radius:6px;background:rgba(2,6,23,.86);border:1px solid rgba(148,163,184,.22)}
.pv-classic i:nth-child(3){left:6px;width:28px;top:42px;height:9px;border-radius:999px;background:linear-gradient(135deg,#6366f1,#22c55e)}
.pv-modern{background:#f4f6fa}
.pv-modern i:nth-child(1){left:5px;top:5px;bottom:5px;width:16px;background:#fff;border:1px solid #e3e7ee}
.pv-modern i:nth-child(2){left:25px;right:5px;top:5px;height:22px;background:#fff;border:1px solid #e3e7ee;box-shadow:inset 0 2px 0 #3366f0}
.pv-modern i:nth-child(3){left:25px;right:5px;top:31px;height:21px;background:#fff;border:1px solid #e3e7ee}
.pv-paper{background:#f3ede2}
.pv-paper i:nth-child(1){left:50%;width:40px;margin-left:-20px;top:7px;height:6px;background:#2a2219;border-radius:2px}
.pv-paper i:nth-child(2){left:14px;right:14px;top:19px;height:1px;background:#d3c5aa;border-radius:0;box-shadow:0 3px 0 #d3c5aa}
.pv-paper i:nth-child(3){left:14px;right:14px;top:30px;height:22px;border-radius:0;background:repeating-linear-gradient(#8d7d65 0 2px,transparent 2px 6px);opacity:.55}

/* 字段 */
.field{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px}
.field.col{flex-direction:column;align-items:stretch;gap:6px}
.lbl{font-size:13px;color:var(--text);white-space:nowrap}
.lbl b{color:var(--accent);font-variant-numeric:tabular-nums}
.seg{display:flex;padding:3px;gap:2px;border-radius:11px;background:var(--bg-2);border:1px solid var(--line)}
.seg button{height:28px;padding:0 11px;border:0;border-radius:8px;background:transparent;color:var(--text-3);font-size:12.5px;font-weight:700;white-space:nowrap;transition:all .15s}
.seg button.on{background:var(--bg);color:var(--text);box-shadow:0 1px 3px rgba(16,24,40,.1),0 0 0 1px var(--line)}
.seg.full{width:100%}.seg.full button{flex:1}
input[type=text],input[type=number],select{width:100%;height:36px;padding:0 11px;border-radius:10px;border:1px solid var(--line);background:var(--bg-2);color:var(--text);font-size:13px;outline:0;transition:border-color .15s,box-shadow .15s}
input[type=text]:focus,input[type=number]:focus,select:focus{border-color:var(--accent-line);box-shadow:0 0 0 3px var(--accent-soft)}
.panel.mobile input[type=text],.panel.mobile input[type=number],.panel.mobile select{font-size:16px;height:40px}
select.sm{width:auto;min-width:110px}
input[type=range]{-webkit-appearance:none;appearance:none;width:170px;height:6px;border-radius:999px;background:linear-gradient(90deg,var(--accent) var(--fill,50%),var(--bg-3) var(--fill,50%));outline:0}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:#fff;border:2px solid var(--accent);box-shadow:0 2px 6px rgba(0,0,0,.2);cursor:pointer}
input[type=range]::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:#fff;border:2px solid var(--accent);cursor:pointer}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.row2.tight{margin-top:8px}
.stack{display:flex;flex-direction:column;gap:8px;margin-top:10px}

/* 开关 */
.sw{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 2px;cursor:pointer;border-top:1px solid var(--line)}
.sec-h+.sw,.sw:first-child{border-top:0}
.sw-t{font-size:13px;line-height:1.4}
.sw-t small{display:block;font-size:11.5px;color:var(--text-3)}
.sw input{position:absolute;opacity:0;pointer-events:none}
.sw i{position:relative;flex:none;width:38px;height:22px;border-radius:999px;background:var(--bg-3);border:1px solid var(--line-2);transition:all .18s}
.sw i::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .18s}
.sw input:checked+i{background:var(--accent);border-color:var(--accent)}
.sw input:checked+i::after{transform:translateX(16px)}
.sw input:focus-visible+i{box-shadow:0 0 0 3px var(--accent-soft)}

/* 预设 */
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{height:28px;padding:0 11px;border-radius:999px;border:1px solid var(--line);background:var(--bg-2);color:var(--text-2);font-size:12px;font-weight:650;transition:all .15s}
.chip:hover{border-color:var(--accent-line);color:var(--accent)}
.chip.on{background:var(--accent);border-color:var(--accent);color:#fff}

/* 按钮 */
.cta{width:100%;display:flex;align-items:center;gap:12px;padding:12px 14px;margin:2px 0 10px;border-radius:16px;border:0;color:#fff;background:linear-gradient(135deg,var(--accent),var(--accent-2));box-shadow:0 14px 30px -14px var(--accent);text-align:left;transition:transform .15s,box-shadow .15s,opacity .15s}
.cta:hover{transform:translateY(-1px);box-shadow:0 18px 34px -14px var(--accent)}
.cta:active{transform:none}
.cta:disabled,.btn:disabled{opacity:.5;cursor:not-allowed;transform:none}
.cta-ico{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:rgba(255,255,255,.18);flex:none}
.cta-ico svg{width:20px;height:20px}
.cta-main{flex:1;min-width:0}
.cta-main b{display:block;font-size:14.5px;font-weight:800}
.cta-main small{display:block;font-size:11.5px;opacity:.86;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cta-kbd{font-size:10.5px;font-weight:700;padding:3px 7px;border-radius:7px;background:rgba(255,255,255,.18);white-space:nowrap}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.btn{height:38px;padding:0 12px;border-radius:11px;border:1px solid var(--line);background:var(--bg-2);color:var(--text);font-size:12.5px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:all .15s}
.btn:hover{border-color:var(--line-2);background:var(--bg-3)}
.btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}
.btn.pri:hover{filter:brightness(1.06)}
.btn.sm{height:30px;padding:0 10px;font-size:12px;border-radius:9px}
.btn.warn{background:var(--warn-soft);border-color:transparent;color:var(--warn)}
.btn.danger{background:var(--danger-soft);border-color:transparent;color:var(--danger)}
.info{margin-top:10px;padding:9px 11px;border-radius:10px;background:var(--bg-2);font-size:12px;color:var(--text-2);line-height:1.6}
.chunk-nav{display:none;align-items:center;justify-content:space-between;gap:8px;margin-top:8px}
.chunk-nav.on{display:flex}
.chunk-nav span{font-size:12px;color:var(--text-3);font-variant-numeric:tabular-nums}

/* 底部任务区 */
.ft{flex:none;border-top:1px solid var(--line);background:var(--bg);padding:10px 14px 12px}
.task-row{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;color:var(--text-2)}
.task-txt{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.task-txt.err{color:var(--danger)}.task-txt.ok{color:var(--ok)}
.task-pct{font-variant-numeric:tabular-nums;font-weight:700;color:var(--accent)}
.bar{height:6px;margin:7px 0 0;border-radius:999px;background:var(--bg-3);overflow:hidden}
.bar i{display:block;height:100%;width:0;border-radius:999px;background:linear-gradient(90deg,var(--accent),var(--accent-2));transition:width .2s}
.task.idle .bar{display:none}
.task-ctl{display:none;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:9px}
.task.running .task-ctl{display:grid}
.task-ctl button{height:32px;border-radius:9px;border:1px solid var(--line);background:var(--bg-2);font-size:12px;font-weight:700}
.task-ctl #btnFinish{background:var(--warn-soft);border-color:transparent;color:var(--warn)}
.task-ctl #btnCancel{background:var(--danger-soft);border-color:transparent;color:var(--danger)}
.outs{display:flex;flex-direction:column;gap:6px;margin-top:10px}
.outs:empty{display:none}
.out{display:flex;align-items:center;gap:10px;padding:8px 8px 8px 10px;border-radius:12px;border:1px solid var(--line);background:var(--bg-2)}
.out-ext{flex:none;width:34px;height:34px;border-radius:9px;display:grid;place-items:center;font-size:10px;font-weight:800;letter-spacing:.03em;color:#fff;background:linear-gradient(135deg,var(--accent),var(--accent-2));text-transform:uppercase}
.out-ext.md{background:linear-gradient(135deg,#0ea5e9,#22c55e)}.out-ext.json{background:linear-gradient(135deg,#f59e0b,#ef4444)}.out-ext.txt,.out-ext.xml{background:linear-gradient(135deg,#64748b,#334155)}
.out-main{flex:1;min-width:0}
.out-name{font-size:12.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.out-sub{font-size:11px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.out-sub.warn{color:var(--warn)}
.out .btn.sm{flex:none}
.out .x{width:26px;height:26px;border-radius:8px;border:0;background:transparent;color:var(--text-3);flex:none}
.out .x:hover{background:var(--bg-3);color:var(--text)}
.kv{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:12px;color:var(--text-2);line-height:1.6}
.kv b{color:var(--text);font-weight:700}
.kbd{font:700 11px ui-monospace,Menlo,Consolas,monospace;padding:2px 6px;border-radius:6px;border:1px solid var(--line-2);background:var(--bg-2)}
`;

  function panelHtml() {
    const sw = (key, title, desc) => `<label class="sw"><span class="sw-t">${title}${desc ? `<small>${desc}</small>` : ''}</span><input type="checkbox" data-cfg="${key}"><i></i></label>`;
    return `
<style>${PANEL_CSS}</style>
<div class="fab hidden" id="fab" title="单击：打开导出面板 · 双击：一键导出 HTML · 按住可拖动">
  <span class="fab-ico">${UI_ICONS.dl}</span><span class="fab-txt" id="fabTxt">导出</span>
</div>
<div class="toast" id="toast"><span class="toast-dot"></span><span id="toastText"></span><button id="toastBtn" type="button"></button></div>
<div class="scrim" id="scrim"></div>
<section class="panel" id="panel" role="dialog" aria-label="Linux.do 帖子导出 Pro">
  <div class="grab"></div>
  <header class="hd">
    <div class="logo">${UI_ICONS.dl}</div>
    <div class="hd-txt"><div class="hd-t">帖子导出 Pro <span class="ver">v${VERSION}</span></div><div class="hd-s">离线 HTML · Markdown · JSON · AI 文本</div></div>
    <button class="ib" id="btnRefresh" type="button" title="重新拉取帖子数据">${UI_ICONS.refresh}</button>
    <button class="ib" id="btnUiTheme" type="button" title="面板配色">${UI_ICONS.theme}</button>
    <button class="ib" id="btnClose" type="button" title="关闭 (Esc)">${UI_ICONS.close}</button>
  </header>
  <div class="topic"><div class="topic-t" id="topicTitle">正在识别帖子…</div><div class="topic-m" id="topicMeta"></div></div>
  <nav class="tabs" id="tabs">
    <i class="tab-ink" id="tabInk"></i>
    <button type="button" data-tab="export">导出</button><button type="button" data-tab="filter">筛选</button><button type="button" data-tab="media">图片</button><button type="button" data-tab="text">文本/AI</button><button type="button" data-tab="more">下载</button>
  </nav>
  <div class="bd" id="bd">

    <div class="pane" data-pane="export">
      <div class="sec">
        <div class="sec-h"><span>排版风格</span><span class="hint">导出后首次打开即为此样式</span></div>
        <div class="styles" data-seg="exportStyle">
          <button type="button" class="style-card" data-v="classic"><span class="pv pv-classic"><i></i><i></i><i></i></span><b>原版经典</b><small>与 v2.1 完全一致</small></button>
          <button type="button" class="style-card" data-v="modern"><span class="pv pv-modern"><i></i><i></i><i></i></span><b>现代卡片</b><small>侧栏目录 · 高亮</small></button>
          <button type="button" class="style-card" data-v="paper"><span class="pv pv-paper"><i></i><i></i><i></i></span><b>纸质书页</b><small>衬线 · 护眼长文</small></button>
        </div>
        <div class="field"><span class="lbl">默认配色</span><div class="seg" data-seg="exportTheme"><button type="button" data-v="auto">跟随系统</button><button type="button" data-v="light">浅色</button><button type="button" data-v="dark">深色</button></div></div>
        <div class="field"><span class="lbl">正文字号 <b data-show="readerFontSize">16</b> px</span><input type="range" min="12" max="24" step="1" data-cfg="readerFontSize" data-int></div>
        <div class="field" data-when="exportStyle!=classic"><span class="lbl">版心宽度</span><div class="seg" data-seg="readerWidth"><button type="button" data-v="narrow">窄</button><button type="button" data-v="normal">标准</button><button type="button" data-v="wide">宽</button></div></div>
      </div>
      <div class="sec">
        <div class="sec-h"><span>内容增强</span><span class="hint">三套样式均生效</span></div>
        ${sw('includeSolutionBox', '已采纳解决方案汇总', '多选方案置顶列出，点击直达楼层')}
        ${sw('includeReplyLinks', '「回复 #N」标签', '显示被回复者头像，点击跳楼')}
        ${sw('includeReplyTree', '楼层被回复列表', '每楼底部列出回复它的楼层')}
        ${sw('includeReactions', 'Reactions 表情回应')}
        ${sw('includeBoosts', 'Boosts 贴贴短评气泡', '楼层底部气泡短评，超过 16 条自动折叠')}
        ${sw('includePolls', '投票结果')}
        ${sw('codeHighlight', '代码语法高亮')}
        ${sw('includeSignatures', '用户签名')}
      </div>
      <button class="cta" id="btnExportHtml" type="button"><span class="cta-ico">${UI_ICONS.html}</span><span class="cta-main"><b>导出离线 HTML</b><small id="ctaSub">—</small></span><span class="cta-kbd">双击悬浮球</span></button>
      <div class="grid2">
        <button class="btn" id="btnExportMd" type="button">Markdown</button>
        <button class="btn" id="btnNativeMd" type="button" title="自动翻页拉取 Discourse 原生 .md">原生 .md</button>
        <button class="btn" id="btnExportJson" type="button">JSON 数据</button>
        <button class="btn" id="btnCopyAiQuick" type="button">复制给 AI</button>
      </div>
    </div>

    <div class="pane" data-pane="filter">
      <div class="sec">
        <div class="sec-h"><span>快捷预设</span><span class="hint" id="matchHint">—</span></div>
        <div class="chips" id="presets">
          <button type="button" class="chip" data-preset="all">全部楼层</button>
          <button type="button" class="chip" data-preset="op">只看楼主</button>
          <button type="button" class="chip" data-preset="solved">只看解决方案</button>
          <button type="button" class="chip" data-preset="top50">前 50 楼</button>
          <button type="button" class="chip" data-preset="hot">赞 ≥ 3</button>
          <button type="button" class="chip" data-preset="code">含代码</button>
          <button type="button" class="chip" data-preset="img">含图片</button>
        </div>
      </div>
      <div class="sec">
        <div class="sec-h"><span>楼层范围</span></div>
        <div class="seg full" data-seg="rangeMode"><button type="button" data-v="all">全部楼层</button><button type="button" data-v="range">指定范围</button></div>
        <div class="row2" data-when="rangeMode=range"><input type="number" min="1" placeholder="起始楼层" data-cfg="startPost" data-int><input type="number" min="1" placeholder="结束楼层" data-cfg="endPost" data-int></div>
      </div>
      <div class="sec">
        <div class="sec-h"><span>条件过滤</span><span class="hint">作用于所有导出格式</span></div>
        ${sw('onlyOP', '只保留楼主')}
        ${sw('onlySolved', '只保留解决方案')}
        ${sw('onlyWithImages', '只保留含正文图片的楼')}
        ${sw('onlyWithCode', '只保留含代码块的楼')}
        ${sw('skipSmallActions', '跳过系统小提示', '置顶 / 关闭 / 归档等操作记录')}
        ${sw('skipDeleted', '跳过已删除楼层')}
        <div class="row2"><input type="number" min="0" placeholder="最少点赞数" data-cfg="minLikes" data-int><input type="number" min="0" placeholder="最少字数" data-cfg="minLength" data-int></div>
        <div class="stack">
          <input type="text" placeholder="指定用户名（逗号 / 空格分隔）" data-cfg="filterUsers">
          <input type="text" placeholder="包含关键词（任一命中即保留）" data-cfg="includeKeywords">
          <input type="text" placeholder="排除关键词（如：帮顶 前排）" data-cfg="excludeKeywords">
        </div>
        ${sw('keywordRegex', '关键词按正则表达式匹配')}
      </div>
    </div>

    <div class="pane" data-pane="media">
      <div class="sec">
        <div class="sec-h"><span>离线资源</span></div>
        ${sw('offlineMode', '图片转 Base64 内嵌', '断网也能看图，文件会变大')}
        ${sw('offlineEmojis', '内嵌自定义表情')}
        ${sw('offlineAvatars', '内嵌用户头像 / 站点图标')}
        <div class="field"><span class="lbl">图片清晰度</span><div class="seg" data-seg="imageQuality"><button type="button" data-v="optimized">优化图</button><button type="button" data-v="original">高清原图</button></div></div>
        <div class="field"><span class="lbl">下载并发</span><select class="sm" data-cfg="mediaConcurrency" data-int><option value="2">2</option><option value="3">3</option><option value="4">4（推荐）</option><option value="6">6</option><option value="8">8</option></select></div>
        <div class="field"><span class="lbl">单张超时</span><select class="sm" data-cfg="mediaTimeout" data-int><option value="15">15 秒</option><option value="30">30 秒</option><option value="60">60 秒</option></select></div>
        <div class="note">图片下载先走同源请求，失败再用油猴跨域请求；单张超时自动跳过，不会卡住整个导出。若弹出「跨域访问」授权，请选择「总是允许」。</div>
      </div>
      <div class="sec">
        <div class="sec-h"><span>大图压缩</span><span class="hint">GIF 保持原样</span></div>
        ${sw('compressImages', '启用 WebP 压缩', '大于 80KB 的 JPG/PNG/WebP')}
        <div data-when="compressImages=true">
          <div class="field"><span class="lbl">最大宽度</span><select class="sm" data-cfg="compressMaxWidth" data-int><option value="1280">1280 px</option><option value="1600">1600 px</option><option value="2048">2048 px</option><option value="2560">2560 px</option></select></div>
          <div class="field"><span class="lbl">压缩质量 <b data-show="compressQuality" data-pct>82</b>%</span><input type="range" min="50" max="95" step="1" data-cfg="compressQuality" data-scale="100"></div>
        </div>
      </div>
    </div>

    <div class="pane" data-pane="text">
      <div class="sec">
        <div class="sec-h"><span>文本格式</span></div>
        <div class="seg full" data-seg="aiFormat"><button type="button" data-v="markdown">Markdown</button><button type="button" data-v="txt">TXT</button><button type="button" data-v="xml">XML</button><button type="button" data-v="classic">原版格式</button></div>
        <div data-when="aiFormat!=classic">
          ${sw('aiUseRaw', '优先使用原始 Markdown（raw）', '比从 HTML 反推更准确')}
          ${sw('aiIncludeMeta', '包含时间 / 点赞 / 回应')}
          ${sw('aiIncludeCode', '保留代码块')}
          ${sw('aiIncludePolls', '包含投票结果')}
          ${sw('aiIncludeBoosts', '包含 Boosts 贴贴短评')}
        </div>
        ${sw('aiIncludeHeader', '包含帖子头信息')}
        ${sw('aiIncludeImages', '保留图片链接')}
        ${sw('aiIncludeQuotes', '保留引用内容')}
      </div>
      <div class="sec">
        <div class="sec-h"><span>长帖分片</span></div>
        <div class="field"><span class="lbl">每片最大字符</span><select class="sm" data-cfg="aiChunkSize" data-int><option value="0">不分片</option><option value="20000">20,000</option><option value="40000">40,000</option><option value="80000">80,000</option><option value="150000">150,000</option></select></div>
        <div class="field"><span class="lbl">最多楼层数</span><input type="number" min="0" placeholder="0 = 不限" data-cfg="aiMaxPosts" data-int style="width:120px"></div>
        <div class="info" id="aiTokenInfo">点击下方按钮后显示字数与 Token 估算。</div>
        <div class="row2"><button class="btn pri" id="btnAiCopyChunk" type="button">复制给 AI</button><button class="btn" id="btnAiDownload" type="button">下载文件</button></div>
        <div class="chunk-nav" id="chunkNav"><button class="btn sm" id="btnChunkPrev" type="button">← 上一片</button><span id="lblChunkPos">1 / 1</span><button class="btn sm" id="btnChunkNext" type="button">下一片 →</button></div>
      </div>
      <div class="sec">
        <div class="sec-h"><span>链接 / 图片 / 代码清单</span></div>
        <div class="row2 tight"><button class="btn" id="btnCopyResources" type="button">复制清单</button><button class="btn" id="btnDownloadResources" type="button">下载 .md</button></div>
      </div>
    </div>

    <div class="pane" data-pane="more">
      <div class="sec">
        <div class="sec-h"><span>下载方式</span></div>
        <div class="seg full" data-seg="downloadMode"><button type="button" data-v="auto">自动（推荐）</button><button type="button" data-v="gm">仅油猴</button><button type="button" data-v="anchor">浏览器直下</button></div>
        <div class="note">自动：优先油猴扩展下载（不受 Chrome「多文件下载」拦截），失败回退浏览器下载。无论哪种方式，导出结果都会保留在底部，可随时点「保存」或「打开」，无需刷新页面。</div>
      </div>
      <div class="sec">
        <div class="sec-h"><span>文件名模板</span></div>
        <input type="text" data-cfg="filenameTemplate" placeholder="{title}_{id}">
        <div class="note">可用变量：{title} 标题 · {id} 帖子 ID · {date} 日期 · {time} 时间 · {style} 样式 · {op} 楼主</div>
      </div>
      <div class="sec">
        <div class="sec-h"><span>维护</span></div>
        <div class="row2 tight"><button class="btn" id="btnResetFab" type="button">重置悬浮球位置</button><button class="btn danger" id="btnResetCfg" type="button">恢复默认设置</button></div>
      </div>
      <div class="sec">
        <div class="sec-h"><span>操作提示</span></div>
        <div class="kv"><b>单击悬浮球</b><span>打开 / 关闭面板</span><b>双击悬浮球</b><span>按当前设置一键导出 HTML</span><b>按住拖动</b><span>移动悬浮球（手机 / 电脑分别记忆）</span><b>任务进行中</b><span>可暂停、立即导出已获取部分、或随时取消</span><b><span class="kbd">Esc</span></b><span>关闭面板</span></div>
      </div>
    </div>
  </div>
  <footer class="ft">
    <div class="task idle" id="task">
      <div class="task-row"><span class="task-txt" id="statusText">就绪</span><span class="task-pct" id="statusPct"></span></div>
      <div class="bar"><i id="progFill"></i></div>
      <div class="task-ctl"><button type="button" id="btnPause">暂停</button><button type="button" id="btnFinish">立即导出</button><button type="button" id="btnCancel">取消</button></div>
    </div>
    <div class="outs" id="outs"></div>
  </footer>
</section>`;
  }

  let UI = null;

  function mountUI() {
    if (UI) {
      if (!UI.host.isConnected) document.documentElement.appendChild(UI.host);
      return UI;
    }
    const host = document.createElement('div');
    host.id = 'ld-export-pro-v6';
    host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483000;overflow:visible;';
    document.documentElement.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = panelHtml();

    const $ = (id) => shadow.getElementById(id);
    const $$ = (sel) => Array.from(shadow.querySelectorAll(sel));
    const fab = $('fab');
    const panel = $('panel');
    const scrim = $('scrim');
    const toastEl = $('toast');
    let hasRunOnce = false;

    // 输入框里的按键不要冒泡到 Discourse（否则会触发站点快捷键）
    ['keydown', 'keyup', 'keypress'].forEach((type) =>
      shadow.addEventListener(type, (e) => {
        if (type === 'keydown' && e.key === 'Escape' && STATE.panelOpen) setPanelOpen(false);
        e.stopPropagation();
      })
    );

    /* ---------- Toast ---------- */
    let toastTimer = null;
    function hideToast() {
      toastEl.classList.remove('show');
    }
    function toast(msg, { type = '', action = null, duration = 2800 } = {}) {
      $('toastText').textContent = msg;
      toastEl.className = `toast show${type ? ' ' + type : ''}${action ? ' has-act' : ''}`;
      const btn = $('toastBtn');
      btn.onclick = null;
      if (action) {
        btn.textContent = action.label;
        btn.onclick = () => {
          hideToast();
          action.fn();
        };
      }
      clearTimeout(toastTimer);
      if (duration > 0) toastTimer = setTimeout(hideToast, duration);
    }

    /* ---------- 主题与布局 ---------- */
    function syncThemeAndLayout() {
      host.classList.toggle('dark', detectHostDarkMode());
      panel.classList.toggle('mobile', isMobileLayout());
    }

    /* ---------- 悬浮球：拖动 / 单击 / 双击 ---------- */
    const fabKey = () => (isMobileLayout() ? FAB_KEYS.mobile : FAB_KEYS.desktop);
    function applyFabPosition() {
      const vw = window.innerWidth || 360;
      const vh = window.innerHeight || 680;
      const saved = gmGet(fabKey(), null);
      const w = fab.offsetWidth || 96;
      let x = saved && typeof saved.x === 'number' ? saved.x : vw - w - 22;
      let y = saved && typeof saved.y === 'number' ? saved.y : isMobileLayout() ? vh - 130 : vh - 96;
      x = Math.max(6, Math.min(vw - w - 6, x));
      y = Math.max(60, Math.min(vh - 52, y));
      fab.style.left = `${Math.round(x)}px`;
      fab.style.top = `${Math.round(y)}px`;
    }
    let drag = null;
    let clickTimer = null;
    let lastTap = 0;
    fab.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      const r = fab.getBoundingClientRect();
      drag = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, moved: false };
      try {
        fab.setPointerCapture(e.pointerId);
      } catch (_) {}
    });
    fab.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 6) {
        drag.moved = true;
        fab.classList.add('dragging');
      }
      if (!drag.moved) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      fab.style.left = `${Math.round(Math.max(6, Math.min(vw - fab.offsetWidth - 6, drag.left + dx)))}px`;
      fab.style.top = `${Math.round(Math.max(56, Math.min(vh - fab.offsetHeight - 8, drag.top + dy)))}px`;
    });
    const endDrag = (e) => {
      if (!drag) return;
      const wasMoved = drag.moved;
      drag = null;
      fab.classList.remove('dragging');
      try {
        if (fab.hasPointerCapture(e.pointerId)) fab.releasePointerCapture(e.pointerId);
      } catch (_) {}
      if (wasMoved) {
        const r = fab.getBoundingClientRect();
        gmSet(fabKey(), { x: Math.round(r.left), y: Math.round(r.top) });
        return;
      }
      if (e.type === 'pointercancel') return;
      const now = Date.now();
      if (now - lastTap < 300) {
        clearTimeout(clickTimer);
        lastTap = 0;
        if (STATE.task) setPanelOpen(true);
        else {
          toast('开始一键导出 HTML…', { duration: 2000 });
          triggerHtmlExport();
        }
      } else {
        lastTap = now;
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => {
          lastTap = 0;
          setPanelOpen(!STATE.panelOpen);
        }, 280);
      }
    };
    fab.addEventListener('pointerup', endDrag);
    fab.addEventListener('pointercancel', endDrag);
    fab.addEventListener('contextmenu', (e) => e.preventDefault());

    function setPanelOpen(open) {
      STATE.panelOpen = !!open;
      syncThemeAndLayout();
      panel.classList.toggle('open', STATE.panelOpen);
      scrim.classList.toggle('open', STATE.panelOpen);
      if (STATE.panelOpen) {
        hideToast();
        updateTopicInfo();
        syncConfigToUI();
        requestAnimationFrame(moveInk);
        if (STATE.task) $('fabTxt').textContent = '导出';
      }
    }
    scrim.addEventListener('click', () => setPanelOpen(false));
    $('btnClose').addEventListener('click', () => setPanelOpen(false));
    $('btnUiTheme').addEventListener('click', () => {
      CONFIG.uiTheme = CONFIG.uiTheme === 'auto' ? 'light' : CONFIG.uiTheme === 'light' ? 'dark' : 'auto';
      saveConfig();
      syncThemeAndLayout();
      toast(`面板配色：${CONFIG.uiTheme === 'auto' ? '跟随网页' : CONFIG.uiTheme === 'dark' ? '深色' : '浅色'}`, { duration: 1500 });
    });

    /* ---------- 配置双向绑定 ---------- */
    function paintRange(el) {
      const min = Number(el.min) || 0;
      const max = Number(el.max) || 100;
      el.style.setProperty('--fill', `${((Number(el.value) - min) / (max - min)) * 100}%`);
    }
    function evalWhen(expr) {
      const m = String(expr).match(/^(\w+)(!=|=)(.*)$/);
      if (!m) return true;
      const v = String(CONFIG[m[1]]);
      return m[2] === '=' ? v === m[3] : v !== m[3];
    }
    function readInput(el) {
      const key = el.getAttribute('data-cfg');
      if (el.type === 'checkbox') return el.checked;
      if (el.type === 'range') {
        const scale = Number(el.getAttribute('data-scale') || 1);
        return scale !== 1 ? Number(el.value) / scale : parseInt(el.value, 10);
      }
      if (el.hasAttribute('data-int')) {
        const n = parseInt(el.value, 10);
        return Number.isNaN(n) ? DEFAULT_CONFIG[key] : n;
      }
      return el.value;
    }
    function syncLight() {
      $$('[data-show]').forEach((el) => {
        let v = CONFIG[el.getAttribute('data-show')];
        if (el.hasAttribute('data-pct')) v = Math.round(Number(v) * 100);
        el.textContent = String(v);
      });
      $$('[data-when]').forEach((el) => {
        el.style.display = evalWhen(el.getAttribute('data-when')) ? '' : 'none';
      });
      $$('[data-seg]').forEach((g) => {
        const k = g.getAttribute('data-seg');
        g.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', String(CONFIG[k]) === b.getAttribute('data-v')));
      });
      scheduleMatchHint();
    }
    function syncConfigToUI() {
      $$('[data-cfg]').forEach((el) => {
        const v = CONFIG[el.getAttribute('data-cfg')];
        if (el.type === 'checkbox') el.checked = !!v;
        else if (el.type === 'range') {
          const scale = Number(el.getAttribute('data-scale') || 1);
          el.value = String(Math.round(Number(v) * scale));
          paintRange(el);
        } else if (shadow.activeElement !== el) el.value = v == null ? '' : String(v);
      });
      syncLight();
    }
    shadow.addEventListener('input', (e) => {
      const el = e.target;
      if (!el || !el.getAttribute || !el.hasAttribute('data-cfg')) return;
      if (el.type === 'checkbox' || el.tagName === 'SELECT') return;
      CONFIG[el.getAttribute('data-cfg')] = readInput(el);
      saveConfig();
      if (el.type === 'range') paintRange(el);
      syncLight();
    });
    shadow.addEventListener('change', (e) => {
      const el = e.target;
      if (!el || !el.getAttribute || !el.hasAttribute('data-cfg')) return;
      CONFIG[el.getAttribute('data-cfg')] = readInput(el);
      saveConfig();
      syncLight();
    });
    shadow.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('[data-seg] [data-v]');
      if (!b) return;
      const k = b.closest('[data-seg]').getAttribute('data-seg');
      const raw = b.getAttribute('data-v');
      CONFIG[k] = typeof DEFAULT_CONFIG[k] === 'number' ? Number(raw) : raw;
      saveConfig();
      syncLight();
    });

    $$('[data-preset]').forEach((chip) =>
      chip.addEventListener('click', () => {
        const p = chip.getAttribute('data-preset');
        Object.assign(CONFIG, { rangeMode: 'all', onlyOP: false, onlySolved: false, onlyWithImages: false, onlyWithCode: false, minLikes: 0 });
        if (p === 'op') CONFIG.onlyOP = true;
        else if (p === 'solved') CONFIG.onlySolved = true;
        else if (p === 'top50') Object.assign(CONFIG, { rangeMode: 'range', startPost: 1, endPost: 50 });
        else if (p === 'hot') CONFIG.minLikes = 3;
        else if (p === 'code') CONFIG.onlyWithCode = true;
        else if (p === 'img') CONFIG.onlyWithImages = true;
        saveConfig();
        syncConfigToUI();
        $$('[data-preset]').forEach((c) => c.classList.toggle('on', c === chip && p !== 'all'));
        toast(`筛选预设：${chip.textContent}`, { duration: 1500 });
      })
    );

    /* ---------- 标签页 ---------- */
    const ink = $('tabInk');
    function moveInk() {
      const b = shadow.querySelector('.tabs button.on');
      if (!b || !b.offsetWidth) return;
      ink.style.width = `${b.offsetWidth}px`;
      ink.style.transform = `translateX(${b.offsetLeft - 4}px)`;
    }
    function switchTab(tab) {
      if (!shadow.querySelector(`.pane[data-pane="${tab}"]`)) tab = 'export';
      CONFIG.activeTab = tab;
      saveConfig();
      $$('.tabs button').forEach((b) => b.classList.toggle('on', b.getAttribute('data-tab') === tab));
      $$('.pane').forEach((p) => p.classList.toggle('on', p.getAttribute('data-pane') === tab));
      $('bd').scrollTop = 0;
      moveInk();
    }
    $$('.tabs button').forEach((b) => b.addEventListener('click', () => switchTab(b.getAttribute('data-tab'))));

    /* ---------- 帖子信息 / 命中数 ---------- */
    function currentTitleGuess() {
      const h = document.querySelector('#topic-title .fancy-title, #topic-title h1, .topic-title .fancy-title');
      if (h && h.textContent.trim()) return h.textContent.trim();
      return document.title.replace(/\s*-\s*LINUX DO.*$/i, '').trim();
    }
    function pill(text, cls = '') {
      return `<span class="pill${cls ? ' ' + cls : ''}">${escapeHtml(text)}</span>`;
    }
    function updateTopicInfo() {
      const tid = parseTopicIdFromUrl(location.href);
      STATE.topicId = tid;
      fab.classList.toggle('hidden', !tid && !STATE.task);
      if (!tid) {
        $('topicTitle').textContent = '当前页面不是帖子';
        $('topicMeta').innerHTML = pill('打开任意帖子即可导出', 'warn');
        scheduleMatchHint();
        return;
      }
      const c = STATE.topicCache.get(tid);
      if (c) {
        $('topicTitle').textContent = c.meta.title;
        $('topicMeta').innerHTML = [
          pill(`#${tid}`, 'ac'),
          pill(`${c.posts.length} 楼`),
          c.meta.categoryName ? pill(c.meta.categoryName) : '',
          c.meta.acceptedAnswers.length ? pill(`✓ ${c.meta.acceptedAnswers.length} 个解决方案`, 'ok') : '',
          pill(`👁 ${formatCount(c.meta.views)}`),
        ].join('');
      } else {
        $('topicTitle').textContent = currentTitleGuess() || `帖子 #${tid}`;
        $('topicMeta').innerHTML = pill(`#${tid}`, 'ac') + pill('导出时自动拉取全部楼层');
      }
      scheduleMatchHint();
    }
    let hintTimer = null;
    function scheduleMatchHint() {
      clearTimeout(hintTimer);
      hintTimer = setTimeout(updateMatchHint, 160);
    }
    function updateMatchHint() {
      const c = STATE.topicId && STATE.topicCache.get(STATE.topicId);
      let matched = null;
      if (c) matched = filterPosts(c.posts, c.meta, CONFIG).length;
      $('matchHint').textContent = c ? `命中 ${matched} / ${c.posts.length} 楼` : '拉取后显示命中楼层数';
      const themeName = { auto: '跟随系统', light: '浅色', dark: '深色' }[CONFIG.exportTheme] || '';
      $('ctaSub').textContent = [STYLE_NAMES[CONFIG.exportStyle], themeName, CONFIG.offlineMode ? '离线图片' : '在线图片', matched != null ? `${matched} 楼` : ''].filter(Boolean).join(' · ');
    }

    /* ---------- 状态 / 任务 ---------- */
    function setStatus(text, pct = null, opts = {}) {
      const st = $('statusText');
      st.textContent = text;
      st.className = `task-txt${opts.error ? ' err' : opts.ok ? ' ok' : ''}`;
      if (pct !== null && pct !== undefined) {
        const c = Math.max(0, Math.min(100, Math.round(pct)));
        $('progFill').style.width = `${c}%`;
        $('statusPct').textContent = `${c}%`;
        fab.style.setProperty('--p', c);
        if (STATE.task && !STATE.panelOpen) $('fabTxt').textContent = `${c}%`;
      } else $('statusPct').textContent = '';
      if (STATE.task && !opts.noBeat) STATE.task.beat();
      if (opts.toast && !STATE.panelOpen) {
        toast(text, { type: opts.error ? 'err' : opts.ok ? 'ok' : '', action: opts.action || null, duration: opts.action ? 9000 : 3200 });
      }
    }
    const ACTION_IDS = ['btnExportHtml', 'btnExportMd', 'btnNativeMd', 'btnExportJson', 'btnCopyAiQuick', 'btnAiCopyChunk', 'btnAiDownload', 'btnCopyResources', 'btnDownloadResources'];
    function setRunning(running, task) {
      const box = $('task');
      if (running) {
        hasRunOnce = true;
        box.classList.remove('idle');
      }
      box.classList.toggle('running', running);
      fab.classList.toggle('running', running);
      fab.classList.remove('done');
      $('btnPause').textContent = '暂停';
      $('btnRefresh').classList.toggle('spin', !!(running && task && task.kind === 'refresh'));
      ACTION_IDS.forEach((id) => {
        const el = $(id);
        if (el) el.disabled = running;
      });
      if (!running) {
        $('fabTxt').textContent = '导出';
        fab.style.setProperty('--p', 0);
        updateTopicInfo();
      }
    }
    function flashDone() {
      fab.classList.add('done');
      setTimeout(() => fab.classList.remove('done'), 2600);
    }

    async function runTask(kind, label, fn) {
      if (STATE.task) {
        toast('已有任务进行中：可在面板中暂停、立即导出或取消', { duration: 2600 });
        setPanelOpen(true);
        return;
      }
      const task = createTask(kind, label);
      STATE.task = task;
      setRunning(true, task);
      setStatus(`${label}：准备中…`, 0);
      try {
        const job = fn(task);
        job.catch(() => {});
        await Promise.race([job, task.cancelPromise]);
      } catch (err) {
        if (err instanceof CancelError || (err && err.message === 'USER_CANCELLED')) setStatus('已取消', 0, { toast: true, noBeat: true });
        else {
          console.error('[Linux.do Export Pro]', err);
          setStatus(`出错：${(err && err.message) || err}`, null, { toast: true, error: true, noBeat: true });
        }
      } finally {
        if (STATE.task === task) STATE.task = null;
        setRunning(false, task);
      }
    }

    $('btnPause').addEventListener('click', () => {
      const t = STATE.task;
      if (!t) return;
      if (t.paused) {
        t.resume();
        $('btnPause').textContent = '暂停';
        setStatus('已继续', null);
      } else {
        t.pause();
        $('btnPause').textContent = '继续';
        setStatus('已暂停（正在进行的请求完成后停下）', null, { noBeat: true });
      }
    });
    $('btnFinish').addEventListener('click', () => {
      const t = STATE.task;
      if (!t) return;
      t.finish();
      setStatus('正在按当前进度生成…', null);
    });
    $('btnCancel').addEventListener('click', () => {
      const t = STATE.task;
      if (!t) return;
      t.cancel();
    });

    // 看门狗：长时间无进度时提示（例如跨域授权弹窗未处理）
    setInterval(() => {
      const t = STATE.task;
      if (t && !t.paused && Date.now() - t.lastBeat > 45000) {
        setStatus('长时间无响应：可点「立即导出」输出已获取内容，或「取消」后重试', null, { noBeat: true });
        t.lastBeat = Date.now() - 30000;
      }
    }, 5000);

    /* ---------- 结果卡片 ---------- */
    function renderOutputs() {
      $('outs').innerHTML = STATE.outputs
        .slice(0, 3)
        .map((o) => {
          const ext = (o.filename.split('.').pop() || '').toLowerCase();
          const warn = ['unknown', 'failed', 'manual'].includes(o.status);
          return `<div class="out" data-out="${o.id}"><span class="out-ext ${escapeHtml(ext)}">${escapeHtml(ext)}</span><div class="out-main"><div class="out-name" title="${escapeHtml(o.filename)}">${escapeHtml(o.filename)}</div><div class="out-sub${warn ? ' warn' : ''}">${formatBytes(o.size)} · ${escapeHtml(OUT_STATUS[o.status] || '')}</div></div><button class="btn sm pri" type="button" data-act="save">保存</button>${/^(html|md|txt|json|xml)$/.test(ext) ? '<button class="btn sm" type="button" data-act="open">打开</button>' : ''}${typeof navigator !== 'undefined' && navigator.share ? '<button class="btn sm" type="button" data-act="share">分享</button>' : ''}<button class="x" type="button" data-act="rm" title="移除">✕</button></div>`;
        })
        .join('');
    }
    function saveOutputManually(o) {
      try {
        anchorSave(o);
        o.status = 'saved';
      } catch (_) {
        window.open(o.url, '_blank');
      }
      renderOutputs();
    }
    $('outs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const row = btn.closest('[data-out]');
      const o = STATE.outputs.find((x) => x.id === row.getAttribute('data-out'));
      if (!o) return;
      const act = btn.getAttribute('data-act');
      if (act === 'save') saveOutputManually(o);
      else if (act === 'open') {
        const w = window.open(o.url, '_blank');
        if (!w) toast('浏览器拦截了新标签，请允许弹窗或改用「保存」', { type: 'err' });
      } else if (act === 'share' && navigator.share && o.blob) {
        try {
          const f = new File([o.blob], o.filename, { type: o.mime });
          navigator.share({ files: [f], title: o.filename }).catch(() => {});
        } catch (_) {
          toast('当前浏览器不支持文件分享，请点「保存」或「打开」', { type: 'err' });
        }
      } else if (act === 'rm') {
        STATE.outputs = STATE.outputs.filter((x) => x !== o);
        setTimeout(() => {
          try {
            URL.revokeObjectURL(o.url);
          } catch (_) {}
        }, 1000);
        renderOutputs();
      }
    });
    function deliver(content, filename, mime, label) {
      const out = registerOutput(content, filename, mime);
      deliverOutput(out, renderOutputs);
      renderOutputs();
      flashDone();
      setStatus(label, 100, {
        toast: true,
        ok: true,
        action: { label: '没下载？点此保存', fn: () => saveOutputManually(out) },
      });
      return out;
    }

    /* ---------- 导出流程 ---------- */
    async function ensureTopic(task, { force = false, from = 0, to = 100 } = {}) {
      const tid = parseTopicIdFromUrl(location.href);
      if (!tid) throw new Error('当前不在帖子页，请先打开一个帖子');
      STATE.topicId = tid;
      const record = await fetchFullTopicData(tid, task, {
        forceRefresh: force,
        onProgress: (text, pct) => setStatus(text, from + ((to - from) * pct) / 100),
      });
      updateTopicInfo();
      return record;
    }

    function triggerHtmlExport() {
      return runTask('html', '导出 HTML', async (task) => {
        const cfg = { ...CONFIG };
        const record = await ensureTopic(task, { from: 0, to: 30 });
        const posts = filterPosts(record.posts, record.meta, cfg);
        if (!posts.length) throw new Error('当前筛选条件下没有楼层');
        const exportId = `${record.meta.id}-${Date.now().toString(36)}`;
        const meta = { ...record.meta, exportedAt: new Date().toISOString() };
        const onImg = (p) => setStatus(`离线图片 ${p.done}/${p.total}（成功 ${p.ok}${p.fail ? `，失败 ${p.fail}` : ''}${p.savedBytes ? `，省 ${formatBytes(p.savedBytes)}` : ''}）`, 30 + p.pct * 0.66);
        let html;
        if (cfg.exportStyle === 'classic') {
          const items = cfg.offlineMode ? collectClassicAssets(posts, cfg) : new Map();
          setStatus(items.size ? `准备下载 ${items.size} 个图片资源…` : '正在生成…', 30);
          const { map, stats } = await downloadAssets(items, cfg, task, onImg);
          setStatus('正在生成原版经典 HTML…', 97);
          const rows = prepareClassicRows(meta, posts, map, cfg.offlineMode, cfg);
          html = buildClassicHtml(meta, rows, cfg, { offline: cfg.offlineMode, imgTotal: stats.total, imgFailed: stats.fail + stats.skipped }, exportId);
        } else {
          const { docs, items } = prepareReaderDocs(meta, posts, cfg);
          setStatus(items.size ? `准备下载 ${items.size} 个图片资源…` : '正在生成…', 30);
          const { map, stats } = await downloadAssets(items, cfg, task, onImg);
          setStatus(`正在排版 ${posts.length} 楼…`, 97);
          const ctx = { topicId: meta.id, exported: new Set(posts.map((p) => Number(p.post_number) || 0)), media: map, cfg, pollsByName: new Map() };
          const entries = docs.map(({ post, root }) => {
            ctx.pollsByName = new Map((post.polls || []).map((pl) => [pl.name, pl]));
            const r = finalizeReaderDoc(root, post, ctx);
            return { post, html: r.html, usedPolls: r.usedPolls };
          });
          html = buildReaderHtml(meta, entries, cfg, stats, exportId, map);
        }
        const name = buildFilename(meta, 'html');
        deliver(html, name, 'text/html;charset=utf-8', `HTML 已生成：${posts.length} 楼 · ${formatBytes(new Blob([html]).size)}${record.partial ? '（部分）' : ''}`);
      });
    }

    $('btnExportHtml').addEventListener('click', () => triggerHtmlExport());
    $('btnRefresh').addEventListener('click', () =>
      runTask('refresh', '刷新数据', async (task) => {
        await ensureTopic(task, { force: true });
        setStatus('已重新拉取最新楼层', 100, { ok: true });
      })
    );

    $('btnExportMd').addEventListener('click', () =>
      runTask('md', '导出 Markdown', async (task) => {
        const record = await ensureTopic(task, { to: 90 });
        const posts = filterPosts(record.posts, record.meta, CONFIG);
        if (!posts.length) throw new Error('没有匹配的楼层');
        const md = buildAiExportText(record.meta, posts, { ...CONFIG, aiFormat: 'markdown' });
        deliver(md, buildFilename(record.meta, 'md'), 'text/markdown;charset=utf-8', `Markdown 已生成：${posts.length} 楼 · 约 ${estimateTokens(md).toLocaleString()} tokens`);
      })
    );

    $('btnNativeMd').addEventListener('click', () =>
      runTask('native', '原生 .md', async (task) => {
        const tid = parseTopicIdFromUrl(location.href);
        if (!tid) throw new Error('当前不在帖子页');
        const md = await fetchFullNativeMarkdown(tid, task, (msg, pct) => setStatus(msg, pct));
        const c = STATE.topicCache.get(tid);
        const meta = c ? c.meta : { id: tid, title: currentTitleGuess() || `topic_${tid}`, opUsername: '' };
        deliver(md, buildFilename(meta, 'md', '_native'), 'text/markdown;charset=utf-8', `原生 .md 已生成 · ${formatBytes(new Blob([md]).size)}`);
      })
    );

    $('btnExportJson').addEventListener('click', () =>
      runTask('json', '导出 JSON', async (task) => {
        const record = await ensureTopic(task, { to: 90 });
        const posts = filterPosts(record.posts, record.meta, CONFIG);
        if (!posts.length) throw new Error('没有匹配的楼层');
        const json = buildJsonExport(record.meta, posts);
        deliver(json, buildFilename(record.meta, 'json'), 'application/json;charset=utf-8', `JSON 已生成：${posts.length} 楼`);
      })
    );

    async function prepareAiChunks(task) {
      const record = await ensureTopic(task, { to: 90 });
      const posts = filterPosts(record.posts, record.meta, CONFIG);
      if (!posts.length) throw new Error('没有匹配的楼层');
      const full = buildAiExportText(record.meta, posts, CONFIG);
      const chunks = splitTextIntoChunks(full, CONFIG.aiChunkSize);
      STATE.chunkList = chunks;
      STATE.chunkIndex = 0;
      $('aiTokenInfo').textContent = `${posts.length} 楼 · ${full.length.toLocaleString()} 字符 · 约 ${estimateTokens(full).toLocaleString()} tokens · ${chunks.length} 片`;
      $('chunkNav').classList.toggle('on', chunks.length > 1);
      $('lblChunkPos').textContent = `1 / ${chunks.length}`;
      return { record, full, chunks };
    }
    async function copyCurrentChunk() {
      if (!STATE.chunkList.length) return;
      const i = STATE.chunkIndex;
      const n = STATE.chunkList.length;
      await copyTextToClipboard((n > 1 ? `[Part ${i + 1}/${n}]\n\n` : '') + STATE.chunkList[i]);
      $('lblChunkPos').textContent = `${i + 1} / ${n}`;
      flashDone();
      setStatus(n > 1 ? `已复制第 ${i + 1}/${n} 片` : '已复制到剪贴板', 100, { ok: true, toast: true });
    }
    const aiCopy = () =>
      runTask('ai', '复制给 AI', async (task) => {
        await prepareAiChunks(task);
        await copyCurrentChunk();
      });
    $('btnCopyAiQuick').addEventListener('click', aiCopy);
    $('btnAiCopyChunk').addEventListener('click', aiCopy);
    $('btnChunkPrev').addEventListener('click', async () => {
      if (!STATE.chunkList.length) return;
      STATE.chunkIndex = (STATE.chunkIndex - 1 + STATE.chunkList.length) % STATE.chunkList.length;
      await copyCurrentChunk();
    });
    $('btnChunkNext').addEventListener('click', async () => {
      if (!STATE.chunkList.length) return;
      STATE.chunkIndex = (STATE.chunkIndex + 1) % STATE.chunkList.length;
      await copyCurrentChunk();
    });
    $('btnAiDownload').addEventListener('click', () =>
      runTask('ai-dl', '下载文本', async (task) => {
        const { record, full, chunks } = await prepareAiChunks(task);
        const ext = CONFIG.aiFormat === 'xml' ? 'xml' : CONFIG.aiFormat === 'markdown' ? 'md' : 'txt';
        const mime = CONFIG.aiFormat === 'xml' ? 'application/xml;charset=utf-8' : 'text/plain;charset=utf-8';
        if (chunks.length <= 1) {
          deliver(full, buildFilename(record.meta, ext, '_ai'), mime, `文本已生成 · ${formatBytes(new Blob([full]).size)}`);
        } else {
          for (let i = 0; i < chunks.length; i++) {
            await task.checkpoint();
            const out = registerOutput(chunks[i], buildFilename(record.meta, ext, `_p${i + 1}of${chunks.length}`), mime);
            deliverOutput(out, renderOutputs);
            renderOutputs();
            setStatus(`正在保存第 ${i + 1}/${chunks.length} 片…`, ((i + 1) / chunks.length) * 100);
            await task.sleep(400);
          }
          flashDone();
          setStatus(`已分片导出 ${chunks.length} 个文件`, 100, { ok: true, toast: true });
        }
      })
    );

    $('btnCopyResources').addEventListener('click', () =>
      runTask('res', '复制清单', async (task) => {
        const record = await ensureTopic(task, { to: 90 });
        const res = extractTopicResources(record.meta, filterPosts(record.posts, record.meta, CONFIG));
        await copyTextToClipboard(res.markdown);
        flashDone();
        setStatus(`已复制清单：外链 ${res.counts.links} · 图片 ${res.counts.images} · 代码 ${res.counts.code}`, 100, { ok: true, toast: true });
      })
    );
    $('btnDownloadResources').addEventListener('click', () =>
      runTask('res-dl', '下载清单', async (task) => {
        const record = await ensureTopic(task, { to: 90 });
        const res = extractTopicResources(record.meta, filterPosts(record.posts, record.meta, CONFIG));
        deliver(res.markdown, buildFilename(record.meta, 'md', '_links'), 'text/markdown;charset=utf-8', `清单已生成：外链 ${res.counts.links} · 代码 ${res.counts.code}`);
      })
    );

    $('btnResetFab').addEventListener('click', () => {
      gmSet(FAB_KEYS.mobile, null);
      gmSet(FAB_KEYS.desktop, null);
      applyFabPosition();
      toast('悬浮球位置已重置', { duration: 1500 });
    });
    $('btnResetCfg').addEventListener('click', () => {
      if (!confirm('确定恢复全部默认设置？')) return;
      CONFIG = { ...DEFAULT_CONFIG };
      gmSet(CFG_KEY, CONFIG);
      syncConfigToUI();
      switchTab('more');
      toast('已恢复默认设置', { duration: 1500 });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && STATE.panelOpen) setPanelOpen(false);
    });
    window.addEventListener('resize', () => {
      syncThemeAndLayout();
      applyFabPosition();
      moveInk();
    });

    function onRoute() {
      STATE.chunkList = [];
      STATE.chunkIndex = 0;
      $('chunkNav').classList.remove('on');
      $('aiTokenInfo').textContent = '点击下方按钮后显示字数与 Token 估算。';
      updateTopicInfo();
      setTimeout(updateTopicInfo, 500);
      setTimeout(updateTopicInfo, 1600);
      syncThemeAndLayout();
    }

    syncThemeAndLayout();
    syncConfigToUI();
    switchTab(CONFIG.activeTab || 'export');
    updateTopicInfo();
    applyFabPosition();
    requestAnimationFrame(applyFabPosition);

    UI = { host, shadow, setPanelOpen, triggerHtmlExport, updateTopicInfo, onRoute, applyFabPosition, toast, cancelTask: () => STATE.task && STATE.task.cancel() };
    return UI;
  }

  /* ==========================================================================
   * 15. SPA 路由监听（不劫持 history，轮询 + popstate，Discourse 切帖无需刷新）
   * ======================================================================== */
  function installRouteWatcher() {
    let last = location.href;
    const check = () => {
      if (location.href === last) return;
      last = location.href;
      if (UI) UI.onRoute();
    };
    window.addEventListener('popstate', () => setTimeout(check, 60));
    setInterval(check, 600);
    // 宿主节点被移除（极少数主题 / 扩展会重建 DOM）时自动重新挂载，状态不丢失
    setInterval(() => {
      if (UI && !UI.host.isConnected) document.documentElement.appendChild(UI.host);
    }, 1500);
  }

  function registerMenu() {
    if (typeof GM_registerMenuCommand !== 'function') return;
    try {
      GM_registerMenuCommand('打开 / 关闭导出面板', () => mountUI().setPanelOpen(!STATE.panelOpen));
      GM_registerMenuCommand('一键导出 HTML', () => mountUI().triggerHtmlExport());
      GM_registerMenuCommand('取消当前任务', () => UI && UI.cancelTask());
      GM_registerMenuCommand('重置悬浮球位置', () => {
        gmSet(FAB_KEYS.mobile, null);
        gmSet(FAB_KEYS.desktop, null);
        if (UI) UI.applyFabPosition();
      });
    } catch (_) {}
  }

  function boot() {
    if (document.getElementById('ld-export-pro-v6')) return;
    mountUI();
    installRouteWatcher();
    registerMenu();
  }

  if (typeof window !== 'undefined' && !window.__LD_EXPORT_TEST__) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      VERSION,
      DEFAULT_CONFIG,
      parseTopicIdFromUrl,
      filterPosts,
      buildFilterSummary,
      buildAiExportText,
      buildJsonExport,
      buildClassicHtml,
      buildReaderHtml,
      renderPollHtml,
      splitTextIntoChunks,
      estimateTokens,
      sanitizeFilename,
    };
  }
})();