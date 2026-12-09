window.AuthView = (function () {
    let mode = 'login';
    let role = 'Customer';
    let zones = [];
    let simStep = 0;

    // TEMPORARY TESTING HELPER: Set to false before final submission to hide 1-click seed quick-fill presets
    const SHOW_TEMP_SEED_PRESETS = true;

    const SEED_ACCOUNTS = {
        Customer: [
            { label: 'Ahmed (Active • EGP 500)', username: 'ahmed.salem', password: 'Pass@017' },
            { label: 'Sara (Order #7 • Susp. Fav)', username: 'sara.mostafa', password: 'Pass@018' },
            { label: 'Omar (Zamalek)', username: 'omar.khaled', password: 'Pass@019' },
            { label: 'Nour (Unavail Cart Item)', username: 'nour.tamer', password: 'Pass@022' },
            { label: 'Youssef (Blacklisted)', username: 'youssef.amin', password: 'Pass@021' }
        ],
        Partner: [
            { label: 'Tarek (Active • Koshary)', username: 'tarek.fouad', password: 'Pass@004' },
            { label: 'Dina (Pending • Zamalek)', username: 'dina.fathy', password: 'Pass@008' },
            { label: 'Rania (Suspended)', username: 'rania.ezz', password: 'Pass@009' },
            { label: 'Nabil (Rejected • Re-Submit)', username: 'nabil.fares', password: 'Pass@024' },
            { label: 'Mai (No Business Yet)', username: 'mai.lotfy', password: 'Pass@011' }
        ],
        Rider: [
            { label: 'Ali (Online • Maadi)', username: 'ali.ibrahim', password: 'Pass@012' },
            { label: 'Mostafa (Online • Maadi)', username: 'mostafa.kamal', password: 'Pass@013' },
            { label: 'Yehia (Offline • Maadi)', username: 'yehia.saad', password: 'Pass@014' },
            { label: 'Ziad (Online • Zamalek)', username: 'ziad.nabil', password: 'Pass@015' },
            { label: 'Fady (Online • New Cairo)', username: 'fady.ramzy', password: 'Pass@016' }
        ],
        Admin: [
            { label: 'Mona (Super Admin)', username: 'mona.hassan', password: 'Pass@001' },
            { label: 'Karim (Maadi Admin)', username: 'karim.adel', password: 'Pass@002' },
            { label: 'Hana (Zamalek Admin)', username: 'hana.samir', password: 'Pass@003' }
        ]
    };

    const BRAND_LOGO_SVG = `
        <svg class="brand-logo-svg" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <rect width="40" height="40" rx="11" fill="#111114"/>
            <rect x="0.6" y="0.6" width="38.8" height="38.8" rx="10.4" stroke="#27272A" stroke-width="1.2"/>
            <line x1="7" y1="12.5" x2="12" y2="12.5" stroke="var(--logo-accent)" stroke-width="2" stroke-linecap="round"/>
            <line x1="6" y1="20.5" x2="10" y2="20.5" stroke="#A1A1AA" stroke-width="1.8" stroke-linecap="round"/>
            <rect x="9.5" y="14.5" width="7.5" height="6.2" rx="1.4" fill="var(--logo-accent)"/>
            <path d="M12.5 25.5L17.5 20.5H23.5L28 25.5" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M23.5 20.5L25.5 14.5H28.5" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="12.5" cy="26.5" r="3.4" stroke="#FFFFFF" stroke-width="2.2" fill="#111114"/>
            <circle cx="28" cy="26.5" r="3.4" stroke="#FFFFFF" stroke-width="2.2" fill="#111114"/>
        </svg>
    `;

    const PARCEL_ONLY_SVG = `
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="4" y="6" width="16" height="13" rx="2.5" fill="var(--logo-accent)"/>
            <path d="M4 10.5H20" stroke="#111114" stroke-width="1.6"/>
            <path d="M10 6V10.5H14V6" fill="#FFFFFF" fill-opacity="0.85"/>
        </svg>
    `;

    const SCOOTER_PARCEL_SVG = `
        <svg width="24" height="24" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <line x1="5" y1="12.5" x2="11" y2="12.5" stroke="var(--logo-accent)" stroke-width="2.4" stroke-linecap="round"/>
            <rect x="8.5" y="13.5" width="8.5" height="7" rx="1.5" fill="var(--logo-accent)"/>
            <path d="M12 26L17.5 20.5H24L28.5 26" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M24 20.5L26 14H29.5" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="12" cy="27" r="3.8" stroke="#FFFFFF" stroke-width="2.4" fill="#111114"/>
            <circle cx="28.5" cy="27" r="3.8" stroke="#FFFFFF" stroke-width="2.4" fill="#111114"/>
        </svg>
    `;

    const SIM_STAGES = [
        {
            left: '16.66%',
            fill: '0%',
            badge: 'Auto-Packed',
            status: 'Order validated, fee calculated & parcel packed at Business',
            pill: 0,
            hasBike: false
        },
        {
            left: '50%',
            fill: '33.33%',
            badge: 'In Transit • 6m',
            status: 'Parcel loaded onto Rider scooter — auto-routed in your zone',
            pill: 1,
            hasBike: true
        },
        {
            left: '83.33%',
            fill: '66.66%',
            badge: 'Delivered ✓',
            status: 'Parcel arrived at Customer door — receipt & earnings settled',
            pill: 2,
            hasBike: true
        }
    ];

    async function render(container) {
        const zRes = await UI.api('/api/auth/zones');
        zones = zRes.ok ? zRes.data : [];

        container.innerHTML = `
            <div class="auth-shell">
                <div class="auth-hero">
                    <div class="flex-between">
                        <div class="brand-mark">
                            ${BRAND_LOGO_SVG}
                            <div>
                                <span>YallaDrop</span>
                                <span class="brand-sub">Automated Local Fulfillment</span>
                            </div>
                        </div>
                        <span class="badge badge-info">${zones.length ? `${zones.length} Zones Online` : 'Instant Dispatch'}</span>
                    </div>

                    <div class="hero-center">
                        <div>
                            <h1>From store to door.</h1>
                        </div>

                        <div class="dispatch-card">
                            <div class="flex-between">
                                <span style="font-size:0.74rem; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; color:var(--text-muted);">Automated Handoff</span>
                                <span class="badge badge-info" id="sim-eta-badge">${SIM_STAGES[simStep].badge}</span>
                            </div>

                            <div class="route-stage">
                                <div class="route-mover" id="sim-mover" style="left:${SIM_STAGES[simStep].left};">
                                    <div class="mover-badge" id="sim-mover-icon">
                                        ${SIM_STAGES[simStep].hasBike ? SCOOTER_PARCEL_SVG : PARCEL_ONLY_SVG}
                                    </div>
                                </div>

                                <div class="route-nodes">
                                    <div class="route-track-base"></div>
                                    <div class="route-track-active" id="sim-line-fill" style="width:${SIM_STAGES[simStep].fill};"></div>

                                    <button type="button" class="route-node ${simStep === 0 ? 'current' : 'done'}" data-sim="0">
                                        <span class="route-node-dot">🏪</span>
                                        <span>Business</span>
                                    </button>
                                    <button type="button" class="route-node ${simStep === 1 ? 'current' : simStep > 1 ? 'done' : ''}" data-sim="1">
                                        <span class="route-node-dot">🛵</span>
                                        <span>Rider</span>
                                    </button>
                                    <button type="button" class="route-node ${simStep === 2 ? 'current' : ''}" data-sim="2">
                                        <span class="route-node-dot">🏠</span>
                                        <span>Customer</span>
                                    </button>
                                </div>
                            </div>

                            <div class="text-muted" id="sim-status-text" style="text-align:center; font-size:0.83rem;">
                                ${SIM_STAGES[simStep].status}
                            </div>

                            <div class="auto-pills">
                                <div class="auto-pill ${simStep === 0 ? 'lit' : ''}" data-pill="0">
                                    <strong>⚡ Auto-Total</strong>
                                    <span>Fees & promos instant</span>
                                </div>
                                <div class="auto-pill ${simStep === 1 ? 'lit' : ''}" data-pill="1">
                                    <strong>🧭 Zone Match</strong>
                                    <span>Nearest rider paired</span>
                                </div>
                                <div class="auto-pill ${simStep === 2 ? 'lit' : ''}" data-pill="2">
                                    <strong>✓ Live Sync</strong>
                                    <span>Status & payout updated</span>
                                </div>
                            </div>

                            <button type="button" class="btn btn-outline btn-sm btn-block" id="btn-sim-next">
                                ▶ Advance Dispatch Step
                            </button>
                        </div>
                    </div>

                    <div class="text-muted" style="font-size:0.8rem;">
                        YallaDrop • Smart Local Business Delivery & Fulfillment
                    </div>
                </div>

                <div class="auth-panel">
                    <div class="auth-card" id="auth-card-body"></div>
                </div>
            </div>
        `;

        function updateSimUI() {
            const st = SIM_STAGES[simStep];
            const etaEl = container.querySelector('#sim-eta-badge');
            const moverEl = container.querySelector('#sim-mover');
            const iconEl = container.querySelector('#sim-mover-icon');
            const fillEl = container.querySelector('#sim-line-fill');
            const txtEl = container.querySelector('#sim-status-text');

            if (etaEl) etaEl.textContent = st.badge;
            if (moverEl) moverEl.style.left = st.left;
            if (iconEl) iconEl.innerHTML = st.hasBike ? SCOOTER_PARCEL_SVG : PARCEL_ONLY_SVG;
            if (fillEl) fillEl.style.width = st.fill;
            if (txtEl) txtEl.textContent = st.status;

            container.querySelectorAll('[data-sim]').forEach(btn => {
                const idx = Number(btn.dataset.sim);
                btn.classList.toggle('current', idx === simStep);
                btn.classList.toggle('done', idx < simStep);
            });
            container.querySelectorAll('[data-pill]').forEach(p => {
                p.classList.toggle('lit', Number(p.dataset.pill) === simStep);
            });
        }

        container.querySelector('#btn-sim-next').onclick = () => {
            simStep = (simStep + 1) % 3;
            updateSimUI();
        };
        container.querySelectorAll('[data-sim]').forEach(btn => {
            btn.onclick = () => {
                simStep = Number(btn.dataset.sim);
                updateSimUI();
            };
        });

        renderCard();
    }

    function renderCard() {
        const card = document.getElementById('auth-card-body');
        if (!card) return;

        if (role === 'Admin' && mode === 'register') mode = 'login';

        const roleTabs = ['Customer', 'Partner', 'Rider', 'Admin'].map(r => `
            <button type="button" class="tab-btn ${role === r ? 'active' : ''}" data-role="${r}">${r}</button>
        `).join('');

        const modeTabs = `
            <div class="tabs" style="margin-bottom:14px;">
                <button type="button" class="tab-btn ${mode === 'login' ? 'active' : ''}" data-mode="login">Sign In</button>
                ${role !== 'Admin' ? `<button type="button" class="tab-btn ${mode === 'register' ? 'active' : ''}" data-mode="register">Create Account</button>` : ''}
            </div>
        `;

        card.innerHTML = `
            <div class="flex-between mb-2">
                <div>
                    <h2 style="font-size:1.38rem; font-weight:800;">${mode === 'login' ? 'Sign in to YallaDrop' : `Join as ${role}`}</h2>
                    <p class="text-muted">${mode === 'login' ? 'Select your role and enter your credentials.' : 'Create your account in seconds.'}</p>
                </div>
                <button type="button" class="btn btn-outline btn-sm" id="auth-theme-btn" title="Switch Light / Dark Mode">🌓 Theme</button>
            </div>

            <div class="tabs" id="role-tabs">${roleTabs}</div>
            ${modeTabs}
            <div id="auth-form-area"></div>
        `;

        card.querySelector('#auth-theme-btn').onclick = () => window.App.toggleTheme();
        card.querySelectorAll('#role-tabs .tab-btn').forEach(btn => {
            btn.onclick = () => {
                role = btn.dataset.role;
                if (role === 'Admin') mode = 'login';
                renderCard();
            };
        });
        card.querySelectorAll('[data-mode]').forEach(btn => {
            btn.onclick = () => {
                mode = btn.dataset.mode;
                renderCard();
            };
        });

        const area = card.querySelector('#auth-form-area');
        if (mode === 'login') renderLoginForm(area);
        else renderRegisterForm(area);
    }

    function renderLoginForm(area) {
        const presets = SEED_ACCOUNTS[role] || [];
        const tempDrawerHtml = (SHOW_TEMP_SEED_PRESETS && presets.length) ? `
            <details class="seed-drawer">
                <summary>
                    <span>⚡ Temp Seed Quick-Login (${presets.length} ${UI.escapeHtml(role)} Accounts)</span>
                    <span class="badge badge-neutral">1-Click Fill</span>
                </summary>
                <div class="seed-drawer-body">
                    ${presets.map((p, i) => `
                        <button type="button" class="btn btn-accent btn-sm" data-seed-idx="${i}">⚡ ${UI.escapeHtml(p.label)}</button>
                    `).join('')}
                </div>
            </details>
        ` : '';

        area.innerHTML = `
            ${tempDrawerHtml}

            <form id="login-form" class="form-grid">
                <div id="login-error-banner" class="login-inline-error hidden" role="alert">
                    <span>⚠️</span>
                    <span id="login-error-text">Wrong username or password</span>
                </div>

                <div class="field" id="field-login-user">
                    <label for="login-username">Username</label>
                    <input id="login-username" name="username" type="text" required maxlength="30" placeholder="Enter your username" autocomplete="username" />
                </div>
                <div class="field" id="field-login-pass">
                    <label for="login-password">Password</label>
                    <div class="password-wrap">
                        <input id="login-password" name="password" type="password" required maxlength="30" placeholder="Enter your password" autocomplete="current-password" />
                        <button type="button" class="password-toggle" tabindex="-1">👁</button>
                    </div>
                </div>
                <button type="submit" class="btn btn-primary btn-block" id="btn-login-submit">Sign In as ${UI.escapeHtml(role)}</button>
            </form>
        `;
        UI.bindPasswordToggles(area);

        const bannerEl = area.querySelector('#login-error-banner');
        const bannerTxt = area.querySelector('#login-error-text');
        const uField = area.querySelector('#field-login-user');
        const pField = area.querySelector('#field-login-pass');

        function clearLoginError() {
            bannerEl.classList.add('hidden');
            uField.classList.remove('field-error', 'blink-twice');
            pField.classList.remove('field-error', 'blink-twice');
        }

        function triggerLoginError(msg) {
            bannerTxt.textContent = msg || 'Wrong username or password';
            bannerEl.classList.remove('hidden');
            uField.classList.add('field-error');
            pField.classList.add('field-error');
            uField.classList.remove('blink-twice');
            pField.classList.remove('blink-twice');
            void uField.offsetWidth;
            uField.classList.add('blink-twice');
            pField.classList.add('blink-twice');
        }

        area.querySelector('#login-username').addEventListener('input', clearLoginError);
        area.querySelector('#login-password').addEventListener('input', clearLoginError);

        area.querySelectorAll('[data-seed-idx]').forEach(btn => {
            btn.onclick = () => {
                clearLoginError();
                const p = presets[Number(btn.dataset.seedIdx)];
                if (!p) return;
                area.querySelector('#login-username').value = p.username;
                area.querySelector('#login-password').value = p.password;
                UI.toast(`Filled ${p.label} (${p.username}).`, 'info');
            };
        });

        area.querySelector('#login-form').onsubmit = async (e) => {
            e.preventDefault();
            clearLoginError();
            const username = area.querySelector('#login-username').value.trim();
            const password = area.querySelector('#login-password').value;
            if (!username || !password) {
                triggerLoginError('Please enter both your username and password.');
                return;
            }
            const btn = area.querySelector('#btn-login-submit');
            btn.disabled = true;
            const res = await UI.api('/api/auth/login', { method: 'POST', body: { role, username, password } });
            btn.disabled = false;
            if (!res.ok) {
                triggerLoginError(res.message || 'Wrong username or password');
                return;
            }
            UI.toast(res.message, 'success');
            window.App.setUser(res.user);
        };
    }

    function renderRegisterForm(area) {
        const zoneOptions = zones.map(z =>
            `<option value="${z.zone_id}">${UI.escapeHtml(z.zone_name)} (Fee: ${UI.fmtMoney(z.delivery_fee)})</option>`
        ).join('');

        area.innerHTML = `
            <div class="temp-demo-box">
                <span><strong>Quick Fill:</strong> Populate valid unique ${UI.escapeHtml(role)} details</span>
                <button type="button" class="btn btn-accent btn-sm" id="btn-temp-reg">Auto-Fill Form</button>
            </div>

            <form id="reg-form" class="form-grid">
                <div class="form-row-3">
                    <div class="field"><label>First Name *</label><input name="first_name" required maxlength="30" placeholder="Omar" /></div>
                    <div class="field"><label>Middle Name</label><input name="middle_name" maxlength="30" placeholder="Optional" /></div>
                    <div class="field"><label>Last Name *</label><input name="last_name" required maxlength="30" placeholder="Hassan" /></div>
                </div>
                <div class="form-row-2">
                    <div class="field"><label>Username *</label><input name="username" required maxlength="30" placeholder="omar.hassan" /></div>
                    <div class="field">
                        <label>Password *</label>
                        <div class="password-wrap">
                            <input name="password" type="password" required minlength="6" maxlength="30" placeholder="6–30 characters" />
                            <button type="button" class="password-toggle" tabindex="-1">👁</button>
                        </div>
                    </div>
                </div>
                <div class="form-row-2">
                    <div class="field"><label>Email *</label><input name="email" type="email" required maxlength="100" placeholder="omar@example.com" /></div>
                    <div class="field"><label>Phone (11 digits)</label><input name="phone" maxlength="20" inputmode="numeric" placeholder="01012345678" /></div>
                </div>
                <div class="field"><label>Date of Birth</label><input name="dob" type="date" max="${UI.todayISO()}" /></div>

                ${role === 'Rider' ? `
                    <div class="form-row-2">
                        <div class="field">
                            <label>Vehicle Type *</label>
                            <select name="vehicle_type" required>
                                <option value="Motorcycle">Motorcycle</option>
                                <option value="Scooter">Scooter</option>
                                <option value="Bicycle">Bicycle</option>
                                <option value="Car">Car</option>
                            </select>
                        </div>
                        <div class="field">
                            <label>Delivery Zone *</label>
                            <select name="zone_id" required>
                                <option value="">-- Select Zone --</option>
                                ${zoneOptions}
                            </select>
                        </div>
                    </div>
                    <div class="form-row-2">
                        <div class="field"><label>Plate Number *</label><input name="plate_no" required maxlength="15" placeholder="ABC-1234" /></div>
                        <div class="field"><label>License Number *</label><input name="license_no" required maxlength="20" placeholder="LIC-998877" /></div>
                    </div>
                ` : ''}

                <button type="submit" class="btn btn-primary btn-block" id="btn-reg-submit">Create ${UI.escapeHtml(role)} Account</button>
            </form>
        `;
        UI.bindPasswordToggles(area);

        area.querySelector('#btn-temp-reg').onclick = () => {
            const f = area.querySelector('#reg-form');
            const s = String(Date.now()).slice(-5) + String(Math.floor(10 + Math.random() * 89));
            f.first_name.value = role === 'Customer' ? 'Youssef' : role === 'Partner' ? 'Salma' : 'Tarek';
            f.middle_name.value = '';
            f.last_name.value = `User${s.slice(-3)}`;
            f.username.value = `${role.toLowerCase()}_${s}`;
            f.password.value = `Pass@${s.slice(-4)}`;
            f.email.value = `${role.toLowerCase()}_${s}@example.com`;
            f.phone.value = `011${s.padEnd(8, '2').slice(0, 8)}`;
            f.dob.value = '2001-06-15';
            if (role === 'Rider') {
                f.vehicle_type.value = 'Motorcycle';
                f.plate_no.value = `EG-${s.slice(-5)}`;
                f.license_no.value = `DL-${s}`;
                if (zones.length) f.zone_id.value = zones[0].zone_id;
            }
            UI.toast('Filled valid registration info!', 'info');
        };

        area.querySelector('#reg-form').onsubmit = async (e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.target).entries());
            if (!body.password || body.password.length < 6 || body.password.length > 30) { UI.toast('Password must be between 6 and 30 characters.', 'warning'); return; }
            if (body.phone && !UI.validatePhone(body.phone)) { UI.toast('Phone number must be exactly 11 digits.', 'warning'); return; }
            if (body.dob && body.dob > UI.todayISO()) { UI.toast('Date of birth must be in the past.', 'warning'); return; }
            const btn = area.querySelector('#btn-reg-submit');
            btn.disabled = true;
            const res = await UI.api(`/api/auth/register/${role.toLowerCase()}`, { method: 'POST', body });
            btn.disabled = false;
            if (!res.ok) { UI.toast(res.message, 'error'); return; }
            UI.toast(res.message, 'success');
            mode = 'login';
            renderCard();
            const uInp = document.getElementById('login-username');
            const pInp = document.getElementById('login-password');
            if (uInp) uInp.value = body.username;
            if (pInp) pInp.value = body.password;
        };
    }

    return { render, BRAND_LOGO_SVG };
})();
