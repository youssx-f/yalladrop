window.RiderView = (function () {
    let activeCharts = [];
    function clearCharts() { activeCharts.forEach(c => { try { c.destroy(); } catch (_) {} }); activeCharts = []; }

    function getNavItems() {
        return [
            { section: 'Rider Workspace' },
            { id: 'deliveries', label: 'Active Deliveries', icon: '🛵' },
            { id: 'performance', label: 'Earnings & Ratings', icon: '💵' }
        ];
    }

    async function renderPage(pageId, container) {
        clearCharts();
        container.innerHTML = `<div class="boot-loader" style="height:40vh;"><div class="spinner"></div><p>Loading...</p></div>`;
        if (pageId === 'performance') return renderPerformance(container);
        return renderDashboard(container);
    }

    // 3.4.e & 3.4.f: Availability toggle + Active deliveries stepper
    async function renderDashboard(container) {
        const res = await UI.api('/api/rider/dashboard');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const { profile, activeDeliveries, ratingSummary } = res.data;
        const isOnline = Boolean(profile.is_available);
        const avgFmt = UI.fmtRating(ratingSummary.avg_rating);

        container.innerHTML = `
            <div class="card hero-banner-card mb-2">
                <div class="flex-between">
                    <div>
                        <h2 style="font-size:1.35rem; font-weight:800;">${UI.escapeHtml(profile.rider_name)}</h2>
                        <p class="text-muted mt-1">
                            Zone: <strong>${UI.escapeHtml(profile.zone_name)}</strong> •
                            Vehicle: <strong>${UI.escapeHtml(profile.vehicle_type)}</strong> (${UI.escapeHtml(profile.plate_no)}) •
                            Rating: <strong>${avgFmt != null ? `${avgFmt} ★` : 'No ratings yet'}</strong>
                        </p>
                    </div>
                    <div class="flex">
                        ${UI.statusBadge(isOnline ? 'Available' : 'Offline')}
                        <button class="btn ${isOnline ? 'btn-outline' : 'btn-success'}" id="btn-toggle-avail">
                            ${isOnline ? 'Go Offline' : 'Go Online'}
                        </button>
                    </div>
                </div>
            </div>

            <div class="card">
                <div class="card-header">
                    <div>
                        <h3 class="card-title">My Active Deliveries (${activeDeliveries.length})</h3>
                        <p class="card-subtitle">Follow each delivery step by step — pick up from the business, then deliver to the customer.</p>
                    </div>
                    <button class="btn btn-outline btn-sm" id="btn-ref-deliv">↻ Refresh</button>
                </div>

                ${activeDeliveries.length === 0 ? `
                    <div class="empty-state">
                        ${isOnline ? '🛵 You have no active deliveries right now. Stay online to receive new assignments!' : '⚠️ You are currently Offline. Switch to Online above to receive new deliveries.'}
                    </div>
                ` : `
                    <div class="grid">
                        ${activeDeliveries.map(d => {
                            const isPickedUp = d.status === 'Picked Up';
                            return `
                                <div class="biz-card">
                                    <div class="flex-between">
                                        <div>
                                            <strong>Delivery #${d.delivery_id}</strong>
                                            <span class="text-muted"> • Order #${d.order_id} (Suborder #${d.suborder_id})</span>
                                        </div>
                                        ${UI.statusBadge(d.status)}
                                    </div>

                                    <div class="stepper">
                                        <div class="step done"><span class="step-dot">✓</span>Assigned</div>
                                        <div class="step-line done"></div>
                                        <div class="step ${isPickedUp ? 'done' : 'current'}"><span class="step-dot">${isPickedUp ? '✓' : '2'}</span>Picked Up</div>
                                        <div class="step-line ${isPickedUp ? 'done' : ''}"></div>
                                        <div class="step ${isPickedUp ? 'current' : ''}"><span class="step-dot">3</span>Delivered</div>
                                    </div>
                                    ${window.Showcase ? window.Showcase.renderCourierRadar(d.status, { fromLabel: d.business_name, toLabel: d.customer_name }) : ''}

                                    <div class="grid grid-3" style="font-size:0.88rem;">
                                        <div><span class="text-muted">Pick up from:</span><br/><strong>🏪 ${UI.escapeHtml(d.business_name)}</strong></div>
                                        <div><span class="text-muted">Deliver to:</span><br/><strong>👤 ${UI.escapeHtml(d.customer_name)}</strong><br/><span class="text-muted">${UI.escapeHtml(d.address_description)} (${UI.escapeHtml(d.zone_name)})</span></div>
                                        <div><span class="text-muted">Assigned at:</span><br/><strong>${UI.fmtDateTime(d.assigned_at)}</strong></div>
                                    </div>

                                    <div class="flex-between mt-1">
                                        <span class="text-muted"><strong>Next step:</strong> ${isPickedUp ? 'Hand order to customer & mark Delivered' : 'Collect order from business & mark Picked Up'}</span>
                                        ${!isPickedUp
                                            ? `<button class="btn btn-primary" data-pickup="${d.delivery_id}" data-biz="${UI.escapeHtml(d.business_name)}">📦 Mark Picked Up</button>`
                                            : `<button class="btn btn-success" data-deliver="${d.delivery_id}" data-cust="${UI.escapeHtml(d.customer_name)}">✓ Mark Delivered</button>`}
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `}
            </div>
        `;

        container.querySelector('#btn-ref-deliv').onclick = () => renderDashboard(container);
        container.querySelector('#btn-toggle-avail').onclick = async () => {
            const r = await UI.api('/api/rider/availability', { method: 'PUT', body: { is_available: isOnline ? 0 : 1 } });
            UI.toast(r.message, r.ok ? 'success' : 'error');
            if (r.ok) renderDashboard(container);
        };
        container.querySelectorAll('[data-pickup]').forEach(btn => {
            btn.onclick = async () => {
                const ok = await UI.confirm({
                    title: `Mark Delivery #${btn.dataset.pickup} as Picked Up?`,
                    message: `Confirm that you have collected the items from ${btn.dataset.biz}?`,
                    consequences: 'This action cannot be undone. Pickup time will be recorded, the order moves to In Progress, and the customer can no longer cancel the order.',
                    confirmText: 'Confirm Picked Up',
                    danger: false
                });
                if (!ok) return;
                btn.disabled = true;
                const r = await UI.api(`/api/rider/deliveries/${btn.dataset.pickup}/pickup`, { method: 'POST' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                renderDashboard(container);
            };
        });
        container.querySelectorAll('[data-deliver]').forEach(btn => {
            btn.onclick = async () => {
                const ok = await UI.confirm({
                    title: `Mark Delivery #${btn.dataset.deliver} as Delivered?`,
                    message: `Confirm that you handed the order to ${btn.dataset.cust}?`,
                    consequences: 'This action cannot be undone. Delivery time and tracking duration will be finalized, your 80% delivery fee earning will be recorded, and the customer will be able to leave feedback.',
                    confirmText: 'Confirm Delivered',
                    danger: false
                });
                if (!ok) return;
                btn.disabled = true;
                const r = await UI.api(`/api/rider/deliveries/${btn.dataset.deliver}/deliver`, { method: 'POST' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                renderDashboard(container);
            };
        });
    }

    // 3.4.g: Rider Earnings, Ratings & Delivery History
    async function renderPerformance(container, fromDate = UI.daysAgoISO(365), toDate = UI.todayISO()) {
        clearCharts();
        const res = await UI.api(`/api/rider/performance?from_date=${encodeURIComponent(fromDate)}&to_date=${encodeURIComponent(toDate)}`);
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; UI.toast(res.message, 'error'); return; }
        const { earnings, ratings, history } = res.data;

        const completedDeliveries = history.filter(h => h.tracking_time != null);
        const completedTimes = completedDeliveries.map(h => Number(h.tracking_time));
        const avgSpeed = completedTimes.length ? (completedTimes.reduce((a, b) => a + b, 0) / completedTimes.length).toFixed(1) : null;
        const avgRatingFmt = UI.fmtRating(ratings.avg_rating);

        container.innerHTML = `
            <div class="card mb-2">
                <div class="flex-between">
                    <div>
                        <h2 class="card-title">My Performance & Earnings</h2>
                        <p class="card-subtitle">Track your 80% delivery earnings, average delivery speed, and customer ratings.</p>
                    </div>
                    <form id="rp-filter" class="flex" style="flex-wrap:wrap;">
                        <input type="date" name="from_date" value="${fromDate}" class="btn btn-outline btn-sm" />
                        <span>to</span>
                        <input type="date" name="to_date" value="${toDate}" class="btn btn-outline btn-sm" />
                        <button type="submit" class="btn btn-primary btn-sm">Apply</button>
                    </form>
                </div>
                <div class="chip-row mt-2" id="rp-presets">
                    <button type="button" class="chip" data-rfrom="2026-09-01" data-rto="2026-09-30">📅 Sep 2026 (Seed)</button>
                    <button type="button" class="chip" data-rfrom="${UI.daysAgoISO(30)}" data-rto="${UI.todayISO()}">Last 30 Days</button>
                    <button type="button" class="chip" data-rfrom="${UI.daysAgoISO(365)}" data-rto="${UI.todayISO()}">Last 365 Days</button>
                    <button type="button" class="chip" data-rfrom="2020-01-01" data-rto="${UI.todayISO()}">All Time</button>
                </div>
            </div>

            <div class="grid grid-4 mb-2">
                <div class="kpi-card"><span class="kpi-label">Completed Deliveries</span><span class="kpi-value">${earnings.completed_deliveries || 0}</span></div>
                <div class="kpi-card"><span class="kpi-label">My Earnings (80%)</span><span class="kpi-value" style="color:var(--success);">${UI.fmtMoney(earnings.total_earnings)}</span><span class="kpi-sub">Total fees: ${UI.fmtMoney(earnings.total_delivery_fees)}</span></div>
                <div class="kpi-card"><span class="kpi-label">Avg Delivery Speed</span><span class="kpi-value">${avgSpeed != null ? `${avgSpeed}m` : '—'}</span><span class="kpi-sub">Pickup to drop-off</span></div>
                <div class="kpi-card"><span class="kpi-label">Avg Rating</span><span class="kpi-value">${avgRatingFmt != null ? `${avgRatingFmt} ★` : '—'}</span><span class="kpi-sub">${ratings.ratings_count || 0} rating(s)</span></div>
            </div>

            <div class="grid grid-2">
                <div class="card">
                    <h3 class="card-title mb-2">Customer Rating Breakdown</h3>
                    ${UI.renderRatingBars(ratings)}
                    ${completedDeliveries.length > 0 ? `
                        <h3 class="card-title mt-3 mb-2">Recent Delivery Speed (Minutes)</h3>
                        <div class="chart-box" style="height:200px;"><canvas id="rider-speed-chart"></canvas></div>
                    ` : ''}
                </div>

                <div class="card">
                    <h3 class="card-title mb-2">Delivery History (${history.length})</h3>
                    ${history.length === 0 ? `<div class="empty-state">No completed or cancelled deliveries in this date range.</div>` : `
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>Delivery</th><th>Business</th><th>Status</th><th>Delivered</th><th>Speed</th></tr></thead>
                                <tbody>
                                    ${history.map(h => `
                                        <tr>
                                            <td><strong>#${h.delivery_id}</strong> <span class="text-muted">(Ord #${h.order_id})</span></td>
                                            <td>${UI.escapeHtml(h.business_name)}</td>
                                            <td>${UI.statusBadge(h.status)}</td>
                                            <td>${UI.fmtDateTime(h.delivered_at || h.assigned_at)}</td>
                                            <td>${h.tracking_time != null ? `${h.tracking_time} min` : '—'}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>
            </div>
        `;

        container.querySelector('#rp-filter').onsubmit = (e) => {
            e.preventDefault();
            const f = e.target.from_date.value;
            const t = e.target.to_date.value;
            if (f && t && f > t) { UI.toast('Start date must be on or before end date.', 'warning'); return; }
            renderPerformance(container, f, t);
        };
        container.querySelectorAll('#rp-presets [data-rfrom]').forEach(btn => {
            btn.onclick = () => renderPerformance(container, btn.dataset.rfrom, btn.dataset.rto);
        });
        if (window.Chart && completedDeliveries.length) {
            const recent = [...completedDeliveries].slice(0, 10).reverse();
            const ctx = document.getElementById('rider-speed-chart').getContext('2d');
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            activeCharts.push(new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: recent.map(h => `#${h.delivery_id}`),
                    datasets: [{ label: 'Minutes (Pickup → Drop)', data: recent.map(h => Number(h.tracking_time)), backgroundColor: isDark ? '#f59e0b' : '#991b1b', borderRadius: 5 }]
                },
                options: UI.chartOptions({ legend: false })
            }));
        }
        window.Showcase?.animateKpis(container);
    }

    return { getNavItems, renderPage };
})();
