window.CustomerView = (function () {
    let selectedBusinessId = null;

    function getNavItems() {
        return [
            { section: 'Marketplace' },
            { id: 'explore', label: 'Explore & Browse', icon: '🛍️' },
            { id: 'cart', label: 'Cart & Checkout', icon: '🛒' },
            { id: 'orders', label: 'My Orders', icon: '📦' },
            { id: 'favorites', label: 'Favorites & Picks', icon: '❤️' },
            { id: 'vouchers', label: 'My Vouchers', icon: '🎟️' },
            { section: 'Account' },
            { id: 'account', label: 'Addresses & Cards', icon: '📍' }
        ];
    }

    async function renderPage(pageId, container) {
        container.innerHTML = `<div class="boot-loader" style="height:40vh;"><div class="spinner"></div><p>Loading...</p></div>`;
        if (pageId === 'business' && selectedBusinessId) return renderBusinessPage(container, selectedBusinessId);
        if (pageId === 'cart') return renderCart(container);
        if (pageId === 'orders') return renderOrders(container);
        if (pageId === 'favorites') return renderFavorites(container);
        if (pageId === 'vouchers') return renderVouchers(container);
        if (pageId === 'account') return renderAccount(container);
        return renderExplore(container);
    }

    function openBusiness(businessId) {
        selectedBusinessId = businessId;
        window.App.navigate('business');
    }

    async function refreshCartBadge() {
        const homeRes = await UI.api('/api/customer/home');
        if (homeRes.ok) window.App.updateCartBadge(homeRes.data.cartCount);
    }

    // 3.5.a & 3.6.a: Customer Home, Search, Browse by Category, Recommended
    async function renderExplore(container) {
        const res = await UI.api('/api/customer/home');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const { profile, addresses = [], zones = [], categories, recommended, favoriteBusinessIds, zoneBusinesses, cartCount } = res.data;

        window.App.updateCartBadge(cartCount);

        container.innerHTML = `
            <div class="card hero-banner-card mb-2">
                <div class="flex-between">
                    <div>
                        <h2 style="font-size:1.35rem; font-weight:800;">Hi, ${UI.escapeHtml(profile.customer_name)} 👋</h2>
                        <p class="text-muted mt-1">
                            Active Address: <strong>${profile.active_address ? `${UI.escapeHtml(profile.active_address)} (${UI.escapeHtml(profile.active_zone)})` : 'None set'}</strong>
                            • Wallet Balance: <strong style="color:var(--success);">${UI.fmtMoney(profile.wallet_balance)}</strong>
                        </p>
                    </div>
                    <div class="flex" style="flex-wrap:wrap; align-items:center; gap:8px;">
                        <button type="button" class="wallet-pill-card" id="exp-go-wallet" title="View YallaDrop Wallet & Account" style="cursor:pointer;">👛 Wallet: ${UI.fmtMoney(profile.wallet_balance)}</button>
                        <button class="btn btn-outline btn-sm" id="exp-change-addr">📍 Addresses & Cards</button>
                        <button class="btn btn-primary btn-sm" id="exp-go-cart">🛒 Cart (${cartCount})</button>
                    </div>
                </div>
            </div>

            ${zones.length ? `
                <details class="seed-drawer mb-2" style="background:var(--bg-elevated);">
                    <summary>
                        <span>🗺️ Cairo Zone Radar — Currently serving ${UI.escapeHtml(profile.active_zone || 'Cairo')}</span>
                        <span class="badge badge-info">Toggle Map</span>
                    </summary>
                    <div style="padding:14px;">
                        <div id="cust-cairo-map"></div>
                    </div>
                </details>
            ` : ''}

            ${!profile.active_address_id ? `
                <div class="alert alert-warning">
                    <span>📍</span>
                    <div><strong>Add your delivery address to start ordering!</strong> We use your active address zone to show nearby restaurants and pharmacies. <button class="btn btn-primary btn-sm" style="margin-left:10px;" id="btn-add-first-addr">Add Address Now</button></div>
                </div>
            ` : ''}

            <div class="card mb-2">
                <form id="search-form" class="flex" style="margin-bottom:14px;">
                    <input id="search-input" type="text" placeholder="Search businesses in your zone by name..." style="flex:1; padding:11px 14px; border-radius:10px; border:1px solid var(--border); background:var(--bg); color:var(--text);" />
                    <button type="submit" class="btn btn-primary">🔍 Search</button>
                    <button type="button" class="btn btn-outline hidden" id="btn-clear-search">Clear</button>
                </form>

                ${categories.length ? `
                    <div>
                        <div class="text-muted" style="font-size:0.8rem; font-weight:600; margin-bottom:8px;">BROWSE BY PRODUCT CATEGORY (NEARBY FIRST):</div>
                        <div class="chip-row" id="cat-chips">
                            <button type="button" class="chip active" data-cat="">All in My Zone</button>
                            ${categories.map(c => `<button type="button" class="chip" data-cat="${UI.escapeHtml(c)}">${UI.escapeHtml(c)}</button>`).join('')}
                        </div>
                    </div>
                ` : ''}
            </div>

            <div id="explore-results-area"></div>

            ${recommended.length ? `
                <div class="card mt-3">
                    <div class="card-header">
                        <div>
                            <h3 class="card-title">✨ Recommended For You</h3>
                            <p class="card-subtitle">Products from categories you love, available in your active zone.</p>
                        </div>
                    </div>
                    <div class="grid grid-3">
                        ${recommended.map(p => `
                            <div class="biz-card">
                                <div class="flex-between">
                                    <span class="badge badge-neutral">${UI.escapeHtml(p.category)}</span>
                                    <strong>${UI.fmtMoney(p.final_price)}</strong>
                                </div>
                                <div>
                                    <strong>${UI.escapeHtml(p.product_name)}</strong>
                                    <div class="text-muted">${UI.escapeHtml(p.business_name)}</div>
                                </div>
                                <button class="btn btn-primary btn-sm btn-block" data-quick-add="${p.product_id}">+ Add to Cart</button>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
        `;

        container.querySelector('#exp-go-wallet').onclick = () => window.App.navigate('account');
        container.querySelector('#exp-change-addr').onclick = () => window.App.navigate('account');
        container.querySelector('#exp-go-cart').onclick = () => window.App.navigate('cart');
        const firstAddrBtn = container.querySelector('#btn-add-first-addr');
        if (firstAddrBtn) firstAddrBtn.onclick = () => window.App.navigate('account');
        if (zones.length && window.Showcase) {
            window.Showcase.renderCairoMap(container.querySelector('#cust-cairo-map'), {
                zones,
                addresses,
                activeZoneName: profile.active_zone,
                mode: 'customer',
                onSwitchZone: async (addr) => {
                    const r = await UI.api(`/api/customer/addresses/${addr.address_id}/activate`, { method: 'POST' });
                    UI.toast(r.message, r.ok ? 'success' : 'error');
                    if (r.ok) renderExplore(container);
                },
                onAddAddress: () => window.App.navigate('account')
            });
        }

        container.querySelectorAll('[data-quick-add]').forEach(btn => {
            btn.onclick = async () => {
                btn.disabled = true;
                const r = await UI.api('/api/customer/cart/items', {
                    method: 'POST',
                    body: { product_id: Number(btn.dataset.quickAdd), quantity: 1, notes: '' }
                });
                btn.disabled = false;
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderExplore(container);
            };
        });

        function priorityTag(priority) {
            if (priority === 1) return '<span class="badge badge-success">Exact Match</span>';
            if (priority === 2) return '<span class="badge badge-info">Starts With</span>';
            if (priority === 3) return '<span class="badge badge-neutral">Contains Match</span>';
            return '';
        }

        function renderBizCards(list, title, subtitle = '') {
            const area = container.querySelector('#explore-results-area');
            area.innerHTML = `
                <div class="flex-between mb-2">
                    <div>
                        <h3 class="card-title">${UI.escapeHtml(title)} (${list.length})</h3>
                        ${subtitle ? `<p class="card-subtitle">${UI.escapeHtml(subtitle)}</p>` : ''}
                    </div>
                </div>
                ${list.length === 0 ? `<div class="empty-state">No matching businesses found. Try another search or category.</div>` : `
                    <div class="grid grid-3">
                        ${list.map(b => {
                            const isFav = favoriteBusinessIds.includes(b.business_id);
                            const favHtml = `<button class="heart-btn ${isFav ? 'fav' : ''}" data-fav-biz="${b.business_id}" title="Toggle Favorite">${isFav ? '♥' : '♡'}</button>`;
                            return `
                                <div class="biz-card biz-card-rich">
                                    ${window.Showcase ? window.Showcase.businessCoverHtml(b, { hero: false, favHtml }) : ''}
                                    <div class="biz-card-body">
                                        <div class="flex" style="gap:6px; flex-wrap:wrap;">
                                            ${b.business_type ? `<span class="badge badge-info">${UI.escapeHtml(b.business_type)}</span>` : ''}
                                            ${b.same_zone !== undefined ? `<span class="badge ${b.same_zone ? 'badge-success' : 'badge-neutral'}">${b.same_zone ? 'In Your Zone' : UI.escapeHtml(b.zone_name)}</span>` : ''}
                                            ${b.priority !== undefined ? priorityTag(b.priority) : ''}
                                            ${!window.Showcase && b.is_open_now !== undefined ? UI.statusBadge(b.is_open_now ? 'Open' : 'Closed') : ''}
                                            ${!window.Showcase ? favHtml : ''}
                                        </div>
                                        <div>
                                            <h4 style="font-size:1.05rem; font-weight:700;">${UI.escapeHtml(b.business_name)}</h4>
                                            <div class="text-muted" style="font-size:0.83rem;">
                                                ${b.avg_rating != null ? `⭐ ${Number(b.avg_rating).toFixed(1)} (${b.ratings_count || 0})` : '⭐ New'}
                                                ${b.expected_delivery_time ? ` • ⏱ ${b.expected_delivery_time} min` : ''}
                                                ${b.zone_avg_delivery_time != null ? ` • Zone avg ${b.zone_avg_delivery_time} min` : ''}
                                            </div>
                                        </div>
                                        <button class="btn btn-outline btn-block mt-1" data-open-biz="${b.business_id}">View Menu & Details →</button>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `}
            `;

            area.querySelectorAll('[data-open-biz]').forEach(btn => {
                btn.onclick = () => openBusiness(Number(btn.dataset.openBiz));
            });
            area.querySelectorAll('[data-fav-biz]').forEach(btn => {
                btn.onclick = async () => {
                    const id = Number(btn.dataset.favBiz);
                    const r = await UI.api('/api/customer/favorites/toggle', {
                        method: 'POST',
                        body: { item_id: id, item_type: 'Business' }
                    });
                    UI.toast(r.message, r.ok ? 'success' : 'error');
                    if (r.ok) {
                        const idx = favoriteBusinessIds.indexOf(id);
                        if (idx >= 0) favoriteBusinessIds.splice(idx, 1);
                        else favoriteBusinessIds.push(id);
                        btn.classList.toggle('fav');
                        btn.textContent = btn.classList.contains('fav') ? '♥' : '♡';
                    }
                };
            });
        }

        renderBizCards(zoneBusinesses, `Businesses in ${profile.active_zone || 'Your Zone'}`, 'Open a business to browse its menu and add items to your cart.');

        const clearBtn = container.querySelector('#btn-clear-search');
        container.querySelector('#search-form').onsubmit = async (e) => {
            e.preventDefault();
            const kw = container.querySelector('#search-input').value.trim();
            if (!kw) {
                clearBtn.classList.add('hidden');
                renderBizCards(zoneBusinesses, `Businesses in ${profile.active_zone || 'Your Zone'}`);
                return;
            }
            const sr = await UI.api(`/api/customer/search?keyword=${encodeURIComponent(kw)}`);
            if (!sr.ok) { UI.toast(sr.message, 'warning'); return; }
            clearBtn.classList.remove('hidden');
            renderBizCards(sr.data, `Search results for "${kw}"`, 'Ordered by exact match, prefix match, and partial match in your active zone.');
        };
        clearBtn.onclick = () => {
            container.querySelector('#search-input').value = '';
            clearBtn.classList.add('hidden');
            renderBizCards(zoneBusinesses, `Businesses in ${profile.active_zone || 'Your Zone'}`);
        };

        container.querySelectorAll('#cat-chips .chip').forEach(chip => {
            chip.onclick = async () => {
                container.querySelectorAll('#cat-chips .chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                const cat = chip.dataset.cat;
                if (!cat) {
                    renderBizCards(zoneBusinesses, `Businesses in ${profile.active_zone || 'Your Zone'}`);
                    return;
                }
                const cr = await UI.api(`/api/customer/browse/category?category=${encodeURIComponent(cat)}`);
                if (!cr.ok) { UI.toast(cr.message, 'warning'); return; }
                renderBizCards(cr.data, `Businesses offering "${cat}"`, 'Prioritized by your active zone and fastest average zone delivery time.');
            };
        });
    }

    // 3.6.a & 3.5.d: Business Details & Menu Page
    async function renderBusinessPage(container, businessId) {
        const res = await UI.api(`/api/customer/businesses/${businessId}`);
        if (!res.ok) {
            container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div><button class="btn btn-outline" onclick="App.navigate('explore')">← Back to Explore</button>`;
            return;
        }
        const { details, products, isFavoriteBusiness, favoriteProductIds, cartCount = 0 } = res.data;
        window.App.updateCartBadge(cartCount);
        const menuCats = [...new Set(products.map(p => p.category).filter(Boolean))];
        let activeMenuCat = 'All';

        container.innerHTML = `
            <div class="flex-between mb-2" data-business-page-id="${details.business_id}">
                <button class="btn btn-outline btn-sm" id="btn-back-exp">← Back to Explore</button>
                <button class="btn btn-primary btn-sm" id="btn-biz-go-cart">🛒 View Cart (<span id="biz-cart-count">${cartCount}</span>)</button>
            </div>
            <div id="biz-added-banner" class="store-cart-banner hidden">
                <span id="biz-added-text">✓ Item added to your cart!</span>
                <button type="button" class="btn btn-primary btn-sm" id="btn-biz-banner-cart">Go to Cart & Checkout →</button>
            </div>

            ${window.Showcase ? window.Showcase.businessCoverHtml({ ...details, ratings_count: details.number_of_ratings }, { hero: true }) : ''}

            <div class="card mb-2">
                <div class="flex-between">
                    <div>
                        <div class="flex" style="gap:8px; margin-bottom:6px;">
                            <h2 style="font-size:1.5rem; font-weight:800;">${UI.escapeHtml(details.business_name)}</h2>
                            ${UI.statusBadge(details.is_open_now ? 'Open' : 'Closed')}
                        </div>
                        <p class="text-muted">${UI.escapeHtml(details.description || '')}</p>
                        <div class="flex mt-1 text-muted" style="flex-wrap:wrap;">
                            <span>📍 ${UI.escapeHtml(details.zone_name)}</span>
                            <span>• 🕒 ${UI.escapeHtml(details.opening_hour)} – ${UI.escapeHtml(details.closing_hour)}</span>
                            <span>• ⏱ Est. ${details.expected_delivery_time} min</span>
                            <span>• ⭐ ${UI.fmtRating(details.avg_rating) != null ? `${UI.fmtRating(details.avg_rating)} (${details.number_of_ratings} reviews)` : 'No ratings yet'}</span>
                            ${UI.safeUrl(details.link_website) ? `<span style="white-space:nowrap;">• 🔗 <a href="${UI.escapeHtml(UI.safeUrl(details.link_website))}" target="_blank" rel="noopener noreferrer" style="color:var(--primary);">Website</a></span>` : ''}
                        </div>
                    </div>
                    <button class="btn ${isFavoriteBusiness ? 'btn-danger' : 'btn-outline'}" id="btn-fav-biz">
                        ${isFavoriteBusiness ? '♥ Favorited' : '♡ Add to Favorites'}
                    </button>
                </div>
            </div>

            <div class="card">
                <div class="card-header">
                    <h3 class="card-title">Available Products (${products.length})</h3>
                    ${menuCats.length > 1 ? `
                        <div class="chip-row" id="menu-cat-pills">
                            <button type="button" class="chip active" data-mcat="All">All</button>
                            ${menuCats.map(c => `<button type="button" class="chip" data-mcat="${UI.escapeHtml(c)}">${UI.escapeHtml(c)}</button>`).join('')}
                        </div>
                    ` : ''}
                </div>
                ${products.length === 0 ? `<div class="empty-state">No available products right now.</div>` : `
                    <div class="grid grid-2" id="menu-prod-grid">
                        ${products.map(p => {
                            const isFav = favoriteProductIds.includes(p.product_id);
                            const hasDisc = Number(p.discount_amount) > 0;
                            return `
                                <div class="biz-card" data-pcat="${UI.escapeHtml(p.category)}">
                                    <div class="flex-between">
                                        <div>
                                            <strong>${UI.escapeHtml(p.product_name)}</strong>
                                            <span class="badge badge-neutral" style="margin-left:6px;">${UI.escapeHtml(p.category)}</span>
                                        </div>
                                        <button class="heart-btn ${isFav ? 'fav' : ''}" data-fav-prod="${p.product_id}" title="Toggle Favorite">${isFav ? '♥' : '♡'}</button>
                                    </div>
                                    ${p.description ? `<p class="text-muted" style="font-size:0.84rem;">${UI.escapeHtml(p.description)}</p>` : ''}
                                    <div class="flex" style="gap:8px; flex-wrap:wrap;">
                                        <strong style="font-size:1.05rem; color:var(--primary);">${UI.fmtMoney(p.final_price)}</strong>
                                        ${hasDisc ? `<span class="text-muted" style="text-decoration:line-through;">${UI.fmtMoney(p.price)}</span><span class="badge badge-warning">Save ${UI.fmtMoney(p.discount_amount)}</span>` : ''}
                                    </div>
                                    <form class="flex mt-1" data-add-form="${p.product_id}" style="flex-wrap:wrap; gap:6px;">
                                        <input type="number" name="quantity" min="1" max="10" value="1" style="width:64px; flex:0 0 auto; padding:7px; border-radius:8px; border:1px solid var(--border); background:var(--bg); color:var(--text);" />
                                        <input type="text" name="notes" maxlength="255" placeholder="Optional note (e.g. no onions)" style="flex:1 1 130px; min-width:0; padding:7px 10px; border-radius:8px; border:1px solid var(--border); background:var(--bg); color:var(--text);" />
                                        <button type="submit" class="btn btn-primary btn-sm" style="flex:0 0 auto;">+ Add</button>
                                    </form>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `}
            </div>
        `;

        container.querySelectorAll('#menu-cat-pills [data-mcat]').forEach(pill => {
            pill.onclick = () => {
                activeMenuCat = pill.dataset.mcat;
                container.querySelectorAll('#menu-cat-pills .chip').forEach(c => c.classList.toggle('active', c === pill));
                container.querySelectorAll('#menu-prod-grid [data-pcat]').forEach(card => {
                    card.classList.toggle('hidden', activeMenuCat !== 'All' && card.dataset.pcat !== activeMenuCat);
                });
            };
        });

        container.querySelector('#btn-back-exp').onclick = () => window.App.navigate('explore');
        container.querySelector('#btn-biz-go-cart').onclick = () => window.App.navigate('cart');
        container.querySelector('#btn-biz-banner-cart').onclick = () => window.App.navigate('cart');
        container.querySelector('#btn-fav-biz').onclick = async () => {
            const r = await UI.api('/api/customer/favorites/toggle', {
                method: 'POST',
                body: { item_id: businessId, item_type: 'Business' }
            });
            UI.toast(r.message, r.ok ? 'success' : 'error');
            if (r.ok) renderBusinessPage(container, businessId);
        };
        container.querySelectorAll('[data-fav-prod]').forEach(btn => {
            btn.onclick = async () => {
                const r = await UI.api('/api/customer/favorites/toggle', {
                    method: 'POST',
                    body: { item_id: Number(btn.dataset.favProd), item_type: 'Product' }
                });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) {
                    btn.classList.toggle('fav');
                    btn.textContent = btn.classList.contains('fav') ? '♥' : '♡';
                }
            };
        });
        container.querySelectorAll('[data-add-form]').forEach(form => {
            form.onsubmit = async (e) => {
                e.preventDefault();
                const qty = Number(form.quantity.value);
                if (qty < 1 || qty > 10) { UI.toast('Quantity must be between 1 and 10.', 'warning'); return; }
                const r = await UI.api('/api/customer/cart/items', {
                    method: 'POST',
                    body: { product_id: Number(form.dataset.addForm), quantity: qty, notes: form.notes.value.trim() }
                });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) {
                    const homeRes = await UI.api('/api/customer/home');
                    if (homeRes.ok) {
                        const newCnt = Number(homeRes.data.cartCount || 0);
                        window.App.updateCartBadge(newCnt);
                        const cntSpan = container.querySelector('#biz-cart-count');
                        if (cntSpan) cntSpan.textContent = newCnt;
                    }
                    const banner = container.querySelector('#biz-added-banner');
                    const bannerTxt = container.querySelector('#biz-added-text');
                    if (banner && bannerTxt) {
                        bannerTxt.textContent = `✓ Added ${qty} item${qty > 1 ? 's' : ''} to your cart — ready whenever you want to check out!`;
                        banner.classList.remove('hidden');
                    }
                }
            };
        });
    }

    // 3.5.d & 3.5.e: Cart & Transparent Checkout
    async function renderCart(container) {
        const res = await UI.api('/api/customer/cart');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const { profile, cartId, items, businessBreakdown, checkoutWarnings, subtotal, deliveryFeePerBusiness, totalDeliveryFees, cards, vouchers } = res.data;

        const totalQty = items.reduce((s, i) => s + Number(i.quantity || 0), 0);
        window.App.updateCartBadge(totalQty);

        if (!profile.active_address_id) {
            container.innerHTML = `<div class="empty-state">Please add and activate a delivery address before creating a cart.<br/><button class="btn btn-primary mt-2" onclick="App.navigate('account')">Manage Addresses</button></div>`;
            return;
        }

        if (!cartId) {
            container.innerHTML = `
                <div class="empty-state">
                    <h3>No Active Cart for ${UI.escapeHtml(profile.active_address)}</h3>
                    <p class="mt-1">Create an empty cart for your active address (${UI.escapeHtml(profile.active_zone)}) or browse businesses to start adding items.</p>
                    <div class="flex mt-2" style="justify-content:center;">
                        <button class="btn btn-primary" id="btn-create-cart">+ Create Cart</button>
                        <button class="btn btn-outline" onclick="App.navigate('explore')">Browse Businesses</button>
                    </div>
                </div>
            `;
            container.querySelector('#btn-create-cart').onclick = async () => {
                const r = await UI.api('/api/customer/cart/create', { method: 'POST' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderCart(container);
            };
            return;
        }

        if (items.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <h3>Your cart (#${cartId}) is empty</h3>
                    <p class="mt-1">Active Address: <strong>${UI.escapeHtml(profile.active_address)}</strong> (${UI.escapeHtml(profile.active_zone)})</p>
                    <button class="btn btn-primary mt-2" onclick="App.navigate('explore')">Browse Businesses</button>
                </div>
            `;
            return;
        }

        let currentDiscount = 0;

        container.innerHTML = `
            ${checkoutWarnings && checkoutWarnings.length ? `
                <div class="alert alert-warning mb-2" style="flex-direction:column; align-items:flex-start; gap:6px;">
                    <strong>⚠️ Please resolve before checking out:</strong>
                    <ul style="margin:0; padding-left:18px; font-size:0.86rem;">
                        ${checkoutWarnings.map(w => `<li>${UI.escapeHtml(w)}</li>`).join('')}
                    </ul>
                </div>
            ` : ''}

            <div class="grid-split-cart">
                <div class="grid">
                    ${businessBreakdown.map(biz => `
                        <div class="card">
                            <div class="flex-between mb-2">
                                <div class="flex" style="gap:8px;">
                                    <h3 class="card-title">🏪 ${UI.escapeHtml(biz.business_name)}</h3>
                                    ${UI.statusBadge(biz.business_status !== 'Active' ? biz.business_status : (biz.is_open_now ? 'Open' : 'Closed'))}
                                </div>
                                <span class="badge badge-info">Delivery Fee: ${UI.fmtMoney(biz.delivery_fee)}</span>
                            </div>
                            <div class="table-wrap">
                                <table>
                                    <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th><th></th></tr></thead>
                                    <tbody>
                                        ${biz.items.map(it => `
                                            <tr>
                                                <td>
                                                    <strong>${UI.escapeHtml(it.product_name)}</strong>
                                                    ${it.notes ? `<div class="text-muted" style="font-size:0.78rem;">Note: ${UI.escapeHtml(it.notes)}</div>` : ''}
                                                    ${!it.is_available ? `<span class="badge badge-danger">Unavailable</span>` : ''}
                                                </td>
                                                <td>
                                                    <div class="flex" style="gap:6px; align-items:center;">
                                                        <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;" data-dec="${it.product_id}" title="Decrease quantity">−</button>
                                                        <strong style="min-width:18px; text-align:center;">${it.quantity}</strong>
                                                        <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;" data-inc="${it.product_id}" title="Increase quantity" ${Number(it.quantity) >= 10 ? 'disabled' : ''}>+</button>
                                                    </div>
                                                </td>
                                                <td>${UI.fmtMoney(it.unit_price)}</td>
                                                <td><strong>${UI.fmtMoney(it.line_total)}</strong></td>
                                                <td class="text-right"><button class="btn btn-ghost btn-sm" style="color:var(--danger);" data-rem="${it.product_id}">Remove</button></td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                            <div class="text-right mt-1 text-muted">Business Subtotal: <strong>${UI.fmtMoney(biz.subtotal)}</strong></div>
                        </div>
                    `).join('')}
                </div>

                <div class="card checkout-sticky">
                    <h3 class="card-title mb-2">Checkout Breakdown</h3>
                    <p class="text-muted mb-2">Delivering to: <strong>${UI.escapeHtml(profile.active_address)}</strong> (${UI.escapeHtml(profile.active_zone)})</p>

                    <div style="border-top:1px solid var(--border); border-bottom:1px solid var(--border); padding:12px 0; display:grid; gap:8px; font-size:0.92rem;">
                        ${businessBreakdown.map(b => `
                            <div class="flex-between"><span>${UI.escapeHtml(b.business_name)} items</span><span>${UI.fmtMoney(b.subtotal)}</span></div>
                        `).join('')}
                        <div class="flex-between"><span>Items Subtotal</span><strong>${UI.fmtMoney(subtotal)}</strong></div>
                        <div class="flex-between"><span>Delivery Fees (${businessBreakdown.length} business${businessBreakdown.length > 1 ? 'es' : ''} × ${UI.fmtMoney(deliveryFeePerBusiness)})</span><strong>${UI.fmtMoney(totalDeliveryFees)}</strong></div>
                        <div class="flex-between" style="color:var(--success);"><span>Voucher Discount</span><strong id="co-discount">-EGP 0.00</strong></div>
                        <div class="flex-between" style="font-size:1.15rem; padding-top:8px; border-top:1px dashed var(--border);">
                            <strong>Total to Pay</strong>
                            <strong id="co-total" style="color:var(--primary);">${UI.fmtMoney(subtotal + totalDeliveryFees)}</strong>
                        </div>
                    </div>

                    <form id="checkout-form" class="form-grid mt-2">
                        <div class="field">
                            <label>Apply Voucher (Optional)</label>
                            <select name="voucher_id" id="co-voucher">
                                <option value="">No voucher</option>
                                ${vouchers.map(v => `<option value="${v.voucher_id}">${UI.escapeHtml(v.promo_code)} — ${v.is_percentage ? `${v.amount}% OFF` : `${UI.fmtMoney(v.amount)} OFF`} (Exp: ${UI.fmtDate(v.expiry_date)})</option>`).join('')}
                            </select>
                        </div>

                        <div class="field">
                            <label>Payment Method *</label>
                            <select name="payment_method" id="co-method" required>
                                <option value="Cash">💵 Cash on Delivery</option>
                                <option value="Wallet">👛 Wallet (Balance: ${UI.fmtMoney(profile.wallet_balance)})</option>
                                <option value="Card">💳 Saved Card</option>
                            </select>
                            <div id="co-wallet-status" class="mt-1" style="font-size:0.8rem;"></div>
                        </div>

                        <div class="field hidden" id="co-card-wrap">
                            <label>Select Saved Card *</label>
                            ${cards.length ? `
                                <select name="card_id" id="co-card">
                                    ${cards.map(c => `<option value="${c.card_id}">${UI.escapeHtml(c.card_holder_name)} •••• ${UI.escapeHtml(c.last_four_digits)} (Exp: ${UI.fmtDate(c.expiration_date)})${c.is_expired ? ' — EXPIRED' : ''}</option>`).join('')}
                                </select>
                            ` : `<div class="alert alert-warning" style="margin:0;">No saved cards yet. <button type="button" class="btn btn-outline btn-sm" onclick="App.navigate('account')">Add Card</button></div>`}
                        </div>

                        <button type="submit" class="btn btn-primary btn-block" id="btn-confirm-checkout">Place Order Now</button>
                    </form>
                </div>
            </div>
        `;

        const walletBal = Number(profile.wallet_balance || 0);
        const methodSel = container.querySelector('#co-method');
        const cardWrap = container.querySelector('#co-card-wrap');
        const walletStatusEl = container.querySelector('#co-wallet-status');

        function updateTotals() {
            const finalTotal = Math.max(0, subtotal + totalDeliveryFees - currentDiscount);
            container.querySelector('#co-discount').textContent = `-${UI.fmtMoney(currentDiscount)}`;
            container.querySelector('#co-total').textContent = UI.fmtMoney(finalTotal);
            if (walletStatusEl) {
                const diff = walletBal - finalTotal;
                const isWallet = methodSel.value === 'Wallet';
                if (diff >= 0) {
                    walletStatusEl.innerHTML = `<span class="badge badge-success">👛 Wallet balance ${UI.fmtMoney(walletBal)} covers this order (${UI.fmtMoney(diff)} left after pay)</span>`;
                } else {
                    walletStatusEl.innerHTML = `<span class="badge ${isWallet ? 'badge-danger' : 'badge-neutral'}">👛 Wallet balance: ${UI.fmtMoney(walletBal)} (${isWallet ? `Short by ${UI.fmtMoney(-diff)} — choose Cash or Card` : 'Insufficient for full Wallet pay'})</span>`;
                }
            }
        }

        container.querySelector('#co-voucher').onchange = async (e) => {
            const vid = e.target.value;
            if (!vid) { currentDiscount = 0; updateTotals(); return; }
            const dr = await UI.api('/api/customer/cart/voucher-discount', {
                method: 'POST',
                body: { voucher_id: Number(vid), order_subtotal: subtotal }
            });
            currentDiscount = dr.ok ? Number(dr.discount || 0) : 0;
            updateTotals();
        };

        methodSel.onchange = () => {
            cardWrap.classList.toggle('hidden', methodSel.value !== 'Card');
            updateTotals();
        };
        updateTotals();

        container.querySelectorAll('[data-rem]').forEach(btn => {
            btn.onclick = async () => {
                const r = await UI.api(`/api/customer/cart/items/${btn.dataset.rem}`, { method: 'DELETE' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderCart(container);
            };
        });
        container.querySelectorAll('[data-inc]').forEach(btn => {
            btn.onclick = async () => {
                btn.disabled = true;
                const r = await UI.api('/api/customer/cart/items', {
                    method: 'POST',
                    body: { product_id: Number(btn.dataset.inc), quantity: 1 }
                });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                renderCart(container);
            };
        });
        container.querySelectorAll('[data-dec]').forEach(btn => {
            btn.onclick = async () => {
                btn.disabled = true;
                const r = await UI.api(`/api/customer/cart/items/${btn.dataset.dec}/decrement`, { method: 'POST' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                renderCart(container);
            };
        });

        container.querySelector('#checkout-form').onsubmit = async (e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.target).entries());
            if (body.payment_method === 'Card' && !body.card_id) {
                UI.toast('Please add and select a saved card, or choose Cash/Wallet.', 'warning');
                return;
            }
            const btn = container.querySelector('#btn-confirm-checkout');
            btn.disabled = true;
            const r = await UI.api('/api/customer/cart/checkout', { method: 'POST', body });
            btn.disabled = false;
            UI.toast(r.message, r.ok ? 'success' : 'error');
            if (r.ok) {
                window.__ydOrderJustPlaced = true;
                window.Showcase && window.Showcase.confetti();
                window.App.updateCartBadge(0);
                window.App.navigate('orders');
            }
        };
    }

    // 3.6.c, 3.6.d, 3.6.e: My Orders, Live ETA, Cancel with Refund Preview, Reorder, Feedback & Rate Rider
    async function renderOrders(container) {
        const res = await UI.api('/api/customer/orders');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const { orders, addresses } = res.data;

        container.innerHTML = `
            <div class="flex-between mb-2">
                <div>
                    <h2 class="card-title">My Orders (${orders.length})</h2>
                    <p class="card-subtitle">Track live suborder progress, estimated arrival times, cancel eligible orders, reorder, or leave reviews.</p>
                </div>
                <button class="btn btn-outline btn-sm" id="btn-ref-orders">↻ Refresh</button>
            </div>

            ${orders.length === 0 ? `<div class="empty-state">You haven't placed any orders yet.<br/><button class="btn btn-primary mt-2" onclick="App.navigate('explore')">Start Exploring</button></div>` : `
                <div class="grid">
                    ${orders.map(o => {
                        const rp = o.refund_preview;
                        const canCancel = rp && rp.can_cancel === 1;
                        return `
                            <div class="card">
                                <div class="flex-between mb-2">
                                    <div>
                                        <strong style="font-size:1.05rem;">Order #${o.order_id}</strong>
                                        <span class="text-muted"> • ${UI.fmtDateTime(o.order_date)} • Zone: ${UI.escapeHtml(o.zone_name)}</span>
                                    </div>
                                    <div class="flex">
                                        ${UI.statusBadge(o.status)}
                                        <button class="btn btn-outline btn-sm" data-reorder="${o.order_id}">↻ Reorder</button>
                                        ${canCancel ? `<button class="btn btn-danger btn-sm" data-cancel="${o.order_id}">Cancel Order</button>` : ''}
                                    </div>
                                </div>

                                <div class="flex text-muted mb-2" style="flex-wrap:wrap; gap:14px;">
                                    <span>Total: <strong>${UI.fmtMoney(o.total_amount)}</strong></span>
                                    ${Number(o.discount_amount) > 0 ? `<span>Discount: <strong>-${UI.fmtMoney(o.discount_amount)}</strong></span>` : ''}
                                    <span>Payment: <strong>${UI.escapeHtml(o.payment_method || '—')}</strong></span>
                                    ${Number(o.refunded_amount) > 0 ? `<span style="color:var(--success);">Refunded: <strong>${UI.fmtMoney(o.refunded_amount)}</strong></span>` : ''}
                                    ${o.zone_avg_delivery_time != null ? `<span>Zone Avg Delivery: <strong>${o.zone_avg_delivery_time} min</strong></span>` : ''}
                                </div>

                                <div class="grid">
                                    ${o.suborders.map(s => {
                                        const steps = ['Placed', 'Assigned', 'Picked Up', 'Delivered'];
                                        const idx = steps.indexOf(s.status);
                                        const isCancelled = s.status === 'Cancelled';
                                        return `
                                            <div style="padding:14px; border-radius:12px; background:var(--bg); border:1px solid var(--border);">
                                                <div class="flex-between">
                                                    <div>
                                                        <strong>🏪 ${UI.escapeHtml(s.business_name)}</strong>
                                                        <span class="text-muted"> • Items ${UI.fmtMoney(s.total_price)} + Fee ${UI.fmtMoney(s.delivery_fee)}</span>
                                                    </div>
                                                    <div class="flex">
                                                        ${s.eta_label ? `<span class="badge badge-info">⏱ ETA: ${UI.escapeHtml(s.eta_label)}</span>` : ''}
                                                        ${UI.statusBadge(s.status)}
                                                    </div>
                                                </div>

                                                ${!isCancelled ? `
                                                    <div class="stepper">
                                                        ${steps.map((st, i) => `
                                                            <div class="step ${i < idx ? 'done' : i === idx ? (s.status === 'Delivered' ? 'done' : 'current') : ''}">
                                                                <span class="step-dot">${i <= idx ? '✓' : i + 1}</span>${st}
                                                            </div>
                                                            ${i < steps.length - 1 ? `<div class="step-line ${i < idx ? 'done' : ''}"></div>` : ''}
                                                        `).join('')}
                                                    </div>
                                                    ${['Placed', 'Assigned', 'Picked Up'].includes(s.status) && window.Showcase
                                                        ? window.Showcase.renderCourierRadar(s.status, { fromLabel: s.business_name, toLabel: o.zone_name, etaLabel: s.eta_label || '' })
                                                        : ''}
                                                ` : ''}

                                                <div class="flex-between mt-1" style="font-size:0.84rem;">
                                                    <span class="text-muted">
                                                        ${s.rider_name ? `🛵 Rider: <strong>${UI.escapeHtml(s.rider_name)}</strong>` : 'No rider assigned'}
                                                        ${s.picked_up_at && !s.delivered_at ? ` • Picked up ${UI.fmtDateTime(s.picked_up_at)}` : ''}
                                                        ${s.delivered_at ? ` • Delivered at ${UI.fmtDateTime(s.delivered_at)}` : ''}
                                                    </span>
                                                    <div class="flex">
                                                        ${s.status === 'Delivered' && !s.has_feedback ? `<button class="btn btn-outline btn-sm" data-fb="${s.suborder_id}" data-bname="${UI.escapeHtml(s.business_name)}">★ Leave Feedback</button>` : s.has_feedback ? `<span class="badge badge-success">✓ Feedback Sent</span>` : ''}
                                                        ${s.status === 'Delivered' && s.rider_rating == null ? `<button class="btn btn-outline btn-sm" data-rate="${s.suborder_id}" data-rname="${UI.escapeHtml(s.rider_name || 'Rider')}">🛵 Rate Rider</button>` : s.rider_rating != null ? `<span class="badge badge-info">Rider: ${s.rider_rating} ★</span>` : ''}
                                                    </div>
                                                </div>
                                            </div>
                                        `;
                                    }).join('')}
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `}
        `;

        container.querySelector('#btn-ref-orders').onclick = () => renderOrders(container);

        container.querySelectorAll('[data-cancel]').forEach(btn => {
            btn.onclick = async () => {
                const oid = Number(btn.dataset.cancel);
                const order = orders.find(x => x.order_id === oid);
                const rp = order.refund_preview;
                const refundMsg = rp && rp.payment_method === 'Cash'
                    ? 'Since you chose Cash on Delivery, no wallet refund is needed (EGP 0.00). Any applied voucher will be restored.'
                    : `An amount of ${UI.fmtMoney(rp ? rp.wallet_refund_amount : order.total_amount)} will be refunded to your Wallet, and any applied voucher will be restored.`;
                const ok = await UI.confirm({
                    title: `Cancel Order #${oid}?`,
                    message: 'Are you sure you want to cancel this order? This action cannot be undone.',
                    consequences: refundMsg,
                    confirmText: 'Yes, Cancel Order',
                    danger: true
                });
                if (!ok) return;
                const r = await UI.api(`/api/customer/orders/${oid}/cancel`, { method: 'POST' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderOrders(container);
            };
        });

        container.querySelectorAll('[data-reorder]').forEach(btn => {
            btn.onclick = () => {
                const oid = Number(btn.dataset.reorder);
                const order = orders.find(x => x.order_id === oid);
                const origZone = order ? order.zone_name : '';
                const sameZoneAddrs = addresses.filter(a => !origZone || a.zone_name === origZone);
                const readyAddr = sameZoneAddrs.find(a => !a.has_active_cart) || null;
                const defaultAddrId = readyAddr ? readyAddr.address_id : (sameZoneAddrs[0]?.address_id || addresses[0]?.address_id);
                const allSameZoneBusy = sameZoneAddrs.length > 0 && !readyAddr;

                UI.modal({
                    title: `Reorder from Order #${oid}`,
                    bodyHtml: `
                        <p class="text-muted mb-2">Choose a delivery address in <strong>${UI.escapeHtml(origZone || 'the same zone')}</strong> without an existing active cart.</p>
                        ${allSameZoneBusy ? `
                            <div class="alert alert-warning mb-2" style="flex-direction:column; align-items:flex-start; gap:8px;">
                                <span>All of your saved addresses in <strong>${UI.escapeHtml(origZone)}</strong> already have an active cart. Check out your active cart first, or add another address in ${UI.escapeHtml(origZone)}.</span>
                                <div class="flex" style="gap:8px;">
                                    <button type="button" class="btn btn-primary btn-sm" id="reord-go-cart">🛒 Go to Active Cart</button>
                                    <button type="button" class="btn btn-outline btn-sm" id="reord-go-addr">📍 Add New Address</button>
                                </div>
                            </div>
                        ` : ''}
                        <form id="reorder-form" class="form-grid">
                            <div class="field">
                                <label>Delivery Address *</label>
                                <select name="address_id" required>
                                    ${addresses.map(a => {
                                        const wrongZone = Boolean(origZone && a.zone_name !== origZone);
                                        const tag = wrongZone
                                            ? ' — Different Zone'
                                            : a.has_active_cart
                                                ? ' — Has Active Cart'
                                                : ' — Ready';
                                        return `<option value="${a.address_id}" ${a.address_id === defaultAddrId ? 'selected' : ''}>${UI.escapeHtml(a.description)} (${UI.escapeHtml(a.zone_name)})${tag}</option>`;
                                    }).join('')}
                                </select>
                            </div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
                                <button type="submit" class="btn btn-primary">Create Cart from Order</button>
                            </div>
                        </form>
                    `,
                    onMount: (root) => {
                        const goCart = root.querySelector('#reord-go-cart');
                        if (goCart) goCart.onclick = () => { UI.closeModal(); window.App.navigate('cart'); };
                        const goAddr = root.querySelector('#reord-go-addr');
                        if (goAddr) goAddr.onclick = () => { UI.closeModal(); window.App.navigate('account'); };

                        root.querySelector('#reorder-form').onsubmit = async (e) => {
                            e.preventDefault();
                            const address_id = e.target.address_id.value;
                            const r = await UI.api(`/api/customer/orders/${oid}/reorder`, { method: 'POST', body: { address_id } });
                            UI.toast(r.message, r.ok ? 'success' : 'error');
                            if (r.ok) { UI.closeModal(); window.App.navigate('cart'); }
                        };
                    }
                });
            };
        });

        container.querySelectorAll('[data-fb]').forEach(btn => {
            btn.onclick = () => {
                const sid = Number(btn.dataset.fb);
                const bname = btn.dataset.bname;
                let selectedRating = 5;
                UI.modal({
                    title: `Feedback for ${bname}`,
                    bodyHtml: `
                        <form id="fb-form" class="form-grid">
                            <div class="field">
                                <label>Rating *</label>
                                <div class="star-picker" id="fb-stars">
                                    ${[1,2,3,4,5].map(n => `<span data-v="${n}" class="active">★</span>`).join('')}
                                </div>
                            </div>
                            <div class="field"><label>Headline *</label><input name="headline" required maxlength="100" placeholder="Great food and fast delivery!" /></div>
                            <div class="field"><label>Comments (Optional)</label><textarea name="description" rows="3" maxlength="500" placeholder="Share more details about your order..."></textarea></div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
                                <button type="submit" class="btn btn-primary">Submit Feedback</button>
                            </div>
                        </form>
                    `,
                    onMount: (root) => {
                        const stars = root.querySelectorAll('#fb-stars span');
                        stars.forEach(st => {
                            st.onclick = () => {
                                selectedRating = Number(st.dataset.v);
                                stars.forEach(s => s.classList.toggle('active', Number(s.dataset.v) <= selectedRating));
                            };
                        });
                        root.querySelector('#fb-form').onsubmit = async (e) => {
                            e.preventDefault();
                            const r = await UI.api(`/api/customer/suborders/${sid}/feedback`, {
                                method: 'POST',
                                body: {
                                    headline: e.target.headline.value.trim(),
                                    description: e.target.description.value.trim(),
                                    rating: selectedRating
                                }
                            });
                            UI.toast(r.message, r.ok ? 'success' : 'error');
                            if (r.ok) { UI.closeModal(); renderOrders(container); }
                        };
                    }
                });
            };
        });

        container.querySelectorAll('[data-rate]').forEach(btn => {
            btn.onclick = () => {
                const sid = Number(btn.dataset.rate);
                const rname = btn.dataset.rname;
                let selectedRating = 5;
                UI.modal({
                    title: `Rate Rider — ${rname}`,
                    bodyHtml: `
                        <form id="rr-form" class="form-grid">
                            <div class="field">
                                <label>How was your delivery experience?</label>
                                <div class="star-picker" id="rr-stars">
                                    ${[1,2,3,4,5].map(n => `<span data-v="${n}" class="active">★</span>`).join('')}
                                </div>
                            </div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
                                <button type="submit" class="btn btn-primary">Submit Rating</button>
                            </div>
                        </form>
                    `,
                    onMount: (root) => {
                        const stars = root.querySelectorAll('#rr-stars span');
                        stars.forEach(st => {
                            st.onclick = () => {
                                selectedRating = Number(st.dataset.v);
                                stars.forEach(s => s.classList.toggle('active', Number(s.dataset.v) <= selectedRating));
                            };
                        });
                        root.querySelector('#rr-form').onsubmit = async (e) => {
                            e.preventDefault();
                            const r = await UI.api(`/api/customer/suborders/${sid}/rate-rider`, {
                                method: 'POST',
                                body: { rider_rating: selectedRating }
                            });
                            UI.toast(r.message, r.ok ? 'success' : 'error');
                            if (r.ok) { UI.closeModal(); renderOrders(container); }
                        };
                    }
                });
            };
        });
    }

    // 3.6.b: Favorites & Recommendations (enforces BR-5: non-Active favorite businesses cannot be opened)
    async function renderFavorites(container) {
        const res = await UI.api('/api/customer/favorites');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const { favoriteProducts, favoriteBusinesses, recommended } = res.data;

        container.innerHTML = `
            <div class="grid grid-2">
                <div class="card">
                    <h3 class="card-title mb-2">❤️ Favorite Products (${favoriteProducts.length})</h3>
                    ${favoriteProducts.length === 0 ? `<div class="empty-state">No favorite products yet. Tap ♡ on any product!</div>` : `
                        <div class="table-wrap">
                            <table>
                                <thead><tr><th>Product</th><th>Business</th><th>Status</th><th class="text-right">Action</th></tr></thead>
                                <tbody>
                                    ${favoriteProducts.map(p => `
                                        <tr>
                                            <td><strong>${UI.escapeHtml(p.product_name)}</strong></td>
                                            <td>${UI.escapeHtml(p.business_name)}</td>
                                            <td>${p.is_orderable ? '<span class="badge badge-success">Orderable</span>' : '<span class="badge badge-danger">Unavailable</span>'}</td>
                                            <td class="text-right">
                                                ${p.is_orderable ? `<button class="btn btn-primary btn-sm" data-add="${p.product_id}">+ Cart</button>` : ''}
                                                <button class="btn btn-ghost btn-sm" style="color:var(--danger);" data-unfav-p="${p.product_id}">Remove</button>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>

                <div class="card">
                    <h3 class="card-title mb-2">🏪 Favorite Businesses (${favoriteBusinesses.length})</h3>
                    ${favoriteBusinesses.length === 0 ? `<div class="empty-state">No favorite businesses yet.</div>` : `
                        <div class="grid">
                            ${favoriteBusinesses.map(b => {
                                const isActiveBiz = b.status === 'Active';
                                return `
                                    <div class="flex-between" style="padding:12px; border:1px solid var(--border); border-radius:10px;">
                                        <div>
                                            <div class="flex" style="gap:6px;">
                                                <strong>${UI.escapeHtml(b.business_name)}</strong>
                                                ${isActiveBiz
                                                    ? UI.statusBadge(b.is_open_now ? 'Open' : 'Closed')
                                                    : UI.statusBadge('Unavailable')}
                                            </div>
                                            <div class="text-muted">${UI.escapeHtml(b.business_type)} • ${UI.escapeHtml(b.zone_name)}</div>
                                        </div>
                                        <div class="flex">
                                            ${isActiveBiz ? `<button class="btn btn-outline btn-sm" data-open-b="${b.business_id}">Open</button>` : ''}
                                            <button class="btn btn-ghost btn-sm" style="color:var(--danger);" data-unfav-b="${b.business_id}">Remove</button>
                                        </div>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    `}
                </div>
            </div>

            <div class="card mt-2">
                <h3 class="card-title mb-2">✨ Recommended For You (${recommended.length})</h3>
                ${recommended.length === 0 ? `<div class="empty-state">Place an order to unlock personalized product recommendations!</div>` : `
                    <div class="grid grid-3">
                        ${recommended.map(p => `
                            <div class="biz-card">
                                <div class="flex-between"><span class="badge badge-neutral">${UI.escapeHtml(p.category)}</span><strong>${UI.fmtMoney(p.final_price)}</strong></div>
                                <div><strong>${UI.escapeHtml(p.product_name)}</strong><div class="text-muted">${UI.escapeHtml(p.business_name)}</div></div>
                                <button class="btn btn-primary btn-sm btn-block" data-add="${p.product_id}">+ Add to Cart</button>
                            </div>
                        `).join('')}
                    </div>
                `}
            </div>
        `;

        container.querySelectorAll('[data-open-b]').forEach(btn => {
            btn.onclick = () => openBusiness(Number(btn.dataset.openB));
        });
        container.querySelectorAll('[data-add]').forEach(btn => {
            btn.onclick = async () => {
                const r = await UI.api('/api/customer/cart/items', { method: 'POST', body: { product_id: Number(btn.dataset.add), quantity: 1 } });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) refreshCartBadge();
            };
        });
        container.querySelectorAll('[data-unfav-p]').forEach(btn => {
            btn.onclick = async () => {
                const r = await UI.api('/api/customer/favorites/toggle', { method: 'POST', body: { item_id: Number(btn.dataset.unfavP), item_type: 'Product' } });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderFavorites(container);
            };
        });
        container.querySelectorAll('[data-unfav-b]').forEach(btn => {
            btn.onclick = async () => {
                const r = await UI.api('/api/customer/favorites/toggle', { method: 'POST', body: { item_id: Number(btn.dataset.unfavB), item_type: 'Business' } });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) renderFavorites(container);
            };
        });
    }

    // Table 3.2 / 3.5.e: My Vouchers (viewable even when cart is empty)
    async function renderVouchers(container) {
        const res = await UI.api('/api/customer/vouchers');
        if (!res.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(res.message)}</div>`; return; }
        const vouchers = res.data || [];

        container.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <div>
                        <h2 class="card-title">🎟️ My Available Vouchers (${vouchers.length})</h2>
                        <p class="card-subtitle">Unused, non-expired vouchers ready to apply at checkout.</p>
                    </div>
                    <button class="btn btn-primary btn-sm" id="btn-v-cart">Go to Cart & Checkout →</button>
                </div>
                ${vouchers.length === 0 ? `
                    <div class="empty-state">
                        You don't have any active unused vouchers right now.<br/>
                        <span class="text-muted" style="font-size:0.86rem;">Admins can issue loyalty vouchers to your account, or win a 3/3 Beat the Courier round on any store menu!</span>
                    </div>
                ` : `
                    <div class="grid grid-2">
                        ${vouchers.map(v => window.Showcase ? window.Showcase.renderVoucherTicket(v) : `
                            <div class="biz-card" style="border-style:dashed; border-color:var(--primary);">
                                <div class="flex-between">
                                    <span class="badge badge-info" style="font-size:0.9rem; letter-spacing:0.04em;">${UI.escapeHtml(v.promo_code)}</span>
                                    <strong style="color:var(--success); font-size:1.05rem;">${v.is_percentage ? `${v.amount}% OFF` : `${UI.fmtMoney(v.amount)} OFF`}</strong>
                                </div>
                                <div class="text-muted" style="font-size:0.84rem;">Valid until <strong>${UI.fmtDate(v.expiry_date)}</strong> • Single use on order subtotal</div>
                                <div class="flex mt-1">
                                    <button type="button" class="btn btn-outline btn-sm" data-copy-v="${UI.escapeHtml(v.promo_code)}">📋 Copy Code</button>
                                    <button type="button" class="btn btn-primary btn-sm" onclick="App.navigate('cart')">Apply at Checkout</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                `}
            </div>
        `;

        container.querySelector('#btn-v-cart').onclick = () => window.App.navigate('cart');
        container.querySelectorAll('[data-copy-v]').forEach(btn => {
            btn.onclick = () => {
                navigator.clipboard?.writeText(btn.dataset.copyV);
                UI.toast(`Copied ${btn.dataset.copyV}! Select it at Cart checkout.`, 'success');
            };
        });
    }

    // 3.5.b & 3.5.c: Addresses & Saved Cards + YallaDrop Wallet
    async function renderAccount(container) {
        const [addrRes, cardRes, homeRes] = await Promise.all([
            UI.api('/api/customer/addresses'),
            UI.api('/api/customer/cards'),
            UI.api('/api/customer/home')
        ]);
        if (!addrRes.ok) { container.innerHTML = `<div class="alert alert-danger">${UI.escapeHtml(addrRes.message)}</div>`; return; }
        const { addresses, zones } = addrRes.data;
        const cards = cardRes.ok ? cardRes.data : [];
        const walletBalance = homeRes.ok ? Number(homeRes.data?.profile?.wallet_balance || 0) : 0;
        const zoneOpts = zones.map(z => `<option value="${z.zone_id}">${UI.escapeHtml(z.zone_name)} (Fee: ${UI.fmtMoney(z.delivery_fee)})</option>`).join('');

        container.innerHTML = `
            <div class="card hero-banner-card mb-2">
                <div class="flex-between" style="gap:16px; flex-wrap:wrap;">
                    <div>
                        <span class="badge badge-info" style="margin-bottom:6px;">YallaDrop Wallet</span>
                        <h2 style="font-size:1.65rem; font-weight:800; letter-spacing:-0.02em; color:var(--success);">${UI.fmtMoney(walletBalance)}</h2>
                        <p class="text-muted" style="margin-top:4px;">Available Wallet Balance — use for instant checkout on Wallet orders and receive automatic refunds when orders are cancelled.</p>
                    </div>
                    <div class="flex" style="gap:8px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="App.navigate('cart')">🛒 Review Cart</button>
                        <button type="button" class="btn btn-primary btn-sm" onclick="App.navigate('explore')">🧭 Browse Businesses</button>
                    </div>
                </div>
            </div>

            <div class="grid grid-2" style="align-items:start;">
                <div class="grid">
                    <div class="card">
                        <h3 class="card-title mb-2">Add Delivery Address</h3>
                        <form id="add-addr-form" class="form-grid">
                            <div class="field"><label>Address Description *</label><input name="description" required maxlength="150" placeholder="e.g. Bldg 12, Apt 4, Street 9" /></div>
                            <div class="field"><label>Zone *</label><select name="zone_id" required><option value="">-- Select Zone --</option>${zoneOpts}</select></div>
                            <button type="submit" class="btn btn-primary">Save & Set Active</button>
                        </form>
                    </div>

                    <div class="card">
                        <h3 class="card-title mb-2">My Saved Addresses (${addresses.length})</h3>
                        ${addresses.length === 0 ? `<div class="empty-state">No saved addresses yet.</div>` : `
                            <div class="grid">
                                ${addresses.map(a => `
                                    <div style="padding:12px; border:1px solid ${a.is_active ? 'var(--primary)' : 'var(--border)'}; border-radius:10px; background:${a.is_active ? 'var(--primary-soft)' : 'transparent'};">
                                        <div class="flex-between">
                                            <div>
                                                <strong>${UI.escapeHtml(a.description)}</strong>
                                                <div class="text-muted">Zone: ${UI.escapeHtml(a.zone_name)}</div>
                                            </div>
                                            ${a.is_active ? '<span class="badge badge-success">Active</span>' : `<button class="btn btn-outline btn-sm" data-act="${a.address_id}">Set Active</button>`}
                                        </div>
                                        <div class="flex mt-1">
                                            <button class="btn btn-outline btn-sm" data-edit-a="${a.address_id}">Edit</button>
                                            <button class="btn btn-danger btn-sm" data-del-a="${a.address_id}">Delete</button>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>
                </div>

                <div class="grid">
                    <div class="card">
                        <h3 class="card-title mb-2">Save Payment Card</h3>
                        <p class="text-muted mb-2">For your security, only the last 4 digits are ever displayed after saving.</p>
                        <form id="add-card-form" class="form-grid">
                            <div class="field"><label>16-Digit Card Number *</label><input name="card_no" required maxlength="24" inputmode="numeric" placeholder="4111 1111 1111 1234" /></div>
                            <div class="field"><label>Cardholder Name *</label><input name="card_holder_name" required maxlength="100" placeholder="Name on card" /></div>
                            <div class="field"><label>Expiration Date *</label><input name="expiration_date" type="date" min="${UI.todayISO()}" required /></div>
                            <button type="submit" class="btn btn-primary">Save Card</button>
                        </form>
                    </div>

                    <div class="card">
                        <h3 class="card-title mb-2">My Saved Cards (${cards.length})</h3>
                        ${cards.length === 0 ? `<div class="empty-state">No saved payment cards yet.</div>` : `
                            <div class="grid">
                                ${cards.map(c => window.Showcase ? window.Showcase.renderCard3D(c) : `
                                    <div class="flex-between" style="padding:14px; border:1px solid var(--border); border-radius:12px;">
                                        <div>
                                            <strong>💳 •••• •••• •••• ${UI.escapeHtml(c.last_four_digits)}</strong>
                                            <div class="text-muted">${UI.escapeHtml(c.card_holder_name)} • Expires ${UI.fmtDate(c.expiration_date)}</div>
                                        </div>
                                        ${c.is_expired ? UI.statusBadge('Expired') : UI.statusBadge('Active')}
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>
                </div>
            </div>
        `;

        container.querySelector('#add-addr-form').onsubmit = async (e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.target).entries());
            const r = await UI.api('/api/customer/addresses', { method: 'POST', body });
            UI.toast(r.message, r.ok ? 'success' : 'error');
            if (r.ok) { refreshCartBadge(); renderAccount(container); }
        };

        container.querySelectorAll('[data-act]').forEach(btn => {
            btn.onclick = async () => {
                const r = await UI.api(`/api/customer/addresses/${btn.dataset.act}/activate`, { method: 'POST' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) { refreshCartBadge(); renderAccount(container); }
            };
        });

        container.querySelectorAll('[data-edit-a]').forEach(btn => {
            btn.onclick = () => {
                const a = addresses.find(x => x.address_id == btn.dataset.editA);
                UI.modal({
                    title: 'Edit Address',
                    bodyHtml: `
                        <form id="edit-addr-form" class="form-grid">
                            <div class="field"><label>Description *</label><input name="description" required maxlength="150" value="${UI.escapeHtml(a.description)}" /></div>
                            <div class="field">
                                <label>Zone *</label>
                                <select name="zone_id" required>
                                    ${zones.map(z => `<option value="${z.zone_id}" ${z.zone_id === a.zone_id ? 'selected' : ''}>${UI.escapeHtml(z.zone_name)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
                                <button type="submit" class="btn btn-primary">Save Address</button>
                            </div>
                        </form>
                    `,
                    onMount: (root) => {
                        root.querySelector('#edit-addr-form').onsubmit = async (e) => {
                            e.preventDefault();
                            const body = Object.fromEntries(new FormData(e.target).entries());
                            const r = await UI.api(`/api/customer/addresses/${a.address_id}`, { method: 'PUT', body });
                            UI.toast(r.message, r.ok ? 'success' : 'error');
                            if (r.ok) { UI.closeModal(); renderAccount(container); }
                        };
                    }
                });
            };
        });

        container.querySelectorAll('[data-del-a]').forEach(btn => {
            btn.onclick = async () => {
                const ok = await UI.confirm({
                    title: 'Delete Saved Address?',
                    message: 'Are you sure you want to permanently delete this address?',
                    consequences: 'This address will be removed from your account. If it was your active address, another saved address will become active. Addresses linked to existing carts or active orders cannot be deleted.',
                    confirmText: 'Delete Address',
                    danger: true
                });
                if (!ok) return;
                const r = await UI.api(`/api/customer/addresses/${btn.dataset.delA}`, { method: 'DELETE' });
                UI.toast(r.message, r.ok ? 'success' : 'error');
                if (r.ok) { refreshCartBadge(); renderAccount(container); }
            };
        });

        container.querySelector('#add-card-form').onsubmit = async (e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.target).entries());
            if (!UI.validateCardNo(body.card_no)) {
                UI.toast('Card number must be exactly 16 digits.', 'warning');
                return;
            }
            if (!body.expiration_date || body.expiration_date < UI.todayISO()) {
                UI.toast('Card expiration date cannot be in the past.', 'warning');
                return;
            }
            const r = await UI.api('/api/customer/cards', { method: 'POST', body });
            UI.toast(r.message, r.ok ? 'success' : 'error');
            if (r.ok) { refreshCartBadge(); renderAccount(container); }
        };
    }

    return { getNavItems, renderPage, openBusiness };
})();
