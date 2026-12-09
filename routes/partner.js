const express = require('express');
const router = express.Router();
const {
    sql, getPool, formatSqlTime, localDateISO, optStr, normTime,
    parseId, parseNum, isValidDateISO, isValidTime, isValidPhone
} = require('../config/db');
const { sendProcResponse, handleServerError } = require('../utils/messages');

function requirePartner(req, res, next) {
    if (!req.session.user || req.session.user.role !== 'Partner') {
        return res.status(403).json({ ok: false, message: 'Partner access required. Please sign in as a Partner.' });
    }
    next();
}

router.use(requirePartner);

async function getPartnerBusiness(pool, partnerId) {
    const res = await pool.request()
        .input('partner_id', sql.Int, partnerId)
        .query('SELECT * FROM dbo.h_MyBusiness(@partner_id)');
    return res.recordset[0] || null;
}

// 3.4.b: Partner home & business status
router.get('/business', async (req, res) => {
    try {
        const pool = await getPool();
        const partnerId = req.session.user.userId;
        const [biz, zonesRes] = await Promise.all([
            getPartnerBusiness(pool, partnerId),
            pool.request().query('SELECT * FROM h_ZoneList ORDER BY zone_name')
        ]);

        let phones = [];
        if (biz) {
            const pRes = await pool.request()
                .input('business_id', sql.Int, biz.business_id)
                .query('SELECT phone FROM dbo.h_BusinessPhones(@business_id)');
            phones = pRes.recordset.map(r => r.phone);
            biz.opening_hour = formatSqlTime(biz.opening_hour);
            biz.closing_hour = formatSqlTime(biz.closing_hour);
        }

        res.json({
            ok: true,
            data: { business: biz, phones, zones: zonesRes.recordset }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.b: Register or re-register (if Rejected) business
router.post('/business/register', async (req, res) => {
    try {
        const {
            name, description, link_website, zone_id, opening_hour, closing_hour,
            expected_delivery_time, phone, business_type, cuisine_type, food_category, pharmacy_type
        } = req.body;
        const cleanPhone = optStr(phone);
        const openStr = optStr(opening_hour);
        const closeStr = optStr(closing_hour);
        if (cleanPhone && !isValidPhone(cleanPhone)) {
            return res.status(400).json({ ok: false, message: 'Phone number must be exactly 11 digits (e.g. 01012345678).' });
        }
        if (!openStr || !isValidTime(openStr) || !closeStr || !isValidTime(closeStr)) {
            return res.status(400).json({ ok: false, message: 'Please enter valid opening and closing hours (HH:MM).' });
        }
        const parsedDeliveryTime = parseId(expected_delivery_time);
        if (expected_delivery_time !== undefined && expected_delivery_time !== '' && parsedDeliveryTime === null) {
            return res.status(400).json({ ok: false, message: 'Expected delivery time must be a positive whole number of minutes.' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('partner_id', sql.Int, req.session.user.userId)
            .input('name', sql.VarChar(100), optStr(name))
            .input('description', sql.VarChar(255), optStr(description))
            .input('link_website', sql.VarChar(255), optStr(link_website))
            .input('zone_id', sql.Int, parseId(zone_id))
            .input('opening_hour', sql.VarChar(8), normTime(openStr))
            .input('closing_hour', sql.VarChar(8), normTime(closeStr))
            .input('expected_delivery_time', sql.Int, parsedDeliveryTime)
            .input('phone', sql.Char(11), cleanPhone)
            .input('business_type', sql.VarChar(20), optStr(business_type))
            .input('cuisine_type', sql.VarChar(50), business_type === 'Restaurant' ? optStr(cuisine_type) : null)
            .input('food_category', sql.VarChar(50), business_type === 'Restaurant' ? optStr(food_category) : null)
            .input('pharmacy_type', sql.VarChar(50), business_type === 'Pharmacy' ? optStr(pharmacy_type) : null)
            .execute('Register_Business');
        return sendProcResponse(res, 'Register_Business', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.b: Update hours, website, and/or add phone
router.put('/business/info', async (req, res) => {
    try {
        const pool = await getPool();
        const biz = await getPartnerBusiness(pool, req.session.user.userId);
        if (!biz) {
            return res.status(400).json({ ok: false, message: 'You need to register a business first.' });
        }
        const { opening_hour, closing_hour, phone, link_website } = req.body;
        const cleanPhone = optStr(phone);
        const openStr = optStr(opening_hour);
        const closeStr = optStr(closing_hour);
        if (cleanPhone && !isValidPhone(cleanPhone)) {
            return res.status(400).json({ ok: false, message: 'Phone number must be exactly 11 digits (e.g. 01012345678).' });
        }
        if ((openStr && !isValidTime(openStr)) || (closeStr && !isValidTime(closeStr))) {
            return res.status(400).json({ ok: false, message: 'Please enter valid opening and closing hours (HH:MM).' });
        }
        const result = await pool.request()
            .input('business_id', sql.Int, biz.business_id)
            .input('opening_hour', sql.VarChar(8), normTime(openStr))
            .input('closing_hour', sql.VarChar(8), normTime(closeStr))
            .input('phone', sql.Char(11), cleanPhone)
            .input('link_website', sql.VarChar(255), optStr(link_website))
            .execute('Update_Business_Info');
        return sendProcResponse(res, 'Update_Business_Info', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.c: List partner products
router.get('/products', async (req, res) => {
    try {
        const pool = await getPool();
        const partnerId = req.session.user.userId;
        const [biz, prodRes] = await Promise.all([
            getPartnerBusiness(pool, partnerId),
            pool.request().input('partner_id', sql.Int, partnerId).query('SELECT * FROM dbo.h_MyProducts(@partner_id) ORDER BY product_id DESC')
        ]);
        res.json({ ok: true, data: { business: biz, products: prodRes.recordset } });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.c: Add or edit product (Upsert_Product)
router.post('/products', async (req, res) => {
    try {
        const pool = await getPool();
        const biz = await getPartnerBusiness(pool, req.session.user.userId);
        if (!biz) {
            return res.status(400).json({ ok: false, message: 'Register your business before adding products.' });
        }
        const { product_id, name, description, category, price, is_available } = req.body;
        const prodId = product_id !== undefined && product_id !== null && product_id !== '' ? parseId(product_id) : null;
        if (product_id !== undefined && product_id !== null && product_id !== '' && prodId === null) {
            return res.status(400).json({ ok: false, message: 'Invalid product ID.' });
        }
        const parsedPrice = parseNum(price);
        if (parsedPrice === null || parsedPrice <= 0) {
            return res.status(400).json({ ok: false, message: 'Please enter a valid price greater than 0.' });
        }
        const result = await pool.request()
            .input('business_id', sql.Int, biz.business_id)
            .input('product_id', sql.Int, prodId)
            .input('name', sql.VarChar(100), optStr(name))
            .input('description', sql.VarChar(255), optStr(description))
            .input('category', sql.VarChar(50), optStr(category))
            .input('price', sql.Decimal(10, 2), parsedPrice)
            .input('is_available', sql.Bit, is_available === false || is_available === 0 || is_available === '0' ? 0 : 1)
            .execute('Upsert_Product');
        return sendProcResponse(res, 'Upsert_Product', result.returnValue, {},
            prodId ? `Product "${optStr(name)}" updated successfully.` : `Product "${optStr(name)}" added to your menu.`);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.c: Toggle product status
router.put('/products/:id/status', async (req, res) => {
    try {
        const productId = parseId(req.params.id);
        if (!productId) {
            return res.status(400).json({ ok: false, message: 'Invalid product ID.' });
        }
        const pool = await getPool();
        const myProds = await pool.request()
            .input('partner_id', sql.Int, req.session.user.userId)
            .query('SELECT product_id FROM dbo.h_MyProducts(@partner_id)');
        if (!myProds.recordset.some(p => p.product_id === productId)) {
            return res.status(403).json({ ok: false, message: 'You can only update products belonging to your own business.' });
        }

        const { is_available } = req.body;
        const availBit = is_available === true || is_available === 1 || is_available === '1' ? 1 : 0;
        const result = await pool.request()
            .input('product_id', sql.Int, productId)
            .input('is_available', sql.Bit, availBit)
            .execute('Toggle_Product_Status');
        return sendProcResponse(res, 'Toggle_Product_Status', result.returnValue, {},
            availBit ? 'Product is now Active and visible to customers.' : 'Product deactivated.');
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.c: Set or remove product promotion
router.put('/products/:id/promotion', async (req, res) => {
    try {
        const productId = parseId(req.params.id);
        if (!productId) {
            return res.status(400).json({ ok: false, message: 'Invalid product ID.' });
        }
        const pool = await getPool();
        const myProds = await pool.request()
            .input('partner_id', sql.Int, req.session.user.userId)
            .query('SELECT product_id FROM dbo.h_MyProducts(@partner_id)');
        if (!myProds.recordset.some(p => p.product_id === productId)) {
            return res.status(403).json({ ok: false, message: 'You can only promote products belonging to your own business.' });
        }

        const { discount_amount } = req.body;
        const disc = parseNum(discount_amount);
        if (disc === null || disc < 0) {
            return res.status(400).json({ ok: false, message: 'Discount must be a valid non-negative number.' });
        }
        const result = await pool.request()
            .input('product_id', sql.Int, productId)
            .input('discount_amount', sql.Decimal(10, 2), disc)
            .execute('Set_Product_Promotion');
        return sendProcResponse(res, 'Set_Product_Promotion', result.returnValue, {},
            disc === 0 ? 'Promotion discount removed.' : `Promotion discount set to EGP ${Number(disc).toFixed(2)}.`);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.4.d: Business sales report & feedback overview
router.get('/performance', async (req, res) => {
    try {
        const pool = await getPool();
        const biz = await getPartnerBusiness(pool, req.session.user.userId);
        if (!biz) {
            return res.json({ ok: true, data: { business: null, sales: [], feedback: null } });
        }
        const today = localDateISO();
        const fromDate = optStr(req.query.from_date) || '2020-01-01';
        const toDate = optStr(req.query.to_date) || today;
        if (!isValidDateISO(fromDate) || !isValidDateISO(toDate)) {
            return res.status(400).json({ ok: false, message: 'Please provide valid dates in YYYY-MM-DD format.' });
        }
        if (fromDate > toDate) {
            return res.status(400).json({ ok: false, message: 'Start date must be on or before end date.' });
        }

        const [salesRes, fbRes] = await Promise.all([
            pool.request()
                .input('business_id', sql.Int, biz.business_id)
                .input('from_date', sql.Date, fromDate)
                .input('to_date', sql.Date, toDate)
                .query('SELECT * FROM dbo.BusinessSalesReport(@business_id, @from_date, @to_date) ORDER BY revenue_per_product DESC'),
            pool.request()
                .input('business_id', sql.Int, biz.business_id)
                .query('SELECT * FROM dbo.BusinessFeedbackOverview(@business_id)')
        ]);

        res.json({
            ok: true,
            data: {
                business: biz,
                fromDate,
                toDate,
                sales: salesRes.recordset,
                feedback: fbRes.recordset[0] || {}
            }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

module.exports = router;
