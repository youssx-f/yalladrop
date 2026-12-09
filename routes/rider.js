const express = require('express');
const router = express.Router();
const { sql, getPool, localDateISO, optStr, parseId, isValidDateISO } = require('../config/db');
const { sendProcResponse, handleServerError } = require('../utils/messages');

function requireRider(req, res, next) {
    if (!req.session.user || req.session.user.role !== 'Rider') {
        return res.status(403).json({ ok: false, message: 'Rider access required. Please sign in as a Rider.' });
    }
    next();
}

router.use(requireRider);

// 3.4.e & 3.4.f: Rider Profile + Active Deliveries
router.get('/dashboard', async (req, res) => {
    try {
        const pool = await getPool();
        const riderId = req.session.user.userId;
        const [profRes, activeRes, ratingRes] = await Promise.all([
            pool.request().input('rider_id', sql.Int, riderId).query('SELECT * FROM dbo.h_RiderProfile(@rider_id)'),
            pool.request().input('rider_id', sql.Int, riderId).query('SELECT * FROM dbo.My_Active_Deliveries(@rider_id) ORDER BY assigned_at ASC'),
            pool.request().input('rider_id', sql.Int, riderId).query('SELECT * FROM dbo.My_Rating_Summary(@rider_id)')
        ]);

        res.json({
            ok: true,
            data: {
                profile: profRes.recordset[0] || {},
                activeDeliveries: activeRes.recordset,
                ratingSummary: ratingRes.recordset[0] || {}
            }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.e: Switch Availability
router.put('/availability', async (req, res) => {
    try {
        const { is_available } = req.body;
        const availBit = is_available === true || is_available === 1 || is_available === '1' ? 1 : 0;
        const pool = await getPool();
        const result = await pool.request()
            .input('rider_id', sql.Int, req.session.user.userId)
            .input('is_available', sql.Bit, availBit)
            .execute('Set_Rider_Availability');
        return sendProcResponse(res, 'Set_Rider_Availability', result.returnValue, {},
            availBit ? 'You are now Online and available for new deliveries.' : 'You are now Offline. New deliveries will not be assigned to you.');
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.f: Mark Picked Up
router.post('/deliveries/:id/pickup', async (req, res) => {
    try {
        const deliveryId = parseId(req.params.id);
        if (!deliveryId) {
            return res.status(400).json({ ok: false, message: 'Invalid delivery ID.' });
        }
        const pool = await getPool();
        const active = await pool.request()
            .input('rider_id', sql.Int, req.session.user.userId)
            .query('SELECT delivery_id FROM dbo.My_Active_Deliveries(@rider_id)');
        if (!active.recordset.some(d => d.delivery_id === deliveryId)) {
            return res.status(403).json({ ok: false, message: 'You can only update your own active deliveries.' });
        }

        const result = await pool.request()
            .input('delivery_id', sql.Int, deliveryId)
            .execute('Mark_Picked_Up');
        return sendProcResponse(res, 'Mark_Picked_Up', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.f: Mark Delivered
router.post('/deliveries/:id/deliver', async (req, res) => {
    try {
        const deliveryId = parseId(req.params.id);
        if (!deliveryId) {
            return res.status(400).json({ ok: false, message: 'Invalid delivery ID.' });
        }
        const pool = await getPool();
        const active = await pool.request()
            .input('rider_id', sql.Int, req.session.user.userId)
            .query('SELECT delivery_id FROM dbo.My_Active_Deliveries(@rider_id)');
        if (!active.recordset.some(d => d.delivery_id === deliveryId)) {
            return res.status(403).json({ ok: false, message: 'You can only update your own active deliveries.' });
        }

        const result = await pool.request()
            .input('delivery_id', sql.Int, deliveryId)
            .execute('Mark_Delivered');
        return sendProcResponse(res, 'Mark_Delivered', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.g: Rider Performance (Earnings, Ratings, History)
router.get('/performance', async (req, res) => {
    try {
        const today = localDateISO();
        const fromDate = optStr(req.query.from_date) || '2020-01-01';
        const toDate = optStr(req.query.to_date) || today;
        if (!isValidDateISO(fromDate) || !isValidDateISO(toDate)) {
            return res.status(400).json({ ok: false, message: 'Please provide valid dates in YYYY-MM-DD format.' });
        }
        if (fromDate > toDate) {
            return res.status(400).json({ ok: false, message: 'Start date must be on or before end date.' });
        }

        const pool = await getPool();
        const riderId = req.session.user.userId;
        const [earningsRes, ratingRes, historyRes] = await Promise.all([
            pool.request()
                .input('rider_id', sql.Int, riderId)
                .input('from_date', sql.Date, fromDate)
                .input('to_date', sql.Date, toDate)
                .query('SELECT * FROM dbo.My_Earnings(@rider_id, @from_date, @to_date)'),
            pool.request()
                .input('rider_id', sql.Int, riderId)
                .query('SELECT * FROM dbo.My_Rating_Summary(@rider_id)'),
            pool.request()
                .input('rider_id', sql.Int, riderId)
                .input('from_date', sql.Date, fromDate)
                .input('to_date', sql.Date, toDate)
                .query('SELECT * FROM dbo.My_Delivery_History(@rider_id, @from_date, @to_date) ORDER BY assigned_at DESC')
        ]);

        res.json({
            ok: true,
            data: {
                fromDate,
                toDate,
                earnings: earningsRes.recordset[0] || { completed_deliveries: 0, total_delivery_fees: 0, total_earnings: 0 },
                ratings: ratingRes.recordset[0] || {},
                history: historyRes.recordset
            }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

module.exports = router;
