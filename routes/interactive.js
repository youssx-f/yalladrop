const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const { sql, getPool } = require('../config/db');

// Disk-backed 1-attempt store per customer (persists across server restarts and complements dbo.Voucher)
const STORE_PATH = path.join(__dirname, '..', '.quiz_attempts.json');
const STORE_TMP_PATH = `${STORE_PATH}.tmp`;

const completedQuizCustomers = new Map();
const activeQuizSessions = new Map();
const claimingVoucherCustomers = new Set();

function loadQuizStore() {
    try {
        if (!fs.existsSync(STORE_PATH)) return;
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        if (!raw.trim()) return;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.completed && typeof parsed.completed === 'object') {
            for (const [k, v] of Object.entries(parsed.completed)) {
                const cid = parseInt(k, 10);
                if (Number.isInteger(cid) && cid > 0 && v && typeof v === 'object') {
                    completedQuizCustomers.set(cid, v);
                }
            }
        }
        if (parsed && parsed.active && typeof parsed.active === 'object') {
            for (const [k, v] of Object.entries(parsed.active)) {
                const cid = parseInt(k, 10);
                if (Number.isInteger(cid) && cid > 0 && v && typeof v === 'object' && Array.isArray(v.questions) && v.questions.length > 0 && !completedQuizCustomers.has(cid)) {
                    activeQuizSessions.set(cid, v);
                }
            }
        }
    } catch (err) {
        console.warn('[interactive] Failed to load persisted quiz store:', err.message);
    }
}

function saveQuizStore() {
    try {
        const payload = {
            completed: Object.fromEntries(completedQuizCustomers.entries()),
            active: Object.fromEntries(activeQuizSessions.entries())
        };
        fs.writeFileSync(STORE_TMP_PATH, JSON.stringify(payload, null, 2), 'utf8');
        fs.renameSync(STORE_TMP_PATH, STORE_PATH);
    } catch (err) {
        console.warn('[interactive] Failed to persist quiz store:', err.message);
    }
}

function resetQuizAttempts() {
    completedQuizCustomers.clear();
    activeQuizSessions.clear();
    claimingVoucherCustomers.clear();
    try {
        if (fs.existsSync(STORE_TMP_PATH)) fs.unlinkSync(STORE_TMP_PATH);
        if (fs.existsSync(STORE_PATH)) fs.unlinkSync(STORE_PATH);
    } catch (err) {
        console.warn('[interactive] Failed to clear persisted quiz store:', err.message);
    }
}

loadQuizStore();

function requireCustomer(req, res) {
    const u = req.session && req.session.user;
    if (!u || u.role !== 'Customer') {
        res.status(403).json({ ok: false, message: 'Please sign in as a Customer.' });
        return null;
    }
    return u;
}

function formatEGP(val) {
    const n = Number(val || 0);
    return Number.isInteger(n) ? `${n} EGP` : `${n.toFixed(2)} EGP`;
}

function shuffleWithCrypto(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function generateServerQuestions(biz = {}, rawProducts = [], rawOtherProducts = []) {
    const products = (rawProducts || []).filter(p => p && p.name);
    const others = (rawOtherProducts || []).filter(p => p && p.name);
    const pool = [];

    products.forEach(p => {
        const fp = Number(p.final_price ?? (Number(p.price) - Number(p.discount_amount || 0)));
        if (fp > 0) {
            const d1 = fp + 15;
            const d2 = fp >= 25 ? fp - 10 : fp + 30;
            const label = Number(p.discount_amount || 0) > 0
                ? `What is the discounted price of "${p.name}" at ${biz.name}?`
                : `How much does "${p.name}" cost at ${biz.name}?`;
            pool.push({
                q: label,
                opts: [formatEGP(fp), formatEGP(d1), formatEGP(d2)],
                ans: 0
            });
        }

        if (p.description && p.description.trim().length >= 4) {
            const otherDescs = products
                .filter(x => x.name !== p.name && x.description && x.description !== p.description)
                .map(x => x.description);
            const fallbackDescs = ['Sparkling mineral water', 'Extra spicy garlic dip', 'Imported espresso beans'];
            const wrong1 = otherDescs[0] || fallbackDescs[0];
            const wrong2 = otherDescs[1] || fallbackDescs[1];
            if (wrong1 !== p.description && wrong2 !== p.description && wrong1 !== wrong2) {
                pool.push({
                    q: `How is "${p.name}" described on ${biz.name}'s menu?`,
                    opts: [p.description, wrong1, wrong2],
                    ans: 0
                });
            }
        }
    });

    if (products.length >= 1 && others.length >= 2) {
        const realItem = products[crypto.randomInt(products.length)].name;
        const fake1 = others[0].name;
        const fake2 = others[1].name;
        if (realItem !== fake1 && realItem !== fake2 && fake1 !== fake2) {
            pool.push({
                q: `Which of these items can you order right now from ${biz.name}?`,
                opts: [realItem, fake1, fake2],
                ans: 0
            });
        }
    }

    const discItem = products.find(p => Number(p.discount_amount || 0) > 0);
    if (discItem && products.length >= 2) {
        const nonDisc = products.filter(p => Number(p.discount_amount || 0) === 0).map(p => p.name);
        const w1 = nonDisc[0] || (others[0] && others[0].name) || 'Zone Delivery Fee';
        const w2 = nonDisc[1] || (others[1] && others[1].name) || 'Extra Cutlery';
        pool.push({
            q: `Which item at ${biz.name} currently has a ${formatEGP(discItem.discount_amount)} discount?`,
            opts: [discItem.name, w1, w2],
            ans: 0
        });
    }

    if (biz.zone_name) {
        const allZones = ['Maadi', 'Zamalek', 'New Cairo', 'Heliopolis'].filter(z => z.toLowerCase() !== biz.zone_name.toLowerCase());
        pool.push({
            q: `Which Cairo delivery zone is ${biz.name} located in?`,
            opts: [biz.zone_name, allZones[0], allZones[1]],
            ans: 0
        });
    }

    if (biz.delivery_fee) {
        const fee = Number(biz.delivery_fee);
        const feeChoices = [15, 20, 25, 30].filter(f => f !== fee);
        pool.push({
            q: `What is the zone delivery fee for ordering from ${biz.name} (${biz.zone_name})?`,
            opts: [formatEGP(fee), formatEGP(feeChoices[0]), formatEGP(feeChoices[1])],
            ans: 0
        });
    }

    const selected = shuffleWithCrypto(pool).slice(0, 3);
    return selected.map(item => {
        const correctText = item.opts[item.ans];
        const mixed = shuffleWithCrypto(item.opts);
        return {
            q: item.q,
            opts: mixed,
            ans: mixed.indexOf(correctText)
        };
    });
}

function sanitizeSessionForClient(session) {
    return {
        quizToken: session.quizToken,
        businessId: session.businessId,
        businessName: session.businessName,
        currentIndex: session.currentIndex,
        score: session.score,
        total: session.questions.length,
        questions: session.questions.map(({ q, opts }) => ({ q, opts }))
    };
}

router.get('/business-quiz/:businessId', async (req, res) => {
    try {
        const user = requireCustomer(req, res);
        if (!user) return;

        const businessId = parseInt(req.params.businessId, 10);
        const customerId = parseInt(user.userId || user.customer_id || user.id, 10);
        if (!Number.isInteger(businessId) || businessId <= 0) {
            return res.status(400).json({ ok: false, message: 'Invalid business ID.' });
        }
        if (!Number.isInteger(customerId) || customerId <= 0) {
            return res.status(400).json({ ok: false, message: 'Invalid customer session.' });
        }

        const pool = await getPool();
        const result = await pool.request()
            .input('business_id', sql.Int, businessId)
            .input('customer_id', sql.Int, customerId)
            .execute('dbo.sp_GetBusinessQuizData');

        const bizRows = (result.recordsets && result.recordsets[0]) || [];
        if (!bizRows.length) {
            return res.status(404).json({ ok: false, message: 'Active business not found.' });
        }

        const products = (result.recordsets && result.recordsets[1]) || [];
        const otherProducts = (result.recordsets && result.recordsets[2]) || [];
        const existingRow = result.recordsets && result.recordsets[3] && result.recordsets[3][0];
        const existingVoucher = existingRow ? {
            promo_code: existingRow.promo_code,
            is_percentage: Boolean(existingRow.is_percentage),
            amount: Number(existingRow.amount),
            expiry_date: existingRow.expiry_date,
            status: existingRow.status
        } : null;

        let attempt = completedQuizCustomers.get(customerId) || null;
        if (!attempt && existingVoucher) {
            attempt = {
                completed: true,
                won: true,
                score: 3,
                total: 3,
                businessName: bizRows[0].name || 'Local Partner',
                voucherClaimed: true
            };
            completedQuizCustomers.set(customerId, attempt);
            activeQuizSessions.delete(customerId);
            saveQuizStore();
        }

        if (attempt) {
            return res.json({
                ok: true,
                customerId,
                business: bizRows[0],
                products,
                existingVoucher,
                attempt,
                quiz: null
            });
        }

        let session = activeQuizSessions.get(customerId) || null;
        const canReuse = session
            && Array.isArray(session.questions)
            && session.questions.length > 0
            && (session.currentIndex > 0 || session.businessId === businessId);

        if (!canReuse) {
            const questions = generateServerQuestions(bizRows[0], products, otherProducts);
            if (questions.length > 0) {
                session = {
                    quizToken: crypto.randomBytes(16).toString('hex'),
                    businessId,
                    businessName: bizRows[0].name || 'Local Partner',
                    currentIndex: 0,
                    score: 0,
                    questions
                };
                activeQuizSessions.set(customerId, session);
                saveQuizStore();
            } else {
                session = null;
            }
        }

        res.json({
            ok: true,
            customerId,
            business: bizRows[0],
            products,
            existingVoucher: null,
            attempt: null,
            quiz: session ? sanitizeSessionForClient(session) : null
        });
    } catch (err) {
        console.error('[GET /api/interactive/business-quiz]', err);
        res.status(500).json({ ok: false, message: 'Could not load business quiz data.' });
    }
});

router.post('/quiz-answer', (req, res) => {
    const user = requireCustomer(req, res);
    if (!user) return;

    const customerId = parseInt(user.userId || user.customer_id || user.id, 10);
    if (!Number.isInteger(customerId) || customerId <= 0) {
        return res.status(400).json({ ok: false, message: 'Invalid customer session.' });
    }

    if (completedQuizCustomers.has(customerId)) {
        return res.status(409).json({
            ok: false,
            alreadyCompleted: true,
            attempt: completedQuizCustomers.get(customerId),
            message: 'You have already completed your one-time Beat the Courier attempt.'
        });
    }

    const session = activeQuizSessions.get(customerId);
    const quizToken = req.body && req.body.quizToken;
    if (!session || typeof quizToken !== 'string' || quizToken !== session.quizToken) {
        return res.status(400).json({
            ok: false,
            message: 'Quiz session expired or invalid. Please reload this page to resume.'
        });
    }

    const questionIndex = Number(req.body && req.body.questionIndex);
    if (!Number.isInteger(questionIndex) || questionIndex !== session.currentIndex) {
        return res.status(409).json({
            ok: false,
            message: 'Question already answered or out of sequence.',
            currentIndex: session.currentIndex,
            score: session.score
        });
    }

    const cur = session.questions[questionIndex];
    const optionIndex = Number(req.body && req.body.optionIndex);
    if (!cur || !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= cur.opts.length) {
        return res.status(400).json({ ok: false, message: 'Invalid option selected.' });
    }

    const correct = optionIndex === cur.ans;
    if (correct) session.score += 1;
    session.currentIndex += 1;
    const total = session.questions.length;

    if (session.currentIndex >= total) {
        const won = session.score === total && total > 0;
        const attempt = {
            completed: true,
            won,
            score: session.score,
            total,
            businessName: session.businessName,
            voucherClaimed: false,
            completedAt: new Date().toISOString()
        };
        completedQuizCustomers.set(customerId, attempt);
        activeQuizSessions.delete(customerId);
        saveQuizStore();

        return res.json({
            ok: true,
            correct,
            correctOptionIndex: cur.ans,
            score: attempt.score,
            currentIndex: session.currentIndex,
            total,
            completed: true,
            won,
            attempt
        });
    }

    saveQuizStore();
    return res.json({
        ok: true,
        correct,
        correctOptionIndex: cur.ans,
        score: session.score,
        currentIndex: session.currentIndex,
        total,
        completed: false,
        won: false
    });
});

router.post('/claim-voucher', async (req, res) => {
    const user = requireCustomer(req, res);
    if (!user) return;

    const customerId = parseInt(user.userId || user.customer_id || user.id, 10);
    if (!Number.isInteger(customerId) || customerId <= 0) {
        return res.status(400).json({ ok: false, message: 'Invalid customer session.' });
    }

    const attempt = completedQuizCustomers.get(customerId);
    if (!attempt || !attempt.completed) {
        return res.status(403).json({
            ok: false,
            message: 'Complete and win Beat the Courier with a perfect score to unlock your reward voucher.'
        });
    }
    if (!attempt.won) {
        return res.status(403).json({
            ok: false,
            message: 'You have already used your one-time Beat the Courier attempt without a perfect score.'
        });
    }

    if (claimingVoucherCustomers.has(customerId)) {
        return res.status(409).json({ ok: false, message: 'Voucher claim already in progress.' });
    }

    claimingVoucherCustomers.add(customerId);
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, customerId)
            .execute('dbo.sp_ClaimCourierVoucher');

        const row = result.recordset && result.recordset[0];
        if (!row) {
            return res.status(500).json({ ok: false, message: 'Could not process reward claim.' });
        }

        if (!row.ok) {
            if (row.already_claimed) {
                attempt.voucherClaimed = true;
                saveQuizStore();
            }
            return res.status(row.already_claimed ? 409 : 403).json({
                ok: false,
                alreadyClaimed: Boolean(row.already_claimed),
                message: row.message || 'Could not claim voucher.',
                voucher: row.promo_code ? {
                    promo_code: row.promo_code,
                    is_percentage: Boolean(row.is_percentage),
                    amount: Number(row.amount),
                    expiry_date: row.expiry_date,
                    status: row.status
                } : null
            });
        }

        attempt.voucherClaimed = true;
        saveQuizStore();
        res.json({
            ok: true,
            voucher: {
                promo_code: row.promo_code,
                is_percentage: Boolean(row.is_percentage),
                amount: Number(row.amount),
                expiry_date: row.expiry_date,
                status: row.status
            }
        });
    } catch (err) {
        console.error('[POST /api/interactive/claim-voucher]', err);
        res.status(500).json({ ok: false, message: 'Could not generate reward voucher.' });
    } finally {
        claimingVoucherCustomers.delete(customerId);
    }
});

router.resetQuizAttempts = resetQuizAttempts;
module.exports = router;
