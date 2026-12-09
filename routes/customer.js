const express = require('express');
const router = express.Router();
const { sql, getPool, formatSqlTime, optStr, parseId, parseNum, isValidDateISO, isValidCard } = require('../config/db');
const { sendProcResponse, handleServerError } = require('../utils/messages');

function requireCustomer(req, res, next) {
    if (!req.session.user || req.session.user.role !== 'Customer') {
        return res.status(403).json({ ok: false, message: 'Customer access required. Please sign in as a Customer.' });
    }
    next();
}

router.use(requireCustomer);

// 3.5.a: Customer home profile + active zone businesses + categories + recommendations
router.get('/home', async (req, res) => {
    try {
        const pool = await getPool();
        const customerId = req.session.user.userId;

        const [profRes, addrRes, catRes, recRes, favBizRes, cartIdRes, zonesRes, zoneCountsRes] = await Promise.all([
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.h_CustomerProfile(@customer_id)'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.h_MyAddresses(@customer_id) ORDER BY is_active DESC, address_id ASC'),
            pool.request().query('SELECT category FROM h_ProductCategories ORDER BY category'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.Recommended_Products(@customer_id)'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.h_MyFavoriteBusinesses(@customer_id)'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT dbo.h_MyActiveCart(@customer_id) AS cart_id'),
            pool.request().query('SELECT * FROM h_ZoneList ORDER BY zone_name'),
            pool.request().query("SELECT zone_name, COUNT(*) AS business_count FROM allBusinessProfiles WHERE status = 'Active' GROUP BY zone_name")
        ]);

        const profile = profRes.recordset[0] || {};
        const cartId = cartIdRes.recordset[0] ? cartIdRes.recordset[0].cart_id : null;

        let zoneBusinesses = [];
        if (profile.active_zone_id) {
            const bzRes = await pool.request()
                .input('zone_id', sql.Int, profile.active_zone_id)
                .query('SELECT * FROM dbo.h_ActiveBusinessesInZone(@zone_id) ORDER BY avg_rating DESC, business_name ASC');
            zoneBusinesses = bzRes.recordset.map(b => ({
                ...b,
                opening_hour: formatSqlTime(b.opening_hour),
                closing_hour: formatSqlTime(b.closing_hour)
            }));
        }

        let cartCount = 0;
        if (cartId) {
            const ciRes = await pool.request()
                .input('cart_id', sql.Int, cartId)
                .query('SELECT ISNULL(SUM(quantity), 0) AS total_qty FROM dbo.h_CartItems(@cart_id)');
            cartCount = ciRes.recordset[0] ? ciRes.recordset[0].total_qty : 0;
        }

        res.json({
            ok: true,
            data: {
                profile,
                addresses: addrRes.recordset,
                zones: zonesRes.recordset.map(z => {
                    const cRow = zoneCountsRes.recordset.find(c => c.zone_name === z.zone_name);
                    return { ...z, business_count: cRow ? Number(cRow.business_count) : 0 };
                }),
                categories: catRes.recordset.map(c => c.category),
                recommended: recRes.recordset,
                favoriteBusinessIds: favBizRes.recordset.map(f => f.business_id),
                zoneBusinesses,
                cartId,
                cartCount
            }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.5.b: Addresses
router.get('/addresses', async (req, res) => {
    try {
        const pool = await getPool();
        const [addrRes, zoneRes] = await Promise.all([
            pool.request().input('customer_id', sql.Int, req.session.user.userId).query('SELECT * FROM dbo.h_MyAddresses(@customer_id) ORDER BY is_active DESC, address_id ASC'),
            pool.request().query('SELECT * FROM h_ZoneList ORDER BY zone_name'),
            pool.request().query("SELECT zone_name, COUNT(*) AS business_count FROM allBusinessProfiles WHERE status = 'Active' GROUP BY zone_name")
        ]);
        res.json({ ok: true, data: { addresses: addrRes.recordset, zones: zoneRes.recordset } });
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/addresses', async (req, res) => {
    try {
        const { description, zone_id } = req.body;
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .input('description', sql.VarChar(150), optStr(description))
            .input('zone_id', sql.Int, parseId(zone_id))
            .execute('Add_Customer_Address');
        return sendProcResponse(res, 'Add_Customer_Address', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

router.put('/addresses/:id', async (req, res) => {
    try {
        const addressId = parseId(req.params.id);
        if (!addressId) return res.status(400).json({ ok: false, message: 'Invalid address ID.' });
        const { description, zone_id } = req.body;
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .input('address_id', sql.Int, addressId)
            .input('description', sql.VarChar(150), optStr(description))
            .input('zone_id', sql.Int, parseId(zone_id))
            .input('action', sql.VarChar(20), 'Update')
            .execute('Update_Delete_Customer_Address');
        return sendProcResponse(res, 'Update_Delete_Customer_Address', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

router.delete('/addresses/:id', async (req, res) => {
    try {
        const addressId = parseId(req.params.id);
        if (!addressId) return res.status(400).json({ ok: false, message: 'Invalid address ID.' });
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .input('address_id', sql.Int, addressId)
            .input('description', sql.VarChar(150), null)
            .input('zone_id', sql.Int, null)
            .input('action', sql.VarChar(20), 'Delete')
            .execute('Update_Delete_Customer_Address');
        return sendProcResponse(res, 'Update_Delete_Customer_Address', result.returnValue, {},
            'Address deleted successfully.');
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/addresses/:id/activate', async (req, res) => {
    try {
        const addressId = parseId(req.params.id);
        if (!addressId) return res.status(400).json({ ok: false, message: 'Invalid address ID.' });
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .input('new_address_id', sql.Int, addressId)
            .execute('Change_Active_Address');
        return sendProcResponse(res, 'Change_Active_Address', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.5.c: Saved Cards (only last 4 digits ever returned)
router.get('/cards', async (req, res) => {
    try {
        const pool = await getPool();
        const [result, nowRes] = await Promise.all([
            pool.request()
                .input('customer_id', sql.Int, req.session.user.userId)
                .query('SELECT * FROM dbo.h_MyCards(@customer_id) ORDER BY card_id DESC'),
            pool.request().query('SELECT server_today FROM h_ServerNow')
        ]);
        const serverToday = nowRes.recordset[0] ? new Date(nowRes.recordset[0].server_today).toISOString().slice(0, 10) : null;
        const cards = result.recordset.map(c => {
            const expISO = c.expiration_date ? new Date(c.expiration_date).toISOString().slice(0, 10) : '';
            return { ...c, is_expired: Boolean(serverToday && expISO && expISO < serverToday) };
        });
        res.json({ ok: true, data: cards });
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/cards', async (req, res) => {
    try {
        const { card_no, card_holder_name, expiration_date } = req.body;
        const cleanCard = card_no ? String(card_no).replace(/\s|-/g, '').trim() : null;
        const cleanExp = optStr(expiration_date);
        if (!cleanCard || !isValidCard(cleanCard)) {
            return res.status(400).json({ ok: false, message: 'Card number must be exactly 16 digits.' });
        }
        if (!cleanExp || !isValidDateISO(cleanExp)) {
            return res.status(400).json({ ok: false, message: 'Please enter a valid expiration date (YYYY-MM-DD).' });
        }
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .input('card_no', sql.Char(16), cleanCard)
            .input('card_holder_name', sql.VarChar(100), optStr(card_holder_name))
            .input('expiration_date', sql.Date, cleanExp)
            .execute('Add_Card');
        return sendProcResponse(res, 'Add_Card', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.6.a: Search businesses by name
router.get('/search', async (req, res) => {
    try {
        const keyword = optStr(req.query.keyword);
        if (!keyword) {
            return res.json({ ok: true, data: [] });
        }
        const pool = await getPool();
        const customerId = req.session.user.userId;

        const profRes = await pool.request()
            .input('customer_id', sql.Int, customerId)
            .query('SELECT active_address_id, active_zone_id FROM dbo.h_CustomerProfile(@customer_id)');
        const prof = profRes.recordset[0] || {};
        if (!prof.active_address_id) {
            return res.status(400).json({ ok: false, message: 'Please add and activate a delivery address first so we can search businesses in your zone.' });
        }

        const [searchRes, ratingsRes, zoneBizRes] = await Promise.all([
            pool.request()
                .input('customer_id', sql.Int, customerId)
                .input('keyword', sql.VarChar(100), keyword)
                .query('SELECT * FROM dbo.Search_Platform(@customer_id, @keyword)'),
            pool.request().query('SELECT * FROM BusinessRatingsSummary'),
            pool.request()
                .input('zone_id', sql.Int, prof.active_zone_id)
                .query('SELECT * FROM dbo.h_ActiveBusinessesInZone(@zone_id)')
        ]);
        const ratingMap = {};
        for (const r of ratingsRes.recordset) ratingMap[r.business_id] = r;
        const zbMap = {};
        for (const zb of zoneBizRes.recordset) zbMap[zb.business_id] = zb;

        const data = searchRes.recordset.map(b => {
            const extra = zbMap[b.business_id] || {};
            const rat = ratingMap[b.business_id] || {};
            return {
                ...b,
                business_type: extra.business_type || null,
                is_open_now: extra.is_open_now,
                expected_delivery_time: extra.expected_delivery_time || null,
                zone_name: extra.zone_name || null,
                avg_rating: rat.avg_rating !== undefined ? rat.avg_rating : null,
                ratings_count: rat.ratings_count || 0
            };
        });
        res.json({ ok: true, data });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.6.a: Browse nearby businesses by product category
router.get('/browse/category', async (req, res) => {
    try {
        const category = optStr(req.query.category);
        const pool = await getPool();
        const profRes = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .query('SELECT active_address_id FROM dbo.h_CustomerProfile(@customer_id)');
        const addressId = profRes.recordset[0] ? profRes.recordset[0].active_address_id : null;
        if (!addressId) {
            return res.status(400).json({ ok: false, message: 'Please add and activate a delivery address first.' });
        }
        if (!category) {
            return res.json({ ok: true, data: [] });
        }

        const [nearbyRes, ratingsRes] = await Promise.all([
            pool.request()
                .input('address_id', sql.Int, addressId)
                .input('product_category', sql.VarChar(50), category)
                .query('SELECT * FROM dbo.Nearby_Businesses_By_Category(@address_id, @product_category)'),
            pool.request().query('SELECT * FROM BusinessRatingsSummary')
        ]);
        const ratingMap = {};
        for (const r of ratingsRes.recordset) ratingMap[r.business_id] = r;

        const data = nearbyRes.recordset.map(b => ({
            ...b,
            avg_rating: ratingMap[b.business_id] ? ratingMap[b.business_id].avg_rating : null,
            ratings_count: ratingMap[b.business_id] ? ratingMap[b.business_id].ratings_count : 0
        }));
        res.json({ ok: true, data });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.6.a: Business details & products (strictly enforces BR-5: Customers only see Active businesses)
router.get('/businesses/:id', async (req, res) => {
    try {
        const businessId = parseId(req.params.id);
        if (!businessId) return res.status(400).json({ ok: false, message: 'Invalid business ID.' });
        const customerId = req.session.user.userId;
        const pool = await getPool();

        const [detRes, prodRes, favBizRes, favProdRes, cartIdRes] = await Promise.all([
            pool.request().input('business_id', sql.Int, businessId).query('SELECT * FROM dbo.h_BusinessDetails(@business_id)'),
            pool.request().input('business_id', sql.Int, businessId).query('SELECT * FROM dbo.h_BusinessProducts(@business_id) ORDER BY category, product_name'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT business_id FROM dbo.h_MyFavoriteBusinesses(@customer_id)'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT product_id FROM dbo.My_Favorites(@customer_id)'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT dbo.h_MyActiveCart(@customer_id) AS cart_id')
        ]);

        const details = detRes.recordset[0];
        if (!details || details.status !== 'Active') {
            return res.status(404).json({ ok: false, message: 'This business is not currently active on the marketplace.' });
        }
        details.opening_hour = formatSqlTime(details.opening_hour);
        details.closing_hour = formatSqlTime(details.closing_hour);

        let cartCount = 0;
        const activeCartId = cartIdRes.recordset[0] ? cartIdRes.recordset[0].cart_id : null;
        if (activeCartId) {
            const ciRes = await pool.request()
                .input('cart_id', sql.Int, activeCartId)
                .query('SELECT ISNULL(SUM(quantity), 0) AS total_qty FROM dbo.h_CartItems(@cart_id)');
            cartCount = ciRes.recordset[0] ? Number(ciRes.recordset[0].total_qty) : 0;
        }

        res.json({
            ok: true,
            data: {
                details,
                products: prodRes.recordset,
                isFavoriteBusiness: favBizRes.recordset.some(f => f.business_id === businessId),
                favoriteProductIds: favProdRes.recordset.map(f => f.product_id),
                cartCount
            }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.6.b: Favorites & Recommendations
router.get('/favorites', async (req, res) => {
    try {
        const pool = await getPool();
        const customerId = req.session.user.userId;
        const [favProdRes, favBizRes, recRes] = await Promise.all([
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.My_Favorites(@customer_id)'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.h_MyFavoriteBusinesses(@customer_id)'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.Recommended_Products(@customer_id)')
        ]);
        res.json({
            ok: true,
            data: {
                favoriteProducts: favProdRes.recordset,
                favoriteBusinesses: favBizRes.recordset,
                recommended: recRes.recordset
            }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/favorites/toggle', async (req, res) => {
    try {
        const { item_id, item_type } = req.body;
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .input('item_id', sql.Int, parseId(item_id))
            .input('item_type', sql.VarChar(20), optStr(item_type))
            .execute('Toggle_Favorite');
        return sendProcResponse(res, 'Toggle_Favorite', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.5.d & 3.5.e: Cart, Checkout Preview & Voucher Discount
router.get('/cart', async (req, res) => {
    try {
        const pool = await getPool();
        const customerId = req.session.user.userId;
        const [profRes, cartIdRes, cardsRes, vouchersRes, zonesRes, nowRes] = await Promise.all([
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.h_CustomerProfile(@customer_id)'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT dbo.h_MyActiveCart(@customer_id) AS cart_id'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.h_MyCards(@customer_id)'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.h_MyVouchers(@customer_id)'),
            pool.request().query('SELECT * FROM h_ZoneList'),
            pool.request().query('SELECT server_today FROM h_ServerNow')
        ]);

        const profile = profRes.recordset[0] || {};
        const cartId = cartIdRes.recordset[0] ? cartIdRes.recordset[0].cart_id : null;
        const zone = zonesRes.recordset.find(z => z.zone_id === profile.active_zone_id) || null;
        const deliveryFeePerBusiness = zone ? Number(zone.delivery_fee) : 0;
        const serverToday = nowRes.recordset[0] ? new Date(nowRes.recordset[0].server_today).toISOString().slice(0, 10) : null;

        const cards = cardsRes.recordset.map(c => {
            const expISO = c.expiration_date ? new Date(c.expiration_date).toISOString().slice(0, 10) : '';
            return { ...c, is_expired: Boolean(serverToday && expISO && expISO < serverToday) };
        });

        let items = [];
        if (cartId) {
            const ciRes = await pool.request()
                .input('cart_id', sql.Int, cartId)
                .query('SELECT * FROM dbo.h_CartItems(@cart_id)');
            items = ciRes.recordset;
        }

        // Fetch business open/active status for businesses in the cart via Table 3.2 helper h_BusinessDetails
        const distinctBizIds = [...new Set(items.map(i => i.business_id))];
        const bizDetailsMap = {};
        await Promise.all(distinctBizIds.map(async (bid) => {
            const bd = await pool.request().input('business_id', sql.Int, bid).query('SELECT * FROM dbo.h_BusinessDetails(@business_id)');
            if (bd.recordset[0]) bizDetailsMap[bid] = bd.recordset[0];
        }));

        const checkoutWarnings = [];
        const byBusinessMap = {};
        let subtotal = 0;
        for (const item of items) {
            const line = Number(item.line_total || 0);
            subtotal += line;
            if (!item.is_available) {
                checkoutWarnings.push(`"${item.product_name}" (${item.business_name}) is currently unavailable — remove it before checking out.`);
            }
            if (!byBusinessMap[item.business_id]) {
                const bd = bizDetailsMap[item.business_id] || {};
                if (bd.status && bd.status !== 'Active') {
                    checkoutWarnings.push(`${item.business_name} is currently ${bd.status} and cannot accept orders.`);
                } else if (bd.is_open_now === false || bd.is_open_now === 0) {
                    checkoutWarnings.push(`${item.business_name} is currently closed (${formatSqlTime(bd.opening_hour)}–${formatSqlTime(bd.closing_hour)}).`);
                }
                if (bd.zone_name && profile.active_zone && bd.zone_name !== profile.active_zone) {
                    checkoutWarnings.push(`${item.business_name} delivers in ${bd.zone_name}, which does not match your active zone (${profile.active_zone}).`);
                }
                byBusinessMap[item.business_id] = {
                    business_id: item.business_id,
                    business_name: item.business_name,
                    is_open_now: bd.is_open_now !== undefined ? Boolean(bd.is_open_now) : true,
                    business_status: bd.status || 'Active',
                    items: [],
                    subtotal: 0,
                    delivery_fee: deliveryFeePerBusiness
                };
            }
            byBusinessMap[item.business_id].items.push(item);
            byBusinessMap[item.business_id].subtotal += line;
        }
        const businessBreakdown = Object.values(byBusinessMap);
        const totalDeliveryFees = businessBreakdown.length * deliveryFeePerBusiness;

        res.json({
            ok: true,
            data: {
                profile,
                cartId,
                items,
                businessBreakdown,
                checkoutWarnings,
                subtotal: Number(subtotal.toFixed(2)),
                deliveryFeePerBusiness,
                totalDeliveryFees: Number(totalDeliveryFees.toFixed(2)),
                cards,
                vouchers: vouchersRes.recordset
            }
        });
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/cart/create', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .execute('Create_Cart');
        return sendProcResponse(res, 'Create_Cart', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

router.post('/cart/items', async (req, res) => {
    try {
        const { product_id, quantity, notes } = req.body;
        const prodId = parseId(product_id);
        const qty = parseId(quantity);
        if (!prodId) return res.status(400).json({ ok: false, message: 'Invalid product ID.' });
        if (!qty) return res.status(400).json({ ok: false, message: 'Please enter a valid quantity (at least 1).' });

        const customerId = req.session.user.userId;
        const pool = await getPool();

        let cartRes = await pool.request()
            .input('customer_id', sql.Int, customerId)
            .query('SELECT dbo.h_MyActiveCart(@customer_id) AS cart_id');
        let cartId = cartRes.recordset[0] ? cartRes.recordset[0].cart_id : null;

        if (!cartId) {
            const createRes = await pool.request()
                .input('customer_id', sql.Int, customerId)
                .execute('Create_Cart');
            if (createRes.returnValue !== 0) {
                return sendProcResponse(res, 'Create_Cart', createRes.returnValue);
            }
            cartRes = await pool.request()
                .input('customer_id', sql.Int, customerId)
                .query('SELECT dbo.h_MyActiveCart(@customer_id) AS cart_id');
            cartId = cartRes.recordset[0] ? cartRes.recordset[0].cart_id : null;
        }

        const addRes = await pool.request()
            .input('cart_id', sql.Int, cartId)
            .input('product_id', sql.Int, prodId)
            .input('quantity', sql.Int, qty)
            .input('notes', sql.VarChar(255), optStr(notes))
            .execute('Add_To_Cart');
        return sendProcResponse(res, 'Add_To_Cart', addRes.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

router.delete('/cart/items/:productId', async (req, res) => {
    try {
        const productId = parseId(req.params.productId);
        if (!productId) return res.status(400).json({ ok: false, message: 'Invalid product ID.' });
        const pool = await getPool();
        const cartRes = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .query('SELECT dbo.h_MyActiveCart(@customer_id) AS cart_id');
        const cartId = cartRes.recordset[0] ? cartRes.recordset[0].cart_id : null;
        if (!cartId) {
            return res.status(400).json({ ok: false, message: 'No active cart found for your active address.' });
        }
        const remRes = await pool.request()
            .input('cart_id', sql.Int, cartId)
            .input('product_id', sql.Int, productId)
            .execute('Remove_From_Cart');
        return sendProcResponse(res, 'Remove_From_Cart', remRes.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.5.e / Table 3.2: Customer's unused non-expired vouchers (viewable even with empty cart)
router.get('/vouchers', async (req, res) => {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .query('SELECT * FROM dbo.h_MyVouchers(@customer_id) ORDER BY expiry_date ASC, voucher_id DESC');
        res.json({ ok: true, data: result.recordset });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.5.d: Decrement item quantity using official Milestone 2 procs (Remove_From_Cart + Add_To_Cart)
router.post('/cart/items/:productId/decrement', async (req, res) => {
    try {
        const productId = parseId(req.params.productId);
        if (!productId) return res.status(400).json({ ok: false, message: 'Invalid product ID.' });
        const customerId = req.session.user.userId;
        const pool = await getPool();

        const cartRes = await pool.request()
            .input('customer_id', sql.Int, customerId)
            .query('SELECT dbo.h_MyActiveCart(@customer_id) AS cart_id');
        const cartId = cartRes.recordset[0] ? cartRes.recordset[0].cart_id : null;
        if (!cartId) {
            return res.status(400).json({ ok: false, message: 'No active cart found for your active address.' });
        }

        const itemsRes = await pool.request()
            .input('cart_id', sql.Int, cartId)
            .query('SELECT * FROM dbo.h_CartItems(@cart_id)');
        const item = itemsRes.recordset.find(i => i.product_id === productId);
        if (!item) {
            return sendProcResponse(res, 'Remove_From_Cart', -1);
        }

        const remRes = await pool.request()
            .input('cart_id', sql.Int, cartId)
            .input('product_id', sql.Int, productId)
            .execute('Remove_From_Cart');
        if (remRes.returnValue !== 0) {
            return sendProcResponse(res, 'Remove_From_Cart', remRes.returnValue);
        }

        if (Number(item.quantity) <= 1) {
            return sendProcResponse(res, 'Remove_From_Cart', 0);
        }

        const addRes = await pool.request()
            .input('cart_id', sql.Int, cartId)
            .input('product_id', sql.Int, productId)
            .input('quantity', sql.Int, Number(item.quantity) - 1)
            .input('notes', sql.VarChar(255), optStr(item.notes))
            .execute('Add_To_Cart');
        return sendProcResponse(res, 'Add_To_Cart', addRes.returnValue, {}, 'Item quantity decreased.');
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.5.e: Calculate Voucher Discount live (verifies ownership via Table 3.2 helper h_MyVouchers)
router.post('/cart/voucher-discount', async (req, res) => {
    try {
        const { voucher_id, order_subtotal } = req.body;
        if (!voucher_id) {
            return res.json({ ok: true, discount: 0 });
        }
        const vid = parseId(voucher_id);
        if (!vid) {
            return res.status(400).json({ ok: false, message: 'Invalid voucher selection.' });
        }
        const sub = order_subtotal !== undefined && order_subtotal !== '' ? parseNum(order_subtotal) : 0;
        if (sub === null || sub < 0) {
            return res.status(400).json({ ok: false, message: 'Invalid order subtotal.' });
        }
        const pool = await getPool();
        const ownRes = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .input('voucher_id', sql.Int, vid)
            .query('SELECT 1 AS ok FROM dbo.h_MyVouchers(@customer_id) WHERE voucher_id = @voucher_id');
        if (!ownRes.recordset.length) {
            return res.status(403).json({ ok: false, message: 'This voucher is invalid, expired, or does not belong to your account.' });
        }

        const result = await pool.request()
            .input('voucher_id', sql.Int, vid)
            .input('order_subtotal', sql.Decimal(10, 2), sub)
            .query('SELECT dbo.Calculate_Voucher_Discount(@voucher_id, @order_subtotal) AS discount');
        const discount = Number(result.recordset[0].discount || 0);
        res.json({ ok: true, discount: discount < 0 ? 0 : discount });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.5.e: Checkout Cart
router.post('/cart/checkout', async (req, res) => {
    try {
        const { voucher_id, payment_method, card_id } = req.body;
        const pool = await getPool();
        const cartRes = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .query('SELECT dbo.h_MyActiveCart(@customer_id) AS cart_id');
        const cartId = cartRes.recordset[0] ? cartRes.recordset[0].cart_id : null;
        if (!cartId) {
            return res.status(400).json({ ok: false, message: 'Your cart is empty. Add products before checking out.' });
        }

        const result = await pool.request()
            .input('cart_id', sql.Int, cartId)
            .input('voucher_id', sql.Int, voucher_id ? parseId(voucher_id) : null)
            .input('payment_method', sql.VarChar(20), optStr(payment_method))
            .input('card_id', sql.Int, payment_method === 'Card' && card_id ? parseId(card_id) : null)
            .execute('Checkout_Cart');

        if (result.returnValue !== 0) {
            return sendProcResponse(res, 'Checkout_Cart', result.returnValue);
        }

        let extra = {};
        let customMsg = 'Order placed successfully!';
        try {
            const ordRes = await pool.request()
                .input('customer_id', sql.Int, req.session.user.userId)
                .query('SELECT TOP 1 order_id, zone_name FROM dbo.My_Order_History(@customer_id) ORDER BY order_id DESC');
            const latest = ordRes.recordset[0];
            if (latest) {
                const subRes = await pool.request()
                    .input('order_id', sql.Int, latest.order_id)
                    .query('SELECT * FROM dbo.h_OrderSubOrders(@order_id)');
                const riders = [...new Set(subRes.recordset.map(s => s.rider_name).filter(Boolean))];
                extra = { orderId: latest.order_id, zoneName: latest.zone_name, assignedRiders: riders };
                if (riders.length) {
                    customMsg = `Order #${latest.order_id} placed! Auto-assigned to rider${riders.length > 1 ? 's' : ''}: ${riders.join(', ')}.`;
                }
            }
        } catch (_) {}

        return sendProcResponse(res, 'Checkout_Cart', 0, extra, customMsg);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.6.c: My Orders with SubOrders, Zone Delivery Performance (for ETA), and Refund Preview
router.get('/orders', async (req, res) => {
    try {
        const pool = await getPool();
        const customerId = req.session.user.userId;

        const [ordersRes, zonePerfRes, addrRes, nowRes] = await Promise.all([
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.My_Order_History(@customer_id) ORDER BY order_date DESC'),
            pool.request().query('SELECT * FROM ZoneDeliveryPerformance'),
            pool.request().input('customer_id', sql.Int, customerId).query('SELECT * FROM dbo.h_MyAddressesWithCartStatus(@customer_id) ORDER BY is_active DESC, address_id ASC'),
            pool.request().query('SELECT server_now FROM h_ServerNow')
        ]);

        const serverNowMs = nowRes.recordset[0]
            ? new Date(nowRes.recordset[0].server_now).getTime()
            : Date.now();

        const zonePerfMap = {};
        for (const z of zonePerfRes.recordset) zonePerfMap[z.zone_name] = z;

        const orders = [];
        for (const o of ordersRes.recordset) {
            const [subRes, refRes] = await Promise.all([
                pool.request().input('order_id', sql.Int, o.order_id).query('SELECT * FROM dbo.h_OrderSubOrders(@order_id)'),
                pool.request().input('order_id', sql.Int, o.order_id).query('SELECT * FROM dbo.h_OrderRefundPreview(@order_id)')
            ]);

            const zPerf = zonePerfMap[o.zone_name] || {};
            const zoneAvgMin = zPerf.avg_tracking_time !== null && zPerf.avg_tracking_time !== undefined
                ? Number(zPerf.avg_tracking_time) : null;

            const suborders = subRes.recordset.map(s => {
                // Predict ETA from business expected_delivery_time & zone's real historical avg_tracking_time
                let etaMinutes = null;
                let etaLabel = null;
                if (s.status === 'Placed' || s.status === 'Assigned' || s.status === 'Picked Up') {
                    const expected = Number(s.expected_delivery_time || 30);
                    const baseMin = zoneAvgMin ? Math.round((expected + zoneAvgMin) / 2) : expected;
                    const rideEstimate = zoneAvgMin ? Math.round(zoneAvgMin) : Math.max(10, Math.round(expected * 0.5));

                    if (s.status === 'Picked Up' && s.picked_up_at) {
                        const rawElapsed = Math.round((serverNowMs - new Date(s.picked_up_at).getTime()) / 60000);
                        if (rawElapsed >= 0 && rawElapsed <= 180) {
                            etaMinutes = Math.max(2, rideEstimate - rawElapsed);
                            etaLabel = `~${etaMinutes} min (on the way)`;
                        } else {
                            etaMinutes = rideEstimate;
                            etaLabel = `~${etaMinutes} min (on the way)`;
                        }
                    } else if (s.assigned_at) {
                        const rawElapsed = Math.round((serverNowMs - new Date(s.assigned_at).getTime()) / 60000);
                        if (rawElapsed >= 0 && rawElapsed <= 180) {
                            etaMinutes = Math.max(5, baseMin - rawElapsed);
                        } else {
                            etaMinutes = baseMin;
                        }
                        etaLabel = `~${etaMinutes} min`;
                    } else {
                        etaMinutes = baseMin;
                        etaLabel = `~${etaMinutes} min`;
                    }
                }
                return { ...s, eta_minutes: etaMinutes, eta_label: etaLabel };
            });

            orders.push({
                ...o,
                zone_avg_delivery_time: zoneAvgMin,
                refund_preview: refRes.recordset[0] || null,
                suborders
            });
        }

        res.json({ ok: true, data: { orders, addresses: addrRes.recordset } });
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.6.d: Cancel Order
router.post('/orders/:id/cancel', async (req, res) => {
    try {
        const orderId = parseId(req.params.id);
        if (!orderId) return res.status(400).json({ ok: false, message: 'Invalid order ID.' });
        const pool = await getPool();
        const myOrders = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .query('SELECT order_id FROM dbo.My_Order_History(@customer_id)');
        if (!myOrders.recordset.some(o => o.order_id === orderId)) {
            return res.status(403).json({ ok: false, message: 'You can only cancel your own orders.' });
        }

        const result = await pool.request()
            .input('order_id', sql.Int, orderId)
            .execute('Cancel_Order');
        return sendProcResponse(res, 'Cancel_Order', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.6.d: Reorder
router.post('/orders/:id/reorder', async (req, res) => {
    try {
        const orderId = parseId(req.params.id);
        if (!orderId) return res.status(400).json({ ok: false, message: 'Invalid order ID.' });
        const { address_id } = req.body;
        const pool = await getPool();
        const myOrders = await pool.request()
            .input('customer_id', sql.Int, req.session.user.userId)
            .query('SELECT order_id FROM dbo.My_Order_History(@customer_id)');
        if (!myOrders.recordset.some(o => o.order_id === orderId)) {
            return res.status(403).json({ ok: false, message: 'You can only reorder from your own past orders.' });
        }

        const result = await pool.request()
            .input('order_id', sql.Int, orderId)
            .input('address_id', sql.Int, parseId(address_id))
            .execute('Reorder');
        return sendProcResponse(res, 'Reorder', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// Helper to verify suborder ownership
async function customerOwnsSubOrder(pool, customerId, suborderId) {
    const orders = await pool.request()
        .input('customer_id', sql.Int, customerId)
        .query('SELECT order_id FROM dbo.My_Order_History(@customer_id)');
    for (const o of orders.recordset) {
        const subs = await pool.request()
            .input('order_id', sql.Int, o.order_id)
            .query('SELECT suborder_id FROM dbo.h_OrderSubOrders(@order_id)');
        if (subs.recordset.some(s => s.suborder_id === suborderId)) return true;
    }
    return false;
}

// 3.6.e: Submit Feedback
router.post('/suborders/:id/feedback', async (req, res) => {
    try {
        const suborderId = parseId(req.params.id);
        if (!suborderId) return res.status(400).json({ ok: false, message: 'Invalid suborder ID.' });
        const { headline, description, rating } = req.body;
        const pool = await getPool();
        if (!(await customerOwnsSubOrder(pool, req.session.user.userId, suborderId))) {
            return res.status(403).json({ ok: false, message: 'You can only submit feedback for your own delivered orders.' });
        }

        const result = await pool.request()
            .input('suborder_id', sql.Int, suborderId)
            .input('headline', sql.VarChar(100), optStr(headline))
            .input('description', sql.VarChar(500), optStr(description))
            .input('rating', sql.Int, parseId(rating))
            .execute('Submit_Feedback');
        return sendProcResponse(res, 'Submit_Feedback', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

// 3.6.e: Rate Rider
router.post('/suborders/:id/rate-rider', async (req, res) => {
    try {
        const suborderId = parseId(req.params.id);
        if (!suborderId) return res.status(400).json({ ok: false, message: 'Invalid suborder ID.' });
        const { rider_rating } = req.body;
        const pool = await getPool();
        if (!(await customerOwnsSubOrder(pool, req.session.user.userId, suborderId))) {
            return res.status(403).json({ ok: false, message: 'You can only rate riders for your own deliveries.' });
        }

        const result = await pool.request()
            .input('suborder_id', sql.Int, suborderId)
            .input('rider_rating', sql.Int, parseId(rider_rating))
            .execute('Rate_Rider');
        return sendProcResponse(res, 'Rate_Rider', result.returnValue);
    } catch (err) {
        handleServerError(res, err);
    }
});

module.exports = router;
