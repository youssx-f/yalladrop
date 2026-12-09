window.YallaInteractive = (function () {
    // -------------------------------------------------------------------------
    // 1. NON-DESTRUCTIVE ROLE-SCOPED INLINE STATUS STRIPS
    //    (Uses upsertStrip so .empty-state buttons & Offline notices stay intact)
    // -------------------------------------------------------------------------
    const HUMOR = {
        orderStatus: {
            'placed': 'Kitchen is firing up — your future self says thanks.',
            'in progress': 'Sizzling & packing — patience is a virtue, hunger is a reality.',
            'preparing': 'Sizzling & packing — patience is a virtue, hunger is a reality.',
            'assigned': 'Yalla! Your courier just claimed the mission.',
            'picked up': 'Scooter in motion. Try not to stare out the window.',
            'on the way': 'Scooter in motion. Try not to stare out the window.',
            'delivered': 'Dropped at your door. Zero dishes harmed in the making of this meal.',
            'cancelled': 'Plot twist: order cancelled. Your wallet is safe.'
        },
        cart: {
            empty: 'Your cart is lighter than a diet soda. Go add something good.',
            solo: 'Solo mission? Respect.',
            duo: 'Solid combo — fuel secured.',
            feast: 'Feast mode unlocked — hope you brought backup.',
            promo: 'Voucher accepted. Financial genius at work.',
            wallet: 'Paid in full with YallaDrop Wallet — smooth.'
        },
        rider: {
            online: 'Helmet strapped, zone open — ready for the next drop.',
            offline: 'Parked & recharging. No parcels chasing you right now.'
        },
        empty: {
            orders: 'No parcels in flight right now — ready when hunger strikes.'
        },
        tagline: "Routing faster than you can say 'فين الأوردر؟'"
    };

    function getTimeVibe() {
        const h = new Date().getHours();
        if (h >= 23 || h < 5) return "Midnight cravings? We don't judge, we just deliver.";
        if (h >= 13 && h <= 16) return 'Peak hunger hours — locking in the fastest route.';
        if (h >= 7 && h <= 10) return 'Morning fuel incoming — coffee & essentials on deck.';
        return HUMOR.tagline;
    }

    function getCurrentRole() {
        const u = window.App && window.App.getCurrentUser ? window.App.getCurrentUser() : null;
        return u ? u.role : null;
    }

    function getActiveNavId() {
        const activeBtn = document.querySelector('#sidebar-nav .nav-item.active');
        if (activeBtn && activeBtn.dataset.nav) return activeBtn.dataset.nav.toLowerCase();
        return '';
    }

    function upsertStrip(parent, className, text, position = 'prepend') {
        if (!parent) return;
        let strip = parent.querySelector(`.${className}`);
        if (!strip) {
            strip = document.createElement('div');
            strip.className = `yd-status-humor ${className}`;
            if (position === 'prepend') {
                parent.insertBefore(strip, parent.firstChild);
            } else {
                parent.appendChild(strip);
            }
        }
        if (strip.textContent !== text) {
            strip.textContent = text;
        }
    }

    // -------------------------------------------------------------------------
    // 2. DATABASE-BACKED "BEAT THE COURIER" TRIVIA + 1-PER-CUSTOMER VOUCHER
    // -------------------------------------------------------------------------
    function formatEGP(val) {
        const n = Number(val || 0);
        return Number.isInteger(n) ? `${n} EGP` : `${n.toFixed(2)} EGP`;
    }

    async function renderCourierChallenge(container, bizName, businessId) {
        if (!businessId || container.dataset.ydMounted === '1') return;
        container.dataset.ydMounted = '1';

        container.innerHTML = `
            <div class="yd-widget-card">
                <span class="badge badge-info">🛵 Beat the Courier • Loading ${UI.escapeHtml(bizName)} challenge...</span>
            </div>
        `;

        const res = await UI.api(`/api/interactive/business-quiz/${businessId}`);
        if (!res || !res.ok) {
            container.remove();
            return;
        }

        let existingVoucher = res.existingVoucher || null;
        let completedAttempt = res.attempt || null;
        const quiz = res.quiz || null;
        const questions = quiz && Array.isArray(quiz.questions) ? quiz.questions : [];
        if (!completedAttempt && !questions.length) {
            container.remove();
            return;
        }

        const quizToken = quiz ? quiz.quizToken : null;
        let qIdx = quiz ? Number(quiz.currentIndex || 0) : questions.length;
        let score = completedAttempt ? Number(completedAttempt.score || 0) : (quiz ? Number(quiz.score || 0) : 0);
        const displayBizName = (quiz && quiz.businessName)
            || (completedAttempt && completedAttempt.businessName)
            || (res.business && res.business.name)
            || bizName;

        let answered = false;
        let claimedVoucher = null;
        let claiming = false;
        let claimAttempted = Boolean(existingVoucher);
        let claimError = null;

        async function claimRewardVoucher() {
            if (!completedAttempt || !completedAttempt.won || existingVoucher || claimedVoucher || claiming || claimAttempted) {
                return;
            }
            claiming = true;
            claimAttempted = true;
            claimError = null;
            paint();

            const cRes = await UI.api('/api/interactive/claim-voucher', { method: 'POST', body: {} });
            claiming = false;
            if (cRes && cRes.ok && cRes.voucher) {
                claimedVoucher = cRes.voucher;
                existingVoucher = cRes.voucher;
                window.Showcase && window.Showcase.confetti();
            } else if (cRes && cRes.alreadyClaimed && cRes.voucher) {
                existingVoucher = cRes.voucher;
                claimError = cRes.message;
            } else {
                claimError = (cRes && cRes.message) || 'Could not issue voucher right now.';
            }
            paint();
        }

        function paint() {
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            const accent = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || (isDark ? '#f59e0b' : '#991b1b');
            const total = completedAttempt ? Number(completedAttempt.total || questions.length || 3) : questions.length;

            if (completedAttempt || qIdx >= questions.length) {
                if (!completedAttempt) {
                    completedAttempt = {
                        completed: true,
                        won: total > 0 && score === total,
                        score,
                        total,
                        businessName: displayBizName
                    };
                }

                const finalScore = Number(completedAttempt.score ?? score);
                const won = Boolean(completedAttempt.won);

                if (won && !existingVoucher && !claimedVoucher && !claiming && !claimAttempted) {
                    claimRewardVoucher();
                    return;
                }

                const activeVoucher = claimedVoucher || existingVoucher;
                const isNewlyClaimed = Boolean(claimedVoucher);
                const voucherValText = activeVoucher
                    ? (activeVoucher.is_percentage ? `${activeVoucher.amount}% OFF` : `${formatEGP(activeVoucher.amount)} OFF`)
                    : '';

                container.innerHTML = `
                    <div class="yd-widget-card" style="max-width:100%; overflow:hidden;">
                        <div class="flex-between" style="flex-wrap:wrap; gap:8px;">
                            <span class="badge ${won ? 'badge-success' : 'badge-neutral'}">
                                ${won ? '🏆 Beat the Courier • Completed & Won!' : '🔒 Beat the Courier • Attempt Completed'}
                            </span>
                            <span style="font-size:0.82rem; font-weight:800; color:${accent};">Final Score: ${finalScore} / ${total}</span>
                        </div>

                        ${won ? `
                            <div style="margin-top:10px; font-weight:700; font-size:0.95rem;">
                                ${isNewlyClaimed
                                    ? `Perfect ${finalScore}/${total}! Your one-time Beat the Courier reward voucher has been added to your account:`
                                    : `You already completed Beat the Courier with a perfect score! Here is your personal reward voucher:`}
                            </div>
                            ${claiming ? `
                                <p class="text-muted mt-1">Generating your personal voucher in SQL Server...</p>
                            ` : activeVoucher ? `
                                <div class="flex-between" style="margin-top:10px; padding:11px 14px; border-radius:11px; background:var(--primary-soft); border:1px dashed var(--primary); flex-wrap:wrap; gap:10px;">
                                    <div style="min-width:0; word-break:break-word;">
                                        <span style="font-size:0.75rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); display:block;">Your Reward Voucher (${voucherValText} • ${UI.escapeHtml(activeVoucher.status || 'Unused')})</span>
                                        <strong style="font-size:1.05rem; letter-spacing:0.04em; color:var(--primary);">${UI.escapeHtml(activeVoucher.promo_code)}</strong>
                                        <span class="text-muted" style="font-size:0.78rem; margin-left:8px;">Expires ${UI.escapeHtml(activeVoucher.expiry_date)}</span>
                                    </div>
                                    <button type="button" class="btn btn-primary btn-sm" id="yd-copy-voucher" style="flex-shrink:0;">📋 Copy Code</button>
                                </div>
                            ` : `
                                <p class="text-muted mt-1">${UI.escapeHtml(claimError || 'Reward voucher could not be issued for this account.')}</p>
                            `}
                        ` : `
                            <div style="margin-top:10px; font-weight:700; font-size:0.94rem;">
                                You scored ${finalScore} out of ${total}. Beat the Courier is a one-shot challenge per account — your attempt is locked!
                            </div>
                        `}
                    </div>
                `;

                const copyBtn = container.querySelector('#yd-copy-voucher');
                if (copyBtn && activeVoucher) {
                    copyBtn.onclick = () => {
                        navigator.clipboard?.writeText(activeVoucher.promo_code);
                        copyBtn.textContent = '✓ Copied!';
                        UI.toast(`Copied ${activeVoucher.promo_code} — select it at Cart checkout!`, 'success');
                    };
                }
                return;
            }

            const cur = questions[qIdx];
            const pct = Math.round((qIdx / total) * 100);

            container.innerHTML = `
                <div class="yd-widget-card" style="max-width:100%; overflow:hidden;">
                    <div class="flex-between" style="flex-wrap:wrap; gap:8px;">
                        <span class="badge badge-info" style="max-width:100%; white-space:normal;">🛵 Beat the Courier • ${UI.escapeHtml(displayBizName)} Challenge</span>
                        <span class="text-muted" style="font-size:0.78rem; font-weight:700;">Q${qIdx + 1}/${total} • Score ${score}${qIdx > 0 ? ' (Resumed)' : ''} (One-Shot Challenge — ${total}/${total} wins a Voucher!)</span>
                    </div>
                    <div style="height:4px; background:var(--border); border-radius:99px; overflow:hidden; margin:10px 0 12px;">
                        <div style="width:${pct}%; height:100%; background:${accent}; transition:width 0.3s ease;"></div>
                    </div>
                    <div style="font-weight:700; font-size:0.92rem; margin-bottom:10px;">${UI.escapeHtml(cur.q)}</div>
                    <div style="display:grid; gap:7px;">
                        ${cur.opts.map((opt, idx) => `
                            <button type="button" class="yd-trivia-opt" data-opt="${idx}">
                                <span><strong>${String.fromCharCode(65 + idx)}.</strong> ${UI.escapeHtml(opt)}</span>
                                <span class="yd-opt-tag"></span>
                            </button>
                        `).join('')}
                    </div>
                </div>
            `;

            container.querySelectorAll('.yd-trivia-opt').forEach(btn => {
                btn.onclick = async () => {
                    if (answered) return;
                    answered = true;
                    const chosen = Number(btn.dataset.opt);
                    const optBtns = Array.from(container.querySelectorAll('.yd-trivia-opt'));
                    optBtns.forEach(b => { b.disabled = true; });

                    const aRes = await UI.api('/api/interactive/quiz-answer', {
                        method: 'POST',
                        body: { quizToken, questionIndex: qIdx, optionIndex: chosen }
                    });

                    if (!aRes || !aRes.ok) {
                        if (aRes && aRes.alreadyCompleted && aRes.attempt) {
                            completedAttempt = aRes.attempt;
                            answered = false;
                            paint();
                            return;
                        }
                        UI.toast((aRes && aRes.message) || 'Could not submit answer. Refreshing challenge...', 'warning');
                        container.dataset.ydMounted = '0';
                        renderCourierChallenge(container, bizName, businessId);
                        return;
                    }

                    const right = Number(aRes.correctOptionIndex);
                    optBtns.forEach((b, i) => {
                        if (i === right) {
                            b.classList.add('correct');
                            b.querySelector('.yd-opt-tag').textContent = '✓';
                        } else if (i === chosen && !aRes.correct) {
                            b.classList.add('wrong');
                            b.querySelector('.yd-opt-tag').textContent = '✕';
                        }
                    });

                    score = Number(aRes.score ?? score);
                    qIdx = Number(aRes.currentIndex ?? (qIdx + 1));

                    setTimeout(() => {
                        if (aRes.completed) {
                            completedAttempt = aRes.attempt || {
                                completed: true,
                                won: Boolean(aRes.won),
                                score,
                                total,
                                businessName: displayBizName
                            };
                        }
                        answered = false;
                        paint();
                    }, 800);
                };
            });
        }

        paint();
    }

    // -------------------------------------------------------------------------
    // 3. EXPRESS LANE GAME (Active Order Waiting Mini-Game)
    // -------------------------------------------------------------------------
    let activeGameCleanup = null;

    function mountExpressLane(container) {
        if (container.dataset.ydGameMounted === '1') return;
        container.dataset.ydGameMounted = '1';

        if (activeGameCleanup) {
            activeGameCleanup();
            activeGameCleanup = null;
        }

        container.innerHTML = `
            <div class="yd-widget-card" style="margin-top:16px; margin-bottom:16px; max-width:100%; overflow:hidden;">
                <div class="flex-between mb-2" style="flex-wrap:wrap; gap:8px;">
                    <div>
                        <span class="badge badge-info">🛵 Express Lane • Live Dispatch Run</span>
                        <span class="text-muted" style="margin-left:8px; font-size:0.8rem;">Grab parcels & gold coins while your order is on the way!</span>
                    </div>
                    <span class="text-muted" style="font-size:0.78rem; font-weight:700;">Controls: ◀ / ▶ or A / D</span>
                </div>
                <div style="display:flex; justify-content:center; align-items:center; flex-direction:column; gap:8px;">
                    <canvas id="yd-express-canvas" width="360" height="330" style="width:100%; max-width:360px; height:auto; aspect-ratio:360 / 330; border-radius:14px; border:1px solid var(--border); background:#11100d; display:block;"></canvas>
                    <div class="flex" style="gap:8px;">
                        <button type="button" class="btn btn-outline btn-sm" id="yd-lane-left">◀ Left (A)</button>
                        <button type="button" class="btn btn-outline btn-sm" id="yd-lane-restart">↻ Restart Run</button>
                        <button type="button" class="btn btn-outline btn-sm" id="yd-lane-right">Right (D) ▶</button>
                    </div>
                </div>
            </div>
        `;

        const canvas = container.querySelector('#yd-express-canvas');
        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;
        const LANES = [W * 0.2, W * 0.5, W * 0.8];

        let targetLane = 1;
        let playerX = LANES[1];
        const playerY = H - 54;
        let parcels = 0;
        let score = 0;
        let bestScore = Number(localStorage.getItem('yd_express_best') || 0);
        let gameOver = false;
        let entities = [];
        let spawnTimer = 0;
        let roadDashOffset = 0;
        let lastTime = performance.now();
        let rafId = null;

        function resetGame() {
            targetLane = 1;
            playerX = LANES[1];
            parcels = 0;
            score = 0;
            gameOver = false;
            entities = [];
            spawnTimer = 0.2;
        }

        function moveLeft() {
            if (gameOver) return;
            targetLane = Math.max(0, targetLane - 1);
        }
        function moveRight() {
            if (gameOver) return;
            targetLane = Math.min(2, targetLane + 1);
        }

        container.querySelector('#yd-lane-left').onclick = moveLeft;
        container.querySelector('#yd-lane-right').onclick = moveRight;
        container.querySelector('#yd-lane-restart').onclick = resetGame;

        function onKeyDown(e) {
            if (!document.body.contains(canvas)) return;
            const tag = (e.target && e.target.tagName) || '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
                e.preventDefault();
                moveLeft();
            } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
                e.preventDefault();
                moveRight();
            } else if ((e.key === ' ' || e.key === 'Enter') && gameOver) {
                e.preventDefault();
                resetGame();
            }
        }
        window.addEventListener('keydown', onKeyDown);

        function spawnWave() {
            const openLane = Math.floor(Math.random() * 3);
            const speedScale = 1 + Math.min(0.65, score / 1400);

            for (let lane = 0; lane < 3; lane++) {
                if (lane === openLane) {
                    if (Math.random() < 0.72) {
                        const isCoin = Math.random() < 0.35;
                        entities.push({
                            lane,
                            x: LANES[lane],
                            y: -26,
                            type: isCoin ? 'coin' : 'package',
                            vy: (isCoin ? 175 : 150) * speedScale
                        });
                    }
                    continue;
                }
                const roll = Math.random();
                if (roll < 0.62) {
                    const slowOrMed = Math.random() < 0.5 ? 0.82 : 1.08;
                    entities.push({
                        lane,
                        x: LANES[lane],
                        y: -26 - Math.random() * 28,
                        type: 'barrier',
                        vy: 135 * slowOrMed * speedScale
                    });
                } else if (roll < 0.82) {
                    entities.push({
                        lane,
                        x: LANES[lane],
                        y: -26,
                        type: 'package',
                        vy: 155 * speedScale
                    });
                }
            }
        }

        function drawTopDownScooter(cx, cy, accent) {
            ctx.save();
            ctx.translate(cx, cy);

            ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
            ctx.beginPath();
            ctx.ellipse(0, 2, 16, 32, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = accent;
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-7, 25);
            ctx.lineTo(-7, 35);
            ctx.stroke();

            ctx.strokeStyle = '#a1a1aa';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(7, 25);
            ctx.lineTo(7, 32);
            ctx.stroke();

            ctx.fillStyle = '#27272a';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.roundRect(-4, -27, 8, 12, 3);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(-8, -10);
            ctx.lineTo(-5, -21);
            ctx.lineTo(5, -21);
            ctx.lineTo(8, -10);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#fde68a';
            ctx.beginPath();
            ctx.ellipse(0, -20, 4, 2, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-19, -9);
            ctx.lineTo(-7, -14);
            ctx.lineTo(7, -14);
            ctx.lineTo(19, -9);
            ctx.stroke();

            ctx.fillStyle = '#111114';
            ctx.lineWidth = 1.5;
            [-21, 21].forEach(mx => {
                ctx.beginPath();
                ctx.arc(mx, -10, 3, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            });

            ctx.fillStyle = '#e4e4e7';
            ctx.beginPath();
            ctx.roundRect(-6.5, -10, 13, 15, 3);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.roundRect(-7.5, 2, 15, 16, 5);
            ctx.fill();

            ctx.fillStyle = '#27272a';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.roundRect(-3.8, 19, 7.6, 7, 2.5);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = accent;
            ctx.strokeStyle = '#111114';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(-9.5, 6, 19, 15, 3.5);
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-9, 13.5);
            ctx.lineTo(9, 13.5);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255,255,255,0.65)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(0, 6.8);
            ctx.lineTo(0, 20.2);
            ctx.stroke();

            ctx.restore();
        }

        function drawPackageSprite(cx, cy, accent) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.fillStyle = accent;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(-13, -11, 26, 22, 4.5);
            ctx.fill();
            ctx.stroke();

            ctx.strokeStyle = '#141310';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(-12, -2);
            ctx.lineTo(12, -2);
            ctx.stroke();

            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.fillRect(-3.5, -10.2, 7, 8);
            ctx.restore();
        }

        function drawGoldCoinSprite(cx, cy) {
            ctx.save();
            ctx.translate(cx, cy);
            const r = 13.5;
            ctx.fillStyle = '#f59e0b';
            ctx.strokeStyle = '#fffbeb';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.save();
            ctx.setLineDash([3, 2.5]);
            ctx.strokeStyle = '#fef3c7';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.8;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(0, 0, r * 0.78, Math.PI * 1.12, Math.PI * 1.48);
            ctx.stroke();

            ctx.fillStyle = '#141311';
            ctx.font = '800 13px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('%', 0, 0.5);
            ctx.restore();
        }

        function drawBarrierSprite(cx, cy) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.fillStyle = '#dc2626';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(-24, -8, 48, 16, 4);
            ctx.fill();
            ctx.stroke();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.6;
            [-12, 0, 12].forEach(sx => {
                ctx.beginPath();
                ctx.moveTo(sx - 4, 7);
                ctx.lineTo(sx + 4, -7);
                ctx.stroke();
            });
            ctx.restore();
        }

        function loop(now) {
            if (!document.body.contains(canvas)) {
                window.removeEventListener('keydown', onKeyDown);
                return;
            }
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;

            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            const cs = getComputedStyle(document.documentElement);
            const accent = cs.getPropertyValue('--primary').trim() || (isDark ? '#f59e0b' : '#991b1b');

            if (!gameOver) {
                const targetX = LANES[targetLane];
                playerX += (targetX - playerX) * Math.min(1, dt * 16);
                roadDashOffset = (roadDashOffset + 165 * dt) % 28;
                score += dt * 12;

                spawnTimer -= dt;
                if (spawnTimer <= 0) {
                    spawnWave();
                    spawnTimer = Math.max(0.78, 1.25 - score / 2200);
                }

                for (let i = entities.length - 1; i >= 0; i--) {
                    const ent = entities[i];
                    ent.y += ent.vy * dt;

                    const dx = Math.abs(ent.x - playerX);
                    const dy = Math.abs(ent.y - playerY);

                    if (ent.type === 'barrier') {
                        if (dx < 26 && dy < 22) {
                            gameOver = true;
                            if (Math.floor(score) > bestScore) {
                                bestScore = Math.floor(score);
                                localStorage.setItem('yd_express_best', String(bestScore));
                            }
                        }
                    } else if (dx < 24 && dy < 26) {
                        if (ent.type === 'package') {
                            parcels++;
                            score += 25;
                        } else {
                            score += 50;
                        }
                        entities.splice(i, 1);
                        continue;
                    }

                    if (ent.y > H + 30) entities.splice(i, 1);
                }
            }

            ctx.fillStyle = '#11100d';
            ctx.fillRect(0, 0, W, H);

            ctx.strokeStyle = 'rgba(245, 158, 11, 0.32)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(16, 10);
            ctx.lineTo(16, H - 10);
            ctx.moveTo(W - 16, 10);
            ctx.lineTo(W - 16, H - 10);
            ctx.stroke();

            ctx.save();
            ctx.strokeStyle = '#2e2a22';
            ctx.lineWidth = 2;
            ctx.setLineDash([14, 14]);
            ctx.lineDashOffset = -roadDashOffset;
            [W * 0.35, W * 0.65].forEach(lx => {
                ctx.beginPath();
                ctx.moveTo(lx, 10);
                ctx.lineTo(lx, H - 10);
                ctx.stroke();
            });
            ctx.restore();

            entities.forEach(ent => {
                if (ent.type === 'package') drawPackageSprite(ent.x, ent.y, accent);
                else if (ent.type === 'coin') drawGoldCoinSprite(ent.x, ent.y);
                else drawBarrierSprite(ent.x, ent.y);
            });

            drawTopDownScooter(playerX, playerY, accent);

            ctx.fillStyle = 'rgba(17, 16, 13, 0.82)';
            ctx.fillRect(18, 8, W - 36, 26);
            ctx.font = '700 12px Inter, sans-serif';
            ctx.textBaseline = 'middle';

            ctx.fillStyle = cs.getPropertyValue('--success').trim() || '#14b8a6';
            ctx.textAlign = 'left';
            ctx.fillText(`Parcels: ${parcels}`, 26, 21);

            ctx.fillStyle = '#f7f5f0';
            ctx.textAlign = 'center';
            ctx.fillText(`Score: ${Math.floor(score)}`, W / 2, 21);

            ctx.fillStyle = '#f59e0b';
            ctx.textAlign = 'right';
            ctx.fillText(`Best: ${Math.max(bestScore, Math.floor(score))}`, W - 26, 21);

            if (gameOver) {
                ctx.fillStyle = 'rgba(13, 12, 10, 0.82)';
                ctx.fillRect(24, H * 0.30, W - 48, 126);
                ctx.strokeStyle = accent;
                ctx.lineWidth = 1.5;
                ctx.strokeRect(24, H * 0.30, W - 48, 126);

                ctx.fillStyle = '#f7f5f0';
                ctx.font = '800 16px Inter, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('Roadblock Hit! Dispatch Paused', W / 2, H * 0.30 + 34);

                ctx.fillStyle = '#a69f91';
                ctx.font = '600 12px Inter, sans-serif';
                ctx.fillText(`Parcels Grabbed: ${parcels}  •  Score: ${Math.floor(score)}`, W / 2, H * 0.30 + 62);

                ctx.fillStyle = accent;
                ctx.font = '700 12px Inter, sans-serif';
                ctx.fillText('Press Space or click Restart Run to ride again', W / 2, H * 0.30 + 94);
            }

            rafId = requestAnimationFrame(loop);
        }

        rafId = requestAnimationFrame(loop);
        activeGameCleanup = () => {
            window.removeEventListener('keydown', onKeyDown);
            if (rafId) cancelAnimationFrame(rafId);
        };
    }

    // -------------------------------------------------------------------------
    // 4. ROLE-SCOPED NON-INVASIVE DOM OBSERVER
    // -------------------------------------------------------------------------
    let lastOpenedBusinessId = null;

    function hookBusinessClicks() {
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-open-biz], [data-open-b], [data-biz-id], [data-business-id], [data-id]');
            if (btn) {
                const raw = btn.dataset.openBiz || btn.dataset.openB || btn.dataset.bizId || btn.dataset.businessId || btn.dataset.id;
                if (raw && !isNaN(Number(raw))) {
                    lastOpenedBusinessId = Number(raw);
                }
            }
        }, true);
    }

    function enhancePage() {
        const content = document.getElementById('page-content');
        if (!content || content.querySelector('.boot-loader')) return;

        const role = getCurrentRole();
        const navId = getActiveNavId();
        const pageText = content.textContent || '';

        // Rider View -> Reactive Shift Humor (preserves Offline empty state!)
        if (role === 'Rider' && navId === 'deliveries') {
            const badges = Array.from(content.querySelectorAll('.badge')).map(b => b.textContent.trim().toLowerCase());
            const isOnline = badges.includes('available') || badges.includes('online');
            upsertStrip(content, 'yd-rider-humor', `🛵 ${isOnline ? HUMOR.rider.online : HUMOR.rider.offline}`, 'prepend');
            return;
        }

        // Everything below runs strictly for signed-in Customers
        if (role !== 'Customer') return;

        const idHolder = content.querySelector('[data-business-page-id]');
        const isBusinessMenuPage = Boolean(idHolder);

        // 1. EXPLORE VIEW -> Time-of-day reactive greeting strip
        if (navId === 'explore' && !isBusinessMenuPage) {
            upsertStrip(content, 'yd-explore-humor', `⚡ ${getTimeVibe()}`, 'prepend');
        }

        // 2. BUSINESS MENU VIEW -> Verified SQL "Beat the Courier" challenge
        if (isBusinessMenuPage && !content.querySelector('#yd-courier-trivia-slot')) {
            const titleEl = content.querySelector('h2, h3, .card-title');
            const bizName = titleEl ? titleEl.textContent.trim() : 'Local Partner';
            const domId = Number(idHolder.dataset.businessPageId);
            const resolvedBizId = domId || lastOpenedBusinessId || null;

            if (resolvedBizId) {
                const slot = document.createElement('div');
                slot.id = 'yd-courier-trivia-slot';
                slot.style.marginBottom = '18px';
                const firstCard = content.querySelector('.card, .grid');
                if (firstCard && firstCard.parentNode) {
                    firstCard.parentNode.insertBefore(slot, firstCard.nextSibling);
                    renderCourierChallenge(slot, bizName, resolvedBizId);
                }
            }
        }

        // 3. CART VIEW -> Non-destructive strip (keeps Create Cart / Manage Addresses buttons intact!)
        if (navId === 'cart') {
            const emptyEl = content.querySelector('.empty-state');
            if (emptyEl) {
                upsertStrip(content, 'yd-cart-humor', `🥤 ${HUMOR.cart.empty}`, 'prepend');
            } else {
                let itemCount = 0;
                content.querySelectorAll('tbody tr').forEach(tr => {
                    const cells = tr.querySelectorAll('td');
                    const qMatch = cells[1] && (cells[1].textContent || '').match(/\b(\d+)\b/);
                    itemCount += qMatch ? Number(qMatch[1]) : 1;
                });

                const hasPromoApplied = /-\s*EGP\s*[1-9]|promo applied|voucher applied/i.test(pageText);
                const methodSel = content.querySelector('#co-method');
                const walletChecked = (methodSel && methodSel.value === 'Wallet')
                    || !!content.querySelector('input[type="radio"][value="Wallet"]:checked');

                let msg = HUMOR.cart.solo;
                if (walletChecked) msg = HUMOR.cart.wallet;
                else if (hasPromoApplied) msg = HUMOR.cart.promo;
                else if (itemCount >= 4) msg = HUMOR.cart.feast;
                else if (itemCount >= 2) msg = HUMOR.cart.duo;

                upsertStrip(content, 'yd-cart-humor', `✨ ${msg}`, 'prepend');
            }
        }

        // 4. MY ORDERS VIEW -> Post-checkout success banner ONLY when Checkout_Cart succeeded + Express Lane game
        if (navId === 'orders' && !isBusinessMenuPage) {
            const emptyEl = content.querySelector('.empty-state');
            if (emptyEl) {
                upsertStrip(content, 'yd-orders-empty-humor', `🛵 ${HUMOR.empty.orders}`, 'prepend');
            }

            let activeOrderCards = [];
            content.querySelectorAll('.card').forEach(card => {
                const header = card.querySelector('.card-header') || card.firstElementChild;
                const primaryBadge = header ? header.querySelector('.badge') : card.querySelector('.badge');
                if (!primaryBadge) return;

                const st = (primaryBadge.textContent || '').trim().toLowerCase();
                const isActive = ['placed', 'in progress', 'preparing', 'assigned', 'picked up', 'on the way'].includes(st);
                if (isActive) activeOrderCards.push(card);

                if (HUMOR.orderStatus[st]) {
                    let strip = card.querySelector('.yd-order-status-humor');
                    const desired = `💬 ${HUMOR.orderStatus[st]}`;
                    if (!strip) {
                        strip = document.createElement('div');
                        strip.className = 'yd-status-humor yd-order-status-humor';
                        if (header) header.insertAdjacentElement('afterend', strip);
                    }
                    if (strip.textContent !== desired) strip.textContent = desired;
                }
            });

            if (activeOrderCards.length > 0) {
                const firstActiveCard = activeOrderCards[0];
                const lastActiveCard = activeOrderCards[activeOrderCards.length - 1];

                // Show "Order placed successfully!" ONLY when customer.js sets __ydOrderJustPlaced after r.ok
                if (window.__ydOrderJustPlaced === true) {
                    window.__ydOrderJustPlaced = false;
                    let banner = content.querySelector('#yd-order-placed-banner');
                    if (!banner) {
                        banner = document.createElement('div');
                        banner.id = 'yd-order-placed-banner';
                        banner.className = 'alert alert-success';
                        banner.style.marginBottom = '16px';
                        banner.innerHTML = `
                            <span style="font-size:1.2rem;">✅</span>
                            <div>
                                <strong>Order placed successfully!</strong>
                                <div style="font-size:0.84rem; opacity:0.9;">Your order details are right below — play Express Lane underneath while your courier heads your way.</div>
                            </div>
                        `;
                    }
                    if (firstActiveCard.previousElementSibling !== banner) {
                        firstActiveCard.parentNode.insertBefore(banner, firstActiveCard);
                    }
                }

                let gameSlot = content.querySelector('#yd-express-lane-slot');
                if (!gameSlot) {
                    gameSlot = document.createElement('div');
                    gameSlot.id = 'yd-express-lane-slot';
                }
                if (lastActiveCard.nextElementSibling !== gameSlot) {
                    lastActiveCard.insertAdjacentElement('afterend', gameSlot);
                }
                mountExpressLane(gameSlot);
            }
        }
    }

    function init() {
        hookBusinessClicks();
        const target = document.getElementById('app') || document.body;
        let scheduled = false;
        const observer = new MutationObserver(() => {
            if (scheduled) return;
            scheduled = true;
            requestAnimationFrame(() => {
                scheduled = false;
                enhancePage();
            });
        });
        observer.observe(target, { childList: true, subtree: true });
        document.addEventListener('change', () => enhancePage(), true);
        enhancePage();
    }

    document.addEventListener('DOMContentLoaded', init);
    return { mountExpressLane, renderCourierChallenge };
})();
