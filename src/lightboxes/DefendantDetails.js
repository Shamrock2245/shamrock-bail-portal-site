/**
 * DefendantDetails.js — staff case lightbox
 *
 * Displays defendant information and launchpad actions for a staff-issued
 * DocuSeal session. Wix never creates packets or signing URLs.
 */
import wixWindow from 'wix-window';
import wixLocation from 'wix-location';
import { session as wixSession } from 'wix-storage';
import { validateSigningSession } from 'backend/signing-session-service';
import { sendSigningLinkViaSms } from 'backend/signing-methods';
import { SUPER_CRM_URL, buildPaperworkLaunchpadUrl } from 'public/portal-config';
import { readStoredAttribution } from 'public/attribution';

const ISSUE_IN_CRM = 'Issue the DocuSeal packet in Super CRM first. Wix only opens a staff-issued signing session.';

function setStatus(message) {
    $w('#signingStatusText').text = message;
    $w('#signingStatusText').expand();
}

function caseKey(data) {
    return data.caseId || data._id || '';
}

async function resolveIssuedSession(data) {
    return validateSigningSession({
        caseId: caseKey(data),
        role: 'indemnitor',
        signUrl: data.signingUrl || data.signUrl || ''
    });
}

function openIssuedLaunchpad(data, sessionInfo) {
    // SigningLightbox was removed. Open the staff-issued DocuSeal session in the paperwork app.
    wixLocation.to(buildPaperworkLaunchpadUrl({
        signUrl: sessionInfo.signingUrl,
        caseId: caseKey(data),
        phone: sessionInfo.phone || data.indemnitorPhone || data.phone || '',
        role: 'indemnitor',
        source: 'wix-defendant-details',
        attribution: readStoredAttribution(wixSession)
    }));
}

$w.onReady(function () {
    const data = wixWindow.lightbox.getContext();
    if (!data) return;

    $w('#detailsNameText').text = data.defendantName || 'No Name';
    $w('#detailsCaseNumberText').text = data.caseNumber || 'No Case';
    $w('#detailsBondText').text = data.bondAmount || '$0.00';
    $w('#detailsStatusText').text = data.status || 'Unknown';
    $w('#closeBtn').onClick(() => wixWindow.lightbox.close());

    const phone = data.indemnitorPhone || data.defendantPhone || data.phone || '';

    $w('#sendEmailBtn').onClick(async () => {
        $w('#sendEmailBtn').label = 'Checking';
        setStatus('Looking up staff-issued DocuSeal session…');
        try {
            const session = await resolveIssuedSession(data);
            if (!session.valid || !session.signingUrl) {
                throw new Error(ISSUE_IN_CRM);
            }
            openIssuedLaunchpad(data, session);
            $w('#sendEmailBtn').label = 'Open launchpad';
            setStatus('Opened the staff-issued signing launchpad. Packets are created in Super CRM: ' + SUPER_CRM_URL);
        } catch (e) {
            $w('#sendEmailBtn').label = 'Issue in Super CRM';
            setStatus(e.message || ISSUE_IN_CRM);
        }
    });

    $w('#sendSmsBtn').onClick(async () => {
        $w('#sendSmsBtn').label = 'Checking';
        setStatus('Looking up staff-issued DocuSeal session…');
        try {
            const session = await resolveIssuedSession(data);
            if (!session.valid || !session.signingUrl) {
                throw new Error(ISSUE_IN_CRM);
            }
            const dest = session.phone || phone;
            if (!dest) {
                throw new Error('No phone on file. Add a number in Super CRM, then retry.');
            }
            const result = await sendSigningLinkViaSms(dest, session.signingUrl, 'indemnitor');
            if (!result.success) {
                throw new Error(result.error || 'SMS delivery failed');
            }
            $w('#sendSmsBtn').label = 'Sent';
            setStatus('Staff-issued DocuSeal link texted.');
        } catch (e) {
            $w('#sendSmsBtn').label = 'Retry';
            setStatus(e.message || ISSUE_IN_CRM);
        }
    });

    $w('#openKioskBtn').onClick(async () => {
        $w('#openKioskBtn').label = 'Checking';
        setStatus('Looking up staff-issued DocuSeal session…');
        try {
            const session = await resolveIssuedSession(data);
            if (!session.valid || !session.signingUrl) {
                throw new Error(ISSUE_IN_CRM);
            }
            openIssuedLaunchpad(data, session);
            $w('#openKioskBtn').label = 'Open kiosk';
            setStatus('Kiosk launchpad opened for the staff-issued session.');
        } catch (e) {
            $w('#openKioskBtn').label = 'Issue in Super CRM';
            setStatus(e.message || ISSUE_IN_CRM);
        }
    });
});
