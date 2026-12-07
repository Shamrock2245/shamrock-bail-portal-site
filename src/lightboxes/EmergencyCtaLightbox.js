/**
 * Emergency CTA Lightbox
 * Filename: lightboxes/EmergencyCtaLightbox.js
 * 
 * Modal for emergency bail assistance with quick call and start options.
 * Displays when user shows intent to leave or after time on page.
 * 
 * Lightbox Elements:
 * - #ctaTitle: Title text
 * - #ctaMessage: Main message
 * - #callNowBtn: Call now button
 * - #startOnlineBtn: Start online button
 * - #countySelect: County selection dropdown
 * - #closeBtn: Close button
 * - #trustBadges: Trust indicators section
 */

import wixWindow from 'wix-window';
import wixLocation from 'wix-location';
import { session } from 'wix-storage';
import { trackGa4CustomEvent } from 'public/attribution';

// Phone number
const PHONE_NUMBER = '239-332-2245';
const PHONE_TEL = 'tel:+12393322245';

$w.onReady(function () {
    initializeLightbox();
    setupEventListeners();
    trackLightboxView();
});

/**
 * Initialize lightbox
 */
function initializeLightbox() {
    // Set content
    $w('#ctaTitle').text = 'Need Help Right Now?';

    $w('#ctaMessage').text = `
        We understand this is a stressful time. Our bail bond agents are available 24/7 to help you or your loved one.
        
        Call us now or start the bail process online - we'll guide you every step of the way.
    `;

    // Set button labels
    $w('#callNowBtn').label = ` Call Now: ${PHONE_NUMBER}`;
    $w('#startOnlineBtn').label = ' Start Bail Online';

    // Populate county dropdown
    populateCountyDropdown();

    // Set trust badges
    setTrustBadges();
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
    // Call now button
    $w('#callNowBtn').onClick(() => {
        trackEvent('Emergency_CTA_Call_Click');
        wixLocation.to(PHONE_TEL);
    });

    // Start online button
    $w('#startOnlineBtn').onClick(() => {
        trackEvent('Emergency_CTA_Start_Click');
        const selectedCounty = $w('#countySelect')?.value;

        if (selectedCounty && selectedCounty !== 'select') {
            wixLocation.to(`/portal-landing?county=${selectedCounty}`);
        } else {
            wixLocation.to('/portal-landing');
        }

        wixWindow.lightbox.close();
    });

    // County select change
    if ($w('#countySelect')) {
        $w('#countySelect').onChange(() => {
            const county = $w('#countySelect').value;
            if (county && county !== 'select') {
                trackEvent('Emergency_CTA_County_Select', { county });
            }
        });
    }

    // Close button
    $w('#closeBtn').onClick(() => {
        trackEvent('Emergency_CTA_Close');
        wixWindow.lightbox.close();
    });

    // Chat button (if available)
    if ($w('#chatBtn')) {
        $w('#chatBtn').onClick(() => {
            trackEvent('Emergency_CTA_Chat_Click');
            // Open chat widget
            if (typeof $w('#wixChat') !== 'undefined') {
                $w('#wixChat').maximize();
            }
            wixWindow.lightbox.close();
        });
    }
}

/**
 * Populate county dropdown with Florida counties
 */
function populateCountyDropdown() {
    if (!$w('#countySelect')) return;

    const counties = [
        { value: 'select', label: 'Select Your County' },
        { value: 'lee-county', label: 'Lee County' },
        { value: 'collier-county', label: 'Collier County' },
        { value: 'charlotte-county', label: 'Charlotte County' },
        { value: 'hendry-county', label: 'Hendry County' },
        { value: 'glades-county', label: 'Glades County' },
        { value: 'miami-dade-county', label: 'Miami-Dade County' },
        { value: 'broward-county', label: 'Broward County' },
        { value: 'palm-beach-county', label: 'Palm Beach County' },
        { value: 'hillsborough-county', label: 'Hillsborough County' },
        { value: 'orange-county', label: 'Orange County' },
        { value: 'duval-county', label: 'Duval County' },
        { value: 'other', label: 'Other Florida County' }
    ];

    $w('#countySelect').options = counties;
    $w('#countySelect').value = 'select';
}

/**
 * Set trust badges content
 */
function setTrustBadges() {
    if (!$w('#trustBadges')) return;

    // This would typically be set via repeater or multiple elements
    // For now, we'll set the text
    if ($w('#badge1')) $w('#badge1').text = 'v Licensed & Insured';
    if ($w('#badge2')) $w('#badge2').text = 'v 24/7 Availability';
    if ($w('#badge3')) $w('#badge3').text = 'v All Florida Counties';
    if ($w('#badge4')) $w('#badge4').text = 'v Payment Plans';
}

/**
 * Track lightbox view
 */
function trackLightboxView() {
    const path = wixLocation && Array.isArray(wixLocation.path)
        ? '/' + wixLocation.path.join('/')
        : '/';
    trackGa4CustomEvent(wixWindow, 'emergency_cta_view', {
        page: path
    }, session);
}

/**
 * Track custom events
 */
function trackEvent(eventName, eventData = {}) {
    trackGa4CustomEvent(wixWindow, eventName, eventData, session);
}

export { populateCountyDropdown };
