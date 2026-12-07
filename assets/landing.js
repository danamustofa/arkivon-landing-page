// Shared by / (English) and /id/ (Indonesian). Language-specific strings live in data attributes on the page.

// Point the download buttons at whatever release is live; the hardcoded href is the fallback.
fetch('/updates/win/latest.yml', { cache: 'no-cache' })
    .then(r => r.ok ? r.text() : Promise.reject())
    .then(yml => {
        const file = yml.match(/^path:\s*(\S+)/m), ver = yml.match(/^version:\s*(\S+)/m);
        if (file) document.querySelectorAll('.js-download').forEach(a => a.href = '/updates/win/' + encodeURIComponent(file[1]));
        if (ver) document.querySelectorAll('.js-version').forEach(el => el.textContent = ver[1]);
    })
    .catch(() => {});

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// Compression pipeline: one 8s loop driven from here, so the moving file, the active stage
// and the size readout always agree. The last and first moments of the loop fade the progress
// out and in (--f), so a new run never snaps back. Reduced motion shows the finished state only.
const pipe = document.querySelector('.pipe');
const runPipe = pipe ? (() => {
    const steps = pipe.querySelectorAll('.pipe-steps li');
    const size = pipe.querySelector('.js-size'), status = pipe.querySelector('.js-status');
    const labels = pipe.dataset.steps.split('|'), dec = pipe.dataset.dec || '.';
    const FROM = 31.04, TO = 10.65, PERIOD = 8000;
    const clamp = x => Math.min(Math.max(x, 0), 1);
    const ease = x => x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
    let raf = 0, t0 = 0, last = -1;

    const draw = t => {
        const pos = clamp((t - 0.06) / 0.74);                        // travels from 6% to 80% of the loop, then holds
        const step = t >= 0.8 ? 4 : Math.min(Math.floor(pos * 4), 3); // 4 = finished
        const shrink = ease(clamp((pos - 0.25) / 0.5));               // size drops during stages 2 and 3
        pipe.style.setProperty('--t', pos.toFixed(4));
        size.textContent = (FROM - (FROM - TO) * shrink).toFixed(2).replace('.', dec) + ' MB';
        if (step !== last) {
            steps.forEach((li, i) => { li.classList.toggle('on', i === step); li.classList.toggle('done', i < step); });
            status.textContent = labels[step];
            pipe.classList.toggle('done', step === 4);
            last = step;
        }
    };
    const frame = now => {
        const t = ((now - t0) % PERIOD) / PERIOD;
        draw(t);
        pipe.style.setProperty('--f', Math.min(t / 0.04, (1 - t) / 0.05, 1).toFixed(3));
        raf = requestAnimationFrame(frame);
    };

    draw(1);
    return on => {
        cancelAnimationFrame(raf);
        if (on && !reduce.matches) { t0 = performance.now() - PERIOD * 0.95; last = -1; raf = requestAnimationFrame(frame); } // enter through the fade, not a jump
        else { draw(1); pipe.style.removeProperty('--f'); }
    };
})() : () => {};

// Level meter: steps up one level at a time, holds on level 9, then eases back to level 1 and starts over.
// The band names (1-3, 4-6, 7-9) come from the page's language via data-names.
const levels = document.querySelector('.levels');
const runLevels = levels ? (() => {
    const segs = levels.querySelectorAll('.lv-seg i'), bands = levels.querySelectorAll('.lv-groups span');
    const num = levels.querySelector('.js-lv'), name = levels.querySelector('.js-lv-name'), names = levels.dataset.names.split('|');
    let timer = 0;
    const set = n => {
        const band = Math.ceil(n / 3) - 1;
        levels.style.setProperty('--lv', n);
        levels.classList.toggle('reset', n === 1);
        segs.forEach((s, i) => { s.classList.toggle('on', i < n); s.classList.toggle('now', i === n - 1); });
        bands.forEach((b, i) => b.classList.toggle('on', i === band));
        num.textContent = n;
        name.textContent = names[band];
    };
    const tick = n => {
        set(n);
        timer = setTimeout(tick, n === 9 ? 2200 : n === 1 ? 900 : 420, n === 9 ? 1 : n + 1);
    };
    set(9);
    return on => {
        clearTimeout(timer);
        if (on && !reduce.matches) tick(1); else set(9);
    };
})() : () => {};

// The network wire, the pipeline and the level meter loop while on screen and start over each time they come back into view.
// The benchmark bars play once, the first time they are seen.
const seen = document.querySelectorAll('.shrink, .net, .pipe, .levels');
if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
        if (e.target.matches('.shrink')) {
            if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
            return;
        }
        e.target.classList.toggle('in', e.isIntersecting);
        if (e.target === pipe) runPipe(e.isIntersecting);
        if (e.target === levels) runLevels(e.isIntersecting);
    }), { threshold: 0.3 });
    seen.forEach(el => io.observe(el));
} else {
    seen.forEach(el => el.classList.add('in'));
}

// Contact form: sends JSON to the admin panel's inbox. The page's language strings live in data attributes on the form.
// Anti-spam: before sending, the browser solves a small proof-of-work challenge from our own server (no third-party
// captcha). It starts as soon as someone focuses the form, so it is usually done before they finish typing.
const form = document.querySelector('.cf');
if (form) {
    const t = form.dataset, status = form.querySelector('.cf-status'), button = form.querySelector('button[type="submit"]');
    const check = form.querySelector('.cf-check'), checkText = check.querySelector('.cf-check-text'), idleText = checkText.textContent;
    const say = (text, state) => { status.textContent = text; status.dataset.state = state; };
    const mark = state => {
        check.dataset.state = state;
        checkText.textContent = { idle: idleText, busy: t.checkBusy, done: t.checkDone, failed: t.checkFailed }[state];
    };

    // Try numbers until SHA-256(salt + number) equals the challenge, 500 hashes at a time.
    const solveChallenge = async () => {
        const r = await fetch('/api/v1/contact/challenge', { headers: { Accept: 'application/json' }, cache: 'no-store' });
        if (!r.ok) throw new Error('challenge ' + r.status);
        const c = await r.json(), enc = new TextEncoder();
        const target = Uint8Array.from(c.challenge.match(/../g), b => parseInt(b, 16));
        const same = buf => new Uint8Array(buf).every((v, i) => v === target[i]);
        for (let n = 0; n <= c.maxnumber; n += 500) {
            const batch = [];
            for (let k = n; k <= Math.min(n + 499, c.maxnumber); k++) batch.push(crypto.subtle.digest('SHA-256', enc.encode(c.salt + k)));
            const i = (await Promise.all(batch)).findIndex(same);
            if (i >= 0) return { algorithm: c.algorithm, challenge: c.challenge, number: n + i, salt: c.salt, signature: c.signature };
        }
        throw new Error('challenge unsolved');
    };

    // One solution per message. A fresh one is fetched after a send, after a refusal, or when it is close to expiring.
    let pow = null;
    const solution = fresh => {
        if (fresh || !pow || Date.now() - pow.at > 50 * 60e3) {
            mark('busy');
            const p = solveChallenge();
            pow = { at: Date.now(), p };
            p.then(() => { if (pow?.p === p) mark('done'); }, () => { if (pow?.p === p) { pow = null; mark('failed'); } });
        }
        return pow.p;
    };
    form.addEventListener('focusin', () => { if (!pow) solution(); });

    form.addEventListener('submit', async e => {
        e.preventDefault();
        form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
        if (!form.checkValidity()) { form.reportValidity(); return; }

        button.disabled = true;
        say(t.sending, '');
        try {
            const fields = { ...Object.fromEntries(new FormData(form)), locale: document.documentElement.lang };
            const post = async captcha => {
                const r = await fetch('/api/v1/contact', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ ...fields, captcha }) });
                return [r, r.ok ? {} : await r.json().catch(() => ({}))];
            };
            const refused = j => Array.isArray(j.fields) && j.fields.includes('captcha');

            let [r, j] = await post(await solution());
            // An expired or already used solution: solve a new one and try once more.
            if (r.status === 422 && refused(j)) [r, j] = await post(await solution(true));

            if (r.ok) { form.reset(); pow = null; mark('idle'); say(t.sent, 'ok'); return; }
            if (r.status === 422 && refused(j)) {
                pow = null; mark('failed'); say(t.checkFailed, 'error');
            } else if (r.status === 422 && Array.isArray(j.fields)) {
                j.fields.forEach(f => form.elements[f]?.setAttribute('aria-invalid', 'true'));
                form.elements[j.fields[0]]?.focus();
                say(t.invalid, 'error');
            } else {
                say(r.status === 429 ? t.limited : t.failed, 'error');
            }
        } catch {
            say(t.failed, 'error');
        } finally {
            button.disabled = false;
        }
    });
}

// The mobile menu closes after a link is picked.
const menu = document.querySelector('.menu');
menu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { menu.open = false; }));
