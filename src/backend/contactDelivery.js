/**
 * Contact form delivery decision.
 * File: backend/contactDelivery.js
 *
 * No Wix imports and no secrets. contact-api.jsw calls this after the
 * IntakeQueue write, the CRM forward, and the legacy GAS notification.
 * The browser only ever sees success, a fixed office-phone error, or the
 * queued meta flag. CRM bodies, HTTP statuses, and exception text stay
 * on the server.
 */

export const CONTACT_SAFE_ERROR = 'We could not send your message. Please call (239) 332-2245.';
export const CONTACT_QUEUED_META = 'notification_failed_but_queued';
export const CONTACT_QUEUED_MESSAGE = 'We saved your message. If you do not hear back shortly, call (239) 332-2245.';

/**
 * @param {{ queued?: boolean, crmOk?: boolean, gasOk?: boolean, intakeId?: string }} outcome
 * @returns {{ success: boolean, error?: string, meta?: string, intakeId?: string }}
 */
export function contactDeliveryResult(outcome) {
    const queued = !!(outcome && outcome.queued);
    const delivered = !!(outcome && (outcome.crmOk || outcome.gasOk));
    if (!delivered && !queued) {
        return { success: false, error: CONTACT_SAFE_ERROR };
    }
    if (!delivered) {
        return { success: true, meta: CONTACT_QUEUED_META };
    }
    const intakeId = outcome && outcome.intakeId ? String(outcome.intakeId).slice(0, 80) : '';
    if (!intakeId) return { success: true };
    return { success: true, intakeId: intakeId };
}
