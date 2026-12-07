/**
 * Portal Configuration Module
 * 
 * Central configuration for Shamrock Bail Bonds Portal
 * Contains constants, business rules, and configuration values
 * 
 * @module portal-config
 */

// ============================================================================
// API Configuration
// ============================================================================

/**
 * External API base URL
 * @constant {string}
 */
export const API_BASE_URL = 'https://api.shamrockbailbonds.biz/api/v1';

/**
 * Live paperwork launchpad (PIN → ID/selfie → remaining fields → DocuSeal).
 * Custom domain for paperwork.shamrockbailbonds.biz. Netlify origin is fallback only.
 * @constant {string}
 */
export const PAPERWORK_APP_URL = 'https://paperwork.shamrockbailbonds.biz/';
export const PAPERWORK_APP_URL_NETLIFY = 'https://shamrock-telegram.netlify.app/paperwork/';

/**
 * shamrock-leads PR #314 adds mode=id-upload (portal_id_upload and the
 * paperwork page branch in dashboard/routers/pin_portal.py). That PR is open
 * and not merged, so this site does not send the mode. The live launchpad
 * already has an ID scan step. documentType=collateral keeps the upload intent.
 * @constant {string}
 */
export const PAPERWORK_MODE_ID_UPLOAD = 'id-upload';
export const COLLATERAL_DOCUMENT_TYPE = 'collateral';

/**
 * Build a launchpad URL. Replaces retired /portal-start (live 404).
 * `mode` passes through for modes the live app already honors (`add-cosigner`,
 * `additional-bond`). Do not send `id-upload` until shamrock-leads #314 is merged.
 * Case, role, session, and documentType stay query params when provided.
 * @param {object} [opts]
 * @param {string} [opts.mode]
 * @param {string} [opts.documentType]
 * @returns {string}
 */
/**
 * Handoff tokens travel in ht. They are not Wix session tokens.
 * @param {string} token
 * @returns {string}
 */
const HANDOFF_TOKEN_RE = /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const HANDOFF_MODES = ['id-upload', 'add-cosigner', 'inperson', 'ipad', 'kiosk'];
const HANDOFF_URL_ROLES = { defendant: true, indemnitor: true, coindemnitor: true };

/**
 * Role query for a paperwork launch. Only the portal allowlist is returned.
 * co-indemnitor and coindemnitor are the same role.
 * @param {string} role
 * @returns {string}
 */
export function handoffUrlRole(role) {
    const value = String(role || '').trim().toLowerCase().replace(/-/g, '').replace(/_/g, '');
    if (value === 'co' || value === 'coindemnitor') return 'coindemnitor';
    if (value === 'ind' || value === 'indemnitor') return 'indemnitor';
    if (value === 'def' || value === 'inmate' || value === 'defendant') return 'defendant';
    return HANDOFF_URL_ROLES[value] ? value : '';
}

/**
 * Wire format from the paperwork handoff contract:
 * v1.<base64url>.<base64url>, at most 4000 characters.
 * Anything else is not attached, so the app keeps its PIN form.
 * @param {string} token
 * @returns {string}
 */
export function sanitizeHandoffToken(token) {
    const value = typeof token === 'string' ? token.trim() : '';
    if (!value || value.length > 4000) return '';
    if (!HANDOFF_TOKEN_RE.test(value)) return '';
    return value;
}

/**
 * Query mode is a hint. Only the contract's modes are written.
 * add-cosigner is sent only with role coindemnitor.
 * @param {string} mode
 * @param {string} role
 * @returns {string}
 */
export function handoffQueryMode(mode, role) {
    const value = typeof mode === 'string' ? mode.trim().toLowerCase() : '';
    if (HANDOFF_MODES.indexOf(value) === -1) return '';
    if (value === 'add-cosigner' && role !== 'coindemnitor') return '';
    return value;
}

const LAUNCHPAD_ATTR_KEYS = [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
    'gclid', 'fbclid', 'msclkid', 'landing_page', 'landing_county'
];

function cleanLaunchpadAttrVal(val, maxLen = 128) {
    if (val === null || val === undefined || typeof val === 'object') return '';
    const cleaned = String(val).replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!cleaned) return '';
    if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(cleaned)) return '';
    if (/\b\d{3}-\d{2}-\d{4}\b/.test(cleaned)) return '';
    if (/^\+?[\d\s().-]{10,}$/.test(cleaned)) {
        const digits = cleaned.replace(/\D/g, '');
        if (digits.length >= 10 && digits.length <= 15) return '';
    }
    return cleaned.slice(0, maxLen);
}

export function buildPaperworkLaunchpadUrl(opts) {
    const o = opts || {};
    const params = new URLSearchParams();
    const role = o.role;
    const county = o.county;
    const caseId = o.caseId || o.case || o.packetId;
    const st = o.st || o.sessionToken;
    const mode = o.mode;
    const documentType = o.documentType;
    const source = o.source;
    const phone = o.phone;
    const link = o.link || o.signUrl;
    const ht = sanitizeHandoffToken(o.ht || o.handoffToken);

    if (role) params.set('role', String(role));
    if (county) {
        let c = String(county).replace(/^&?county=/i, '');
        try { c = decodeURIComponent(c); } catch (e) { /* keep raw */ }
        if (c) params.set('county', c);
    }
    if (caseId) params.set('case', String(caseId));
    // A handoff launch must not also carry the Wix session token.
    if (st && !ht) params.set('st', String(st));
    if (ht) params.set('ht', ht);
    if (mode && String(mode) !== PAPERWORK_MODE_ID_UPLOAD) params.set('mode', String(mode));
    if (documentType) params.set('documentType', String(documentType));
    if (source) params.set('source', String(source));
    if (o.embed) params.set('embed', '1');
    if (o.kiosk) params.set('kiosk', '1');
    if (phone) params.set('phone', String(phone).replace(/\D/g, ''));
    if (link && !ht) params.set('link', String(link));

    // Forward sanitized, non-PII attribution on non-handoff launches.
    if (!ht && o.attribution && typeof o.attribution === 'object') {
        const src = (o.attribution.current && typeof o.attribution.current === 'object')
            ? o.attribution.current
            : o.attribution;
        for (let i = 0; i < LAUNCHPAD_ATTR_KEYS.length; i++) {
            const k = LAUNCHPAD_ATTR_KEYS[i];
            if (params.has(k)) continue;
            const rawVal = k === 'landing_page' ? (src.landing_page || src.landing_path) : src[k];
            const clean = cleanLaunchpadAttrVal(rawVal, 128);
            if (clean) params.set(k, clean);
        }
    }

    const base = String(PAPERWORK_APP_URL).replace(/\/?$/, '/');
    const q = params.toString();
    return q ? `${base}?${q}` : base;
}

/**
 * Continue-paperwork launch URL.
 * When ht is present, role and case are the session claims returned with
 * the token (the same strings posted to handoff-token). Caller role/case
 * are ignored in that case, because a mismatch makes the paperwork app
 * reject the token. A failed mint launches without ht and may keep the
 * caller's role and case for the PIN sign-in. Never writes st.
 * @param {object} [opts]
 * @returns {string}
 */
export function launchPaperworkWithHandoff(opts) {
    const o = opts || {};
    const handoff = o.handoff && typeof o.handoff === 'object' ? o.handoff : {};
    const sessionToken = typeof o.sessionToken === 'string' ? o.sessionToken : '';
    let ht = handoff.ok === true ? sanitizeHandoffToken(handoff.token) : '';
    if (ht && sessionToken && (ht === sessionToken || ht.indexOf(sessionToken) !== -1)) ht = '';
    const claimRole = handoffUrlRole(handoff.role);
    const claimCase = typeof handoff.case_id === 'string' ? handoff.case_id.trim() : '';
    if (ht && (!claimRole || !claimCase)) ht = '';
    const role = ht ? claimRole : handoffUrlRole(o.role);
    const mode = handoffQueryMode(o.mode, role);
    const url = buildPaperworkLaunchpadUrl({
        role: role,
        caseId: ht ? claimCase : (o.caseId || o.case),
        mode: mode || undefined,
        ht: ht || undefined
    });
    const parsed = new URL(url);
    parsed.searchParams.delete('st');
    parsed.searchParams.delete('sessionToken');
    parsed.searchParams.delete('link');
    parsed.searchParams.delete('source');
    parsed.searchParams.delete('phone');
    if (!ht) parsed.searchParams.delete('ht');
    if (!mode) parsed.searchParams.delete('mode');
    return parsed.toString();
}

/**
 * Super CRM (brain). Staff issue DocuSeal packets here — never from Wix.
 * @constant {string}
 */
export const SUPER_CRM_URL = 'https://leads.shamrockbailbonds.biz';

/**
 * API timeout in milliseconds
 * @constant {number}
 */
export const API_TIMEOUT = 30000;

// ============================================================================
// Business Information
// ============================================================================

/**
 * Company voice phone number (24/7 Calls)
 * @constant {string}
 */
export const PHONE_NUMBER = '(239) 332-2245';
export const PHONE_E164 = '+12393322245';
export const PHONE_LINK = 'tel:+12393322245';

/**
 * Company SMS / Text contact number (+12399550178)
 * @constant {string}
 */
export const SMS_PHONE_NUMBER = '(239) 955-0178';
export const SMS_PHONE_E164 = '+12399550178';
export const SMS_LINK = 'sms:+12399550178';

/**
 * Company office address
 * @constant {Object}
 */
export const OFFICE_ADDRESS = {
  street: '1528 Broadway',
  city: 'Fort Myers',
  state: 'FL',
  zip: '33901',
  full: '1528 Broadway, Fort Myers, FL 33901'
};

/**
 * Office GPS coordinates
 * @constant {Object}
 */
export const OFFICE_COORDINATES = {
  lat: 26.6406,
  lng: -81.8723
};

/**
 * Business hours (24/7 service)
 * @constant {string}
 */
export const BUSINESS_HOURS = '24/7 - Available Anytime';

// ============================================================================
// Service Area Configuration
// ============================================================================

/**
 * Core SWFL Regional Dominance Counties (Fort Myers HQ primary service area)
 * @constant {Array<string>}
 */
export const SWFL_DOMINANT_COUNTIES = ['Lee', 'Collier', 'Charlotte', 'Hendry', 'Glades'];

/**
 * Primary service counties (no transfer fee)
 * @constant {Array<string>}
 */
export const PRIMARY_COUNTIES = ['Lee', 'Charlotte', 'Collier', 'Hendry', 'Glades'];

/**
 * All 67 Florida counties served
 * @constant {Array<string>}
 */
export const ALL_FLORIDA_COUNTIES = [
  'Alachua', 'Baker', 'Bay', 'Bradford', 'Brevard', 'Broward', 'Calhoun',
  'Charlotte', 'Citrus', 'Clay', 'Collier', 'Columbia', 'DeSoto', 'Dixie',
  'Duval', 'Escambia', 'Flagler', 'Franklin', 'Gadsden', 'Gilchrist', 'Glades',
  'Gulf', 'Hamilton', 'Hardee', 'Hendry', 'Hernando', 'Highlands', 'Hillsborough',
  'Holmes', 'Indian River', 'Jackson', 'Jefferson', 'Lafayette', 'Lake', 'Lee',
  'Leon', 'Levy', 'Liberty', 'Madison', 'Manatee', 'Marion', 'Martin', 'Miami-Dade',
  'Monroe', 'Nassau', 'Okaloosa', 'Okeechobee', 'Orange', 'Osceola', 'Palm Beach',
  'Pasco', 'Pinellas', 'Polk', 'Putnam', 'St. Johns', 'St. Lucie', 'Santa Rosa',
  'Sarasota', 'Seminole', 'Sumter', 'Suwannee', 'Taylor', 'Union', 'Volusia',
  'Wakulla', 'Walton', 'Washington'
];

/**
 * Multi-State Licensed Jurisdictions (11+ States Expansion)
 * Integrated with shamrock-leads for multi-state lead hydration & dispatch.
 * @constant {Object}
 */
export const EXPANSION_STATES = {
  FL: {
    code: 'FL',
    name: 'Florida',
    slug: 'florida',
    statutoryPremiumRate: 0.10,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 50000,
    primaryHQ: true,
    routePrefix: '/florida-bail-bonds'
  },
  GA: {
    code: 'GA',
    name: 'Georgia',
    slug: 'georgia',
    statutoryPremiumRate: 0.12,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 25000,
    primaryHQ: false,
    routePrefix: '/bail-bonds/ga'
  },
  SC: {
    code: 'SC',
    name: 'South Carolina',
    slug: 'south-carolina',
    statutoryPremiumRate: 0.10,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 25000,
    primaryHQ: false,
    routePrefix: '/bail-bonds/sc'
  },
  NC: {
    code: 'NC',
    name: 'North Carolina',
    slug: 'north-carolina',
    statutoryPremiumRate: 0.15,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 30000,
    primaryHQ: false,
    routePrefix: '/bail-bonds/nc'
  },
  TX: {
    code: 'TX',
    name: 'Texas',
    slug: 'texas',
    statutoryPremiumRate: 0.10,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 50000,
    primaryHQ: false,
    routePrefix: '/bail-bonds/tx'
  },
  AL: {
    code: 'AL',
    name: 'Alabama',
    slug: 'alabama',
    statutoryPremiumRate: 0.10,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 25000,
    primaryHQ: false,
    routePrefix: '/bail-bonds/al'
  },
  TN: {
    code: 'TN',
    name: 'Tennessee',
    slug: 'tennessee',
    statutoryPremiumRate: 0.10,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 25000,
    primaryHQ: false,
    routePrefix: '/bail-bonds/tn'
  },
  OH: {
    code: 'OH',
    name: 'Ohio',
    slug: 'ohio',
    statutoryPremiumRate: 0.10,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 25000,
    primaryHQ: false,
    routePrefix: '/bail-bonds/oh'
  },
  PA: {
    code: 'PA',
    name: 'Pennsylvania',
    slug: 'pennsylvania',
    statutoryPremiumRate: 0.10,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 25000,
    primaryHQ: false,
    routePrefix: '/bail-bonds/pa'
  },
  VA: {
    code: 'VA',
    name: 'Virginia',
    slug: 'virginia',
    statutoryPremiumRate: 0.10,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 30000,
    primaryHQ: false,
    routePrefix: '/bail-bonds/va'
  },
  MS: {
    code: 'MS',
    name: 'Mississippi',
    slug: 'mississippi',
    statutoryPremiumRate: 0.10,
    minimumFeePerCharge: 100,
    requiresCollateralThreshold: 25000,
    primaryHQ: false,
    routePrefix: '/bail-bonds/ms'
  }
};

/**
 * Transfer fee for counties outside primary service area
 * @constant {number}
 */
export const TRANSFER_FEE_BASE = 100;

// ============================================================================
// Bond Fee Configuration (Florida State Mandated)
// ============================================================================

/**
 * State mandated bond fee percentage
 * @constant {number}
 */
export const BOND_FEE_PERCENTAGE = 0.10; // 10%

/**
 * Minimum bond fee per charge
 * @constant {number}
 */
export const BOND_FEE_MINIMUM = 100;

/**
 * Calculate bond fee based on Florida state requirements
 * 10% of face value OR $100 per charge, whichever is greater
 * 
 * @param {number} bondAmount - Total bond amount
 * @param {number} chargeCount - Number of charges
 * @returns {number} Calculated bond fee
 */
export function calculateBondFee(bondAmount, chargeCount = 1) {
  const percentageFee = bondAmount * BOND_FEE_PERCENTAGE;
  const minimumFee = BOND_FEE_MINIMUM * chargeCount;
  return Math.max(percentageFee, minimumFee);
}

// ============================================================================
// Collateral Configuration
// ============================================================================

/**
 * Bond amount threshold requiring collateral
 * @constant {number}
 */
export const COLLATERAL_THRESHOLD = 50000;

/**
 * Collateral types accepted
 * @constant {Array<Object>}
 */
export const COLLATERAL_TYPES = [
  { value: 'real_estate', label: 'Real Estate', requiresUpload: true },
  { value: 'vehicle', label: 'Vehicle', requiresUpload: true },
  { value: 'cash', label: 'Cash', requiresUpload: false },
  { value: 'signature', label: 'Signature Only', requiresUpload: false }
];

// ============================================================================
// Check-In Configuration
// ============================================================================

/**
 * Default check-in day of week (0 = Sunday, 3 = Wednesday)
 * @constant {number}
 */
export const DEFAULT_CHECKIN_DAY = 3; // Wednesday

/**
 * Check-in frequency in days
 * @constant {number}
 */
export const CHECKIN_FREQUENCY_DAYS = 7;

/**
 * GPS accuracy threshold in meters
 * @constant {number}
 */
export const GPS_ACCURACY_THRESHOLD = 100;

/**
 * Maximum selfie file size in bytes (5MB)
 * @constant {number}
 */
export const MAX_SELFIE_SIZE = 5 * 1024 * 1024;

// ============================================================================
// Document Configuration
// ============================================================================

/**
 * Valid document keys
 * @constant {Array<string>}
 */
export const DOCUMENT_KEYS = [
  'financial_indemnity_v1',
  'appearance_application_v1',
  'collateral_promissory_v1',
  'bond_info_sheet_v1',
  'waiver_authorization_v1',
  'ssa_3288_v1',
  'cc_authorization_v1'
];

/**
 * Document display names
 * @constant {Object}
 */
export const DOCUMENT_NAMES = {
  'financial_indemnity_v1': 'Financial Statement & Indemnity Agreement',
  'appearance_application_v1': 'Application for Appearance Bond',
  'collateral_promissory_v1': 'Collateral Receipt & Promissory Note',
  'bond_info_sheet_v1': 'Bail Bond Information Sheet',
  'waiver_authorization_v1': 'Waivers & Authorizations',
  'ssa_3288_v1': 'SSA-3288 Consent for Release',
  'cc_authorization_v1': 'Credit Card Authorization'
};

// ============================================================================
// User Roles
// ============================================================================

/**
 * Valid user roles
 * @constant {Object}
 */
export const ROLES = {
  DEFENDANT: 'defendant',
  INDEMNITOR: 'indemnitor',
  COINDEMNITOR: 'coindemnitor',
  STAFF: 'staff',
  ADMIN: 'admin'
};

/**
 * Role display names
 * @constant {Object}
 */
export const ROLE_NAMES = {
  [ROLES.DEFENDANT]: 'Defendant',
  [ROLES.INDEMNITOR]: 'Indemnitor',
  [ROLES.COINDEMNITOR]: 'Co-Indemnitor',
  [ROLES.STAFF]: 'Staff Member',
  [ROLES.ADMIN]: 'Administrator'
};

// ============================================================================
// Form Validation Patterns
// ============================================================================

/**
 * Regular expression patterns for validation
 * @constant {Object}
 */
export const VALIDATION_PATTERNS = {
  SSN: /^\d{3}-?\d{2}-?\d{4}$/,
  PHONE: /^\+?1?[ .-]?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}$/,
  ZIP: /^\d{5}(-\d{4})?$/,
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  DATE: /^\d{4}-\d{2}-\d{2}$/
};

/**
 * Input masks for form fields
 * @constant {Object}
 */
export const INPUT_MASKS = {
  SSN: '###-##-####',
  PHONE: '(###) ###-####',
  ZIP: '#####',
  ZIP_PLUS4: '#####-####',
  DATE: '####-##-##'
};

// ============================================================================
// Payment Configuration
// ============================================================================

/**
 * General SwipeSimple bond-payment page ("SHAMROCK BAIL LLC Payment").
 * Same link as backend/config/tenant.json paymentLink and shamrock-leads SWIPESIMPLE_BOND_PAYMENT_LINK.
 * Per-bond invoices (exact premium, invoice # = booking #) are issued by shamrock-leads
 * (swipesimple_invoice_service); prefer a case's own paymentUrl when the backend returns one.
 */
export const BOND_PAYMENT_LINK = 'https://swipesimple.com/links/lnk_b6bf996f4c57bb340a150e297e769abd';

/**
 * Accepted payment methods
 * @constant {Array<string>}
 */
export const PAYMENT_METHODS = ['visa', 'mastercard', 'amex', 'discover'];

/**
 * Payment method display names
 * @constant {Object}
 */
export const PAYMENT_METHOD_NAMES = {
  'visa': 'Visa',
  'mastercard': 'Mastercard',
  'amex': 'American Express',
  'discover': 'Discover'
};

// ============================================================================
// Session Configuration
// ============================================================================

/**
 * Session timeout in milliseconds (30 minutes)
 * @constant {number}
 */
export const SESSION_TIMEOUT = 30 * 60 * 1000;

/**
 * Magic link expiration in milliseconds (24 hours)
 * @constant {number}
 */
export const MAGIC_LINK_EXPIRATION = 24 * 60 * 60 * 1000;

// ============================================================================
// UI Configuration
// ============================================================================

/**
 * Brand colors
 * @constant {Object}
 */
export const BRAND_COLORS = {
  PRIMARY_GREEN: '#006400',
  DARK_GRAY: '#333333',
  OFF_WHITE: '#f7f7f7',
  GOLD: '#FFD700',
  BLACK: '#000000'
};

/**
 * Mobile breakpoint in pixels
 * @constant {number}
 */
export const MOBILE_BREAKPOINT = 768;

/**
 * Form autosave interval in milliseconds (30 seconds)
 * @constant {number}
 */
export const AUTOSAVE_INTERVAL = 30000;

// ============================================================================
// Error Messages
// ============================================================================

/**
 * Standard error messages
 * @constant {Object}
 */
export const ERROR_MESSAGES = {
  NETWORK_ERROR: 'Unable to connect to server. Please check your internet connection.',
  VALIDATION_ERROR: 'Please check your input and try again.',
  AUTH_ERROR: 'Authentication failed. Please log in again.',
  PERMISSION_ERROR: 'You do not have permission to access this resource.',
  NOT_FOUND: 'The requested resource was not found.',
  SERVER_ERROR: 'An unexpected error occurred. Please try again later.',
  TIMEOUT_ERROR: 'Request timed out. Please try again.',
  FILE_TOO_LARGE: 'File size exceeds maximum allowed size.',
  INVALID_FILE_TYPE: 'Invalid file type. Please upload a supported file format.'
};

// ============================================================================
// Success Messages
// ============================================================================

/**
 * Standard success messages
 * @constant {Object}
 */
export const SUCCESS_MESSAGES = {
  FORM_SAVED: 'Your information has been saved successfully.',
  FORM_SUBMITTED: 'Your form has been submitted successfully.',
  PAYMENT_PROCESSED: 'Payment processed successfully.',
  CHECKIN_COMPLETED: 'Check-in completed successfully.',
  DOCUMENT_SIGNED: 'Document signed successfully.',
  EMAIL_SENT: 'Email sent successfully.',
  LINK_SENT: 'Link has been sent to the specified email address.'
};

// ============================================================================
// Feature Flags
// ============================================================================

/**
 * Feature flags for enabling/disabling functionality
 * @constant {Object}
 */
export const FEATURES = {
  ENABLE_AUTOSAVE: true,
  ENABLE_CHECKIN: true,
  ENABLE_PAYMENTS: true,
  ENABLE_SIGNATURES: true,
  ENABLE_PDF_EXPORT: true,
  ENABLE_EMAIL_NOTIFICATIONS: true,
  ENABLE_SMS_NOTIFICATIONS: false, // Future feature
  ENABLE_ANALYTICS: true
};

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Format phone number for display
 * @param {string} phone - Raw phone number
 * @returns {string} Formatted phone number
 */
export function formatPhone(phone) {
  const cleaned = phone.replace(/\D/g, '');
  const match = cleaned.match(/^(\d{3})(\d{3})(\d{4})$/);
  if (match) {
    return `(${match[1]}) ${match[2]}-${match[3]}`;
  }
  return phone;
}

/**
 * Format SSN for display (masked)
 * @param {string} ssn - Raw SSN
 * @returns {string} Masked SSN (XXX-XX-1234)
 */
export function formatSSNMasked(ssn) {
  const cleaned = ssn.replace(/\D/g, '');
  if (cleaned.length === 9) {
    return `XXX-XX-${cleaned.slice(-4)}`;
  }
  return 'XXX-XX-XXXX';
}

/**
 * Format currency for display
 * @param {number} amount - Amount in dollars
 * @returns {string} Formatted currency string
 */
export function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount);
}

/**
 * Format date for display
 * @param {string|Date} date - Date to format
 * @returns {string} Formatted date string
 */
export function formatDate(date) {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

/**
 * Check if county is in primary service area
 * @param {string} county - County name
 * @returns {boolean} True if primary county
 */
export function isPrimaryCounty(county) {
  return PRIMARY_COUNTIES.includes(county);
}

/**
 * Get transfer fee for county
 * @param {string} county - County name
 * @returns {number} Transfer fee amount
 */
export function getTransferFee(county) {
  return isPrimaryCounty(county) ? 0 : TRANSFER_FEE_BASE;
}

/**
 * Check if collateral is required for bond amount
 * @param {number} bondAmount - Bond amount
 * @returns {boolean} True if collateral required
 */
export function isCollateralRequired(bondAmount) {
  return bondAmount >= COLLATERAL_THRESHOLD;
}

/**
 * Validate email format
 * @param {string} email - Email address
 * @returns {boolean} True if valid
 */
export function isValidEmail(email) {
  return VALIDATION_PATTERNS.EMAIL.test(email);
}

/**
 * Validate phone format
 * @param {string} phone - Phone number
 * @returns {boolean} True if valid
 */
export function isValidPhone(phone) {
  return VALIDATION_PATTERNS.PHONE.test(phone);
}

/**
 * Validate SSN format
 * @param {string} ssn - Social Security Number
 * @returns {boolean} True if valid
 */
export function isValidSSN(ssn) {
  return VALIDATION_PATTERNS.SSN.test(ssn);
}

/**
 * Validate ZIP code format
 * @param {string} zip - ZIP code
 * @returns {boolean} True if valid
 */
export function isValidZip(zip) {
  return VALIDATION_PATTERNS.ZIP.test(zip);
}

// ============================================================================
// Export all configuration
// ============================================================================

export default {
  API_BASE_URL,
  API_TIMEOUT,
  PHONE_NUMBER,
  OFFICE_ADDRESS,
  OFFICE_COORDINATES,
  BUSINESS_HOURS,
  PRIMARY_COUNTIES,
  ALL_FLORIDA_COUNTIES,
  TRANSFER_FEE_BASE,
  BOND_FEE_PERCENTAGE,
  BOND_FEE_MINIMUM,
  COLLATERAL_THRESHOLD,
  COLLATERAL_TYPES,
  DEFAULT_CHECKIN_DAY,
  CHECKIN_FREQUENCY_DAYS,
  GPS_ACCURACY_THRESHOLD,
  MAX_SELFIE_SIZE,
  DOCUMENT_KEYS,
  DOCUMENT_NAMES,
  ROLES,
  ROLE_NAMES,
  VALIDATION_PATTERNS,
  INPUT_MASKS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_NAMES,
  SESSION_TIMEOUT,
  MAGIC_LINK_EXPIRATION,
  BRAND_COLORS,
  MOBILE_BREAKPOINT,
  AUTOSAVE_INTERVAL,
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
  FEATURES,
  calculateBondFee,
  formatPhone,
  formatSSNMasked,
  formatCurrency,
  formatDate,
  isPrimaryCounty,
  getTransferFee,
  isCollateralRequired,
  isValidEmail,
  isValidPhone,
  isValidSSN,
  isValidZip
};
