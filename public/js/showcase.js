window.Showcase = (function () {
    // -------------------------------------------------------------------------
    // 1. INTERACTIVE CAIRO ZONE DISPATCH MAP (Inline SVG — Zero CDN dependency)
    // -------------------------------------------------------------------------
    const ZONE_COORDS = {
        'Maadi': { x: 204, y: 214, tag: 'South Nile • Residential & Dining' },
        'Zamalek': { x: 162, y: 110, tag: 'Gezira Island • Gourmet Hub' },
        'New Cairo': { x: 468, y: 178, tag: 'East Cairo • Fast-Growing Hub' },
        'Heliopolis': { x: 356, y: 78, tag: 'North-East • Heritage District' },
        'Nasr City': { x: 332, y: 146, tag: 'Central East • High Density' },
        'Dokki': { x: 112, y: 138, tag: 'West Bank • Campus Corridor' },
        'Mohandessin': { x: 106, y: 92, tag: 'West Bank • Commercial Hub' },
        'Sheikh Zayed': { x: 56, y: 118, tag: '6th Oct Corridor' }
    };

    function getZonePoint(name, idx) {
        if (ZONE_COORDS[name]) return ZONE_COORDS[name];
        const slots = [
            { x: 276, y: 162 }, { x: 416, y: 128 }, { x: 128, y: 196 },
            { x: 392, y: 218 }, { x: 266, y: 72 }, { x: 82, y: 178 }
        ];
        const slot = slots[idx % slots.length];
        return { x: slot.x, y: slot.y, tag: 'Active Marketplace Zone' };
    }

    function renderCairoMap(targetEl, { zones = [], activeZoneName = null, mode = 'admin', addresses = [], onSelectZone = null, onSwitchZone = null, onAddAddress = null, _selectedName = null } = {}) {
        if (!targetEl || !zones.length) return;

        const mapped = zones.map((z, idx) => ({
            ...z,
            pt: getZonePoint(z.zone_name, idx)
        }));

        let selected = mapped.find(z => z.zone_name === (_selectedName || activeZoneName))
            || mapped.slice().sort((a, b) => (Number(b.platform_commission || 0) - Number(a.platform_commission || 0)) || (Number(b.business_count || 0) - Number(a.business_count || 0)))[0]
            || mapped[0];

        const arcs = [];
        for (let i = 0; i < mapped.length - 1; i++) {
            const a = mapped[i].pt;
            const b = mapped[(i + 1) % mapped.length].pt;
            const mx = (a.x + b.x) / 2;
            const my = Math.min(a.y, b.y) - 24;
            arcs.push(`<path class="route-arc" d="M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}" />`);
        }

        const gridLines = [];
        for (let gx = 60; gx < 540; gx += 60) {
            gridLines.push(`<line class="cairo-map-grid" x1="${gx}" y1="0" x2="${gx}" y2="260" />`);
        }
        for (let gy = 52; gy < 260; gy += 52) {
            gridLines.push(`<line class="cairo-map-grid" x1="0" y1="${gy}" x2="540" y2="${gy}" />`);
        }

        function drawSpotlight(zone) {
            const sidebar = targetEl.querySelector('.cairo-map-sidebar');
            if (!sidebar) return;
            const e = UI.escapeHtml;
            if (mode === 'customer') {
                const isActive = zone.zone_name === activeZoneName;
                const savedAddr = (addresses || []).find(a => a.zone_name === zone.zone_name);
                const storeCount = zone.business_count != null ? Number(zone.business_count) : null;
                sidebar.innerHTML = `
                    <div>
                        <div class="flex-between mb-1">
                            <span class="badge ${isActive ? 'badge-success' : 'badge-info'}">${isActive ? '✓ Your Active Zone' : 'Live Zone Radar'}</span>
                            ${storeCount !== null ? `<span class="badge badge-neutral">${storeCount} Active Store${storeCount === 1 ? '' : 's'}</span>` : ''}
                        </div>
                        <h3 class="card-title" style="font-size:1.15rem;">📍 ${e(zone.zone_name)}</h3>
                        <p class="text-muted">${e(zone.pt.tag)}</p>
                    </div>
                    <div class="cairo-map-stat-grid">
                        <div class="cairo-map-stat"><span>Delivery Fee</span><strong>${zone.delivery_fee != null ? UI.fmtMoney(zone.delivery_fee) : 'Active Zone'}</strong></div>
                        <div class="cairo-map-stat"><span>Active Stores</span><strong style="color:var(--success);">${storeCount !== null ? storeCount : 'Online'}</strong></div>
                    </div>
                    <div>
                        ${isActive ? `
                            <div class="text-muted" style="font-size:0.78rem;">
                                You are currently browsing active restaurants & pharmacies in <strong>${e(zone.zone_name)}</strong>.
                            </div>
                        ` : savedAddr && onSwitchZone ? `
                            <button type="button" class="btn btn-primary btn-sm btn-block" id="yd-map-switch-zone">
                                📍 Switch Active Address to ${e(zone.zone_name)}
                            </button>
                            <div class="text-muted mt-1" style="font-size:0.75rem;">Uses saved address: ${e(savedAddr.description)}</div>
                        ` : `
                            <button type="button" class="btn btn-outline btn-sm btn-block" id="yd-map-add-addr">
                                + Add an Address in ${e(zone.zone_name)}
                            </button>
                            <div class="text-muted mt-1" style="font-size:0.75rem;">Add an address in ${e(zone.zone_name)} to order from stores there.</div>
                        `}
                    </div>
                `;
                const swBtn = sidebar.querySelector('#yd-map-switch-zone');
                if (swBtn && savedAddr && onSwitchZone) {
                    swBtn.onclick = () => { swBtn.disabled = true; onSwitchZone(savedAddr, zone); };
                }
                const addBtn = sidebar.querySelector('#yd-map-add-addr');
                if (addBtn && onAddAddress) {
                    addBtn.onclick = () => onAddAddress(zone);
                }
            } else {
                sidebar.innerHTML = `
                    <div>
                        <span class="badge badge-info mb-1">Zone Telemetry</span>
                        <h3 class="card-title" style="font-size:1.15rem;">📍 ${e(zone.zone_name)}</h3>
                        <p class="text-muted">${e(zone.pt.tag)}</p>
                    </div>
                    <div class="cairo-map-stat-grid">
                        <div class="cairo-map-stat"><span>Active Stores</span><strong>${zone.business_count ?? 0}</strong></div>
                        <div class="cairo-map-stat"><span>Period Orders</span><strong>${zone.number_of_orders ?? 0}</strong></div>
                        <div class="cairo-map-stat"><span>Commission</span><strong style="color:var(--success);">${UI.fmtMoney(zone.platform_commission || 0)}</strong></div>
                        <div class="cairo-map-stat"><span>Avg Speed</span><strong>${zone.avg_tracking_time != null ? `${zone.avg_tracking_time} min` : '—'}</strong></div>
                    </div>
                    <div class="text-muted" style="font-size:0.78rem;">Click any zone beacon on the Cairo map to inspect dispatch throughput.</div>
                `;
            }
        }

        targetEl.innerHTML = `
            <div class="cairo-map-wrap">
                <div class="cairo-map-stage">
                    <svg class="cairo-map-svg" viewBox="0 0 540 260" role="img" aria-label="Cairo Delivery Zones Map">
                        ${gridLines.join('')}
                        <path class="cairo-map-water" d="M 190 270 C 185 215, 175 180, 170 135 C 165 95, 195 55, 222 -10" />
                        <ellipse cx="164" cy="112" rx="11" ry="22" fill="rgba(16, 185, 129, 0.16)" stroke="rgba(16, 185, 129, 0.45)" stroke-width="1.2" />
                        ${arcs.join('')}
                        ${mapped.map(z => {
                            const isSelected = z.zone_name === selected.zone_name;
                            const isHot = Number(z.number_of_orders || 0) > 0 || z.zone_name === activeZoneName;
                            const isDarkMap = document.documentElement.getAttribute('data-theme') === 'dark';
                            const dotFill = isSelected ? (isDarkMap ? '#f59e0b' : '#991b1b') : (isDarkMap ? '#44403c' : '#3f3f46');
                            return `
                                <g class="zone-node" data-map-zone="${UI.escapeHtml(z.zone_name)}" transform="translate(${z.pt.x}, ${z.pt.y})">
                                    ${(isSelected || isHot) ? `<circle class="zone-pulse-ring" r="11" cx="0" cy="0" />` : ''}
                                    <circle class="zone-dot-core" r="${isSelected ? 10 : 7.5}" cx="0" cy="0"
                                        fill="${dotFill}"
                                        stroke="#ffffff" stroke-width="2.2" />
                                    <text class="zone-label-pill" x="0" y="-14" text-anchor="middle">${UI.escapeHtml(z.zone_name)}</text>
                                </g>
                            `;
                        }).join('')}
                    </svg>
                </div>
                <div class="cairo-map-sidebar"></div>
            </div>
        `;

        drawSpotlight(selected);
        targetEl.querySelectorAll('[data-map-zone]').forEach(node => {
            node.onclick = () => {
                const name = node.getAttribute('data-map-zone');
                const found = mapped.find(z => z.zone_name === name);
                if (!found) return;
                selected = found;
                renderCairoMap(targetEl, { zones, activeZoneName, mode, addresses, onSelectZone, onSwitchZone, onAddAddress, _selectedName: found.zone_name });
                if (onSelectZone) onSelectZone(found);
            };
        });
    }

    // -------------------------------------------------------------------------
    // 2. EDITORIAL STOREFRONT ARTWORK BANNERS
    // -------------------------------------------------------------------------
    function businessArtwork(biz = {}) {
        const text = `${biz.business_type || ''} ${biz.cuisine_type || ''} ${biz.food_category || ''} ${biz.pharmacy_type || ''} ${biz.business_name || ''} ${biz.description || ''}`.toLowerCase();
        if (text.includes('pharm') || text.includes('care') || text.includes('med') || text.includes('el ezaby') || text.includes('seif') || text.includes('19011')) {
            return { gradient: 'linear-gradient(135deg, #064e3b 0%, #047857 62%, #0d9488 100%)', emblem: '💊', tag: biz.pharmacy_type || 'Pharmacy & Wellness' };
        }
        if (text.includes('sushi') || text.includes('asian') || text.includes('japanese') || text.includes('mori') || text.includes('ramen')) {
            return { gradient: 'linear-gradient(135deg, #1f2937 0%, #374151 58%, #991b1b 100%)', emblem: '🍣', tag: biz.cuisine_type || 'Asian Kitchen' };
        }
        if (text.includes('pizza') || text.includes('italian') || text.includes('pasta')) {
            return { gradient: 'linear-gradient(135deg, #7f1d1d 0%, #b91c1c 62%, #e63926 100%)', emblem: '🍕', tag: biz.cuisine_type || 'Italian Kitchen' };
        }
        if (text.includes('burger') || text.includes('grill') || text.includes('fast food')) {
            return { gradient: 'linear-gradient(135deg, #431407 0%, #9a3412 62%, #c2410c 100%)', emblem: '🍔', tag: biz.cuisine_type || 'Burgers & Grill' };
        }
        if (text.includes('cafe') || text.includes('coffee') || text.includes('bakery') || text.includes('sweet')) {
            return { gradient: 'linear-gradient(135deg, #3b1f16 0%, #6b3419 60%, #92400e 100%)', emblem: '☕', tag: biz.cuisine_type || 'Cafe & Bakery' };
        }
        return { gradient: 'linear-gradient(135deg, #1c1917 0%, #7f1d1d 58%, #c2410c 100%)', emblem: '🍲', tag: biz.cuisine_type || biz.business_type || 'Local Store' };
    }

    function businessCoverHtml(biz, { hero = false, favHtml = '' } = {}) {
        const art = businessArtwork(biz);
        const isOpen = biz.is_open_now === undefined ? true : Boolean(biz.is_open_now);
        const ratingFmt = UI.fmtRating(biz.avg_rating);
        const uid = `pat-${biz.business_id || Math.floor(Math.random() * 10000)}`;
        return `
            <div class="${hero ? 'biz-cover-hero' : 'biz-cover'}" style="background:${art.gradient};">
                <svg class="biz-cover-pattern" xmlns="http://www.w3.org/2000/svg">
                    <defs>
                        <pattern id="${uid}" width="24" height="24" patternUnits="userSpaceOnUse">
                            <circle cx="3" cy="3" r="1.4" fill="#ffffff" />
                        </pattern>
                    </defs>
                    <rect width="100%" height="100%" fill="url(#${uid})" />
                </svg>
                <div class="biz-cover-emblem">${art.emblem}</div>
                <div class="biz-cover-top">
                    <span class="glass-pill">
                        <span class="live-dot-pulse ${isOpen ? '' : 'closed'}"></span>
                        ${isOpen ? 'Open Now' : 'Closed'}
                    </span>
                    <div class="flex" style="gap:6px;">
                        ${ratingFmt != null ? `<span class="glass-pill">★ ${ratingFmt}</span>` : `<span class="glass-pill">New</span>`}
                        ${favHtml}
                    </div>
                </div>
                <div class="biz-cover-bottom">
                    <span class="glass-pill">${UI.escapeHtml(art.tag)}</span>
                    ${biz.expected_delivery_time ? `<span class="glass-pill">⏱ ${biz.expected_delivery_time} min</span>` : ''}
                </div>
            </div>
        `;
    }

    // -------------------------------------------------------------------------
    // 3. 3D METALLIC EMBOSSED PAYMENT CARD (Strictly Last 4 Digits Only)
    // -------------------------------------------------------------------------
    function renderCard3D(card) {
        return `
            <div class="pay-card-3d ${card.is_expired ? 'expired' : ''}">
                <div class="pay-card-shine"></div>
                <div class="flex-between" style="position:relative; z-index:2;">
                    <svg width="34" height="24" viewBox="0 0 34 24" fill="none" aria-hidden="true">
                        <rect width="34" height="24" rx="5" fill="#fbbf24" fill-opacity="0.88"/>
                        <path d="M11 0V24M23 0V24M0 12H11M23 12H34" stroke="#92400e" stroke-width="1.2"/>
                    </svg>
                    ${UI.statusBadge(card.is_expired ? 'Expired' : 'Active')}
                </div>
                <div class="pay-card-num" style="position:relative; z-index:2;">
                    •••• &nbsp;•••• &nbsp;•••• &nbsp;${UI.escapeHtml(card.last_four_digits)}
                </div>
                <div class="pay-card-meta" style="position:relative; z-index:2;">
                    <div>
                        <span class="pay-card-label">Cardholder</span>
                        <strong>${UI.escapeHtml(card.card_holder_name)}</strong>
                    </div>
                    <div style="text-align:right;">
                        <span class="pay-card-label">Expires</span>
                        <strong>${UI.fmtDate(card.expiration_date)}</strong>
                    </div>
                </div>
            </div>
        `;
    }

    // -------------------------------------------------------------------------
    // 4. PERFORATED COUPON TICKET VOUCHERS
    // -------------------------------------------------------------------------
    function renderVoucherTicket(v) {
        const valText = v.is_percentage ? `${v.amount}%` : `EGP ${Number(v.amount).toFixed(0)}`;
        return `
            <div class="voucher-ticket">
                <div class="voucher-stub">
                    <div class="voucher-stub-val">${UI.escapeHtml(valText)}</div>
                    <div class="voucher-stub-tag">Discount</div>
                </div>
                <div class="voucher-body">
                    <div class="flex-between">
                        <span class="badge badge-info" style="font-size:0.86rem; letter-spacing:0.04em;">${UI.escapeHtml(v.promo_code)}</span>
                        <span class="badge badge-success">Unused</span>
                    </div>
                    <div class="text-muted" style="font-size:0.82rem;">
                        Valid until <strong>${UI.fmtDate(v.expiry_date)}</strong> • Single use on order subtotal
                    </div>
                    <div class="flex">
                        <button type="button" class="btn btn-outline btn-sm" data-copy-v="${UI.escapeHtml(v.promo_code)}">📋 Copy Code</button>
                        <button type="button" class="btn btn-primary btn-sm" onclick="App.navigate('cart')">Apply at Checkout</button>
                    </div>
                </div>
            </div>
        `;
    }

    // -------------------------------------------------------------------------
    // 5. LIVE COURIER ROUTE TELEMETRY RADAR
    // -------------------------------------------------------------------------
    function renderCourierRadar(status, { fromLabel = 'Store', toLabel = 'Customer', etaLabel = '' } = {}) {
        const pctMap = { 'Placed': 16, 'Assigned': 42, 'Picked Up': 74, 'Delivered': 95 };
        const pct = pctMap[status] ?? 16;
        return `
            <div class="route-radar">
                <div class="route-radar-head">
                    <span>🏪 ${UI.escapeHtml(fromLabel)}</span>
                    <span>${etaLabel ? `⚡ ${UI.escapeHtml(etaLabel)}` : 'Live Dispatch Telemetry'}</span>
                    <span>🏠 ${UI.escapeHtml(toLabel)}</span>
                </div>
                <div class="route-radar-track">
                    <div class="route-radar-line">
                        <div class="route-radar-progress" style="width:${pct}%;"></div>
                    </div>
                    <div class="route-radar-scooter" style="left:${pct}%;">🛵</div>
                </div>
            </div>
        `;
    }

    // -------------------------------------------------------------------------
    // 6. SMOOTH KPI COUNT-UP + CONFETTI MICRO-CELEBRATION
    // -------------------------------------------------------------------------
    function animateKpis(rootEl) {
        if (!rootEl || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        rootEl.querySelectorAll('.kpi-value').forEach(el => {
            const raw = (el.textContent || '').trim();
            if (!raw || raw === '—') return;
            const m = raw.match(/^(EGP\s+)?(-?\d+(?:\.\d+)?)(.*)$/);
            if (!m) return;
            const prefix = m[1] || '';
            const target = parseFloat(m[2]);
            const suffix = m[3] || '';
            if (!Number.isFinite(target) || target === 0) return;
            const decimals = (m[2].split('.')[1] || '').length;
            const start = performance.now();
            const dur = 420;
            function step(now) {
                const t = Math.min(1, (now - start) / dur);
                const eased = 1 - Math.pow(1 - t, 3);
                const cur = target * eased;
                el.textContent = `${prefix}${decimals ? cur.toFixed(decimals) : Math.round(cur)}${suffix}`;
                if (t < 1) requestAnimationFrame(step);
                else el.textContent = raw;
            }
            requestAnimationFrame(step);
        });
    }

    function confetti() {
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        const canvas = document.createElement('canvas');
        canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:300;';
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        document.body.appendChild(canvas);
        const ctx = canvas.getContext('2d');
        const colors = ['#991b1b', '#f59e0b', '#0f766e', '#dc2626', '#14b8a6'];
        const pieces = Array.from({ length: 65 }, () => ({
            x: canvas.width * (0.25 + Math.random() * 0.5),
            y: canvas.height * 0.35,
            vx: (Math.random() - 0.5) * 11,
            vy: -Math.random() * 9 - 3,
            r: 4 + Math.random() * 4,
            c: colors[Math.floor(Math.random() * colors.length)],
            a: 1
        }));
        const t0 = performance.now();
        function frame(now) {
            const elapsed = now - t0;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            pieces.forEach(p => {
                p.x += p.vx;
                p.y += p.vy;
                p.vy += 0.32;
                p.a = Math.max(0, 1 - elapsed / 1400);
                ctx.globalAlpha = p.a;
                ctx.fillStyle = p.c;
                ctx.fillRect(p.x, p.y, p.r, p.r * 0.7);
            });
            if (elapsed < 1400) requestAnimationFrame(frame);
            else canvas.remove();
        }
        requestAnimationFrame(frame);
    }

    // -------------------------------------------------------------------------
    // 7. GLOBAL COMMAND PALETTE (Ctrl + K)
    // -------------------------------------------------------------------------
    let paletteOpen = false;
    let boundKeyListener = false;

    function openCommandPalette() {
        if (paletteOpen) return;
        const user = window.App && window.App.getCurrentUser ? window.App.getCurrentUser() : null;
        if (!user) return;
        paletteOpen = true;

        const mod = user.role === 'Admin' ? window.AdminView
            : user.role === 'Partner' ? window.PartnerView
            : user.role === 'Rider' ? window.RiderView
            : window.CustomerView;
        const navActions = (mod ? mod.getNavItems(user) : [])
            .filter(i => i.id)
            .map(i => ({
                icon: i.icon || '→',
                label: i.label,
                sub: `${user.role} Page`,
                run: () => window.App.navigate(i.id)
            }));

        const sysActions = [
            { icon: '🌓', label: 'Toggle Light / Dark Theme', sub: 'Appearance', run: () => window.App.toggleTheme() },
            { icon: '🔑', label: 'Change Password', sub: 'Security', run: () => document.getElementById('btn-change-pw')?.click() },
            { icon: '🚪', label: 'Log Out', sub: 'Session', run: () => document.getElementById('top-logout')?.click() }
        ];
        const allActions = [...navActions, ...sysActions];

        const wrap = document.createElement('div');
        wrap.className = 'cmdk-backdrop';
        wrap.innerHTML = `
            <div class="cmdk-box" role="dialog" aria-modal="true" aria-label="Quick Command Palette">
                <div class="cmdk-input-row">
                    <span>🔍</span>
                    <input class="cmdk-input" id="cmdk-search" placeholder="Jump to any page or action..." autocomplete="off" />
                    <span class="cmdk-kbd">ESC</span>
                    <button type="button" class="cmdk-close-btn" id="cmdk-close" title="Close (Esc)" aria-label="Close">✕</button>
                </div>
                <div class="cmdk-list" id="cmdk-results"></div>
                <div class="cmdk-footer">
                    <span>Signed in as <strong>${UI.escapeHtml(user.displayName || user.username)}</strong> (${UI.escapeHtml(user.role)})</span>
                    <span>↑↓ navigate • ↵ open</span>
                </div>
            </div>
        `;
        document.body.appendChild(wrap);

        const input = wrap.querySelector('#cmdk-search');
        const listEl = wrap.querySelector('#cmdk-results');
        let selIdx = 0;
        let filtered = allActions;

        function close() {
            paletteOpen = false;
            wrap.remove();
        }

        function renderList() {
            const q = input.value.trim().toLowerCase();
            filtered = allActions.filter(a => `${a.label} ${a.sub}`.toLowerCase().includes(q));
            if (selIdx >= filtered.length) selIdx = Math.max(0, filtered.length - 1);
            if (!filtered.length) {
                listEl.innerHTML = `<div class="text-muted" style="padding:18px; text-align:center;">No matching actions.</div>`;
                return;
            }
            listEl.innerHTML = filtered.map((a, idx) => `
                <button type="button" class="cmdk-item ${idx === selIdx ? 'selected' : ''}" data-cmdk-idx="${idx}">
                    <span class="cmdk-item-left"><span>${a.icon}</span><span>${UI.escapeHtml(a.label)}</span></span>
                    <span class="cmdk-item-sub">${UI.escapeHtml(a.sub)}</span>
                </button>
            `).join('');
            listEl.querySelectorAll('[data-cmdk-idx]').forEach(btn => {
                btn.onclick = () => {
                    const item = filtered[Number(btn.dataset.cmdkIdx)];
                    close();
                    if (item) item.run();
                };
            });
        }

        wrap.onclick = (e) => { if (e.target === wrap) close(); };
        wrap.querySelector('#cmdk-close').onclick = close;
        input.oninput = () => { selIdx = 0; renderList(); };
        input.onkeydown = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); close(); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); selIdx = Math.min(filtered.length - 1, selIdx + 1); renderList(); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); selIdx = Math.max(0, selIdx - 1); renderList(); }
            else if (e.key === 'Enter' && filtered[selIdx]) {
                e.preventDefault();
                const item = filtered[selIdx];
                close();
                item.run();
            }
        };

        renderList();
        setTimeout(() => input.focus(), 10);
    }

    function initCommandPalette() {
        if (boundKeyListener) return;
        boundKeyListener = true;
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                const user = window.App && window.App.getCurrentUser ? window.App.getCurrentUser() : null;
                if (!user) return;
                e.preventDefault();
                if (!paletteOpen) openCommandPalette();
            }
        });
    }

    return {
        renderCairoMap,
        businessArtwork,
        businessCoverHtml,
        renderCard3D,
        renderVoucherTicket,
        renderCourierRadar,
        animateKpis,
        confetti,
        initCommandPalette,
        openCommandPalette
    };
})();
