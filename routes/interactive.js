const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { sql, getPool } = require('../config/db');

// Server-side state keyed by customerId:
// completedQuizCustomers: Map<customerId, { completed: true, won: boolean, score: number, total: number, businessName: string }>
// activeQuizSessions: Map<customerId, { quizId, businessId, businessName, questions: [{ q, opts, ans }], currentIdx, score }>
const completedQuizCustomers = new Map();
const activeQuizSessions = new Map();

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

function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function generateServerQuestions(biz, products, others) {
    const validProds = (products || []).filter(p => p && p.name);
    const validOthers = (others || []).filter(p => p && p.name);
    const pool = [];

    validProds.forEach(p => {
        const fp = Number(p.final_price ?? (Number(p.price) - Number(p.discount_amount || 0)));
        if (fp > 0) {
            const d1 = fp + 15;
            const d2 = fp >= 25 ? fp - 10 : fp + 30;
            const label = Number(p.discount_amount || 0) > 0
                ? `What is the discounted price of "${p.name}" at ${biz.name}?`
                : `How much does "${p.name}" cost at ${biz.name}?`;
            pool.push({ q: label, opts: [formatEGP(fp), formatEGP(d1), formatEGP(d2)], ans: 0 });
        }

        if (p.description && p.description.trim().length >= 4) {
            const otherDescs = validProds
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

    if (validProds.length >= 1 && validOthers.length >= 2) {
        const realItem = validProds[Math.floor(Math.random() * validProds.length)].name;
        const fake1 = validOthers[0].name;
        const fake2 = validOthers[1].name;
        if (realItem !== fake1 && realItem !== fake2 && fake1 !== fake2) {
            pool.push({
                q: `Which of these items can you order right now from ${biz.name}?`,
                opts: [realItem, fake1, fake2],
                ans: 0
            });
        }
    }

    const discItem = validProds.find(p => Number(p.discount_amount || 0) > 0);
    if (discItem && validProds.length >= 2) {
        const nonDisc = validProds.filter(p => Number(p.discount_amount || 0) === 0).map(p => p.name);
        const w1 = nonDisc[0] || (validOthers[0] && validOthers[0].name) || 'Zone Delivery Fee';
        const w2 = nonDisc[1] || (validOthers[1] && validOthers[1].name) || 'Extra Cutlery';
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

    return shuffle(pool).slice(0, 3).map(item => {
        const correctText = item.opts[item.ans];
        const mixed = shuffle(item.opts);
        return { q: item.q, opts: mixed, ans: mixed.indexOf(correctText) };
    });
}

function stripAnswers(questions) {
    return questions.map(({ q, opts }) => ({ q, opts }));
}

async function issueRewardVoucher(pool, customerId) {
    const result = await pool.request()
        .input('customer_id', sql.Int, customerId)
        .execute('dbo.sp_ClaimCourierVoucher');
    const row = result.recordset && result.recordset[0];
    if (!row) return { ok: false, message: 'Could not process reward claim.' };
    const voucher = row.promo_code ? {
        promo_code: row.promo_code,
        is_percentage: Boolean(row.is_percentage),
        amount: Number(row.amount),
        expiry_date: row.expiry_date,
        status: row.status
    } : null;
    return {
        ok: Boolean(row.ok),
        alreadyClaimed: Boolean(row.already_claimed),
        message: row.message || '',
        voucher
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

        const pool = await getPool();
        const result = await pool.request()
            .input('business_id', sql.Int, businessId)
            .input('customer_id', sql.Int, Number.isInteger(customerId) ? customerId : null)
            .execute('dbo.sp_GetBusinessQuizData');

        const bizRows = (result.recordsets && result.recordsets[0]) || [];
        if (!bizRows.length) {
            return res.status(404).json({ ok: false, message: 'Active business not found.' });
        }

        const business = bizRows[0];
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
            attempt = { completed: true, won: true, score: 3, total: 3 };
            completedQuizCustomers.set(customerId, attempt);
        }

        if (attempt) {
            return res.json({
                ok: true,
                customerId,
                business,
                products,
                existingVoucher,
                attempt,
                quiz: null
            });
        }

        // Reuse in-progress session if customer already started a round (prevents refresh-cheating AND prevents premature Q1 lockout!)
        let session = activeQuizSessions.get(customerId);
        if (!session) {
            const questions = generateServerQuestions(business, products, otherProducts);
            if (!questions.length) {
                return res.json({ ok: true, customerId, business, products, existingVoucher: null, attempt: null, quiz: null });
            }
            session = {
                quizId: crypto.randomBytes(8).toString('hex'),
                businessId,
                businessName: business.name,
                questions,
                currentIdx: 0,
                score: 0
            };
            activeQuizSessions.set(customerId, session);
        }

        res.json({
            ok: true,
            customerId,
            business,
            products,
            existingVoucher: null,
            attempt: null,
            quiz: {
                quizId: session.quizId,
                businessName: session.businessName,
                currentIdx: session.currentIdx,
                score: session.score,
                total: session.questions.length,
                questions: stripAnswers(session.questions)
            }
        });
    } catch (err) {
        console.error('[GET /api/interactive/business-quiz]', err);
        res.status(500).json({ ok: false, message: 'Could not load business quiz data.' });
    }
});

router.post('/quiz-answer', async (req, res) => {
    try {
        const user = requireCustomer(req, res);
        if (!user) return;

        const customerId = parseInt(user.userId || user.customer_id || user.id, 10);
        if (!Number.isInteger(customerId) || customerId <= 0) {
            return res.status(400).json({ ok: false, message: 'Invalid customer session.' });
        }

        if (completedQuizCustomers.has(customerId)) {
            return res.status(409).json({
                ok: false,
                message: 'You have already completed your one-time Beat the Courier challenge.',
                attempt: completedQuizCustomers.get(customerId)
            });
        }

        const session = activeQuizSessions.get(customerId);
        const { quizId, qIdx, choice } = req.body || {};
        if (!session || session.quizId !== quizId) {
            return res.status(400).json({ ok: false, message: 'No active quiz session found. Please reload the page.' });
        }

        const idx = parseInt(qIdx, 10);
        const chosen = parseInt(choice, 10);
        if (idx !== session.currentIdx) {
            return res.status(409).json({ ok: false, message: 'Question out of order.' });
        }
        const cur = session.questions[idx];
        if (!cur || !Number.isInteger(chosen) || chosen < 0 || chosen >= cur.opts.length) {
            return res.status(400).json({ ok: false, message: 'Invalid answer choice.' });
        }

        const correct = chosen === cur.ans;
        if (correct) session.score += 1;
        session.currentIdx += 1;

        const total = session.questions.length;
        const finished = session.currentIdx >= total;
        let attempt = null;
        let voucher = null;
        let voucherMessage = null;

        if (finished) {
            const won = session.score === total && total > 0;
            attempt = {
                completed: true,
                won,
                score: session.score,
                total,
                businessName: session.businessName,
                completedAt: new Date().toISOString()
            };
            completedQuizCustomers.set(customerId, attempt);
            activeQuizSessions.delete(customerId);

            if (won) {
                const pool = await getPool();
                const claim = await issueRewardVoucher(pool, customerId);
                if (claim.voucher) voucher = claim.voucher;
                if (!claim.ok && claim.message) voucherMessage = claim.message;
            }
        }

        res.json({
            ok: true,
            correct,
            rightIdx: cur.ans,
            score: session.score,
            currentIdx: session.currentIdx,
            total,
            finished,
            attempt,
            voucher,
            voucherMessage
        });
    } catch (err) {
        console.error('[POST /api/interactive/quiz-answer]', err);
        res.status(500).json({ ok: false, message: 'Could not grade quiz answer.' });
    }
});

// Strictly guarded endpoint: only succeeds if server itself verified a 3/3 win for this customer
router.post('/claim-voucher', async (req, res) => {
    try {
        const user = requireCustomer(req, res);
        if (!user) return;

        const customerId = parseInt(user.userId || user.customer_id || user.id, 10);
        if (!Number.isInteger(customerId) || customerId <= 0) {
            return res.status(400).json({ ok: false, message: 'Invalid customer session.' });
        }

        const verified = completedQuizCustomers.get(customerId);
        if (!verified || !verified.completed || !verified.won) {
            return res.status(403).json({
                ok: false,
                message: 'You must complete and win the Beat the Courier challenge (3/3) to claim a voucher.'
            });
        }

        const pool = await getPool();
        const claim = await issueRewardVoucher(pool, customerId);
        if (!claim.ok) {
            return res.status(claim.alreadyClaimed ? 409 : 403).json({
                ok: false,
                alreadyClaimed: claim.alreadyClaimed,
                message: claim.message || 'Could not claim voucher.',
                voucher: claim.voucher
            });
        }

        res.json({ ok: true, voucher: claim.voucher });
    } catch (err) {
        console.error('[POST /api/interactive/claim-voucher]', err);
        res.status(500).json({ ok: false, message: 'Could not generate reward voucher.' });
    }
});

module.exports = router;
