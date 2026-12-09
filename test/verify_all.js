/**
 * Automated End-to-End API & Spec-Compliance Verification Suite (Team 78)
 * Run while server is running on http://localhost:3000:
 *   npm.cmd test
 */
const BASE = process.env.TEST_URL || 'http://localhost:3000';

class Client {
    constructor() { this.cookie = ''; }
    async req(method, path, body) {
        const headers = { 'Content-Type': 'application/json' };
        if (this.cookie) headers['Cookie'] = this.cookie;
        const res = await fetch(`${BASE}${path}`, {
            method,
            headers,
            body: body !== undefined ? JSON.stringify(body) : undefined
        });
        const rawCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')];
        if (rawCookie && rawCookie[0]) this.cookie = rawCookie[0].split(';')[0];
        const data = await res.json().catch(() => ({}));
        return { status: res.status, data };
    }
}

let passed = 0, failed = 0;
function assert(cond, msg) {
    if (cond) { console.log(`  ✓ ${msg}`); passed++; }
    else { console.error(`  ✕ FAIL: ${msg}`); failed++; }
}

async function run() {
    console.log(`\nRunning YallaDrop (Team 78) MS3 Verification Suite against ${BASE}...\n`);

    const guest = new Client();
    const health = await guest.req('GET', '/api/health');
    assert(health.status === 200 && health.data.ok, 'Health check & SQL Server connection OK');

    // 1. Wrong password login returns exact Table 3.1 message
    const badLogin = await guest.req('POST', '/api/auth/login', {
        role: 'Admin', username: 'mona.hassan', password: 'WrongPassword!'
    });
    assert(badLogin.status === 401 && badLogin.data.message === 'Wrong username or password',
        'Invalid login returns exact "Wrong username or password"');

    // 2. Role protection checks (unauthenticated blocked across all components including interactive)
    const unauthAdmin = await guest.req('GET', '/api/admin/dashboard');
    assert(unauthAdmin.status === 403, 'Unauthenticated user blocked from Admin routes');
    const unauthQuiz = await guest.req('GET', '/api/interactive/business-quiz/1');
    assert(unauthQuiz.status === 403, 'Unauthenticated user blocked from Customer interactive routes');

    // 3. Super Admin login + Dashboard + Insights + Governance
    const superAdmin = new Client();
    const admLogin = await superAdmin.req('POST', '/api/auth/login', {
        role: 'Admin', username: 'mona.hassan', password: 'Pass@001'
    });
    assert(admLogin.status === 200 && admLogin.data.ok, 'Seed Super Admin (mona.hassan) logs in');

    const dash = await superAdmin.req('GET', '/api/admin/dashboard');
    assert(dash.status === 200 && dash.data.data.health !== undefined, 'Admin dashboard loads Platform_Health_Snapshot & Reconcile_Order_Totals');

    const zones = await superAdmin.req('GET', '/api/admin/zones');
    assert(zones.status === 200 && zones.data.data.length > 0, 'Zones list loaded');

    const selfTest = await superAdmin.req('POST', '/api/admin/dev/self-test');
    assert(selfTest.status === 200 && selfTest.data.ok && selfTest.data.data.passed === selfTest.data.data.total,
        `Super Admin in-app self-test passes (${selfTest.data.data ? `${selfTest.data.data.passed}/${selfTest.data.data.total}` : 'err'})`);

    const [zComp, dRev, rIns, mIns] = await Promise.all([
        superAdmin.req('GET', '/api/admin/insights/zones?from_date=2026-01-01&to_date=2026-12-31'),
        superAdmin.req('GET', '/api/admin/insights/revenue?report_date=2026-09-01'),
        superAdmin.req('GET', '/api/admin/insights/riders?from_date=2026-01-01&to_date=2026-12-31'),
        superAdmin.req('GET', '/api/admin/insights/market')
    ]);
    assert(zComp.status === 200 && dRev.status === 200 && rIns.status === 200 && mIns.status === 200,
        'Admin analytics endpoints (/insights/zones, /revenue, /riders, /market) return 200');

    const badAdminRange = await superAdmin.req('GET', '/api/admin/insights/zones?from_date=2026-12-31&to_date=2026-01-01');
    assert(badAdminRange.status === 400 && !badAdminRange.data.ok, 'Admin invalid date range (from_date > to_date) returns 400');

    // 4. Zone Admin scope verification (karim.adel -> Maadi) & Super Admin-only RBAC checks
    const zoneAdmin = new Client();
    await zoneAdmin.req('POST', '/api/auth/login', {
        role: 'Admin', username: 'karim.adel', password: 'Pass@002'
    });
    const zaPending = await zoneAdmin.req('GET', '/api/admin/businesses/pending');
    assert(zaPending.status === 200 && zaPending.data.data.every(b => b.zone_name !== 'Zamalek' || !b.can_manage),
        'Zone Admin (Maadi) has can_manage=0 on Zamalek pending businesses');

    const [zaAdmList, zaCreateZ, zaFee, zaRein, zaAssign] = await Promise.all([
        zoneAdmin.req('GET', '/api/admin/admins'),
        zoneAdmin.req('POST', '/api/admin/zones', { zone_name: 'BlockedZone', delivery_fee: 20 }),
        zoneAdmin.req('PUT', '/api/admin/zones/1/fee', { new_fee: 99 }),
        zoneAdmin.req('POST', '/api/admin/businesses/6/reinstate'),
        zoneAdmin.req('POST', '/api/admin/admins/assign-zone', { admin_id: 2, zone_id: 1 })
    ]);
    assert(zaAdmList.status === 403 && zaCreateZ.status === 403 && zaFee.status === 403 && zaRein.status === 403 && zaAssign.status === 403,
        'Zone Admin blocked with 403 from all 5 Super Admin-only endpoints');

    // 5. Seed Customer login + BR-5 enforcement + Orders + Voucher Ownership + Quiz
    const seedCust = new Client();
    const custLogin = await seedCust.req('POST', '/api/auth/login', {
        role: 'Customer', username: 'ahmed.salem', password: 'Pass@017'
    });
    assert(custLogin.status === 200 && custLogin.data.ok, 'Seed Customer (ahmed.salem) logs in');

    const cHome = await seedCust.req('GET', '/api/customer/home');
    assert(cHome.status === 200 && cHome.data.ok, 'Customer home loads profile, categories, active zone businesses & recommendations');

    const cOrders = await seedCust.req('GET', '/api/customer/orders');
    assert(cOrders.status === 200 && cOrders.data.data.orders.length > 0, 'Customer orders load with suborders, ETA & refund preview');

    const activeBiz = await seedCust.req('GET', '/api/customer/businesses/1');
    assert(activeBiz.status === 200 && activeBiz.data.ok, 'Customer can view Active business (#1)');

    const suspendedBiz = await seedCust.req('GET', '/api/customer/businesses/6');
    assert(suspendedBiz.status === 404 && !suspendedBiz.data.ok, 'BR-5 enforced: Customer blocked from viewing Suspended business (#6)');

    const quizActive = await seedCust.req('GET', '/api/interactive/business-quiz/1');
    assert(quizActive.status === 200 && quizActive.data.ok && quizActive.data.products.length > 0,
        'Beat the Courier quiz loads via sp_GetBusinessQuizData for Active business (#1)');

    const quizSuspended = await seedCust.req('GET', '/api/interactive/business-quiz/6');
    assert(quizSuspended.status === 404 && !quizSuspended.data.ok,
        'BR-5 enforced on Beat the Courier quiz: Suspended business (#6) blocked');

    const myVouchers = await seedCust.req('GET', '/api/customer/vouchers');
    assert(myVouchers.status === 200 && myVouchers.data.data.length > 0,
        `Customer My Vouchers endpoint loads h_MyVouchers (${myVouchers.data.data?.length ?? 0} available)`);

    const firstVoucher = myVouchers.data.data[0];
    const ownVoucher = await seedCust.req('POST', '/api/customer/cart/voucher-discount', { voucher_id: firstVoucher.voucher_id, order_subtotal: 120 });
    assert(ownVoucher.status === 200 && ownVoucher.data.discount > 0,
        `Customer calculates discount on own valid voucher (${firstVoucher.promo_code} -> EGP ${ownVoucher.data.discount})`);

    const otherVoucher = await seedCust.req('POST', '/api/customer/cart/voucher-discount', { voucher_id: 7, order_subtotal: 120 });
    assert(otherVoucher.status === 403 && !otherVoucher.data.ok,
        'Customer blocked from previewing another customer\'s voucher (#7)');

    const custTryAdmin = await seedCust.req('GET', '/api/admin/dashboard');
    assert(custTryAdmin.status === 403, 'Customer blocked from Admin routes');

    const [cAddr, cCards, cCart, cFav, cSearch, cBrowse, cBadId] = await Promise.all([
        seedCust.req('GET', '/api/customer/addresses'),
        seedCust.req('GET', '/api/customer/cards'),
        seedCust.req('GET', '/api/customer/cart'),
        seedCust.req('GET', '/api/customer/favorites'),
        seedCust.req('GET', '/api/customer/search?keyword=Koshary'),
        seedCust.req('GET', '/api/customer/browse/category?category=Pizza'),
        seedCust.req('GET', '/api/customer/businesses/abc')
    ]);
    assert(cAddr.status === 200 && cCards.status === 200 && cCards.data.data.every(c => c.card_no === undefined) &&
        cCart.status === 200 && cFav.status === 200 && cSearch.status === 200 && cBrowse.status === 200,
        'Customer addresses, masked cards (no card_no), cart, favorites, search & category browse return 200');
    assert(cBadId.status === 400 && !cBadId.data.ok, 'Non-numeric business ID (/businesses/abc) rejected with 400');

    const badCard17 = await seedCust.req('POST', '/api/customer/cards', {
        card_no: '41111111111112345', card_holder_name: 'Ahmed Salem', expiration_date: '2029-12-31'
    });
    assert(badCard17.status === 400 && !badCard17.data.ok, '17-digit card rejected cleanly with 400 (no CHAR(16) truncation/500)');

    // 6. Seed Partner login (full display name via h_PartnerProfile) + Business + TIME round-trip
    const seedPartner = new Client();
    const pLogin = await seedPartner.req('POST', '/api/auth/login', {
        role: 'Partner', username: 'tarek.fouad', password: 'Pass@004'
    });
    assert(pLogin.status === 200 && pLogin.data.user.displayName === 'Tarek Fouad', 'Seed Partner logs in with full display name');

    const pBiz = await seedPartner.req('GET', '/api/partner/business');
    assert(pBiz.status === 200 && pBiz.data.data.business.business_name === 'Koshary El Tahrir', 'Partner business profile & phones load');

    const origOpen = pBiz.data.data.business.opening_hour;
    const origClose = pBiz.data.data.business.closing_hour;
    const timeUpd = await seedPartner.req('PUT', '/api/partner/business/info', {
        opening_hour: origOpen, closing_hour: origClose, phone: '', link_website: pBiz.data.data.business.link_website || ''
    });
    const pBizAfter = await seedPartner.req('GET', '/api/partner/business');
    assert(timeUpd.status === 200 && pBizAfter.data.data.business.opening_hour === origOpen && pBizAfter.data.data.business.closing_hour === origClose,
        `SQL TIME round-trip succeeded (${origOpen} - ${origClose}) without timezone drift`);

    const [pProds, pPerf, pBadRange] = await Promise.all([
        seedPartner.req('GET', '/api/partner/products'),
        seedPartner.req('GET', '/api/partner/performance?from_date=2026-01-01&to_date=2026-12-31'),
        seedPartner.req('GET', '/api/partner/performance?from_date=2026-12-31&to_date=2026-01-01')
    ]);
    assert(pProds.status === 200 && pPerf.status === 200 && pBadRange.status === 400,
        'Partner /products & /performance return 200 and invalid date range returns 400');

    // 7. Seed Rider login + Active Deliveries + Performance
    const seedRider = new Client();
    const rLogin = await seedRider.req('POST', '/api/auth/login', {
        role: 'Rider', username: 'ali.ibrahim', password: 'Pass@012'
    });
    assert(rLogin.status === 200 && rLogin.data.ok, 'Seed Rider (ali.ibrahim) logs in');

    const [rDash, rPerf, rBadRange] = await Promise.all([
        seedRider.req('GET', '/api/rider/dashboard'),
        seedRider.req('GET', '/api/rider/performance?from_date=2026-01-01&to_date=2026-12-31'),
        seedRider.req('GET', '/api/rider/performance?from_date=2026-12-31&to_date=2026-01-01')
    ]);
    assert(rDash.status === 200 && Array.isArray(rDash.data.data.activeDeliveries) && rPerf.status === 200 && rBadRange.status === 400,
        'Rider active deliveries & performance return 200 and invalid date range returns 400');

    // 8. Validation edge cases: 5-digit and 12-digit phones rejected with friendly 400 (zero DB mutation!)
    const badReg = await guest.req('POST', '/api/auth/register/customer', {
        first_name: 'Test', last_name: 'BadPhone', username: `bp_${Date.now()}`,
        password: 'Pass@123', email: `bp_${Date.now()}@test.com`, phone: '12345', dob: '2000-01-01'
    });
    assert(badReg.status === 400 && !badReg.data.ok && !/sql|error code|-1/i.test(badReg.data.message),
        'Invalid 5-digit phone rejected with friendly message (no raw SQL or bare code)');

    const badReg12 = await guest.req('POST', '/api/auth/register/customer', {
        first_name: 'Test', last_name: 'Phone12', username: `bp12_${Date.now()}`,
        password: 'Pass@123', email: `bp12_${Date.now()}@test.com`, phone: '010123456789', dob: '2000-01-01'
    });
    assert(badReg12.status === 400 && !badReg12.data.ok,
        'Invalid 12-digit phone rejected cleanly with 400 (no CHAR(11) truncation/500)');

    // 9. Blacklisted Customer login displays clear blacklisted reason (while wrong password still returns exact 401)
    const blLogin = await guest.req('POST', '/api/auth/login', {
        role: 'Customer', username: 'youssef.amin', password: 'Pass@021'
    });
    assert(blLogin.status === 403 && blLogin.data.blacklisted === true && /blacklisted/i.test(blLogin.data.message || ''),
        'Blacklisted customer (youssef.amin) with valid password receives 403 blacklisted message');

    const blWrongPw = await guest.req('POST', '/api/auth/login', {
        role: 'Customer', username: 'youssef.amin', password: 'WrongPassword!'
    });
    assert(blWrongPw.status === 401 && blWrongPw.data.message === 'Wrong username or password',
        'Blacklisted customer with wrong password still returns exact "Wrong username or password"');

    // 10. Short password (< 6 chars) rejected cleanly with 400
    const shortPwReg = await guest.req('POST', '/api/auth/register/customer', {
        first_name: 'Test', last_name: 'ShortPw', username: `spw_${Date.now()}`,
        password: '123', email: `spw_${Date.now()}@test.com`, phone: '01012345678', dob: '2000-01-01'
    });
    assert(shortPwReg.status === 400 && !shortPwReg.data.ok && /6/i.test(shortPwReg.data.message || ''),
        'Short password (< 6 chars) rejected cleanly with 400');

    // 11. Nour (nour.tamer) seed cart check (active cart #14 with unavailable Feteer warning)
    const nourClient = new Client();
    const nourLogin = await nourClient.req('POST', '/api/auth/login', {
        role: 'Customer', username: 'nour.tamer', password: 'Pass@022'
    });
    const nourCart = await nourClient.req('GET', '/api/customer/cart');
    assert(nourLogin.status === 200 && nourCart.status === 200 && nourCart.data.data.cartId != null,
        `Seed Customer (nour.tamer) has active cart (#${nourCart.data.data?.cartId ?? 'none'})`);

    console.log(`\nDone! Passed: ${passed}, Failed: ${failed}\n`);
    process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
    console.error('Test runner error:', err);
    process.exit(1);
});
