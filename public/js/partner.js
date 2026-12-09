window.PartnerView = (function () {
    let activeCharts = [];
    function clearCharts() { activeCharts.forEach(c => { try { c.destroy(); } catch (_) {} }); activeCharts = []; }

    function getNavItems() {
        return [
            { section: 'My Store' },
            { id: 'business', label: 'Business Profile', icon: '🏪' },
            { id: 'products', label: 'Products & Promos', icon: '📦' },
            { id: 'performance', label: 'Sales & Feedback', icon: '📊' }
        ];
    }

    async function renderPage(pageId, container) {
        clearCharts();
        container.innerHTML = `<div class="boot-loader" style="height:40vh;"><div class="spinner"></div><p>Loading...</p></div>`;
        if (pageId === 'products') return renderProducts(container);
        if (pageId === 'performance') return renderPerformance(container);
        return renderBusiness(container);
    }

    // 3.4.b: Business status, register/re-register, update info
    async function renderBusiness(container) {
        const res = await UI.api('/api/partner/business');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const { business, phones, zones } = res.data;
        const zoneOpts = zones.map(z => `<option value="${z.zone_id}" ${business && business.zone_id === z.zone_id ? 'selected' : ''}>${UI.escapeHtml(z.zone_name)}</option>`).join('');

        // Show registration form if no business yet OR if Rejected
        if (!business || business.status === 'Rejected') {
            container.innerHTML = `
                ${business && business.status === 'Rejected' ? `
                    <div class="alert alert-danger">
                        <span>✕</span>
                        <div><strong>Your previous business application ("${UI.escapeHtml(business.business_name)}") was Rejected.</strong><br/>You can update the details below and re-submit for approval.</div>
                    </div>
                ` : `
                    <div class="alert alert-info">
                        <span>🏪</span>
                        <div><strong>Register Your Business:</strong> Submit your restaurant or pharmacy details to go live on YallaDrop once approved by an Admin.</div>
                    </div>
                `}

                <div class="card">
                    <h2 class="card-title mb-2">${business ? 'Re-Submit Business Application' : 'Register Your Business'}</h2>
                    <form id="reg-biz-form" class="form-grid">
                        <div class="form-row-2">
                            <div class="field"><label>Business Name *</label><input name="name" required maxlength="100" value="${UI.escapeHtml(business ? business.business_name : '')}" /></div>
                            <div class="field">
                                <label>Zone *</label>
                                <select name="zone_id" required><option value="">-- Select Zone --</option>${zoneOpts}</select>
                            </div>
                        </div>
                        <div class="field"><label>Description</label><textarea name="description" rows="2" maxlength="255">${UI.escapeHtml(business ? business.description : '')}</textarea></div>
                        <div class="form-row-3">
                            <div class="field"><label>Opening Hour *</label><input name="opening_hour" type="time" required value="${business ? business.opening_hour : '09:00'}" /></div>
                            <div class="field"><label>Closing Hour *</label><input name="closing_hour" type="time" required value="${business ? business.closing_hour : '23:00'}" /></div>
                            <div class="field"><label>Expected Delivery (min) *</label><input name="expected_delivery_time" type="number" min="1" required value="${business ? business.expected_delivery_time : 35}" /></div>
                        </div>
                        <div class="form-row-2">
                            <div class="field"><label>Business Phone (11 digits)</label><input name="phone" maxlength="20" inputmode="numeric" placeholder="01012345678" /></div>
                            <div class="field"><label>Website URL</label><input name="link_website" maxlength="255" placeholder="https://..." value="${UI.escapeHtml(business ? business.link_website : '')}" /></div>
                        </div>
                        <div class="form-row-3">
                            <div class="field">
                                <label>Business Type *</label>
                                <select name="business_type" id="biz-type-sel" required>
                                    <option value="Restaurant" ${!business || business.business_type === 'Restaurant' ? 'selected' : ''}>Restaurant</option>
                                    <option value="Pharmacy" ${business && business.business_type === 'Pharmacy' ? 'selected' : ''}>Pharmacy</option>
                                </select>
                            </div>
                            <div class="field" id="f-cuisine"><label>Cuisine Type *</label><input name="cuisine_type" maxlength="50" placeholder="e.g. Egyptian, Italian" value="${UI.escapeHtml(business ? business.cuisine_type : '')}" /></div>
                            <div class="field" id="f-foodcat"><label>Food Category *</label><input name="food_category" maxlength="50" placeholder="e.g. Fast Food, Grill" value="${UI.escapeHtml(business ? business.food_category : '')}" /></div>
                            <div class="field hidden" id="f-pharm"><label>Pharmacy Type *</label><input name="pharmacy_type" maxlength="50" placeholder="e.g. Retail, 24/7 Chain" value="${UI.escapeHtml(business ? business.pharmacy_type : '')}" /></div>
                        </div>
                        <button type="submit" class="btn btn-primary">Submit for Approval</button>
                    </form>
                </div>
            `;

            const typeSel = container.querySelector('#biz-type-sel');
            const toggleTypeFields = () => {
                const isRest = typeSel.value === 'Restaurant';
                const fCuisine = container.querySelector('#f-cuisine');
                const fFoodCat = container.querySelector('#f-foodcat');
                const fPharm = container.querySelector('#f-pharm');
                fCuisine.classList.toggle('hidden', !isRest);
                fFoodCat.classList.toggle('hidden', !isRest);
                fPharm.classList.toggle('hidden', isRest);
                fCuisine.querySelector('input').required = isRest;
                fFoodCat.querySelector('input').required = isRest;
                fPharm.querySelector('input').required = !isRest;
            };
            typeSel.onchange = toggleTypeFields;
            toggleTypeFields();

            container.querySelector('#reg-biz-form').onsubmit = async (e) => {
                e.preventDefault();
                const body = Object.fromEntries(new FormData(e.target).entries());
                if (body.phone && !UI.validatePhone(body.phone)) { UI.toast('Phone number must be exactly 11 digits.', 'warning'); return; }
                if (body.business_type === 'Restaurant' && (!body.cuisine_type?.trim() || !body.food_category?.trim())) {
                    UI.toast('Please enter both Cuisine Type and Food Category for a Restaurant.', 'warning');
                    return;
                }
                if (body.business_type === 'Pharmacy' && !body.pharmacy_type?.trim()) {
                    UI.toast('Please enter the Pharmacy Type.', 'warning');
                    return;
                }
                const r = await UI.api('/api/partner/business/register', { method: 'POST', body });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderBusiness(container);
            };
            return;
        }

        // Existing business (Pending, Active, or Suspended)
        const banner = business.status === 'Pending'
            ? `<div class="alert alert-warning"><span>⏳</span><div><strong>Status: Pending Approval.</strong> An admin is reviewing your business. You can still prepare your products in advance!</div></div>`
            : business.status === 'Suspended'
                ? `<div class="alert alert-danger"><span>🚫</span><div><strong>Status: Suspended.</strong> Reason: ${UI.escapeHtml(business.suspension_reason || 'Contact support for details.')}</div></div>`
                : `<div class="alert alert-success"><span>✓</span><div><strong>Status: Active!</strong> Your business is live and visible to customers in <strong>${UI.escapeHtml(business.zone_name)}</strong>.</div></div>`;

        const websiteSafe = UI.safeUrl(business.link_website);

        container.innerHTML = `
            ${banner}
            <div class="grid grid-2">
                <div class="card">
                    <div class="flex-between mb-2">
                        <div>
                            <h2 class="card-title">${UI.escapeHtml(business.business_name)}</h2>
                            <p class="card-subtitle">${UI.escapeHtml(business.business_type)} • ${UI.escapeHtml(business.zone_name)}</p>
                        </div>
                        ${UI.statusBadge(business.status)}
                    </div>
                    <p class="mb-2">${UI.escapeHtml(business.description || 'No description provided.')}</p>
                    <div class="grid grid-2" style="gap:10px; font-size:0.88rem;">
                        <div><span class="text-muted">Hours:</span><br/><strong>${UI.escapeHtml(business.opening_hour)} – ${UI.escapeHtml(business.closing_hour)}</strong></div>
                        <div><span class="text-muted">Expected Delivery:</span><br/><strong>${business.expected_delivery_time} min</strong></div>
                        <div><span class="text-muted">Details:</span><br/><strong>${business.business_type === 'Restaurant' ? `${UI.escapeHtml(business.cuisine_type)} / ${UI.escapeHtml(business.food_category)}` : UI.escapeHtml(business.pharmacy_type)}</strong></div>
                        <div><span class="text-muted">Website:</span><br/><strong>${websiteSafe ? `<a href="${UI.escapeHtml(websiteSafe)}" target="_blank" rel="noopener noreferrer" style="color:var(--primary);">${UI.escapeHtml(business.link_website)}</a>` : '—'}</strong></div>
                    </div>
                    <div class="mt-2">
                        <span class="text-muted">Phone Numbers:</span>
                        <div class="chip-row mt-1">
                            ${phones.length ? phones.map(p => `<span class="badge badge-neutral">📞 ${UI.escapeHtml(p)}</span>`).join('') : '<span class="text-muted">None listed</span>'}
                        </div>
                    </div>
                </div>

                <div class="card">
                    <h3 class="card-title mb-2">Update Hours, Website & Add Phone</h3>
                    <form id="upd-biz-form" class="form-grid">
                        <div class="form-row-2">
                            <div class="field"><label>Opening Hour</label><input name="opening_hour" type="time" value="${business.opening_hour}" /></div>
                            <div class="field"><label>Closing Hour</label><input name="closing_hour" type="time" value="${business.closing_hour}" /></div>
                        </div>
                        <div class="field"><label>Website URL</label><input name="link_website" maxlength="255" value="${UI.escapeHtml(business.link_website || '')}" /></div>
                        <div class="field"><label>Add New Phone Number (11 digits, optional)</label><input name="phone" maxlength="20" inputmode="numeric" placeholder="Leave blank if not adding a new phone" /></div>
                        <button type="submit" class="btn btn-primary">Save Changes</button>
                    </form>
                </div>
            </div>
        `;

        container.querySelector('#upd-biz-form').onsubmit = async (e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.target).entries());
            if (body.phone && !UI.validatePhone(body.phone)) { UI.toast('Phone number must be 11 digits.', 'warning'); return; }
            const r = await UI.api('/api/partner/business/info', { method: 'PUT', body });
            UI.toast(r.message, r.ok ? 'success' : 'error');
            if (r.ok) renderBusiness(container);
        };
    }

    // 3.4.c: Product Management
    async function renderProducts(container) {
        const res = await UI.api('/api/partner/products');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const { business, products } = res.data;

        if (!business) {
            container.innerHTML = `<div class="empty-state">Register your business first before adding products. <br/><button class="btn btn-primary mt-2" onclick="App.navigate('business')">Go to Business Profile</button></div>`;
            return;
        }

        const isSuspended = business.status === 'Suspended';

        container.innerHTML = `
            ${isSuspended ? `<div class="alert alert-danger">Your business is Suspended (${UI.escapeHtml(business.suspension_reason || 'policy violation')}). Adding, editing, or reactivating products is disabled until reinstated by a Super Admin.</div>` : ''}
            <div class="card">
                <div class="card-header">
                    <div>
                        <h2 class="card-title">My Products (${products.length})</h2>
                        <p class="card-subtitle">Add or edit items, toggle availability, and manage promotional discounts (up to 50%).</p>
                    </div>
                    <button class="btn btn-primary" id="btn-add-prod" ${isSuspended ? 'disabled' : ''}>+ Add Product</button>
                </div>
                ${products.length === 0 ? `<div class="empty-state">No products yet. Click "+ Add Product" to build your catalog!</div>` : `
                    <div class="table-wrap">
                        <table>
                            <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Discount</th><th>Final Price</th><th>Status</th><th class="text-right">Actions</th></tr></thead>
                            <tbody>
                                ${products.map(p => `
                                    <tr>
                                        <td>
                                            <strong>${UI.escapeHtml(p.product_name)}</strong>
                                            ${p.description ? `<div class="text-muted" style="font-size:0.78rem;">${UI.escapeHtml(p.description)}</div>` : ''}
                                        </td>
                                        <td><span class="badge badge-neutral">${UI.escapeHtml(p.category)}</span></td>
                                        <td>${UI.fmtMoney(p.price)}</td>
                                        <td>${Number(p.discount_amount) > 0 ? `<span class="badge badge-warning">-${UI.fmtMoney(p.discount_amount)}</span>` : '—'}</td>
                                        <td><strong>${UI.fmtMoney(p.final_price)}</strong></td>
                                        <td>${UI.statusBadge(p.is_available ? 'Active' : 'Offline')}</td>
                                        <td class="text-right">
                                            <button class="btn btn-outline btn-sm" data-edit="${p.product_id}" ${isSuspended ? 'disabled' : ''}>Edit</button>
                                            <button class="btn btn-outline btn-sm" data-promo="${p.product_id}">Promo</button>
                                            <button class="btn ${p.is_available ? 'btn-danger' : 'btn-success'} btn-sm" data-toggle="${p.product_id}" data-avail="${p.is_available ? 0 : 1}" ${!p.is_available && isSuspended ? 'disabled' : ''}>
                                                ${p.is_available ? 'Deactivate' : 'Reactivate'}
                                            </button>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            </div>
        `;

        function openProductModal(prod = null) {
            UI.modal({
                title: prod ? `Edit "${prod.product_name}"` : 'Add New Product',
                bodyHtml: `
                    <form id="prod-modal-form" class="form-grid">
                        <div class="field"><label>Product Name *</label><input name="name" required maxlength="100" value="${UI.escapeHtml(prod ? prod.product_name : '')}" /></div>
                        <div class="field"><label>Description</label><textarea name="description" rows="2" maxlength="255">${UI.escapeHtml(prod ? prod.description : '')}</textarea></div>
                        <div class="form-row-2">
                            <div class="field"><label>Category *</label><input name="category" required maxlength="50" placeholder="e.g. Burgers, Painkillers" value="${UI.escapeHtml(prod ? prod.category : '')}" /></div>
                            <div class="field"><label>Price (EGP) *</label><input name="price" type="number" step="0.01" min="0.01" required value="${prod ? prod.price : ''}" /></div>
                        </div>
                        <div class="field">
                            <label>Availability</label>
                            <select name="is_available">
                                <option value="1" ${!prod || prod.is_available ? 'selected' : ''}>Available</option>
                                <option value="0" ${prod && !prod.is_available ? 'selected' : ''}>Unavailable</option>
                            </select>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
                            <button type="submit" class="btn btn-primary">${prod ? 'Save Changes' : 'Add Product'}</button>
                        </div>
                    </form>
                `,
                onMount: (root) => {
                    root.querySelector('#prod-modal-form').onsubmit = async (e) => {
                        e.preventDefault();
                        const body = Object.fromEntries(new FormData(e.target).entries());
                        if (prod) body.product_id = prod.product_id;
                        const r = await UI.api('/api/partner/products', { method: 'POST', body });
                        UI.toast(r.message, r.ok ? 'success' : 'error');
                        if (r.ok) { UI.closeModal(); renderProducts(container); }
                    };
                }
            });
        }

        container.querySelector('#btn-add-prod').onclick = () => openProductModal(null);
        container.querySelectorAll('[data-edit]').forEach(btn => {
            btn.onclick = () => openProductModal(products.find(p => p.product_id == btn.dataset.edit));
        });
        container.querySelectorAll('[data-toggle]').forEach(btn => {
            btn.onclick = async () => {
                const r = await UI.api(`/api/partner/products/${btn.dataset.toggle}/status`, {
                    method: 'PUT',
                    body: { is_available: Number(btn.dataset.avail) }
                });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderProducts(container);
            };
        });
        container.querySelectorAll('[data-promo]').forEach(btn => {
            btn.onclick = () => {
                const p = products.find(x => x.product_id == btn.dataset.promo);
                const maxDisc = (Number(p.price) * 0.5).toFixed(2);
                UI.modal({
                    title: `Set Promotion — ${p.product_name}`,
                    bodyHtml: `
                        <p class="text-muted mb-2">Regular price: <strong>${UI.fmtMoney(p.price)}</strong> • Maximum allowed discount (50%): <strong>${UI.fmtMoney(maxDisc)}</strong>. Enter 0 to remove discount.</p>
                        <form id="promo-form" class="form-grid">
                            <div class="field"><label>Discount Amount (EGP)</label><input name="discount_amount" type="number" step="0.01" min="0" max="${maxDisc}" required value="${p.discount_amount}" /></div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
                                <button type="submit" class="btn btn-primary">Save Promotion</button>
                            </div>
                        </form>
                    `,
                    onMount: (root) => {
                        root.querySelector('#promo-form').onsubmit = async (e) => {
                            e.preventDefault();
                            const discount_amount = e.target.discount_amount.value;
                            const r = await UI.api(`/api/partner/products/${p.product_id}/promotion`, { method: 'PUT', body: { discount_amount } });
                            UI.toast(r.message, r.ok ? 'success' : 'error');
                            if (r.ok) { UI.closeModal(); renderProducts(container); }
                        };
                    }
                });
            };
        });
    }

    // 3.4.d: Partner Sales & Feedback Performance
    async function renderPerformance(container, fromDate = UI.daysAgoISO(365), toDate = UI.todayISO()) {
        const res = await UI.api(`/api/partner/performance?from_date=${encodeURIComponent(fromDate)}&to_date=${encodeURIComponent(toDate)}`);
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; UI.toast(res.message, 'error'); return; }
        const { business, sales, feedback } = res.data;

        if (!business) {
            container.innerHTML = `<div class="empty-state">Register your business first to view sales and feedback analytics.</div>`;
            return;
        }

        const totalRev = sales.reduce((s, r) => s + Number(r.revenue_per_product || 0), 0);
        const totalUnits = sales.reduce((s, r) => s + Number(r.units_sold || 0), 0);
        const avgFmt = UI.fmtRating(feedback.avg_rating);

        container.innerHTML = `
            <div class="card mb-2">
                <div class="flex-between">
                    <div>
                        <h2 class="card-title">Business Performance — ${UI.escapeHtml(business.business_name)}</h2>
                        <p class="card-subtitle">Track which products drive your revenue and how customers rate your service.</p>
                    </div>
                    <form id="perf-filter" class="flex" style="flex-wrap:wrap;">
                        <input type="date" name="from_date" value="${fromDate}" class="btn btn-outline btn-sm" />
                        <span>to</span>
                        <input type="date" name="to_date" value="${toDate}" class="btn btn-outline btn-sm" />
                        <button type="submit" class="btn btn-primary btn-sm">Apply</button>
                    </form>
                </div>
                <div class="chip-row mt-2" id="perf-presets">
                    <button type="button" class="chip" data-pfrom="2026-09-01" data-pto="2026-09-30">📅 Sep 2026 (Seed)</button>
                    <button type="button" class="chip" data-pfrom="${UI.daysAgoISO(30)}" data-pto="${UI.todayISO()}">Last 30 Days</button>
                    <button type="button" class="chip" data-pfrom="${UI.daysAgoISO(365)}" data-pto="${UI.todayISO()}">Last 365 Days</button>
                    <button type="button" class="chip" data-pfrom="2020-01-01" data-pto="${UI.todayISO()}">All Time</button>
                </div>
            </div>

            <div class="grid grid-3 mb-2">
                <div class="kpi-card"><span class="kpi-label">Period Revenue</span><span class="kpi-value">${UI.fmtMoney(totalRev)}</span></div>
                <div class="kpi-card"><span class="kpi-label">Units Sold</span><span class="kpi-value">${totalUnits}</span></div>
                <div class="kpi-card"><span class="kpi-label">Customer Rating</span><span class="kpi-value">${avgFmt != null ? `${avgFmt} ★` : '—'}</span><span class="kpi-sub">${feedback.number_of_feedbacks || 0} total reviews</span></div>
            </div>

            <div class="grid grid-2">
                <div class="card">
                    <h3 class="card-title mb-2">Revenue by Product</h3>
                    ${sales.length === 0 ? `<div class="empty-state">No sales recorded in this date range.</div>` : `
                        <div class="chart-box mb-2"><canvas id="partner-sales-chart"></canvas></div>
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>Product</th><th>Units Sold</th><th>Revenue</th></tr></thead>
                                <tbody>
                                    ${sales.map(s => `
                                        <tr>
                                            <td><strong>${UI.escapeHtml(s.product_name)}</strong></td>
                                            <td>${s.units_sold}</td>
                                            <td><strong>${UI.fmtMoney(s.revenue_per_product)}</strong></td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>

                <div class="card">
                    <h3 class="card-title mb-2">Customer Feedback Breakdown</h3>
                    <div style="font-size:2.2rem; font-weight:800; margin-bottom:4px;">${avgFmt != null ? `${avgFmt} / 5.0` : 'No reviews yet'}</div>
                    <p class="text-muted mb-2">Based on ${feedback.number_of_feedbacks || 0} customer review(s)</p>
                    ${UI.renderRatingBars(feedback)}
                </div>
            </div>
        `;

        container.querySelector('#perf-filter').onsubmit = (e) => {
            e.preventDefault();
            const f = e.target.from_date.value;
            const t = e.target.to_date.value;
            if (f && t && f > t) { UI.toast('Start date must be on or before end date.', 'warning'); return; }
            renderPerformance(container, f, t);
        };
        container.querySelectorAll('#perf-presets [data-pfrom]').forEach(btn => {
            btn.onclick = () => renderPerformance(container, btn.dataset.pfrom, btn.dataset.pto);
        });

        if (window.Chart && sales.length) {
            const ctx = document.getElementById('partner-sales-chart').getContext('2d');
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            activeCharts.push(new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: sales.map(s => s.product_name),
                    datasets: [{ label: 'Revenue (EGP)', data: sales.map(s => Number(s.revenue_per_product)), backgroundColor: isDark ? '#f59e0b' : '#991b1b', borderRadius: 6 }]
                },
                options: UI.chartOptions()
            }));
        }
        window.Showcase?.animateKpis(container);
    }

    return { getNavItems, renderPage };
})();
