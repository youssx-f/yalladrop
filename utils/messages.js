/**
 * Contextual return-code to user-friendly message mapping (Table 3.1).
 * Never exposes raw SQL errors or bare error codes.
 */
const DEFAULT_MESSAGES = {
    0: 'Action completed successfully.',
    '-1': 'Some of the information you entered is invalid or incomplete. Please check the form and try again.',
    '-2': 'A record with these details already exists. Please use a different value.',
    '-3': 'You do not have permission to perform this action.',
    '-4': 'This action cannot be completed because of the current status of the record.',
    '-5': 'This item does not match your active delivery zone. Switch your active address or pick a business in your zone.',
    '-6': 'Maximum quantity limit reached (at most 10 units per product). Please lower the quantity.',
    '-7': 'Payment could not be completed. Check your wallet balance or choose a valid non-expired card.',
    '-8': 'No delivery rider is currently available in your zone. Please try again in a few minutes.',
    '-9': 'There are no eligible items to process. Add available products first.'
};

const ACTION_MESSAGES = {
    Customer_Register: {
        0: 'Your customer account was created! You can now sign in.',
        '-1': 'Please fill in all required fields with a valid 11-digit phone number and past date of birth.',
        '-2': 'That username or email is already registered. Choose a different username or email.'
    },
    Partner_Register: {
        0: 'Your partner account was created! You can now sign in and register your business.',
        '-1': 'Please fill in all required fields with a valid 11-digit phone number and past date of birth.',
        '-2': 'That username or email is already registered. Choose a different username or email.'
    },
    Rider_Register: {
        0: 'Your rider account was created! You can now sign in and start accepting deliveries.',
        '-1': 'Please complete all required fields, choose a valid zone, and enter a valid 11-digit phone number.',
        '-2': 'Username, email, plate number, or license number is already in use. Please check your details.'
    },
    Change_Password: {
        0: 'Your password has been updated successfully.',
        '-1': 'Check that your current password is correct, your new password is different, and both new password fields match.'
    },
    Create_Admin: {
        0: 'New admin account created successfully.',
        '-1': 'Invalid admin details. Super Admins must not have a zone, while Zone Admins require a valid zone.',
        '-2': 'That username or email is already taken. Choose another one.',
        '-3': 'Only a Super Admin can create new admin accounts.'
    },
    Approve_Business: {
        0: 'Business approved and is now Active on the marketplace.',
        '-1': 'The selected business could not be found.',
        '-3': 'You can only approve businesses located in your assigned zone.',
        '-4': 'Only businesses with Pending status can be approved.'
    },
    Reject_Business: {
        0: 'Business application has been rejected.',
        '-1': 'The selected business could not be found.',
        '-3': 'You can only reject businesses located in your assigned zone.',
        '-4': 'Only businesses with Pending status can be rejected.'
    },
    Suspend_Business: {
        0: 'Business suspended. Its products were deactivated and eligible pending suborders were cancelled and refunded.',
        '-1': 'Please select a valid business and provide a suspension reason.',
        '-3': 'You can only suspend businesses in your assigned zone.',
        '-4': 'Only Active businesses can be suspended.'
    },
    Reinstate_Business: {
        0: 'Business has been reinstated to Active status.',
        '-1': 'The selected business could not be found.',
        '-3': 'Only a Super Admin can reinstate suspended businesses.',
        '-4': 'Only Suspended businesses can be reinstated.'
    },
    Create_Zone: {
        0: 'New delivery zone created successfully.',
        '-1': 'Enter a valid zone name and a delivery fee of 0 or greater.',
        '-2': 'A zone with that name already exists. Choose another name.',
        '-3': 'Only a Super Admin can create new zones.'
    },
    Update_Zone_Fee: {
        0: 'Zone delivery fee updated successfully.',
        '-1': 'Select a valid zone and enter a delivery fee of 0 or greater.',
        '-3': 'Only a Super Admin can update zone delivery fees.'
    },
    Assign_Admin_Zone: {
        0: 'Zone Admin assigned to the new zone successfully.',
        '-1': 'Please select a valid Zone Admin and an existing zone.',
        '-3': 'Only a Super Admin can assign Zone Admins to zones.'
    },
    Issue_Voucher: {
        0: 'Voucher issued to customer successfully.',
        '-1': 'Check the promo code, amount (1–100 for percentage, > 0 for fixed), and ensure expiry date is today or later.',
        '-2': 'This promo code already exists. Choose a different promo code.',
        '-3': 'Cannot issue a voucher to a blacklisted customer or without admin permission.'
    },
    Blacklist_Customer: {
        0: 'Customer has been blacklisted. Eligible pending orders were cancelled/refunded and unused vouchers removed.',
        '-1': 'Select a valid customer and enter a reason for blacklisting.',
        '-3': 'You can only blacklist customers who have an address in your assigned zone.',
        '-4': 'This customer is already blacklisted.'
    },
    Lift_Customer_Blacklist: {
        0: 'Customer blacklist has been lifted and the account is Active again.',
        '-3': 'Only the admin who originally blacklisted this customer can lift the blacklist.',
        '-4': 'This customer is not currently blacklisted.'
    },
    Register_Business: {
        0: 'Your business application has been submitted and is now Pending admin approval.',
        '-1': 'Please fill in all required business fields (including cuisine/category for Restaurant or type for Pharmacy) and a valid 11-digit phone.',
        '-2': 'You already have an active, pending, or suspended business. You can only re-submit if your business was Rejected.',
        '-3': 'Your account is not registered as a Partner.'
    },
    Update_Business_Info: {
        0: 'Business information updated successfully.',
        '-1': 'Check that your phone number is exactly 11 digits and your business exists.',
        '-2': 'This phone number is already listed on your business profile.'
    },
    Upsert_Product: {
        0: 'Product saved successfully.',
        '-1': 'Enter a valid name, category, and price > 0 (if editing a discounted product, the price must remain at least double the discount).',
        '-3': 'You can only edit products belonging to your own business.',
        '-4': 'Your business is currently Suspended, so you cannot add or edit products.'
    },
    Toggle_Product_Status: {
        0: 'Product availability updated.',
        '-1': 'The selected product could not be found.',
        '-4': 'Cannot reactivate a product while your business is Suspended.'
    },
    Set_Product_Promotion: {
        0: 'Product promotion discount updated successfully.',
        '-1': 'The discount must be between 0 and 50% of the product price. Enter a smaller amount.'
    },
    Add_Customer_Address: {
        0: 'Address added and set as your active delivery address.',
        '-1': 'Please enter an address description and choose a valid zone.',
        '-3': 'Customer account could not be verified.'
    },
    Update_Delete_Customer_Address: {
        0: 'Address updated successfully.',
        '-1': 'Please enter a valid address description and zone.',
        '-3': 'You can only modify your own saved addresses.',
        '-4': 'This address cannot be changed or deleted because it is tied to an active order or existing cart.'
    },
    Change_Active_Address: {
        0: 'Active delivery address switched successfully.',
        '-3': 'Please choose one of your own saved addresses.'
    },
    Add_Card: {
        0: 'Payment card saved securely.',
        '-1': 'Enter a valid 16-digit card number, cardholder name, and a non-expired expiration date.',
        '-2': 'This card is already saved on your account.',
        '-3': 'Customer account could not be verified.'
    },
    Create_Cart: {
        0: 'A new shopping cart was created for your active address.',
        '-1': 'Please add and select an active delivery address before creating a cart.',
        '-2': 'You already have an active cart for this address.',
        '-3': 'Your account is blacklisted and cannot create carts. Please contact support.'
    },
    Add_To_Cart: {
        0: 'Item added to your cart!',
        '-1': 'Select a valid product and a quantity of at least 1.',
        '-4': 'This product or business is currently unavailable, or your cart does not match your active address.',
        '-5': 'This business does not deliver to your active address. Change your active address or pick a business in your zone.',
        '-6': 'You can order at most 10 units of a single product. Please lower the quantity.'
    },
    Remove_From_Cart: {
        0: 'Item removed from your cart.',
        '-1': 'That item was not found in your cart.',
        '-4': 'Your cart is no longer active or does not match your active address.'
    },
    Checkout_Cart: {
        0: 'Order placed successfully! A rider has been assigned.',
        '-1': 'Invalid checkout details or expired voucher. Please review your selections.',
        '-3': 'Your account is blacklisted or the selected voucher does not belong to you.',
        '-4': 'Cannot check out: one or more businesses are currently closed/inactive, a product is unavailable, or the voucher was already used.',
        '-5': 'An item in your cart belongs to a different zone than your active address. Remove it or switch your address.',
        '-7': 'Payment failed: your wallet balance is not enough or the selected card is expired/invalid. Try another payment method.',
        '-8': 'No delivery rider is available in your zone right now. Please try again in a few minutes.',
        '-9': 'Your cart is empty. Add products before checking out.'
    },
    Cancel_Order: {
        0: 'Order cancelled and eligible refund processed.',
        '-1': 'The selected order could not be found.',
        '-4': 'This order cannot be cancelled because it is already cancelled or part of it was already picked up or delivered.'
    },
    Reorder: {
        0: 'Available items from your past order have been added to a new active cart!',
        '-1': 'The original order could not be found.',
        '-2': 'You already have an active cart for that address. Check out your active cart first, or pick another address in the same zone.',
        '-3': 'Your account is blacklisted or the selected address does not belong to you.',
        '-5': 'The selected address is in a different zone than the original order. Choose an address in the same zone.',
        '-9': 'None of the products from that order are currently available to reorder.'
    },
    Submit_Feedback: {
        0: 'Thank you! Your feedback has been submitted.',
        '-1': 'Please enter a headline and select a rating between 1 and 5 stars.',
        '-2': 'You have already submitted feedback for this part of the order.',
        '-4': 'Feedback can only be submitted after the suborder has been Delivered.'
    },
    Rate_Rider: {
        0: 'Thank you! Your rider rating has been recorded.',
        '-1': 'Please select a rating between 1 and 5 stars.',
        '-2': 'You have already rated the rider for this delivery.',
        '-4': 'You can only rate the rider after the delivery is completed.'
    },
    Toggle_Favorite: {
        0: 'Favorites updated.',
        '-1': 'The selected business or product could not be found.',
        '-3': 'Customer account could not be verified.'
    },
    Set_Rider_Availability: {
        0: 'Availability status updated.',
        '-1': 'Invalid availability value.',
        '-3': 'Rider account could not be verified.'
    },
    Mark_Picked_Up: {
        0: 'Delivery marked as Picked Up! Safe riding.',
        '-1': 'The selected delivery could not be found.',
        '-4': 'Only deliveries in Assigned status can be marked as Picked Up.'
    },
    Mark_Delivered: {
        0: 'Delivery marked as Delivered! Great job.',
        '-1': 'The selected delivery could not be found.',
        '-4': 'Only deliveries in Picked Up status can be marked as Delivered.'
    }
};

function getReturnMessage(action, returnCode, customSuccess) {
    const code = Number(returnCode);
    if (code === 0 && customSuccess) return customSuccess;
    const actionMap = ACTION_MESSAGES[action] || {};
    return actionMap[code] || actionMap[String(code)] || DEFAULT_MESSAGES[code] || DEFAULT_MESSAGES[String(code)] || 'The action could not be completed. Please try again.';
}

function sendProcResponse(res, action, returnCode, extra = {}, customSuccess = null) {
    const code = Number(returnCode);
    const ok = code === 0;
    const message = getReturnMessage(action, code, customSuccess);
    return res.status(ok ? 200 : 400).json({ ok, message, ...extra });
}

function handleServerError(res, err, fallback = 'We could not complete your request right now. Please check your connection and try again.') {
    console.error('[API Error]', err && err.message ? err.message : err);
    return res.status(500).json({ ok: false, message: fallback });
}

module.exports = { getReturnMessage, sendProcResponse, handleServerError };
