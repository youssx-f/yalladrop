window.AdminView = (function () {
    let activeCharts = [];

    function clearCharts() {
        activeCharts.forEach(c => { try { c.destroy(); } catch (_) {} });
        activeCharts = [];
    }

    function getNavItems(user) {
        const isSuper = user.adminRole === 'Super Admin';
        const items = [
            { section: 'Overview' },
            { id: 'dashboard', label: 'Platform Health', icon: '📊' },
            { section: 'Governance' },
            { id: 'pending', label: 'Pending Approvals', icon: '⏳' },
            { id: 'businesses', label: 'All Businesses', icon: '🏪' },
            { id: 'vouchers', label: 'Vouchers', icon: '🎟️' },
            { id: 'customers', label: 'Customers & Blacklist', icon: '👥' }
        ];
        if (isSuper) {
            items.push({ id: 'admins', label: 'Admin Accounts', icon: '🛡️' });
        }
        items.push(
            { section: 'Zones & Insights' },
            { id: 'zones', label: 'Zones & Fees', icon: '📍' },
            { id: 'zone-compare', label: 'Zone Comparison', icon: '📈' },
            { id: 'revenue', label: 'Daily Revenue', icon: '💰' },
            { id: 'riders', label: 'Rider Performance', icon: '🛵' },
            { id: 'market', label: 'Market Insights', icon: '🏆' }
        );
        if (isSuper) {
            items.push(
                { section: 'Testing' },
                { id: 'demo-tools', label: 'Demo & Self-Test', icon: '🧪' }
            );
        }
        return items;
    }

    async function renderPage(pageId, container, user) {
        clearCharts();
        container.innerHTML = `<div class="boot-loader" style="height:40vh;"><div class="spinner"></div><p>Loading...</p></div>`;
        switch (pageId) {
            case 'dashboard': return renderDashboard(container, user);
            case 'pending': return renderPending(container, user);
            case 'businesses': return renderBusinesses(container, user);
            case 'admins': return renderAdmins(container, user);
            case 'vouchers': return renderVouchers(container, user);
            case 'customers': return renderCustomers(container, user);
            case 'zones': return renderZones(container, user);
            case 'zone-compare': return renderZoneComparison(container);
            case 'revenue': return renderDailyRevenue(container);
            case 'riders': return renderRiderInsights(container);
            case 'market': return renderMarketInsights(container);
            case 'demo-tools': return renderDemoTools(container, user);
            default: return renderDashboard(container, user);
        }
    }

    // 3.2.a & 3.3.a: Admin Home + Platform Health + Reconcile Order Totals
    async function renderDashboard(container, user) {
        const res = await UI.api('/api/admin/dashboard');
        if (!res.ok) {
            container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`;
            return;
        }
        const { profile, health, reconcileMismatches, pendingCount, totalPendingCount } = res.data;
        const isSuper = profile.role === 'Super Admin';

        container.innerHTML = `
            <div class="card hero-banner-card mb-2">
                <div class="flex-between">
                    <div>
                        <h2 style="font-size:1.35rem; font-weight:800;">Welcome, ${UI.escapeHtml(profile.admin_name)}</h2>
                        <p class="text-muted mt-1">
                            Role: <strong>${UI.escapeHtml(profile.role)}</strong>
                            ${!isSuper && profile.zone_name ? ` • Assigned Zone: <strong>${UI.escapeHtml(profile.zone_name)}</strong>` : ' • Full Platform Access'}
                        </p>
                    </div>
                    <div class="flex">
                        ${pendingCount > 0
                            ? `<button class="btn btn-accent btn-sm" id="dash-go-pending">⏳ ${pendingCount} Pending Approval${pendingCount > 1 ? 's' : ''}${!isSuper ? ` in ${UI.escapeHtml(profile.zone_name || 'Your Zone')}` : ''}</button>`
                            : (!isSuper && totalPendingCount > 0 ? `<span class="badge badge-neutral">0 Pending in ${UI.escapeHtml(profile.zone_name || 'Your Zone')} (${totalPendingCount} in other zones)</span>` : '')}
                        <button class="btn btn-outline btn-sm" id="dash-refresh">↻ Refresh</button>
                    </div>
                </div>
            </div>

            ${reconcileMismatches.length > 0 ? `
                <div class="alert alert-danger" style="flex-direction:column; gap:10px;">
                    <div class="flex-between" style="width:100%;">
                        <strong>🚨 URGENT: ${reconcileMismatches.length} Order Total Mismatch(es) Detected!</strong>
                        <span class="badge badge-danger">Action Required</span>
                    </div>
                    <p style="font-size:0.86rem;">The following orders have totals that do not match the sum of their suborders minus discount, or have missing/mismatched payments:</p>
                    <div class="table-wrap" style="width:100%; background: var(--bg-elevated);">
                        <table>
                            <thead><tr><th>Order ID</th><th>Expected Total</th><th>Recorded Order Total</th><th>Payment Amount</th></tr></thead>
                            <tbody>
                                ${reconcileMismatches.map(m => `
                                    <tr>
                                        <td><strong>#${m.order_id}</strong></td>
                                        <td>${UI.fmtMoney(m.expected_total)}</td>
                                        <td>${UI.fmtMoney(m.order_total)}</td>
                                        <td>${m.payment_amount !== null ? UI.fmtMoney(m.payment_amount) : '<span class="badge badge-danger">Missing Payment</span>'}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            ` : `
                <div class="alert alert-success">
                    <span>✓</span>
                    <div><strong>Order Totals Reconciled:</strong> Every order total matches its suborders, discounts, and payment records.</div>
                </div>
            `}

            <div class="grid grid-5 mb-2">
                <div class="kpi-card">
                    <span class="kpi-label">Active Businesses</span>
                    <span class="kpi-value">${health.active_businesses ?? 0}</span>
                    <span class="kpi-sub">Open on marketplace</span>
                </div>
                <div class="kpi-card">
                    <span class="kpi-label">Available Riders</span>
                    <span class="kpi-value">${health.available_riders ?? 0}</span>
                    <span class="kpi-sub">Ready for dispatch</span>
                </div>
                <div class="kpi-card">
                    <span class="kpi-label">Orders Today</span>
                    <span class="kpi-value">${health.orders_today ?? 0}</span>
                    <span class="kpi-sub">Placed today</span>
                </div>
                <div class="kpi-card">
                    <span class="kpi-label">Avg Delivery Today</span>
                    <span class="kpi-value">${health.avg_delivery_time_today != null ? `${health.avg_delivery_time_today}m` : '—'}</span>
                    <span class="kpi-sub">Minutes pickup→drop</span>
                </div>
                <div class="kpi-card">
                    <span class="kpi-label">Low Ratings Today</span>
                    <span class="kpi-value" style="${(health.low_ratings_today || 0) > 0 ? 'color:var(--danger);' : ''}">${health.low_ratings_today ?? 0}</span>
                    <span class="kpi-sub">Ratings ≤ 2 stars</span>
                </div>
            </div>

            <div class="grid grid-3 mt-2">
                <div class="card">
                    <h3 class="card-title">Quick Insights</h3>
                    <p class="card-subtitle">Jump directly to platform analytics</p>
                    <div class="form-grid mt-2">
                        <button class="btn btn-outline btn-block" data-jump="zone-compare">📈 Compare Zones</button>
                        <button class="btn btn-outline btn-block" data-jump="revenue">💰 Today's Revenue Breakdown</button>
                        <button class="btn btn-outline btn-block" data-jump="riders">🛵 Rider Leaderboard</button>
                        <button class="btn btn-outline btn-block" data-jump="market">🏆 Top Products & Ratings</button>
                    </div>
                </div>
                <div class="card" style="grid-column: span 2;">
                    <h3 class="card-title">Governance Actions</h3>
                    <p class="card-subtitle">Manage businesses, customers, and vouchers</p>
                    <div class="grid grid-2 mt-2">
                        <button class="btn btn-primary" data-jump="pending">⏳ Review Pending Businesses</button>
                        <button class="btn btn-outline" data-jump="businesses">🏪 Browse All Businesses</button>
                        <button class="btn btn-outline" data-jump="vouchers">🎟️ Issue Customer Voucher</button>
                        <button class="btn btn-outline" data-jump="customers">👥 Customer Blacklist</button>
                        ${isSuper ? `<button class="btn btn-outline" data-jump="zones">📍 Manage Zones & Fees</button>` : ''}
                        ${isSuper ? `<button class="btn btn-outline" data-jump="admins">🛡️ Create / Assign Admins</button>` : ''}
                    </div>
                </div>
            </div>
        `;

        container.querySelector('#dash-refresh').onclick = () => renderDashboard(container, user);
        const pBtn = container.querySelector('#dash-go-pending');
        if (pBtn) pBtn.onclick = () => window.App.navigate('pending');
        container.querySelectorAll('[data-jump]').forEach(b => {
            b.onclick = () => window.App.navigate(b.dataset.jump);
        });
        window.Showcase?.animateKpis(container);
    }

    // 3.2.b: Pending Business Approvals
    async function renderPending(container, user) {
        const res = await UI.api('/api/admin/businesses/pending');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const rows = res.data;

        container.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div>
                        <h2 class="card-title">Pending Business Approvals (${rows.length})</h2>
                        <p class="card-subtitle">Approve or reject partner business applications${user.adminRole !== 'Super Admin' && user.adminZoneName ? ` (your assigned zone: ${user.adminZoneName})` : ''}.</p>
                    </div>
                    <button class="btn btn-outline btn-sm" id="btn-ref-pend">↻ Refresh</button>
                </div>
                ${rows.length === 0 ? `<div class="empty-state">🎉 No businesses are waiting for approval right now.</div>` : `
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Business</th><th>Type</th><th>Zone</th><th>Partner</th><th class="text-right">Actions</th></tr></thead>
                            <tbody>
                                ${rows.map(b => `
                                    <tr>
                                        <td><strong>${UI.escapeHtml(b.business_name)}</strong></td>
                                        <td><span class="badge badge-info">${UI.escapeHtml(b.business_type)}</span></td>
                                        <td>${UI.escapeHtml(b.zone_name)}</td>
                                        <td>${UI.escapeHtml(b.partner_name)}</td>
                                        <td class="text-right">
                                            ${b.can_manage ? `
                                                <button class="btn btn-success btn-sm" data-approve="${b.business_id}" data-bname="${UI.escapeHtml(b.business_name)}">✓ Approve</button>
                                                <button class="btn btn-danger btn-sm" data-reject="${b.business_id}" data-bname="${UI.escapeHtml(b.business_name)}">✕ Reject</button>
                                            ` : `<span class="text-muted" style="font-size:0.82rem;">Assigned to ${UI.escapeHtml(b.zone_name)} Admin</span>`}
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            </div>
        `;

        container.querySelector('#btn-ref-pend').onclick = () => renderPending(container, user);
        container.querySelectorAll('[data-approve]').forEach(btn => {
            btn.onclick = async () => {
                const ok = await UI.confirm({
                    title: `Approve "${btn.dataset.bname}"?`,
                    message: 'Are you sure you want to approve this business application?',
                    consequences: 'This action cannot be undone. The business will immediately become Active and visible to customers in its zone.',
                    confirmText: 'Approve Business',
                    danger: false
                });
                if (!ok) return;
                btn.disabled = true;
                const r = await UI.api(`/api/admin/businesses/${btn.dataset.approve}/approve`, { method: 'POST' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                renderPending(container, user);
            };
        });
        container.querySelectorAll('[data-reject]').forEach(btn => {
            btn.onclick = async () => {
                const ok = await UI.confirm({
                    title: `Reject "${btn.dataset.bname}"?`,
                    message: 'Are you sure you want to reject this business application?',
                    consequences: 'The application status will be set to Rejected, and the partner will have to re-submit their business details for review.',
                    confirmText: 'Reject Application',
                    danger: true
                });
                if (!ok) return;
                btn.disabled = true;
                const r = await UI.api(`/api/admin/businesses/${btn.dataset.reject}/reject`, { method: 'POST' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                renderPending(container, user);
            };
        });
    }

    // 3.2.c: All Business Profiles + Suspend / Reinstate
    async function renderBusinesses(container, user) {
        const res = await UI.api('/api/admin/businesses');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const allBiz = res.data;
        const isSuper = user.adminRole === 'Super Admin';
        let statusFilter = 'All';
        let typeFilter = 'All';
        let searchQ = '';

        container.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div>
                        <h2 class="card-title">All Business Profiles</h2>
                        <p class="card-subtitle">Filter by status and type, suspend active businesses${!isSuper && user.adminZoneName ? ` in ${user.adminZoneName}` : ''}${isSuper ? ', or reinstate suspended ones' : ''}.</p>
                    </div>
                </div>
                <div class="form-row-3 mb-2">
                    <div class="field">
                        <label>Filter by Status</label>
                        <select id="biz-f-status">
                            <option value="All">All Statuses</option>
                            <option value="Active">Active</option>
                            <option value="Pending">Pending</option>
                            <option value="Suspended">Suspended</option>
                            <option value="Rejected">Rejected</option>
                        </select>
                    </div>
                    <div class="field">
                        <label>Filter by Type</label>
                        <select id="biz-f-type">
                            <option value="All">All Types</option>
                            <option value="Restaurant">Restaurant</option>
                            <option value="Pharmacy">Pharmacy</option>
                        </select>
                    </div>
                    <div class="field">
                        <label>Search Name / Zone</label>
                        <input id="biz-f-search" placeholder="Type to filter..." />
                    </div>
                </div>
                <div id="biz-table-area"></div>
            </div>
        `;

        function drawTable() {
            const filtered = allBiz.filter(b => {
                if (statusFilter !== 'All' && b.status !== statusFilter) return false;
                if (typeFilter !== 'All' && b.business_type !== typeFilter) return false;
                if (searchQ && !(`${b.business_name} ${b.zone_name} ${b.partner_name}`).toLowerCase().includes(searchQ)) return false;
                return true;
            });

            const area = container.querySelector('#biz-table-area');
            if (!filtered.length) {
                area.innerHTML = `<div class="empty-state">No businesses match the selected filters.</div>`;
                return;
            }
            area.innerHTML = `
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Business</th><th>Type</th><th>Zone</th><th>Partner</th><th>Hours</th><th>Status</th><th class="text-right">Action</th></tr></thead>
                        <tbody>
                            ${filtered.map(b => `
                                <tr>
                                    <td>
                                        <strong>${UI.escapeHtml(b.business_name)}</strong>
                                        ${b.suspension_reason ? `<div class="text-muted" style="color:var(--danger); font-size:0.78rem;">Reason: ${UI.escapeHtml(b.suspension_reason)}</div>` : ''}
                                    </td>
                                    <td>${UI.escapeHtml(b.business_type)}</td>
                                    <td>${UI.escapeHtml(b.zone_name)}</td>
                                    <td>${UI.escapeHtml(b.partner_name)}</td>
                                    <td>${UI.escapeHtml(b.opening_hour)} – ${UI.escapeHtml(b.closing_hour)}</td>
                                    <td>${UI.statusBadge(b.status)}</td>
                                    <td class="text-right">
                                        ${b.status === 'Active' && b.can_manage
                                            ? `<button class="btn btn-danger btn-sm" data-suspend="${b.business_id}" data-name="${UI.escapeHtml(b.business_name)}">Suspend</button>`
                                            : (b.status === 'Active' && !b.can_manage ? `<span class="text-muted" style="font-size:0.78rem;">Other zone</span>` : '')}
                                        ${b.status === 'Suspended' && isSuper ? `<button class="btn btn-success btn-sm" data-reinstate="${b.business_id}">Reinstate</button>` : ''}
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;

            area.querySelectorAll('[data-suspend]').forEach(btn => {
                btn.onclick = () => {
                    const id = btn.dataset.suspend;
                    const name = btn.dataset.name;
                    UI.modal({
                        title: `Suspend "${name}"`,
                        bodyHtml: `
                            <div class="alert alert-danger" style="font-size:0.85rem;">
                                <strong>What will happen:</strong> All products for this business will be deactivated, and all unpicked active suborders will be cancelled and refunded to customers' wallets (for non-cash orders).
                            </div>
                            <form id="suspend-form" class="form-grid">
                                <div class="field">
                                    <label>Suspension Reason *</label>
                                    <textarea name="reason" rows="3" required maxlength="255" placeholder="Explain why this business is being suspended..."></textarea>
                                </div>
                                <div class="modal-footer">
                                    <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
                                    <button type="submit" class="btn btn-danger">Confirm Suspension</button>
                                </div>
                            </form>
                        `,
                        onMount: (root) => {
                            root.querySelector('#suspend-form').onsubmit = async (e) => {
                                e.preventDefault();
                                const reason = e.target.reason.value.trim();
                                if (!reason) { UI.toast('Please enter a suspension reason.', 'warning'); return; }
                                const r = await UI.api(`/api/admin/businesses/${id}/suspend`, { method: 'POST', body: { reason } });
                                UI.toast(r.message, r.ok ? 'success' : 'error');
                                if (r.ok) { UI.closeModal(); renderBusinesses(container, user); }
                            };
                        }
                    });
                };
            });

            area.querySelectorAll('[data-reinstate]').forEach(btn => {
                btn.onclick = async () => {
                    const r = await UI.api(`/api/admin/businesses/${btn.dataset.reinstate}/reinstate`, { method: 'POST' });
                    UI.toast(r.message, r.ok ? 'success' : 'error');
                    if (r.ok) renderBusinesses(container, user);
                };
            });
        }

        container.querySelector('#biz-f-status').onchange = (e) => { statusFilter = e.target.value; drawTable(); };
        container.querySelector('#biz-f-type').onchange = (e) => { typeFilter = e.target.value; drawTable(); };
        container.querySelector('#biz-f-search').oninput = (e) => { searchQ = e.target.value.trim().toLowerCase(); drawTable(); };
        drawTable();
    }

    // 3.2.d: Create Admin & Assign Zone Admin (Super Admin Only)
    async function renderAdmins(container, user) {
        if (user.adminRole !== 'Super Admin') {
            container.innerHTML = `<div class="alert alert-danger">Only Super Admins can manage admin accounts.</div>`;
            return;
        }
        const res = await UI.api('/api/admin/admins');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const { admins, zones } = res.data;
        const zoneAdmins = admins.filter(a => a.role === 'Zone Admin');
        const zoneOpts = zones.map(z => `<option value="${z.zone_id}">${UI.escapeHtml(z.zone_name)}</option>`).join('');

        container.innerHTML = `
            <div class="grid grid-2">
                <div class="card">
                    <h3 class="card-title mb-2">Create New Admin</h3>
                    <form id="create-admin-form" class="form-grid">
                        <div class="form-row-3">
                            <div class="field"><label>First Name *</label><input name="first_name" required maxlength="30" /></div>
                            <div class="field"><label>Middle Name</label><input name="middle_name" maxlength="30" /></div>
                            <div class="field"><label>Last Name *</label><input name="last_name" required maxlength="30" /></div>
                        </div>
                        <div class="form-row-2">
                            <div class="field"><label>Username *</label><input name="username" required maxlength="30" /></div>
                            <div class="field">
                                <label>Password *</label>
                                <div class="password-wrap">
                                    <input name="password" type="password" required minlength="6" maxlength="30" placeholder="6–30 characters" />
                                    <button type="button" class="password-toggle" tabindex="-1">👁</button>
                                </div>
                            </div>
                        </div>
                        <div class="form-row-2">
                            <div class="field"><label>Email *</label><input name="email" type="email" required maxlength="100" /></div>
                            <div class="field"><label>Phone (11 digits)</label><input name="phone" maxlength="20" inputmode="numeric" placeholder="01012345678" /></div>
                        </div>
                        <div class="form-row-3">
                            <div class="field"><label>DOB</label><input name="dob" type="date" max="${UI.todayISO()}" /></div>
                            <div class="field">
                                <label>Role *</label>
                                <select name="role" id="new-admin-role">
                                    <option value="Zone Admin">Zone Admin</option>
                                    <option value="Super Admin">Super Admin</option>
                                </select>
                            </div>
                            <div class="field" id="new-admin-zone-wrap">
                                <label>Zone *</label>
                                <select name="zone_id">${zoneOpts}</select>
                            </div>
                        </div>
                        <button type="submit" class="btn btn-primary">Create Admin</button>
                    </form>
                </div>

                <div class="grid" style="align-content:start;">
                    <div class="card">
                        <h3 class="card-title mb-2">Assign / Move Zone Admin</h3>
                        ${zoneAdmins.length === 0 ? `<p class="text-muted">No Zone Admins exist yet.</p>` : `
                            <form id="assign-zone-form" class="form-grid">
                                <div class="form-row-2">
                                    <div class="field">
                                        <label>Select Zone Admin *</label>
                                        <select name="admin_id" required>
                                            ${zoneAdmins.map(a => `<option value="${a.admin_id}">${UI.escapeHtml(a.admin_name)} (${UI.escapeHtml(a.zone_name || 'Unassigned')})</option>`).join('')}
                                        </select>
                                    </div>
                                    <div class="field">
                                        <label>Target Zone *</label>
                                        <select name="zone_id" required>${zoneOpts}</select>
                                    </div>
                                </div>
                                <button type="submit" class="btn btn-primary">Assign Zone</button>
                            </form>
                        `}
                    </div>

                    <div class="card">
                        <h3 class="card-title mb-2">All Admins (${admins.length})</h3>
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Zone</th></tr></thead>
                                <tbody>
                                    ${admins.map(a => `
                                        <tr>
                                            <td><strong>${UI.escapeHtml(a.admin_name)}</strong></td>
                                            <td>${UI.escapeHtml(a.username)}</td>
                                            <td><span class="badge ${a.role === 'Super Admin' ? 'badge-info' : 'badge-neutral'}">${UI.escapeHtml(a.role)}</span></td>
                                            <td>${UI.escapeHtml(a.zone_name || 'All Zones')}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </div>
        `;

        UI.bindPasswordToggles(container);
        const roleSel = container.querySelector('#new-admin-role');
        const zWrap = container.querySelector('#new-admin-zone-wrap');
        roleSel.onchange = () => { zWrap.classList.toggle('hidden', roleSel.value !== 'Zone Admin'); };

        container.querySelector('#create-admin-form').onsubmit = async (e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.target).entries());
            if (!body.password || body.password.length < 6 || body.password.length > 30) { UI.toast('Password must be between 6 and 30 characters.', 'warning'); return; }
            if (body.phone && !UI.validatePhone(body.phone)) { UI.toast('Phone number must be exactly 11 digits.', 'warning'); return; }
            if (body.dob && body.dob > UI.todayISO()) { UI.toast('Date of birth must not be in the future.', 'warning'); return; }
            const r = await UI.api('/api/admin/admins', { method: 'POST', body });
            UI.toast(r.message, r.ok ? 'success' : 'error');
            if (r.ok) renderAdmins(container, user);
        };

        const assignForm = container.querySelector('#assign-zone-form');
        if (assignForm) {
            assignForm.onsubmit = async (e) => {
                e.preventDefault();
                const body = Object.fromEntries(new FormData(e.target).entries());
                const r = await UI.api('/api/admin/admins/assign-zone', { method: 'POST', body });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderAdmins(container, user);
            };
        }
    }

    // 3.2.e: Issue Voucher & View Active Vouchers
    async function renderVouchers(container, user) {
        const res = await UI.api('/api/admin/vouchers');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const { vouchers, customers } = res.data;
        const activeCustomers = customers.filter(c => c.account_status === 'Active');

        container.innerHTML = `
            <div class="grid grid-2">
                <div class="card">
                    <h3 class="card-title mb-2">Issue a Voucher</h3>
                    <form id="voucher-form" class="form-grid">
                        <div class="field">
                            <label>Customer *</label>
                            <select name="customer_id" required>
                                <option value="">-- Select Customer --</option>
                                ${activeCustomers.map(c => `<option value="${c.customer_id}">${UI.escapeHtml(c.customer_name)} (${UI.escapeHtml(c.username)})</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-row-2">
                            <div class="field">
                                <label>Promo Code *</label>
                                <input name="promo_code" required maxlength="30" placeholder="SUMMER15" style="text-transform:uppercase;" />
                            </div>
                            <div class="field">
                                <label>Discount Type *</label>
                                <select name="is_percentage">
                                    <option value="1">Percentage (%)</option>
                                    <option value="0">Fixed Amount (EGP)</option>
                                </select>
                            </div>
                        </div>
                        <div class="form-row-2">
                            <div class="field">
                                <label>Amount *</label>
                                <input name="amount" type="number" step="0.01" min="0.01" required placeholder="e.g. 15" />
                            </div>
                            <div class="field">
                                <label>Expiry Date *</label>
                                <input name="expiry_date" type="date" min="${UI.todayISO()}" required />
                            </div>
                        </div>
                        <button type="submit" class="btn btn-primary">Issue Voucher</button>
                    </form>
                </div>

                <div class="card">
                    <h3 class="card-title mb-2">Active Vouchers (${vouchers.length})</h3>
                    ${vouchers.length === 0 ? `<div class="empty-state">No active unused vouchers right now.</div>` : `
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>Code</th><th>Customer</th><th>Value</th><th>Expires</th></tr></thead>
                                <tbody>
                                    ${vouchers.map(v => `
                                        <tr>
                                            <td><span class="badge badge-info">${UI.escapeHtml(v.promo_code)}</span></td>
                                            <td>${UI.escapeHtml(v.customer_name)}</td>
                                            <td><strong>${v.is_percentage ? `${v.amount}%` : UI.fmtMoney(v.amount)}</strong></td>
                                            <td>${UI.fmtDate(v.expiry_date)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>
            </div>
        `;

        container.querySelector('#voucher-form').onsubmit = async (e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.target).entries());
            body.promo_code = body.promo_code.trim().toUpperCase();
            if (body.is_percentage === '1' && (Number(body.amount) < 1 || Number(body.amount) > 100)) {
                UI.toast('Percentage discount must be between 1 and 100.', 'warning');
                return;
            }
            if (!body.expiry_date || body.expiry_date < UI.todayISO()) {
                UI.toast('Voucher expiry date must be today or later.', 'warning');
                return;
            }
            const r = await UI.api('/api/admin/vouchers', { method: 'POST', body });
            UI.toast(r.message, r.ok ? 'success' : 'error');
            if (r.ok) renderVouchers(container, user);
        };
    }

    // 3.2.f: Customers & Blacklist
    async function renderCustomers(container, user) {
        const res = await UI.api('/api/admin/customers');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const { customers, blacklisted, currentAdminId } = res.data;

        container.innerHTML = `
            <div class="grid">
                <div class="card">
                    <h3 class="card-title mb-2">Blacklisted Customers (${blacklisted.length})</h3>
                    ${blacklisted.length === 0 ? `<div class="empty-state">No customers are currently blacklisted.</div>` : `
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>Customer</th><th>Reason</th><th>Blacklisted By</th><th class="text-right">Action</th></tr></thead>
                                <tbody>
                                    ${blacklisted.map(b => `
                                        <tr>
                                            <td><strong>${UI.escapeHtml(b.customer_name)}</strong></td>
                                            <td>${UI.escapeHtml(b.reason)}</td>
                                            <td>${UI.escapeHtml(b.blacklisted_by)}</td>
                                            <td class="text-right">
                                                ${b.admin_id === currentAdminId
                                                    ? `<button class="btn btn-success btn-sm" data-lift="${b.customer_id}">Lift Blacklist</button>`
                                                    : `<span class="text-muted">Only ${UI.escapeHtml(b.blacklisted_by)} can lift</span>`}
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>

                <div class="card">
                    <h3 class="card-title mb-2">All Customers (${customers.length})</h3>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Name</th><th>Username</th><th>Email</th><th>Active Zone</th><th>Status</th><th class="text-right">Action</th></tr></thead>
                            <tbody>
                                ${customers.map(c => `
                                    <tr>
                                        <td><strong>${UI.escapeHtml(c.customer_name)}</strong></td>
                                        <td>${UI.escapeHtml(c.username)}</td>
                                        <td>${UI.escapeHtml(c.email)}</td>
                                        <td>${UI.escapeHtml(c.active_zone || 'None')}</td>
                                        <td>${UI.statusBadge(c.account_status)}</td>
                                        <td class="text-right">
                                            ${c.account_status === 'Active' && c.can_manage
                                                ? `<button class="btn btn-danger btn-sm" data-bl="${c.customer_id}" data-name="${UI.escapeHtml(c.customer_name)}">Blacklist</button>`
                                                : (c.account_status === 'Active' && !c.can_manage ? `<span class="text-muted" style="font-size:0.78rem;">Outside your zone</span>` : '')}
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        container.querySelectorAll('[data-lift]').forEach(btn => {
            btn.onclick = async () => {
                const r = await UI.api(`/api/admin/customers/${btn.dataset.lift}/lift-blacklist`, { method: 'POST' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderCustomers(container, user);
            };
        });

        container.querySelectorAll('[data-bl]').forEach(btn => {
            btn.onclick = () => {
                const id = btn.dataset.bl;
                const name = btn.dataset.name;
                UI.modal({
                    title: `Blacklist Customer "${name}"`,
                    bodyHtml: `
                        <div class="alert alert-danger" style="font-size:0.85rem;">
                            <strong>What will happen:</strong> This customer will be blocked from signing in and ordering. All their unpicked active orders will be cancelled and refunded, and all their unused vouchers will be permanently deleted.
                        </div>
                        <form id="bl-form" class="form-grid">
                            <div class="field">
                                <label>Blacklist Reason *</label>
                                <textarea name="reason" rows="3" required maxlength="255" placeholder="Enter reason for blacklisting..."></textarea>
                            </div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
                                <button type="submit" class="btn btn-danger">Confirm Blacklist</button>
                            </div>
                        </form>
                    `,
                    onMount: (root) => {
                        root.querySelector('#bl-form').onsubmit = async (e) => {
                            e.preventDefault();
                            const reason = e.target.reason.value.trim();
                            if (!reason) { UI.toast('Please enter a reason.', 'warning'); return; }
                            const r = await UI.api(`/api/admin/customers/${id}/blacklist`, { method: 'POST', body: { reason } });
                            UI.toast(r.message, r.ok ? 'success' : 'error');
                            if (r.ok) { UI.closeModal(); renderCustomers(container, user); }
                        };
                    }
                });
            };
        });
    }

    // 3.3.b: Zones & Fees
    async function renderZones(container, user) {
        const res = await UI.api('/api/admin/zones');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const zones = res.data;
        const isSuper = user.adminRole === 'Super Admin';

        container.innerHTML = `
            <div class="grid ${isSuper ? 'grid-2' : ''}">
                ${isSuper ? `
                    <div class="card">
                        <h3 class="card-title mb-2">Create New Zone</h3>
                        <form id="create-zone-form" class="form-grid">
                            <div class="field"><label>Zone Name *</label><input name="zone_name" required maxlength="50" placeholder="e.g. Sheikh Zayed" /></div>
                            <div class="field"><label>Delivery Fee (EGP) *</label><input name="delivery_fee" type="number" step="0.01" min="0" required placeholder="25.00" /></div>
                            <button type="submit" class="btn btn-primary">Create Zone</button>
                        </form>
                    </div>
                ` : ''}

                <div class="card">
                    <h3 class="card-title mb-2">All Delivery Zones (${zones.length})</h3>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Zone Name</th><th>Delivery Fee</th>${isSuper ? '<th class="text-right">Update Fee</th>' : ''}</tr></thead>
                            <tbody>
                                ${zones.map(z => `
                                    <tr>
                                        <td><strong>${UI.escapeHtml(z.zone_name)}</strong></td>
                                        <td>${UI.fmtMoney(z.delivery_fee)}</td>
                                        ${isSuper ? `
                                            <td class="text-right">
                                                <div class="flex" style="justify-content:flex-end;">
                                                    <input type="number" step="0.01" min="0" value="${z.delivery_fee}" style="width:100px; padding:5px 8px; border-radius:8px; border:1px solid var(--border); background:var(--bg); color:var(--text);" id="zfee-${z.zone_id}" />
                                                    <button class="btn btn-primary btn-sm" data-save-fee="${z.zone_id}">Save</button>
                                                </div>
                                            </td>
                                        ` : ''}
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        if (isSuper) {
            container.querySelector('#create-zone-form').onsubmit = async (e) => {
                e.preventDefault();
                const body = Object.fromEntries(new FormData(e.target).entries());
                const r = await UI.api('/api/admin/zones', { method: 'POST', body });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderZones(container, user);
            };
            container.querySelectorAll('[data-save-fee]').forEach(btn => {
                btn.onclick = async () => {
                    const id = btn.dataset.saveFee;
                    const new_fee = document.getElementById(`zfee-${id}`).value;
                    if (new_fee === '' || isNaN(Number(new_fee)) || Number(new_fee) < 0) {
                        UI.toast('Delivery fee must be 0 or greater.', 'warning');
                        return;
                    }
                    const r = await UI.api(`/api/admin/zones/${id}/fee`, { method: 'PUT', body: { new_fee } });
                    UI.toast(r.message, r.ok ? 'success' : 'error');
                    if (r.ok) renderZones(container, user);
                };
            });
        }
    }

    // 3.3.c: Zone Comparison
    async function renderZoneComparison(container, fromDate = UI.daysAgoISO(365), toDate = UI.todayISO()) {
        const res = await UI.api(`/api/admin/insights/zones?from_date=${encodeURIComponent(fromDate)}&to_date=${encodeURIComponent(toDate)}`);
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; UI.toast(res.message, 'error'); return; }
        const rows = res.data.comparisons;

        const totalPeriodOrders = rows.reduce((s, r) => s + Number(r.number_of_orders || 0), 0);
        const sorted = [...rows].sort((a, b) =>
            (b.platform_commission - a.platform_commission) || (b.business_count - a.business_count)
        );
        const strongest = sorted[0];
        const weakest = sorted[sorted.length - 1];

        container.innerHTML = `
            <div class="card mb-2">
                <div class="flex-between">
                    <div>
                        <h2 class="card-title">Zone Comparison</h2>
                        <p class="card-subtitle">Compare active businesses, period order volume & commission, and overall zone delivery speed.</p>
                    </div>
                    <form id="zc-filter" class="flex" style="flex-wrap:wrap;">
                        <input type="date" name="from_date" value="${fromDate}" class="btn btn-outline btn-sm" />
                        <span>to</span>
                        <input type="date" name="to_date" value="${toDate}" class="btn btn-outline btn-sm" />
                        <button type="submit" class="btn btn-primary btn-sm">Apply</button>
                    </form>
                </div>
                <div class="chip-row mt-2" id="zc-presets">
                    <button type="button" class="chip" data-zfrom="2026-09-01" data-zto="2026-09-30">📅 Sep 2026 (Seed)</button>
                    <button type="button" class="chip" data-zfrom="${UI.daysAgoISO(30)}" data-zto="${UI.todayISO()}">Last 30 Days</button>
                    <button type="button" class="chip" data-zfrom="${UI.daysAgoISO(365)}" data-zto="${UI.todayISO()}">Last 365 Days</button>
                    <button type="button" class="chip" data-zfrom="2020-01-01" data-zto="${UI.todayISO()}">All Time</button>
                </div>
            </div>

            ${rows.length >= 2 && totalPeriodOrders > 0 ? `
                <div class="grid grid-2 mb-2">
                    <div class="alert alert-success" style="margin:0;">
                        <div><strong>🏆 Strongest Zone: ${UI.escapeHtml(strongest.zone_name)}</strong><br/>${strongest.number_of_orders} orders in period • ${UI.fmtMoney(strongest.platform_commission)} commission</div>
                    </div>
                    <div class="alert alert-warning" style="margin:0;">
                        <div><strong>⚠️ Needs Attention: ${UI.escapeHtml(weakest.zone_name)}</strong><br/>${weakest.number_of_orders} orders in period • ${weakest.business_count} active businesses</div>
                    </div>
                </div>
            ` : totalPeriodOrders === 0 ? `
                <div class="alert alert-info mb-2">No orders were placed in the selected date range (${UI.fmtDate(fromDate)} – ${UI.fmtDate(toDate)}). Widen the date range to compare order volume and commission.</div>
            ` : ''}

            <div class="card mb-2">
                <div class="flex-between mb-2">
                    <div>
                        <h3 class="card-title">🗺️ Interactive Cairo Dispatch Network</h3>
                        <p class="card-subtitle">Click any zone node to inspect active stores, period volume, commission, and delivery speed.</p>
                    </div>
                </div>
                <div id="zc-cairo-map"></div>
            </div>

            <div class="card mb-2">
                <div class="chart-box"><canvas id="zc-chart"></canvas></div>
            </div>

            <div class="card">
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Zone</th><th>Active Businesses</th><th>Orders (Period)</th><th>Avg Order Total</th><th>Commission (Period)</th><th>Deliveries (All-Time)</th><th>Avg Speed (All-Time)</th></tr></thead>
                        <tbody>
                            ${rows.map(r => `
                                <tr data-zone-row="${UI.escapeHtml(r.zone_name)}">
                                    <td><strong>${UI.escapeHtml(r.zone_name)}</strong></td>
                                    <td>${r.business_count}</td>
                                    <td>${r.number_of_orders}</td>
                                    <td>${UI.fmtMoney(r.avg_order_total)}</td>
                                    <td><strong>${UI.fmtMoney(r.platform_commission)}</strong></td>
                                    <td>${r.delivery_count}</td>
                                    <td>${r.avg_tracking_time != null ? `${r.avg_tracking_time} min` : '—'}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        container.querySelector('#zc-filter').onsubmit = (e) => {
            e.preventDefault();
            const f = e.target.from_date.value;
            const t = e.target.to_date.value;
            if (f && t && f > t) { UI.toast('Start date must be on or before end date.', 'warning'); return; }
            renderZoneComparison(container, f, t);
        };
        container.querySelectorAll('#zc-presets [data-zfrom]').forEach(btn => {
            btn.onclick = () => renderZoneComparison(container, btn.dataset.zfrom, btn.dataset.zto);
        });

        if (window.Chart && rows.length) {
            const ctx = document.getElementById('zc-chart').getContext('2d');
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            activeCharts.push(new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: rows.map(r => r.zone_name),
                    datasets: [
                        { label: 'Orders (Period)', data: rows.map(r => r.number_of_orders), backgroundColor: isDark ? '#d6d3d1' : '#3f3f46', borderRadius: 6 },
                        { label: 'Commission (EGP)', data: rows.map(r => r.platform_commission), backgroundColor: isDark ? '#f59e0b' : '#991b1b', borderRadius: 6 }
                    ]
                },
                options: UI.chartOptions()
            }));
        }
        window.Showcase?.renderCairoMap(container.querySelector('#zc-cairo-map'), {
            zones: rows,
            mode: 'admin',
            onSelectZone: (z) => {
                container.querySelectorAll('tr[data-zone-row]').forEach(tr => {
                    const match = tr.getAttribute('data-zone-row') === z.zone_name;
                    tr.classList.toggle('yd-zone-highlight', match);
                    if (match) tr.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                });
            }
        });
    }

    // 3.3.d: Daily Revenue Report
    async function renderDailyRevenue(container, reportDate = UI.todayISO()) {
        const res = await UI.api(`/api/admin/insights/revenue?report_date=${encodeURIComponent(reportDate)}`);
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; UI.toast(res.message, 'error'); return; }
        const rows = res.data.rows;
        const totGross = rows.reduce((s, r) => s + Number(r.gross_sales || 0), 0);
        const totFees = rows.reduce((s, r) => s + Number(r.delivery_fees || 0), 0);
        const totComm = rows.reduce((s, r) => s + Number(r.platform_commission || 0), 0);

        container.innerHTML = `
            <div class="card mb-2">
                <div class="flex-between">
                    <div>
                        <h2 class="card-title">Daily Revenue Breakdown</h2>
                        <p class="card-subtitle">Where did the money come from on ${UI.fmtDate(reportDate)}, and how much did the platform earn?</p>
                    </div>
                    <form id="rev-filter" class="flex" style="flex-wrap:wrap;">
                        <input type="date" name="report_date" value="${reportDate}" class="btn btn-outline btn-sm" />
                        <button type="submit" class="btn btn-primary btn-sm">Load Date</button>
                    </form>
                </div>
                <div class="chip-row mt-2" id="rev-presets">
                    <button type="button" class="chip ${reportDate === UI.todayISO() ? 'active' : ''}" data-rdate="${UI.todayISO()}">Today</button>
                    <button type="button" class="chip ${reportDate === '2026-09-01' ? 'active' : ''}" data-rdate="2026-09-01">📅 Sep 1 (Seed)</button>
                    <button type="button" class="chip ${reportDate === '2026-09-02' ? 'active' : ''}" data-rdate="2026-09-02">📅 Sep 2 (Seed)</button>
                    <button type="button" class="chip ${reportDate === '2026-09-15' ? 'active' : ''}" data-rdate="2026-09-15">📅 Sep 15 (Seed)</button>
                    <button type="button" class="chip ${reportDate === '2026-09-21' ? 'active' : ''}" data-rdate="2026-09-21">📅 Sep 21 (Seed)</button>
                </div>
            </div>

            <div class="grid grid-3 mb-2">
                <div class="kpi-card"><span class="kpi-label">Gross Sales</span><span class="kpi-value">${UI.fmtMoney(totGross)}</span></div>
                <div class="kpi-card"><span class="kpi-label">Delivery Fees</span><span class="kpi-value">${UI.fmtMoney(totFees)}</span></div>
                <div class="kpi-card"><span class="kpi-label">Platform Commission (10%)</span><span class="kpi-value" style="color:var(--success);">${UI.fmtMoney(totComm)}</span></div>
            </div>

            ${rows.length > 0 ? `
                <div class="card mb-2">
                    <h3 class="card-title mb-2">Revenue Mix by Zone & Business Type</h3>
                    <div class="chart-box"><canvas id="rev-chart"></canvas></div>
                </div>
            ` : ''}

            <div class="card">
                ${rows.length === 0 ? `<div class="empty-state">No non-cancelled suborders recorded on ${UI.fmtDate(reportDate)}. Try choosing another date (e.g. 2026-09-01).</div>` : `
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Zone</th><th>Business Type</th><th>Suborders</th><th>Gross Sales</th><th>Delivery Fees</th><th>Platform Commission</th></tr></thead>
                            <tbody>
                                ${rows.map(r => `
                                    <tr>
                                        <td><strong>${UI.escapeHtml(r.zone_name)}</strong></td>
                                        <td><span class="badge badge-info">${UI.escapeHtml(r.business_type)}</span></td>
                                        <td>${r.number_of_suborders}</td>
                                        <td>${UI.fmtMoney(r.gross_sales)}</td>
                                        <td>${UI.fmtMoney(r.delivery_fees)}</td>
                                        <td><strong>${UI.fmtMoney(r.platform_commission)}</strong></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            </div>
        `;
        container.querySelector('#rev-filter').onsubmit = (e) => {
            e.preventDefault();
            renderDailyRevenue(container, e.target.report_date.value);
        };
        container.querySelectorAll('#rev-presets [data-rdate]').forEach(btn => {
            btn.onclick = () => renderDailyRevenue(container, btn.dataset.rdate);
        });
        if (window.Chart && rows.length) {
            const ctx = document.getElementById('rev-chart').getContext('2d');
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            activeCharts.push(new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: rows.map(r => `${r.zone_name} (${r.business_type})`),
                    datasets: [
                        { label: 'Gross Sales (EGP)', data: rows.map(r => Number(r.gross_sales || 0)), backgroundColor: isDark ? '#f59e0b' : '#991b1b', borderRadius: 6 },
                        { label: 'Delivery Fees (EGP)', data: rows.map(r => Number(r.delivery_fees || 0)), backgroundColor: isDark ? '#d6d3d1' : '#3f3f46', borderRadius: 6 },
                        { label: 'Platform Commission (EGP)', data: rows.map(r => Number(r.platform_commission || 0)), backgroundColor: isDark ? '#14b8a6' : '#0f766e', borderRadius: 6 }
                    ]
                },
                options: UI.chartOptions()
            }));
        }
        window.Showcase?.animateKpis(container);
    }

    // 3.3.e: Riders Insights
    async function renderRiderInsights(container, fromDate = UI.daysAgoISO(365), toDate = UI.todayISO()) {
        const res = await UI.api(`/api/admin/insights/riders?from_date=${encodeURIComponent(fromDate)}&to_date=${encodeURIComponent(toDate)}`);
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; UI.toast(res.message, 'error'); return; }
        const { topRiders, allRiders } = res.data;

        container.innerHTML = `
            <div class="card mb-2">
                <div class="flex-between">
                    <div>
                        <h2 class="card-title">Rider Performance & Leaderboard</h2>
                        <p class="card-subtitle">Top 5 riders in the selected period and overall fleet performance.</p>
                    </div>
                    <form id="ri-filter" class="flex" style="flex-wrap:wrap;">
                        <input type="date" name="from_date" value="${fromDate}" class="btn btn-outline btn-sm" />
                        <span>to</span>
                        <input type="date" name="to_date" value="${toDate}" class="btn btn-outline btn-sm" />
                        <button type="submit" class="btn btn-primary btn-sm">Apply</button>
                    </form>
                </div>
                <div class="chip-row mt-2" id="ri-presets">
                    <button type="button" class="chip" data-rifrom="2026-09-01" data-rito="2026-09-30">📅 Sep 2026 (Seed)</button>
                    <button type="button" class="chip" data-rifrom="${UI.daysAgoISO(30)}" data-rito="${UI.todayISO()}">Last 30 Days</button>
                    <button type="button" class="chip" data-rifrom="${UI.daysAgoISO(365)}" data-rito="${UI.todayISO()}">Last 365 Days</button>
                    <button type="button" class="chip" data-rifrom="2020-01-01" data-rito="${UI.todayISO()}">All Time</button>
                </div>
            </div>

            ${allRiders.length ? `
                <div class="card mb-2">
                    <h3 class="card-title mb-2">Fleet Completed Deliveries Distribution</h3>
                    <div class="chart-box" style="height:220px;"><canvas id="ri-chart"></canvas></div>
                </div>
            ` : ''}

            <div class="grid-tables-2">
                <div class="card">
                    <h3 class="card-title mb-2">🏆 Top Riders (Selected Period)</h3>
                    ${topRiders.length === 0 ? `<div class="empty-state">No completed deliveries in this date range.</div>` : `
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>Rank</th><th>Rider</th><th>Completed Deliveries</th></tr></thead>
                                <tbody>
                                    ${topRiders.map(r => `
                                        <tr>
                                            <td><span class="badge badge-success">#${r.rider_rank}</span></td>
                                            <td><strong>${UI.escapeHtml(r.rider_name)}</strong></td>
                                            <td><strong>${r.completed_delivery_count}</strong></td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>

                <div class="card">
                    <h3 class="card-title mb-2">All Riders Summary (All-Time)</h3>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Rider</th><th>Zone</th><th>Completed</th><th>Avg Rating</th><th>Status</th></tr></thead>
                            <tbody>
                                ${allRiders.map(r => {
                                    const fallingBehind = r.completed_deliveries === 0 || (r.avg_rating !== null && Number(r.avg_rating) < 3.5);
                                    const rFmt = UI.fmtRating(r.avg_rating);
                                    return `
                                        <tr>
                                            <td><strong>${UI.escapeHtml(r.rider_name)}</strong></td>
                                            <td>${UI.escapeHtml(r.zone_name)}</td>
                                            <td>${r.completed_deliveries}</td>
                                            <td>${rFmt != null ? `${rFmt} ★` : 'No ratings'}</td>
                                            <td>${fallingBehind ? '<span class="badge badge-warning">Needs Support</span>' : '<span class="badge badge-success">Strong</span>'}</td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
        container.querySelector('#ri-filter').onsubmit = (e) => {
            e.preventDefault();
            const f = e.target.from_date.value;
            const t = e.target.to_date.value;
            if (f && t && f > t) { UI.toast('Start date must be on or before end date.', 'warning'); return; }
            renderRiderInsights(container, f, t);
        };
        container.querySelectorAll('#ri-presets [data-rifrom]').forEach(btn => {
            btn.onclick = () => renderRiderInsights(container, btn.dataset.rifrom, btn.dataset.rito);
        });
        if (window.Chart && allRiders.length) {
            const ctx = document.getElementById('ri-chart').getContext('2d');
            activeCharts.push(new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: allRiders.map(r => `${r.rider_name} (${r.zone_name})`),
                    datasets: [{
                        label: 'Completed Deliveries',
                        data: allRiders.map(r => Number(r.completed_deliveries || 0)),
                        backgroundColor: allRiders.map(r => {
                            const falling = r.completed_deliveries === 0 || (r.avg_rating !== null && Number(r.avg_rating) < 3.5);
                            return falling ? '#b45309' : '#059669';
                        }),
                        borderRadius: 6
                    }]
                },
                options: UI.chartOptions({ indexAxis: 'y', legend: false })
            }));
        }
    }

    // Super Admin Demo Tools: Live Milestone 3 Self-Test Runner & Clean Seed Reset
    async function renderDemoTools(container, user) {
        if (user.adminRole !== 'Super Admin') {
            container.innerHTML = `<div class="alert alert-danger">Only Super Admins can access Demo & Self-Test tools.</div>`;
            return;
        }
        container.innerHTML = `
            <div class="grid grid-2" style="align-items:start;">
                <div class="card">
                    <h2 class="card-title mb-1">🧪 Milestone 3 Live Self-Test Runner</h2>
                    <p class="card-subtitle mb-2">Runs non-destructive checks across all Milestone 2 & 3 views, functions, login validation, Zone Admin scope, masked cards, and helpers.</p>
                    <button class="btn btn-primary" id="btn-run-selftest">▶ Run All Checks Now</button>
                    <div id="selftest-output" class="mt-2"></div>
                </div>

                <div class="card">
                    <h2 class="card-title mb-1">🔄 Reset Demo Seed Data</h2>
                    <p class="card-subtitle mb-2">Restore <code>LocalDeliveryMarketplace_Team_78</code> back to the exact original Milestone 2 <code>seed_data.sql</code> state after testing orders, suspensions, or blacklists.</p>
                    <div class="alert alert-warning" style="font-size:0.84rem;">
                        Uses official Milestone 2 procedures <code>dropAllTables</code> and <code>createAllTables</code>, then re-inserts <code>seed_data.sql</code>.
                    </div>
                    <button class="btn btn-danger mt-1" id="btn-reset-seed">⚠️ Reset Database to Seed Data</button>
                </div>
            </div>
        `;

        container.querySelector('#btn-run-selftest').onclick = async () => {
            const btn = container.querySelector('#btn-run-selftest');
            const out = container.querySelector('#selftest-output');
            btn.disabled = true;
            btn.textContent = 'Running checks...';
            out.innerHTML = `<div class="text-muted">Querying SQL Server...</div>`;
            const r = await UI.api('/api/admin/dev/self-test', { method: 'POST' });
            btn.disabled = false;
            btn.textContent = '▶ Run All Checks Now';
            if (!r.ok) {
                out.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(r.message)}</div>`;
                return;
            }
            const { passed, total, checks } = r.data;
            out.innerHTML = `
                <div class="alert ${passed === total ? 'alert-success' : 'alert-danger'} mb-2">
                    <strong>${passed === total ? '✓ All Checks Passed' : '⚠️ Some Checks Failed'}: ${passed} / ${total}</strong>
                </div>
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Section</th><th>Check</th><th>Result</th><th>Details</th></tr></thead>
                        <tbody>
                            ${checks.map(c => `
                                <tr>
                                    <td><span class="badge badge-neutral">${UI.escapeHtml(c.section)}</span></td>
                                    <td><strong>${UI.escapeHtml(c.name)}</strong></td>
                                    <td>${c.ok ? `<span class="badge badge-success">PASS (${c.ms}ms)</span>` : `<span class="badge badge-danger">FAIL</span>`}</td>
                                    <td class="text-muted" style="font-size:0.82rem;">${UI.escapeHtml(c.detail)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        };

        container.querySelector('#btn-reset-seed').onclick = async () => {
            const ok = await UI.confirm({
                title: 'Reset Database to Original Seed Data?',
                message: 'Are you sure you want to wipe all test orders, registrations, and changes and restore seed_data.sql?',
                consequences: 'This cannot be undone. All tables will be dropped, recreated via createAllTables, and re-populated with the exact original Milestone 2 seed_data.sql rows.',
                confirmText: 'Yes, Reset Seed Data',
                danger: true
            });
            if (!ok) return;
            const btn = container.querySelector('#btn-reset-seed');
            btn.disabled = true;
            btn.textContent = 'Resetting...';
            const r = await UI.api('/api/admin/dev/reset-seed', { method: 'POST' });
            if (r.ok) { Object.keys(localStorage).forEach(k => { if (k.startsWith('yd_courier_attempt_v1_')) localStorage.removeItem(k); }); }
            btn.disabled = false;
            btn.textContent = '⚠️ Reset Database to Seed Data';
            UI.toast(r.message, r.ok ? 'success' : 'error');
        };
    }

    // 3.3.f: Market Insights
    async function renderMarketInsights(container) {
        const res = await UI.api('/api/admin/insights/market');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; UI.toast(res.message, 'error'); return; }
        const { topProducts, businessRatings } = res.data;
        const maxUnits = topProducts.reduce((m, p) => Math.max(m, Number(p.units_sold || 0)), 0) || 1;

        container.innerHTML = `
            <div class="grid-tables-2">
                <div class="card">
                    <h3 class="card-title mb-2">🔥 Top 10 Selling Products</h3>
                    ${topProducts.length === 0 ? `<div class="empty-state">No product sales recorded yet.</div>` : `
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>Product</th><th>Business</th><th>Units Sold</th><th>Revenue</th></tr></thead>
                                <tbody>
                                    ${topProducts.map(p => {
                                        const sharePct = Math.round((Number(p.units_sold || 0) / maxUnits) * 100);
                                        return `
                                            <tr>
                                                <td>
                                                    <strong>${UI.escapeHtml(p.product_name)}</strong>
                                                    <div class="mini-bar-track"><div class="mini-bar-fill" style="width:${sharePct}%;"></div></div>
                                                </td>
                                                <td>${UI.escapeHtml(p.business_name)} <span class="text-muted">(${UI.escapeHtml(p.business_type)})</span></td>
                                                <td>${p.units_sold}</td>
                                                <td><strong>${UI.fmtMoney(p.total_revenue)}</strong></td>
                                            </tr>
                                        `;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>

                <div class="card">
                    <h3 class="card-title mb-2">⭐ Business Ratings Overview</h3>
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Business</th><th>Avg Rating</th><th>Reviews</th><th>Sentiment</th></tr></thead>
                            <tbody>
                                ${businessRatings.map(b => {
                                    const avgFmt = UI.fmtRating(b.avg_rating);
                                    const avg = avgFmt != null ? Number(avgFmt) : null;
                                    const tag = avg === null ? '<span class="badge badge-neutral">Unrated</span>'
                                        : avg >= 4.2 ? '<span class="badge badge-success">Customer Favorite</span>'
                                        : avg < 3.0 ? '<span class="badge badge-danger">Low Rated</span>'
                                        : '<span class="badge badge-info">Average</span>';
                                    return `
                                        <tr>
                                            <td><strong>${UI.escapeHtml(b.business_name)}</strong></td>
                                            <td>${avgFmt != null ? `${avgFmt} ★` : '—'}</td>
                                            <td>${b.ratings_count}</td>
                                            <td>${tag}</td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
    }

    return { getNavItems, renderPage };
})();
