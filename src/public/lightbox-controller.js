/**
 * LightboxController.js
 * Centralized coordination for all lightboxes on the site.
 */

import wixWindow from 'wix-window';
import wixLocation from 'wix-location';
import { local, session } from 'wix-storage';
import { buildPaperworkLaunchpadUrl, COLLATERAL_DOCUMENT_TYPE } from 'public/portal-config';
import { readStoredAttribution } from 'public/attribution';

export class LightboxController {
    static _$w = null;

    /**
     * Initialize the controller with the page's $w scope
     * @param {function} $w - The global $w function
     */
    static init($w) {
        this._$w = $w;
    }

    /**
     * Generic method to open a lightbox by name (or ID map)
     * @param {string} name - Key for the lightbox (e.g. 'idUpload', 'consent')
     * @param {object} context - Data to pass to the lightbox
     */
    static show(name, context = {}) {
        const retired = this._retiredLightbox(name, context || {});
        if (retired) return retired;
        const lightboxName = this._resolveLightboxName(name);
        if (lightboxName) {
            console.log(`[LightboxController] Opening: ${lightboxName}`);
            return wixWindow.openLightbox(lightboxName, context);
        } else {
            console.warn(`[LightboxController] Unknown lightbox key: ${name}`);
            return Promise.resolve(null);
        }
    }

    /**
     * Studio removed IdUploadLightbox, SigningLightbox, and ConsentLightbox.
     * Upload and signing navigate to the paperwork app. Consent fails closed.
     */
    static _retiredLightbox(name, context) {
        const key = String(name || '');
        if (key === 'consent' || key === 'ConsentLightbox') {
            // TODO: Consent will be captured in the paperwork app. Fail closed.
            console.warn('[LightboxController] Consent is not given. ConsentLightbox was removed.');
            return Promise.resolve(null);
        }
        if (key === 'idUpload' || key === 'IdUploadLightbox') {
            wixLocation.to(buildPaperworkLaunchpadUrl({
                role: context.role,
                caseId: context.caseId,
                st: context.st || context.sessionToken,
                documentType: context.documentType || COLLATERAL_DOCUMENT_TYPE,
                source: context.source || 'wix-lightbox-controller',
                attribution: readStoredAttribution(session)
            }));
            return Promise.resolve(null);
        }
        if (key === 'signing' || key === 'SigningLightbox') {
            wixLocation.to(buildPaperworkLaunchpadUrl({
                role: context.role,
                caseId: context.caseId || context.packetId,
                st: context.st || context.sessionToken,
                signUrl: context.signUrl,
                source: context.source || 'wix-lightbox-controller',
                attribution: readStoredAttribution(session)
            }));
            return Promise.resolve(null);
        }
        return null;
    }

    /**
     * Generic method to hide a lightbox (functionally just closes current)
     * @param {string} name - Optional name for logging
     */
    static hide(name) {
        console.log(`[LightboxController] Closing ${name || 'current'} lightbox`);
        wixWindow.lightbox.close();
    }

    /**
     * Resolve internal keys to actual Lightbox names in Editor
     */
    static _resolveLightboxName(key) {
        const map = {
            'emergencyCta': 'EmergencyCtaLightbox',
            'privacy': 'PrivacyLightbox',
            'terms': 'TermsLightbox',
            'defendantDetails': 'DefendantDetails',
            'staffPrompt': 'StaffPromptLightbox',
            'StaffPromptLightbox': 'StaffPromptLightbox',
            'StaffInputLightbox': 'StaffPromptLightbox',
            'StaffSelectLightbox': 'StaffPromptLightbox',
            // Aliases if needed:
            'EmergencyCtaLightbox': 'EmergencyCtaLightbox',
            'PrivacyLightbox': 'PrivacyLightbox',
            'TermsLightbox': 'TermsLightbox'
        };
        return map[key] || key;
    }

    // --- Specific Lightbox Logic ---

    /**
     * Initialize Emergency CTA (Homepage)
     * Logic: Show after 8s if not previously interacted/shown recently
     */
    static initEmergencyCtaLightbox() {
        // defined in implementation guide: "Appears after 8 seconds... Does not appear again for 24 hours"
        const STORAGE_KEY = 'emergency_cta_dismissed';
        const lastDismissed = local.getItem(STORAGE_KEY);
        const THREE_HOURS = 3 * 60 * 60 * 1000; // 3 hours in ms (Guide says 24h but usually lower for dev, adhering to 24h as per request)
        const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;

        if (lastDismissed) {
            const timeDiff = Date.now() - parseInt(lastDismissed, 10);
            if (timeDiff < TWENTY_FOUR_HOURS) {
                console.log("[LightboxController] Emergency CTA suppressed (24h cooldown)");
                return;
            }
        }

        setTimeout(() => {
            wixWindow.openLightbox("EmergencyCtaLightbox")
                .then((data) => {
                    // If closed/dismissed, save timestamp
                    local.setItem(STORAGE_KEY, Date.now().toString());
                });
        }, 8000);
    }

    /**
     * Privacy Policy Lightbox
     */
    static initPrivacyLightbox() {
        // If there are links on the page triggering this, bind them.
        // Usually called via `LightboxController.show('privacy')` from other scripts
        // But if there's a footer link:
        let link = null;
        try {
            link = this._$w && this._$w('#footerPrivacyLink');
        } catch (e) {
            link = null;
        }
        if (link && link.length > 0 && typeof link.onClick === 'function') {
            link.onClick(() => this.show('privacy'));
        }
    }

    /**
     * Terms Lightbox
     */
    static initTermsLightbox() {
        let link = null;
        try {
            link = this._$w && this._$w('#footerTermsLink');
        } catch (e) {
            link = null;
        }
        if (link && link.length > 0 && typeof link.onClick === 'function') {
            link.onClick(() => this.show('terms'));
        }
    }

    /**
     * Staff: Defendant Details
     * Usually called programmatically with data
     */
    static setupDefendantDetailsLightbox(data) {
        return this.show('defendantDetails', data);
    }
}
