window.App = (function () {
    let currentUser = null;
    let currentPage = null;
    let navHistory = [];
    let sidebarCollapsed = false;

    function applySavedTheme() {
        const t = localStorage.getItem('yalladrop_theme') || 'light';
        document.documentElement.setAttribute('data-theme', t);
    }

    function toggleTheme() {
        const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        const next = cur === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('yalladrop_theme', next);
        window.dispatchEvent(new CustomEvent('yd:themechange', { detail: { theme: next } }));
        if (window.Chart) {
            const isDark = next === 'dark';
            const tickColor = isDark ? '#a69f91' : '#635e61';
            const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(17,19,24,0.08)';
            const primary = isDark ? '#f59e0b' : '#991b1b';
            const secondary = isDark ? '#d6d3d1' : '#3f3f46';
            document.querySelectorAll('#zc-chart, #rev-chart, #ri-chart, #partner-sales-chart, #rider-speed-chart').forEach(canvas => {
                const chart = window.Chart.getChart(canvas);
                if (!chart) return;
                if (chart.options.plugins?.legend?.labels) chart.options.plugins.legend.labels.color = tickColor;
                ['x', 'y', 'y1'].forEach(axis => {
                    const sc = chart.options.scales?.[axis];
                    if (!sc) return;
                    if (sc.ticks) sc.ticks.color = tickColor;
                    if (sc.grid) sc.grid.color = gridColor;
                    if (sc.title) sc.title.color = tickColor;
                });
                const successCol = isDark ? '#14b8a6' : '#0f766e';
                (chart.data.datasets || []).forEach(ds => {
                    if (Array.isArray(ds.backgroundColor)) return;
                    const lbl = String(ds.label || '');
                    let col = primary;
                    if (lbl.includes('Orders') || lbl.includes('Delivery')) col = secondary;
                    else if (canvas.id === 'rev-chart' && lbl.includes('Platform Commission')) col = successCol;
                    ds.backgroundColor = col;
                    ds.borderColor = col;
                });
                chart.update();
            });
        }
    }

    function getRoleModule(role) {
        if (role === 'Admin') return window.AdminView;
        if (role === 'Partner') return window.PartnerView;
        if (role === 'Rider') return window.RiderView;
        if (role === 'Customer') return window.CustomerView;
        return null;
    }

    function getDefaultPage(role) {
        if (role === 'Admin') return 'dashboard';
        if (role === 'Partner') return 'business';
        if (role === 'Rider') return 'deliveries';
        return 'explore';
    }

    function updateBackButton() {
        const backBtn = document.getElementById('btn-nav-back');
        if (!backBtn) return;
        backBtn.classList.toggle('hidden', navHistory.length === 0);
    }

    function goBack() {
        if (!navHistory.length) return;
        const prev = navHistory.pop();
        navigate(prev, { pushHistory: false });
    }

    function toggleSidebar() {
        const sidebar = document.getElementById('sidebar');
        if (!sidebar) return;
        if (window.innerWidth <= 768) {
            sidebar.classList.toggle('open');
        } else {
            sidebarCollapsed = !sidebarCollapsed;
            sidebar.classList.toggle('collapsed', sidebarCollapsed);
        }
    }

    function renderShell() {
        const app = document.getElementById('app');
        if (!currentUser) {
            window.AuthView.render(app);
            return;
        }

        const mod = getRoleModule(currentUser.role);
        const navItems = mod.getNavItems(currentUser);
        if (!currentPage) currentPage = getDefaultPage(currentUser.role);

        const logoSvg = window.AuthView && window.AuthView.BRAND_LOGO_SVG
            ? window.AuthView.BRAND_LOGO_SVG
            : '';

        app.innerHTML = `
            <div class="app-shell">
                <aside class="sidebar ${sidebarCollapsed ? 'collapsed' : ''}" id="sidebar">
                    <div class="sidebar-header">
                        <div class="brand-mark" style="font-size:1.12rem;">
                            ${logoSvg}
                            <div>
                                <span>YallaDrop</span>
                                <span class="brand-sub">${UI.escapeHtml(currentUser.role)}</span>
                            </div>
                        </div>
                        <button class="btn btn-ghost btn-sm mobile-only" id="close-sidebar" aria-label="Close Menu">✕</button>
                    </div>
                    <nav class="sidebar-nav" id="sidebar-nav">
                        ${navItems.map(item => {
                            if (item.section) return `<div class="nav-section-label">${UI.escapeHtml(item.section)}</div>`;
                            return `
                                <button class="nav-item ${currentPage === item.id ? 'active' : ''}" data-nav="${item.id}">
                                    <span>${item.icon}</span>
                                    <span>${UI.escapeHtml(item.label)}</span>
                                    ${item.id === 'cart' ? `<span class="nav-badge hidden" id="nav-cart-badge">0</span>` : ''}
                                </button>
                            `;
                        }).join('')}
                    </nav>
                    <div class="sidebar-footer">
                        <button class="btn btn-outline btn-sm btn-block" id="btn-change-pw">🔑 Change Password</button>
                    </div>
                </aside>

                <div class="main-area">
                    <header class="topbar">
                        <div class="topbar-left">
                            <button class="btn btn-outline btn-sm" id="toggle-sidebar-btn" title="Toggle Menu" aria-label="Toggle Menu">☰</button>
                            <button class="btn btn-outline btn-sm hidden" id="btn-nav-back" title="Go Back">‹ Back</button>
                            <span class="topbar-title" id="topbar-title">Dashboard</span>
                        </div>
                        <div class="topbar-right">
                            <button class="topbar-cmdk-btn" id="btn-cmdk" title="Quick Command Palette (Ctrl + K)">
                                <span>🔍 Jump</span>
                                <span class="cmdk-kbd">Ctrl K</span>
                            </button>
                            <span class="user-chip">
                                <span>${currentUser.role === 'Admin' ? '🛡️' : currentUser.role === 'Partner' ? '🏪' : currentUser.role === 'Rider' ? '🛵' : '👤'}</span>
                                <span>${UI.escapeHtml(currentUser.displayName || currentUser.username)}</span>
                                <span class="badge badge-info">${UI.escapeHtml(currentUser.role === 'Admin' ? (currentUser.adminRole || 'Admin') : currentUser.role)}</span>
                            </span>
                            <button class="btn btn-outline btn-sm" id="btn-theme" title="Toggle Dark/Light Mode">🌓</button>
                            <button class="btn btn-danger btn-sm" id="top-logout">Log Out</button>
                        </div>
                    </header>

                    <main class="page-content" id="page-content"></main>
                </div>
            </div>
        `;

        document.getElementById('btn-cmdk').onclick = () => window.Showcase && window.Showcase.openCommandPalette();
        document.getElementById('btn-theme').onclick = toggleTheme;
        document.getElementById('toggle-sidebar-btn').onclick = toggleSidebar;
        document.getElementById('close-sidebar').onclick = () => document.getElementById('sidebar').classList.remove('open');
        document.getElementById('btn-nav-back').onclick = goBack;
        document.getElementById('top-logout').onclick = logout;
        document.getElementById('btn-change-pw').onclick = openChangePasswordModal;

        document.querySelectorAll('[data-nav]').forEach(btn => {
            btn.onclick = () => {
                document.getElementById('sidebar').classList.remove('open');
                navigate(btn.dataset.nav);
            };
        });

        navigate(currentPage, { pushHistory: false });
    }

    function navigate(pageId, opts = { pushHistory: true }) {
        if (!currentUser) return;
        if (opts.pushHistory && currentPage && currentPage !== pageId) {
            navHistory.push(currentPage);
            if (navHistory.length > 20) navHistory.shift();
        }
        currentPage = pageId;
        updateBackButton();

        const mod = getRoleModule(currentUser.role);
        const navItems = mod.getNavItems(currentUser);
        const matched = navItems.find(i => i.id === pageId);
        const titleEl = document.getElementById('topbar-title');
        if (titleEl) {
            titleEl.textContent = matched ? matched.label : (pageId === 'business' ? 'Business Menu' : 'Dashboard');
        }
        document.querySelectorAll('[data-nav]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.nav === pageId);
        });
        const content = document.getElementById('page-content');
        if (content) mod.renderPage(pageId, content, currentUser);
    }

    function updateCartBadge(count) {
        const badge = document.getElementById('nav-cart-badge');
        if (!badge) return;
        const prev = Number(badge.textContent || 0);
        const n = Number(count || 0);
        badge.textContent = n;
        badge.classList.toggle('hidden', n <= 0);
        if (n > prev) {
            badge.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 240 });
        }
    }

    function openChangePasswordModal() {
        UI.modal({
            title: 'Change Password',
            bodyHtml: `
                <form id="cpw-form" class="form-grid">
                    <div class="field">
                        <label>Current Password *</label>
                        <div class="password-wrap">
                            <input name="old_password" type="password" required maxlength="30" />
                            <button type="button" class="password-toggle" tabindex="-1">👁</button>
                        </div>
                    </div>
                    <div class="field">
                        <label>New Password *</label>
                        <div class="password-wrap">
                            <input name="new_password" type="password" required minlength="6" maxlength="30" placeholder="6–30 characters" />
                            <button type="button" class="password-toggle" tabindex="-1">👁</button>
                        </div>
                    </div>
                    <div class="field">
                        <label>Repeat New Password *</label>
                        <div class="password-wrap">
                            <input name="new_password_repeat" type="password" required minlength="6" maxlength="30" placeholder="Repeat new password" />
                            <button type="button" class="password-toggle" tabindex="-1">👁</button>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
                        <button type="submit" class="btn btn-primary">Update Password</button>
                    </div>
                </form>
            `,
            onMount: (root) => {
                UI.bindPasswordToggles(root);
                root.querySelector('#cpw-form').onsubmit = async (e) => {
                    e.preventDefault();
                    const body = Object.fromEntries(new FormData(e.target).entries());
                    if (!body.new_password || body.new_password.length < 6 || body.new_password.length > 30) {
                        UI.toast('New password must be between 6 and 30 characters.', 'warning');
                        return;
                    }
                    if (body.new_password !== body.new_password_repeat) {
                        UI.toast('New passwords do not match.', 'warning');
                        return;
                    }
                    if (body.new_password === body.old_password) {
                        UI.toast('New password must be different from your current password.', 'warning');
                        return;
                    }
                    const r = await UI.api('/api/auth/change-password', { method: 'POST', body });
                    UI.toast(r.message, r.ok ? 'success' : 'error');
                    if (r.ok) UI.closeModal();
                };
            }
        });
    }

    async function logout() {
        await UI.api('/api/auth/logout', { method: 'POST' });
        currentUser = null;
        currentPage = null;
        navHistory = [];
        UI.toast('Signed out successfully.', 'info');
        renderShell();
    }

    function setUser(user) {
        currentUser = user;
        currentPage = getDefaultPage(user.role);
        navHistory = [];
        renderShell();
    }

    function onUnauthorized() {
        currentUser = null;
        currentPage = null;
        navHistory = [];
        renderShell();
    }

    function getCurrentUser() {
        return currentUser;
    }

    async function init() {
        applySavedTheme();
        window.Showcase && window.Showcase.initCommandPalette();
        const res = await UI.api('/api/auth/me');
        if (res.ok && res.user) {
            currentUser = res.user;
            currentPage = getDefaultPage(currentUser.role);
        }
        renderShell();
    }

    document.addEventListener('DOMContentLoaded', init);

    return { setUser, navigate, goBack, toggleTheme, updateCartBadge, onUnauthorized, getCurrentUser };
})();
