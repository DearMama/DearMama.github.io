// Language menu. Choosing a language translates the visible page
// and keeps that choice for the rest of the visit.

(function () {
    const LANGS = {
        en: { code: 'EN', name: 'English' },
        es: { code: 'ES', name: 'Español' },
        fr: { code: 'FR', name: 'Français' },
        pt: { code: 'PT', name: 'Português' },
        de: { code: 'DE', name: 'Deutsch' },
        'zh-CN': { code: 'ZH', name: '中文' },
        ja: { code: 'JA', name: '日本語' },
        ko: { code: 'KO', name: '한국어' },
        ar: { code: 'AR', name: 'العربية' },
        hi: { code: 'HI', name: 'हिन्दी' }
    };
    const RTL = new Set(['ar']);
    const UI = {
        es: { About: 'Sobre mí', Work: 'Trabajo', Contact: 'Contacto', Resume: 'Currículum', Roles: 'Roles', Focus: 'Enfoque', Experience: 'Experiencia', 'Security+': 'Security+' },
        fr: { About: 'À propos', Work: 'Projets', Contact: 'Contact', Resume: 'CV', Roles: 'Rôles', Focus: 'Focus', Experience: 'Expérience', 'Security+': 'Security+' },
        pt: { About: 'Sobre', Work: 'Trabalhos', Contact: 'Contato', Resume: 'Currículo', Roles: 'Funções', Focus: 'Foco', Experience: 'Experiência', 'Security+': 'Security+' },
        de: { About: 'Über mich', Work: 'Arbeit', Contact: 'Kontakt', Resume: 'Lebenslauf', Roles: 'Rollen', Focus: 'Fokus', Experience: 'Erfahrung', 'Security+': 'Security+' },
        'zh-CN': { About: '关于', Work: '作品', Contact: '联系', Resume: '简历', Roles: '角色', Focus: '重点', Experience: '经验', 'Security+': 'Security+' },
        ja: { About: '概要', Work: '作品', Contact: '連絡', Resume: '履歴書', Roles: '役割', Focus: '焦点', Experience: '経験', 'Security+': 'Security+' },
        ko: { About: '소개', Work: '작업', Contact: '연락', Resume: '이력서', Roles: '역할', Focus: '초점', Experience: '경력', 'Security+': 'Security+' },
        ar: { About: 'نبذة', Work: 'الأعمال', Contact: 'تواصل', Resume: 'السيرة', Roles: 'الأدوار', Focus: 'التركيز', Experience: 'الخبرة', 'Security+': 'Security+' },
        hi: { About: 'परिचय', Work: 'काम', Contact: 'संपर्क', Resume: 'रिज़्यूमे', Roles: 'भूमिकाएँ', Focus: 'फ़ोकस', Experience: 'अनुभव', 'Security+': 'Security+' }
    };
    const STORAGE = 'portfolio-lang';
    const originals = new Map();

    const switcher = document.getElementById('langSwitcher');
    if (!switcher) return;

    const button = switcher.querySelector('.lang-switcher-btn');
    const menu = document.getElementById('langMenu');
    const codeEl = switcher.querySelector('.lang-code');
    const nameEl = switcher.querySelector('.lang-name');

    let current = 'en';
    let busy = false;
    let queued = null;
    let originalTitle = document.title;

    function leaves() {
        return [...document.body.querySelectorAll('h1, h2, h3, h4, p, a, button, span, li, small, label')].filter((el) => {
            if (el.closest('.lang-switcher') || el.closest('.sig')) return false;
            if (el.classList.contains('hero-title') || el.classList.contains('monogram')) return false;
            if ([...el.children].some((child) => child.tagName !== 'BR')) return false;
            return Boolean(el.textContent && el.textContent.trim());
        });
    }

    function snapshot(refresh) {
        const english = !window.__siteLang || window.__siteLang === 'en';
        if (!originalTitle || (refresh && english)) originalTitle = document.title;
        leaves().forEach((el) => {
            if (!refresh && originals.has(el)) return;
            if (refresh && originals.has(el) && !english) return;
            originals.set(el, el.textContent);
        });
    }

    function gloss(lang, text) {
        const table = UI[lang];
        if (!table) return null;
        const value = table[text.trim()];
        return value || null;
    }

    function shouldTranslate(text) {
        const value = text.trim();
        if (value.length < 2) return false;
        if (!/[A-Za-z]/.test(value)) return false;
        if (/^[\d\s+./|:—-]+$/.test(value)) return false;
        if (/@/.test(value) && !/\s/.test(value)) return false;
        if (/^https?:\/\//.test(value)) return false;
        if (/^github\.com\//i.test(value)) return false;
        if (/^j\.a\.?$/i.test(value)) return false;
        return true;
    }

    function pieces(text) {
        if (text.length <= 420) return [text];
        const sentences = text.split(/(?<=[.!?])\s+/);
        const groups = [];
        let buffer = '';
        sentences.forEach((sentence) => {
            const next = buffer ? buffer + ' ' + sentence : sentence;
            if (next.length > 420 && buffer) {
                groups.push(buffer);
                buffer = sentence;
            } else {
                buffer = next;
            }
        });
        if (buffer) groups.push(buffer);
        return groups;
    }

    function readCache(lang, text) {
        try {
            return sessionStorage.getItem('tr:' + lang + ':' + text);
        } catch (error) {
            return null;
        }
    }

    function writeCache(lang, text, value) {
        try {
            sessionStorage.setItem('tr:' + lang + ':' + text, value);
        } catch (error) {
            // Ignore storage limits.
        }
    }

    function groupsOf(strings) {
        const groups = [];
        let current = [];
        let size = 0;
        strings.forEach((text) => {
            const extra = encodeURIComponent(text).length + 4;
            if (current.length && size + extra > 4500) {
                groups.push(current);
                current = [];
                size = 0;
            }
            current.push(text);
            size += extra;
        });
        if (current.length) groups.push(current);
        return groups;
    }

    function lineOf(line) {
        if (typeof line === 'string' && line.trim()) return line;
        if (Array.isArray(line) && typeof line[0] === 'string' && line[0].trim()) return line[0];
        throw new Error('Translation failed');
    }

    async function googleBatch(strings, lang) {
        const url = 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=en&tl='
            + encodeURIComponent(lang) + '&'
            + strings.map((text) => 'q=' + encodeURIComponent(text)).join('&');
        const response = await fetch(url);
        if (!response.ok) throw new Error('Translation failed');
        const data = await response.json();
        const lines = strings.length === 1 && !Array.isArray(data) ? [data] : data;
        if (!Array.isArray(lines) || lines.length !== strings.length) throw new Error('Translation failed');
        return lines.map(lineOf);
    }

    async function memoryText(text, lang) {
        const parts = pieces(text);
        const translated = [];
        for (const part of parts) {
            const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(part) + '&langpair=en|' + lang;
            const response = await fetch(url);
            if (!response.ok) throw new Error('Translation failed');
            const data = await response.json();
            const line = data && data.responseData && data.responseData.translatedText;
            if (!line || /MYMEMORY WARNING/i.test(line) || data.responseStatus !== 200) {
                throw new Error(line || 'Translation failed');
            }
            translated.push(line);
        }
        return translated.join(' ');
    }

    async function translateAll(strings, lang) {
        const map = new Map();
        const missing = [];
        strings.forEach((text) => {
            const cached = readCache(lang, text);
            if (cached) map.set(text, cached);
            else missing.push(text);
        });

        for (const group of groupsOf(missing)) {
            try {
                const lines = await googleBatch(group, lang);
                group.forEach((text, index) => {
                    map.set(text, lines[index]);
                    writeCache(lang, text, lines[index]);
                });
            } catch (error) {
                for (const text of group) {
                    try {
                        const line = await memoryText(text, lang);
                        map.set(text, line);
                        writeCache(lang, text, line);
                    } catch (fallbackError) {
                        map.set(text, text);
                    }
                }
            }
        }
        return map;
    }

    function restoreTyping() {
        document.querySelectorAll('.is-typing').forEach((el) => {
            const full = el.getAttribute('aria-label');
            if (full) el.textContent = full;
            el.classList.remove('is-typing');
            el.style.minHeight = '';
            el.removeAttribute('aria-busy');
            el.removeAttribute('aria-label');
        });
    }

    function restore() {
        originals.forEach((text, el) => {
            if (el.isConnected) el.textContent = text;
        });
        document.title = originalTitle;
    }

    function setChrome(lang, persist) {
        const meta = LANGS[lang] || LANGS.en;
        current = lang;
        window.__siteLang = lang;
        codeEl.textContent = meta.code;
        nameEl.textContent = busy ? '…' : (lang === 'en' ? 'Translate' : meta.name);
        button.setAttribute('aria-label', 'Translate. ' + meta.name);
        document.documentElement.lang = lang === 'zh-CN' ? 'zh' : lang;
        document.documentElement.dir = RTL.has(lang) ? 'rtl' : 'ltr';
        menu.querySelectorAll('[data-lang]').forEach((option) => {
            option.setAttribute('aria-selected', option.dataset.lang === lang ? 'true' : 'false');
        });
        if (!persist) return;
        try {
            localStorage.setItem(STORAGE, lang);
        } catch (error) {
            // Ignore storage limits.
        }
    }

    function closeMenu() {
        menu.hidden = true;
        button.setAttribute('aria-expanded', 'false');
    }

    function openMenu() {
        menu.hidden = false;
        button.setAttribute('aria-expanded', 'true');
    }

    async function apply(lang) {
        if (!LANGS[lang]) return;
        if (busy) {
            queued = lang;
            return;
        }
        closeMenu();
        window.__siteLang = lang;
        if (window.__stopTyping) window.__stopTyping();
        restoreTyping();
        snapshot(false);
        busy = true;
        button.disabled = true;
        setChrome(lang, true);

        const entries = [...originals.entries()].filter(([el]) => el.isConnected);

        if (lang === 'en') {
            document.title = originalTitle;
            busy = false;
            button.disabled = false;
            setChrome(lang);
            play(entries.map(([el, text]) => ({ el, text })));
            const next = queued;
            queued = null;
            if (next) apply(next);
            return;
        }

        const needed = [...new Set(entries.map(([, text]) => text.trim()).filter((text) => shouldTranslate(text) && !gloss(lang, text)))];
        if (shouldTranslate(originalTitle) && !gloss(lang, originalTitle)) needed.push(originalTitle.trim());
        const translated = await translateAll(needed, lang);

        const titleKey = originalTitle.trim();
        document.title = shouldTranslate(titleKey) ? (translated.get(titleKey) || originalTitle) : originalTitle;

        busy = false;
        button.disabled = false;
        setChrome(lang);
        play(entries.map(([el, text]) => ({ el, text: lineFor(lang, text, translated) })));
        const next = queued;
        queued = null;
        if (next) apply(next);
    }

    function lineFor(lang, text, translated) {
        const key = text.trim();
        const fixed = gloss(lang, key);
        if (fixed) return fixed;
        if (!shouldTranslate(key)) return text;
        return translated.get(key) || text;
    }

    function play(jobs) {
        if (window.__typeSequence) {
            window.__typeSequence(jobs);
            return;
        }
        jobs.forEach((job) => {
            if (job.el && job.el.isConnected) job.el.textContent = job.text;
        });
    }

    button.addEventListener('click', () => {
        if (menu.hidden) openMenu();
        else closeMenu();
    });

    menu.addEventListener('click', (event) => {
        const option = event.target.closest('[data-lang]');
        if (!option) return;
        apply(option.dataset.lang);
    });

    document.addEventListener('click', (event) => {
        if (!switcher.contains(event.target)) closeMenu();
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeMenu();
    });

    document.addEventListener('click', (event) => {
        if (!event.target.closest('a[href="#resume"]')) return;
        setTimeout(() => {
            snapshot(false);
            if (current !== 'en') apply(current);
        }, 400);
    });

    function savedLang() {
        try {
            return localStorage.getItem(STORAGE) || 'en';
        } catch (error) {
            return 'en';
        }
    }

    window.addEventListener('contentLoaded', () => {
        [...originals.keys()].forEach((el) => {
            if (!el.isConnected) originals.delete(el);
        });
        snapshot(true);
        const saved = savedLang();
        if (saved !== 'en' && LANGS[saved]) apply(saved);
    });

    const initial = savedLang();
    if (initial !== 'en' && LANGS[initial]) apply(initial);
    else setChrome('en');
})();
