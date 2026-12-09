window.UI = (function () {
    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function safeUrl(raw) {
        if (!raw) return '';
        const s = String(raw).trim();
        if (/^(javascript|data|vbscript):/i.test(s)) return '';
        if (/^https?:\/\//i.test(s)) return s;
        return `https://${s}`;
    }

    function fmtMoney(val) {
        const n = Number(val || 0);
        return `EGP ${n.toFixed(2)}`;
    }

    // SQL Server DATE / DATETIME values are serialized with 'Z' holding wall-clock components;
    // formatting in UTC preserves exact SQL Server dates and hours without +2/+3h local shift.
    function fmtDate(val) {
        if (!val) return '—';
        const s = String(val).trim();
        const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : new Date(s);
        if (isNaN(d.getTime())) return s.slice(0, 10);
        return d.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
    }

    function fmtDateTime(val) {
        if (!val) return '—';
        const d = new Date(val);
        if (isNaN(d.getTime())) return String(val);
        return d.toLocaleString('en-GB', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'UTC'
        });
    }

    function localISOFromDate(d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function todayISO() {
        return localISOFromDate(new Date());
    }

    function daysAgoISO(days) {
        const d = new Date();
        d.setDate(d.getDate() - days);
        return localISOFromDate(d);
    }

    function statusBadge(status) {
        const s = String(status || '');
        let cls = 'badge-neutral';
        if (['Active', 'Delivered', 'Open', 'Available', 'Unused', 'Orderable'].includes(s)) cls = 'badge-success';
        else if (['Pending', 'Placed', 'Assigned', 'In Progress', 'Picked Up'].includes(s)) cls = 'badge-warning';
        else if (['Suspended', 'Rejected', 'Cancelled', 'Blacklisted', 'Closed', 'Offline', 'Unavailable', 'Expired'].includes(s)) cls = 'badge-danger';
        return `<span class="badge ${cls}">${escapeHtml(s)}</span>`;
    }

    function toast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const el = document.createElement('div');
        el.className = `toast toast-${type}`;
        const icon = type === 'success' ? '✓' : type === 'error' ? '✕' : type === 'warning' ? '⚠' : 'ℹ';
        el.innerHTML = `<span>${icon}</span><span>${escapeHtml(message)}</span><button class="toast-close" aria-label="Close">×</button>`;
        el.querySelector('.toast-close').onclick = () => el.remove();
        container.appendChild(el);
        setTimeout(() => { if (el.parentNode) el.remove(); }, 5000);
    }

    async function api(url, options = {}) {
        const cfg = {
            method: options.method || 'GET',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin'
        };
        if (options.body !== undefined) cfg.body = JSON.stringify(options.body);
        try {
            const res = await fetch(url, cfg);
            const data = await res.json().catch(() => ({ ok: false, message: 'Unexpected server response.' }));
            if ((res.status === 401 || (res.status === 403 && /please sign in|unauthorized|not logged in/i.test(data.message || ''))) && !url.includes('/api/auth/login')) {
                window.App && window.App.onUnauthorized && window.App.onUnauthorized();
            }
            return { status: res.status, ...data };
        } catch (err) {
            return { ok: false, message: 'Network error: unable to reach the server. Please make sure the server is running.' };
        }
    }

    function closeModal() {
        const root = document.getElementById('modal-root');
        root.classList.add('hidden');
        root.innerHTML = '';
    }

    function modal({ title, bodyHtml, onMount }) {
        const root = document.getElementById('modal-root');
        root.innerHTML = `
            <div class="modal-box">
                <div class="modal-header">
                    <h3 class="card-title">${escapeHtml(title)}</h3>
                    <button class="btn btn-ghost btn-sm" id="modal-x-btn">✕</button>
                </div>
                <div id="modal-body">${bodyHtml}</div>
            </div>
        `;
        root.classList.remove('hidden');
        root.onclick = (e) => { if (e.target === root) closeModal(); };
        root.querySelector('#modal-x-btn').onclick = closeModal;
        if (onMount) onMount(root);
    }

    function confirm({ title, message, consequences, confirmText = 'Confirm', danger = true }) {
        return new Promise((resolve) => {
            const root = document.getElementById('modal-root');
            root.innerHTML = `
                <div class="modal-box">
                    <div class="modal-header">
                        <h3 class="card-title">${escapeHtml(title)}</h3>
                        <button class="btn btn-ghost btn-sm" id="cfm-x">✕</button>
                    </div>
                    <p style="margin-bottom: 12px;">${escapeHtml(message)}</p>
                    ${consequences ? `<div class="alert ${danger ? 'alert-danger' : 'alert-warning'}" style="margin-bottom:0;"><strong>What will happen:</strong>&nbsp;${escapeHtml(consequences)}</div>` : ''}
                    <div class="modal-footer">
                        <button class="btn btn-outline" id="cfm-cancel">Cancel</button>
                        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="cfm-ok">${escapeHtml(confirmText)}</button>
                    </div>
                </div>
            `;
            root.classList.remove('hidden');
            const finish = (val) => { root.onclick = null; closeModal(); resolve(val); };
            root.onclick = (e) => { if (e.target === root) finish(false); };
            root.querySelector('#cfm-x').onclick = () => finish(false);
            root.querySelector('#cfm-cancel').onclick = () => finish(false);
            root.querySelector('#cfm-ok').onclick = () => finish(true);
        });
    }

    function bindPasswordToggles(container) {
        container.querySelectorAll('.password-toggle').forEach(btn => {
            btn.onclick = () => {
                const inp = btn.previousElementSibling;
                if (!inp) return;
                inp.type = inp.type === 'password' ? 'text' : 'password';
                btn.textContent = inp.type === 'password' ? '👁' : '🙈';
            };
        });
    }

    function validatePhone(phone) {
        if (!phone) return true;
        return /^\d{11}$/.test(phone.trim());
    }

    function validateCardNo(cardNo) {
        return /^\d{16}$/.test(String(cardNo || '').replace(/\s|-/g, ''));
    }

    function renderRatingBars(summary) {
        const total = Number(summary.number_of_feedbacks || summary.ratings_count || 0);
        const rows = [
            { star: 5, count: Number(summary.five_star || 0) },
            { star: 4, count: Number(summary.four_star || 0) },
            { star: 3, count: Number(summary.three_star || 0) },
            { star: 2, count: Number(summary.two_star || 0) },
            { star: 1, count: Number(summary.one_star || 0) }
        ];
        return rows.map(r => {
            const pct = total > 0 ? Math.round((r.count / total) * 100) : 0;
            return `
                <div class="rating-bar-row">
                    <span style="width:42px; font-weight:600;">${r.star} ★</span>
                    <div class="rating-bar-track"><div class="rating-bar-fill" style="width:${pct}%;"></div></div>
                    <span style="width:40px; text-align:right;" class="text-muted">${r.count}</span>
                </div>
            `;
        }).join('');
    }

    function fmtRating(val) {
        if (val === null || val === undefined || val === '') return null;
        const n = Number(val);
        return Number.isFinite(n) ? n.toFixed(2) : null;
    }

    function chartOptions(extra = {}) {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const textColor = isDark ? '#a69f91' : '#635e61';
        const gridColor = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(17,19,24,0.06)';
        const base = {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: extra.indexAxis || 'x',
            plugins: {
                legend: {
                    display: extra.legend !== false,
                    labels: {
                        color: textColor,
                        font: { family: "'DM Sans', sans-serif", weight: '600', size: 12 },
                        boxWidth: 12,
                        borderRadius: 3
                    }
                },
                tooltip: {
                    backgroundColor: isDark ? '#201e19' : '#141417',
                    titleColor: '#ffffff',
                    bodyColor: '#f3f4f6',
                    padding: 10,
                    cornerRadius: 8
                }
            },
            scales: {
                x: {
                    grid: { color: gridColor, drawBorder: false },
                    ticks: { color: textColor, font: { family: "'DM Sans', sans-serif", size: 11 } },
                    beginAtZero: extra.beginAtZero !== false
                },
                y: {
                    grid: { color: gridColor, drawBorder: false },
                    ticks: { color: textColor, font: { family: "'DM Sans', sans-serif", size: 11 } },
                    beginAtZero: extra.beginAtZero !== false
                }
            }
        };
        return base;
    }

    return {
        escapeHtml, safeUrl, fmtMoney, fmtRating, fmtDate, fmtDateTime, todayISO, daysAgoISO,
        statusBadge, toast, api, modal, closeModal, confirm,
        bindPasswordToggles, validatePhone, validateCardNo, renderRatingBars, chartOptions
    };
})();
