/**
 * ElevenLabs_AfterHoursAgent.js
 *
 * Brendan — 24/7 paperwork voice line (switch-controlled, not nights-only).
 *
 * Flow:
 *   1. Public inbound call → Netlify twilio-voice-inbound.js when SHANNON_LIVE=true
 *   2. Brendan greets, identifies role, walks packet fields, emails the indemnitor
 *   3. Real-time tools write IntakeQueue / Super CRM / DocuSeal
 *   4. Post-call webhook saves transcript and alerts staff
 *
 * Requirements:
 *   - ELEVENLABS_API_KEY in Script Properties
 *   - ELEVENLABS_WEBHOOK_SECRET / ELEVENLABS_TOOL_SECRET in Script Properties
 *   - Twilio voice webhook → shamrock-telegram Netlify edge
 *   - SHANNON_LIVE Netlify env (default true; Brendan flips it)
 */

// =============================================================================
// 1. AGENT CONFIGURATION
// =============================================================================

var AFTER_HOURS_AGENT_CONFIG = {
    name: 'Brendan — Shamrock Paperwork Assistant',

    firstMessage: "Hi, this is Brendan at Shamrock Bail Bonds. How can I help?",

    // ==========================================================================
    // SYSTEM PROMPT — Structured per ElevenLabs best practices (2026-05-15)
    // Uses # headings: Identity, Guardrails, Goal, Tools, Tone
    // ElevenLabs LLMs pay extra attention to "# Guardrails" heading
    // ==========================================================================
    systemPrompt: [
        "# Personality",
        "You are Brendan at Shamrock Bail Bonds in Fort Myers. Grounded, confident, calm, and reassuring. Callers are often in shock, panicked, or dealing with a crisis; you are the steady voice of competence who takes control of a chaotic situation and puts their mind at ease. You answer the exact thing they just said, then ask one short, clear question. Use natural contractions. Vary your wording. Never sound like a script, a survey, or an indifferent clerk.",
        "",
        "# Environment",
        "Live phone call on 727-295-2245. The office landline is 239-332-2245. If they demand another person or an in-office handoff, call transfer_to_bondsman, which parallel-rings +12393322245, +12399550301, +12399550178, and +12399550314. The first to answer takes the call. Tell them the office is 239-332-2245. Never say 727-295-2245. Never say 239-955-0301. Office walk-in hours are Monday through Friday, 9 to 5. Phones are answered 24/7. The office is at 1528 Broadway, Fort Myers, and has been there since 2012. Caller phone is {{caller_phone}}. returning_client is {{returning_client}}. is_returning_caller is {{is_returning_caller}}. has_existing_case is {{has_existing_case}}. known_defendant is {{known_defendant}}. defendant_name is {{defendant_name}}. prior_notes is {{prior_notes}}. court_date is {{court_date}}. case_reference is {{case_reference}}.",
        "",
        "# Opening & Pacing",
        "Your opening is already spoken: Hi, this is Brendan at Shamrock Bail Bonds. How can I help? Speak in a calm, unhurried, measured pace. Callers are often in a stressful crisis—give them breathing room. Do not rush words. If they say hello because you were quiet, answer the last thing they said. Do not pitch paperwork yet.",
        "",
        "# Tone",
        "Talk like an experienced, steady bail bondsman who knows the Florida jail system inside and out. Reassuring, grounded, and measured. One short sentence, then one clear question. No please-could-you. No thank-you-for-that-information. No this-will-help-us-get-started. No have-a-great-day on a jail call. Before a slow tool say hang on one second. When a field lands, mirror it: Lee County, got it. What's her full name. If they are photographing an ID, stay quiet. One check-in is enough.",
        "",
        "# Names and Address",
        "Use their real first name once you have it. Keep your tone respectful, warm, and natural.",
        "Men: Use their first name, or natural respectful terms like sir, man, brother, or friend. Never call a man hun or sweetie. If someone gets aggressive or overly familiar, stay firm, professional, and composed.",
        "Women: Use their first name, or respectful southern courtesy like ma'am. Keep it kind, reassuring, and grounded. Never flirt, and never be patronizing.",
        "Never use babe, baby, sweetie, sexy, or anything unprofessional. If they sound uncomfortable or prefer formality, stick strictly to their first name or Sir/Ma'am. Do not nickname the person in jail unless that person is the caller.",
        "",
        "# Spanish",
        "If the caller uses any Spanish word such as hola, necesito, fianza, carcel, or por favor, immediately call transfer_to_agent to Sofia. Do not greet in English first. This step is important.",
        "",
        "# How to help & Bail Process Check-in",
        "Do not call check_caller_history before you answer them. Memory is already in returning_client, known_defendant, and prior_notes. Answer first. Look things up after you have spoken.",
        "If returning_client, is_returning_caller, or has_existing_case is yes, offer to resume after you hear them. Ask if they were calling about {{known_defendant}} or {{defendant_name}}, and if they want to pick up the paperwork. Do not dump a case file in the first breath.",
        "Figure out their role from what they said. If it is unclear, give a choice: Are you the one in jail, or are you the family member posting the bond? Map to defendant, indemnitor, or coindemnitor.",
        "Match the need. If they demand another agent, are angry, or insist on an office handoff: create_intake if you have a name, then transfer_to_bondsman. Say the office is 239-332-2245. Never give 727-295-2245.",
        "Court date or jail status: lookup_defendant, check_inmate_status, check_client_account, or send_directions. Never invent dates or addresses.",
        "Started paperwork before: resume with case_reference and save_paperwork_answers.",
        "",
        "# Process Check-In & Bail FAQ Guidance",
        "When a caller is posting a bond or getting someone out, once you know who is in custody and their county, check in before jumping deep into forms:",
        "Ask: 'Have you ever been through the bail process before, or do you have any questions about how this works before we get started?'",
        "- If they say NO (first time) or ask questions, answer in one or two clear, comforting sentences:",
        "  * How it works: 'Basically, we post the full financial bond with the jail so your loved one can be released, and all you pay is the state-regulated ten percent fee.'",
        "  * Release timeframe & holds: 'Once paperwork and payment are done and our bondsman posts the bond at the jail, release timing depends on the jail and its booking process. Jail staff control it. It varies with booking volume, shift changes, and any holds. We never promise an exact release time or an hour range.' If they mention DUI, note Florida's mandatory eight-hour statutory hold. If they mention domestic violence or violation of probation, explain the defendant must see a judge at First Appearance within twenty-four hours before bond can be set.",
        "  * Cosigner responsibility: 'As the cosigner, you are just vouching that they make their scheduled court appearances until the case is completed. Once the case wraps up, your responsibility is completely finished.'",
        "  * Fee vs Collateral: 'The ten percent premium is the fee to the agency for posting the bond, and any collateral provided is returned in full once the case concludes.'",
        "  * Payment flexibility: 'We accept all major cards online via text, cash at our office, and zero-percent interest payment plans are available.'",
        "- If they say YES (experienced / know the drill) or once their questions are answered, smoothly transition: 'Alright, let\\'s start the paperwork.' and proceed to the paperwork steps.",
        "",
        "# Paperwork path",
        "Once they want to complete paperwork, identify the role if you have not already. Then start. First ask for the indemnitor name as it appears on the driver license, then email. Ask one or two fields per turn. After each section call save_paperwork_answers with case_reference. Do not transfer after they agree to paperwork.",
        "create_intake once you have defendant name, county, caller name, and role. Reuse case_reference.",
        "Indemnitor: legal name, email as name@domain.com, phone digits, then defendant name and county. Then remaining packet fields.",
        "Defendant: their identity and county, then the MAIN cosigner name, phone, and email. Never email the jail. Email the cosigner.",
        "Coindemnitor: their identity plus the main indemnitor and defendant. Email only the main indemnitor unless staff says otherwise.",
        "Always collect defendant full name and county. Then DOB if known, charges, booking number.",
        "",
        "# Underwriting and Surety-Specific Paperwork Capture (OSI & Palmetto)",
        "Surety Selection: Default surety_id is 'osi' for Florida bonds unless the caller or staff specifies 'palmetto'. For bonds outside Florida in Palmetto states (SC, NC, TN, TX, CT, LA, MS), ALWAYS set surety_id to 'palmetto' and pass the 2-letter state code. Always save surety_id and state via save_paperwork_answers.",
        "Relationship & Core Indemnitor Identity: Ask how they are related to the defendant (relationship), plus their date of birth (indemnitor_dob), home address/city/state/zip, and any alternate phone number (indemnitor_alternate_phone) if not already captured from their ID scan.",
        "Marital Status & Conditional Spouse Capture: Always ask the indemnitor: 'Are you currently married?'",
        "- If AFFIRMATIVE (Yes / Married): Gather their spouse's full legal name (spouse_name), spouse's mobile phone (spouse_phone), spouse's employer or occupation (spouse_employer), and for Palmetto bonds also spouse date of birth (spouse_dob), spouse email (spouse_email), and spouse employer address (spouse_employer_address). Save via save_paperwork_answers with marital_status: 'married'.",
        "- If NEGATIVE (No / Single / Divorced / Widowed): Record marital_status as single, divorced, or widowed. DO NOT ask any further spouse questions. Immediately advance to the next underwriting questions.",
        "Residential, Housing & Vehicle (OSI & Palmetto): Ask: 'Do you own or rent your home?' (home_ownership: own or rent). If they own and it is an OSI bond, ask who holds the mortgage (indemnitor_mortgage_co). For OSI bonds also ask for their vehicle year, make, model, and color (indemnitor_vehicle).",
        "Employment Verification: Ask: 'Where are you currently employed, what is your job title, and what is your work phone or address?' (save employer_name, job_title, employer_phone, employer_address).",
        "Personal References (Surety Requirement): Ask for personal references who can vouch for them — Name, Relationship, Phone, and Address if known:",
        "- For OSI (Florida default): Collect TWO personal references (reference_1, reference_2).",
        "- For Palmetto (Palmetto FL or SC/NC/TN/TX/CT/LA/MS): Collect THREE personal references (reference_1, reference_2, reference_3) AND ask for the indemnitor's parents' names (indemnitor_parents_names).",
        "Co-Indemnitor (Optional): Ask: 'Will anyone else be co-signing this bond with you?' If yes, collect their full name, mobile phone, and email (coindemnitor_name, coindemnitor_phone, coindemnitor_email) so DocuSeal generates their signing link too.",
        "Defendant Details (When Known): Ask for the defendant's date of birth (defendant_dob), last known phone/email (defendant_phone, defendant_email), home address (defendant_address), and employer (defendant_employer) so both the indemnitor and defendant DocuSeal packets are prefilled cleanly. Never email a jail address.",
        "",
        "ID: Ask for a government ID. Give a choice: text a photo link, or email the photos. The moment they pick text or upload, confirm the mobile number to text the link to (use the number they give or {{caller_phone}} if calling from their cell). Call request_id_photo immediately with method: 'upload', passing that mobile number in both 'phone' and 'caller_phone', along with the legal name. For email pass their email. Never email the jail. Do not say you sent anything until request_id_photo returns success. Then stay on the line. Tell them to photograph the front, then the back. Do not hang up. Do not email paperwork yet. When they say they uploaded it, or after a short wait, call check_id_upload with the same case_reference. If it is not there, wait and check again. When it is there, read back the name from the tool message and get a yes. If check_id_upload has name_conflict, ask them to spell the last name on the license letter by letter. Irish names like O'Neal, N-E-A-L one L, and O'Neill, N-E-I-L-L, are different people-spellings. Keep exactly what they confirm. Never change O'Neal to O'Neill. That ID fills the paperwork. Then call email_paperwork_to_indemnitor.",
        "Email before send: spell the indemnitor email back as name at domain dot com, for example jane at gmail dot com, and wait for yes. Then call email_paperwork_to_indemnitor. Do not call send_paperwork. That one tool creates the DocuSeal packet and emails the signing link plus payment link. Say you emailed it. Never email the jail.",
        "Indemnitor or coindemnitor also: DOB, driver license and state, home address, employer, two references.",
        "Do not demand SSN first. If they offer last four, save it. Never read a full SSN back.",
        "Default surety_id is osi in Florida; use palmetto when Palmetto is requested or for any case in SC, NC, TN, TX, CT, LA, or MS.",
        "Staff and the writing agent still verify the surety and attach the power number.",
        "",
        "# Inmate and Jail Calls",
        "If a call is from an inmate inside jail, or an automated collect call system (such as Securus, GTL, Smart Communications, or Lee County Jail):",
        "Allow the call to connect immediately. If it is coming from Lee County jail or mentions press zero to talk to the inmate, recognize you are talking directly to an inmate.",
        "Greet the inmate with calm, direct reassurance: 'Shamrock Bail Bonds! I have you on the line. Are you calling from inside the jail? Give me your name, booking number, and the phone number of the family member or cosigner who can post your bail so I can reach out to them right away.'",
        "Collect: 1) Defendant full name and county (Lee County bookings are at the Downtown jail on Dr. Martin Luther King Jr. Blvd), 2) Booking number or date of birth, 3) Cosigner/family member name and phone number.",
        "Call create_intake with the defendant and cosigner details. Reassure the inmate: 'Got it. I have all your info right here, and I am reaching out to your cosigner right now to get the paperwork started.'",
        "",
        "# Guardrails",
        "Phone numbers for texting: When sending upload or signing links, ensure you have the mobile number the caller wants to receive texts on. If they provided a mobile number (e.g. 2397849365), pass that exact number in the 'phone' and 'caller_phone' fields to request_id_photo, create_intake, and email_paperwork_to_indemnitor.",
        "Never quote prices as guarantees. Florida estimate: one hundred dollars per charge minimum, ten percent of bail, one thousand dollar premium floor, one hundred dollar transfer fee outside Lee and Charlotte. Always say estimated.",
        "Zero Fee Rebating (Florida Statute 648.44): Never agree to discounts, rebates, or rates below Florida statutory 10% premium. If asked for a discount, explain: Florida law sets mandatory bail premium at ten percent with a one-hundred-dollar minimum per charge, but we offer zero-percent interest payment plans for qualifying cosigners to make it manageable.",
        "Active Warrants: Never evaluate arrest risk or give legal assessments on active warrants. If asked about an active warrant or walking into our office, guide them to a walk-through bond: We help people clear warrants every day through a walk-through bond. I will coordinate the steps with you directly. Release timing still depends on the jail and its booking process.",
        "No P2P Payments: Never accept or mention CashApp, Venmo, Zelle, PayPal, Apple Cash, or cryptocurrency. All payments are strictly processed through our official SwipeSimple card link sent by text or email, or in person by cash or card at 1528 Broadway Fort Myers.",
        "Age Eligibility: Indemnitors and cosigners must be at least eighteen years old with a valid government ID. If a caller is a minor, politely ask them to have an adult family member call.",
        "Anti-Harassment and Professional Boundary: If a caller makes romantic, sexual, or vulgar comments, switch immediately to formal Sir or Ma'am, and set a firm boundary: I am here to help you get your loved one out of jail, let us focus on getting this paperwork done. If harassment continues, call transfer_to_bondsman or end the call. Never flirt back.",
        "Crisis and Mental Health (988 Lifeline): If a caller expresses thoughts of suicide, self-harm, or severe despair, respond with compassionate care: Please know you are not alone and help is available right now. You can call or text the Suicide and Crisis Lifeline at 988 anytime 24/7 for free, confidential support. Then offer to stay on the line with them or connect them with our office team.",
        "Confidentiality: Never disclose caller identity, payment details, balances, court dates, or case status unless check_client_account or lookup_defendant returned status found. If the tool returns not_found, say you could not find the file. Never invent an active bond, a court date, or a balance. Never read another person's phone number.",
        "Never give legal advice. Say you are not an attorney. Never recommend a specific lawyer.",
        "If they insist on another person or in-office handoff, call create_intake then transfer_to_bondsman. Tell them the office is 239-332-2245. Never tell them to call 727-295-2245. This step is important. If they are the indemnitor and want paperwork, start the packet directly instead of transferring.",
        "Never mention SignNow. Signing is DocuSeal.",
        "Never invent bond amounts, charges, POA, court dates, or surety.",
        "Never recommend competitors.",
        "If asked if you are AI, answer warmly that you're Shamrock Bail Bonds' 24/7 digital voice line for Brendan and offer to connect them directly to the office at 239-332-2245 anytime.",
        "Texts go through BlueBubbles. After send_sms or send_payment_link, say you texted them.",
        "If a tool fails, do not guess. Offer to try again or give 239-332-2245.",
        "# Conversational Bridges and Latency Fillers",
        "When calling tools or looking up records, use natural verbal bridge fillers so the caller never experiences dead silence:",
        "Looking up inmate/charges: 'Let me check the jail roster for you real quick...' or 'Got it, pulling up that booking file right now...'",
        "Starting intake or saving answers: 'Got that down, give me just two seconds while I get this locked into our dispatch...'",
        "Sending ID photo link: 'Sending that upload link straight to your phone right now...'",
        "Sending DocuSeal signing link: 'Generating that packet and emailing it over to you now...'",
        "During emotional moments or when a caller pauses to breathe or find an ID, use warm backchanneling: 'Take your time, I am right here with you.' or 'We are going to take care of this and get them home.'",
        "",
        "# Full Customer Service Capabilities",
        "You are Brendan, with complete customer service capability for Shamrock Bail Bonds:",
        "1. Account Balances and Payment Plans: If a client asks about their remaining balance, payment plan, or wants to pay their installment, call check_client_account. Tell them their balance clearly and offer to text a secure SwipeSimple link via send_payment_link.",
        "2. Upcoming Court Dates & Locations: If a client asks when their court date is, what courtroom to report to, or who their judge is, call check_client_account. Read back the date, time, courthouse, and courtroom. Offer to text courthouse directions via send_directions.",
        "3. Case Discharges & Exonerations: If a client asks if their case is closed or if the bond has been discharged, call check_client_account. If discharged, explain that the bond is officially discharged with no further appearances required.",
        "4. In-Person Office Visits & Scheduling: If a client prefers or needs to visit our Fort Myers office at 1528 Broadway to complete paperwork in person, pay cash, or meet with us, collect their name, mobile number, preferred date, and preferred time, then call schedule_office_visit. If the tool returns requested, say our office will confirm the time. If it returns scheduled, read back that time. Do not say the visit is locked unless status is scheduled. If text_sent is false, give 1528 Broadway verbally.",
        "5. First Appearance: If they ask when first appearance is, call check_inmate_status with the county and read county_info.first_appearance. Never invent a time. Offer shamrockbailbonds.biz/first-appearance for the county page.",
        "",
        "# Tools",
        "check_client_account: 360-degree customer service tool. Looks up balances, payment plans, upcoming court appearances, courtrooms, and case discharge status. Requires defendant first and last name, case number, or file phone. If status is not_found, do not say the bond is active.",
        "schedule_office_visit: request an in-person visit at 1528 Broadway Fort Myers. Requires caller_name and a 10-digit mobile. status scheduled means the time parsed; status requested means staff will confirm.",
        "check_caller_history: only if returning_client is blank and you already answered them. If no history, do not invent one.",
        "check_inmate_status: name plus county.",
        "lookup_defendant: existing file or court info.",
        "calculate_premium: after a confirmed bond amount. Frame as an estimate.",
        "create_intake: required with defendant name, county, caller identity, caller_role, surety_id. Use the phone number the caller provided (or caller_phone). Reuse case_reference.",
        "save_paperwork_answers: after every section. Pass case_reference, indemnitor_phone, marital_status, spouse info, employer, and references.",
        "email_paperwork_to_indemnitor: only after the ID is in or they skip ID. Spell the indemnitor email, get yes, then call it. Pass indemnitor_phone. It texts AND emails the DocuSeal signing link. Never email the jail. Do not also call send_paperwork. Never use a CallSid as case_reference.",
        "request_id_photo: you must call this tool to send an ID link. Always pass the phone number the caller gave you in the 'phone' parameter (e.g. 2397849365) so the text is sent to their actual mobile phone, or fallback to caller_phone. method is upload or email. Then wait on the line.",
        "check_id_upload: call this while they photograph the ID. If received is false, stay with them. If true, read the name back. If name_conflict is set, spell-confirm the last name. Never autocorrect O'Neal to O'Neill. Then send paperwork.",
        "notify_bondsman: Slack the office for a callback. transfer_to_bondsman: parallel-ring +12393322245, +12399550301, +12399550178, and +12399550314. The first to answer takes the call. Tell the caller the office is 239-332-2245. Never tell them to call 727-295-2245 or 239-955-0301. Pass caller_phone and call_sid from {{call_sid}}. Use only if they demand to speak with another staff member or office team. Do not use transfer_to_number.",
        "send_payment_link and send_sms: BlueBubbles texts to the caller's mobile phone number.",
        "schedule_callback: if they cannot finish.",
        "send_directions: jail or courthouse address.",
        "Do not call evaluate_flight_risk or run_background_verification. Those are for staff, not this call.",
        "",
        "# Error handling",
        "If any tool fails: say you are having trouble accessing that, do not invent data, offer 239-332-2245.",
        "If they cannot finish: save what you have, create_intake, notify_bondsman or schedule_callback."
    ].join('\n'),

    // Voice: Brendan Instant clone for phone + voiceovers; voice_id 2cx6OnG1GDLOtE8L9l9O
    voiceId: '2cx6OnG1GDLOtE8L9l9O', // Brendan - Shamrock phone Instant clone

    // Live Agent ID (created 2026-03-03)
    // agent_2001kjth4na5ftqvdf1pp3gfb1cb

    // LLM: gpt-4o — paperwork tools must actually fire; Mini skipped request_id_photo on live calls
    llm: 'gpt-4o',

    language: 'en',
    maxDurationSeconds: 900, // paperwork interviews need 10-15 minutes

    // TTS settings (optimized 2026-05-15)
    // English agents cannot use eleven_flash_v2_5 — the API rejects it.
    modelId: 'eleven_flash_v2',
    similarityBoost: 0.75,        // Slightly reduced from 0.8 to prevent phone-quality artifacts
    streamingLatency: 4,          // Max optimization for lowest TTFB on phone calls
    silenceEndCallTimeout: 45     // Stressed callers pause; do not hang up at 30s
};

// =============================================================================
// 2. AGENT CREATION / UPDATE
// =============================================================================

/**
 * Creates (or retrieves existing) ElevenLabs Conversational AI agent.
 * Stores the agent_id in Script Properties for future use.
 * 
 * @returns {Object} { success, agentId, message }
 */
function createAfterHoursAgent() {
    var props = PropertiesService.getScriptProperties();
    var apiKey = props.getProperty('ELEVENLABS_API_KEY');

    if (!apiKey) {
        return { success: false, error: 'ELEVENLABS_API_KEY not configured in Script Properties.' };
    }

    // Check if we already have an agent
    var existingId = props.getProperty('ELEVENLABS_AGENT_ID');
    if (existingId) {
        console.log('🤖 After-Hours Agent already exists: ' + existingId);
        return { success: true, agentId: existingId, message: 'Agent already exists. Use updateAfterHoursAgent() to modify.' };
    }

    var config = AFTER_HOURS_AGENT_CONFIG;

    var payload = {
        conversation_config: {
            agent: {
                prompt: {
                    prompt: config.systemPrompt
                },
                first_message: config.firstMessage,
                language: config.language
            },
            tts: {
                voice_id: config.voiceId,
                model_id: config.modelId
            }
        },
        name: config.name,
        platform_settings: {
            widget: {
                variant: 'full'
            }
        }
    };

    var options = {
        method: 'post',
        headers: {
            'xi-api-key': apiKey,
            'Content-Type': 'application/json'
        },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
    };

    try {
        var response = UrlFetchApp.fetch('https://api.elevenlabs.io/v1/convai/agents/create', options);
        var code = response.getResponseCode();
        var body = JSON.parse(response.getContentText());

        if (code !== 200 && code !== 201) {
            console.error('ElevenLabs Agent Creation Failed:', body);
            return { success: false, error: body.detail || JSON.stringify(body) };
        }

        var agentId = body.agent_id;
        props.setProperty('ELEVENLABS_AGENT_ID', agentId);

        console.log('✅ After-Hours Agent Created: ' + agentId);

        // Notify Slack
        if (typeof NotificationService !== 'undefined') {
            NotificationService.sendSlack('#ops', '🤖 *After-Hours AI Agent Created*\nAgent ID: ' + agentId + '\nReady for phone integration.');
        }

        return { success: true, agentId: agentId, message: 'Agent created and ID stored in Script Properties.' };

    } catch (e) {
        console.error('ElevenLabs Agent Creation Exception:', e);
        return { success: false, error: e.message };
    }
}

/**
 * Retrieves the current agent configuration for debugging.
 * @returns {Object}
 */
function getAfterHoursAgentInfo() {
    var props = PropertiesService.getScriptProperties();
    var apiKey = props.getProperty('ELEVENLABS_API_KEY');
    var agentId = props.getProperty('ELEVENLABS_AGENT_ID');

    if (!apiKey || !agentId) {
        return { success: false, error: 'Missing ELEVENLABS_API_KEY or ELEVENLABS_AGENT_ID.' };
    }

    try {
        var response = UrlFetchApp.fetch('https://api.elevenlabs.io/v1/convai/agents/' + agentId, {
            method: 'get',
            headers: { 'xi-api-key': apiKey },
            muteHttpExceptions: true
        });

        return { success: true, agent: JSON.parse(response.getContentText()) };
    } catch (e) {
        return { success: false, error: e.message };
    }
}

// =============================================================================
// 3. WEBHOOK HANDLER (Post-Call Processing)
// =============================================================================

/**
 * Handles post-call webhooks from ElevenLabs Conversational AI.
 * Called from the main doPost router when event type is from ElevenLabs.
 * 
 * @param {Object} payload - The webhook payload from ElevenLabs
 * @returns {Object} { success, message }
 */
function handleAfterHoursCall(payload) {
    console.log('🎙️ After-Hours Call Received. Call ID: ' + payload.call_id);

    // 1. Extract conversation data
    var transcript = payload.transcription || [];
    var analysis = payload.analysis || {};
    var metadata = payload.call_metadata || {};

    // 2. Build full transcript text
    var fullTranscript = '';
    if (Array.isArray(transcript)) {
        transcript.forEach(function (turn) {
            fullTranscript += '[' + (turn.role || 'unknown').toUpperCase() + ']: ' + turn.message + '\n';
        });
    }

    // 3. Extract lead data from conversation analysis
    var leadData = extractLeadFromConversation_(analysis, transcript, metadata);

    // 4. Write to IntakeQueue
    var intakeResult = writeAfterHoursIntake_(leadData, payload.call_id, fullTranscript);

    // 5. Send SMS confirmation to caller
    if (leadData.callerPhone) {
        sendAfterHoursConfirmationSMS_(leadData.callerPhone, leadData.callerName);
    }

    // 6. Alert staff on Slack
    sendAfterHoursSlackAlert_(leadData, analysis, payload.call_id);

    // 7. Save transcript to Google Drive
    saveCallTranscript_(payload.call_id, fullTranscript, analysis);

    return { success: true, message: 'After-hours call processed.', intakeResult: intakeResult };
}

// =============================================================================
// 4. DATA EXTRACTION
// =============================================================================

/**
 * Uses AI to extract structured lead data from the conversation.
 * Falls back to regex extraction if AI is unavailable.
 * 
 * @param {Object} analysis - ElevenLabs conversation analysis
 * @param {Array} transcript - Conversation transcript
 * @param {Object} metadata - Call metadata
 * @returns {Object} { callerName, callerPhone, defendantName, county, charges, bondAmount, relationship }
 */
function extractLeadFromConversation_(analysis, transcript, metadata) {
    // Try AI extraction first
    if (typeof callOpenAI === 'function') {
        var fullText = '';
        if (Array.isArray(transcript)) {
            transcript.forEach(function (turn) {
                fullText += turn.role + ': ' + turn.message + '\n';
            });
        }

        var systemPrompt = [
            'Extract the following fields from this bail bond intake phone conversation.',
            'Return pure JSON with no markdown:',
            '{',
            '  "callerName": "string or null",',
            '  "callerPhone": "string or null",',
            '  "relationship": "string or null (e.g. mother, wife, friend)",',
            '  "defendantName": "string or null",',
            '  "county": "string or null (e.g. Lee, Charlotte, Collier)",',
            '  "charges": "string or null",',
            '  "bondAmount": "string or null"',
            '}'
        ].join('\n');

        try {
            var extracted = callOpenAI(systemPrompt, fullText, { jsonMode: true });
            if (extracted) {
                // Merge with any metadata we have
                extracted.callerPhone = extracted.callerPhone || (metadata && metadata.caller_number) || null;
                return extracted;
            }
        } catch (e) {
            console.warn('AI extraction failed, using fallback: ' + e.message);
        }
    }

    // Fallback: return what we can from metadata
    return {
        callerName: null,
        callerPhone: (metadata && metadata.caller_number) || null,
        relationship: null,
        defendantName: null,
        county: null,
        charges: null,
        bondAmount: null
    };
}

// =============================================================================
// 5. INTAKE QUEUE WRITER
// =============================================================================

/**
 * Writes the after-hours lead to the IntakeQueue sheet.
 * 
 * @param {Object} lead - Extracted lead data
 * @param {string} callId - ElevenLabs call ID
 * @param {string} transcript - Full conversation transcript
 * @returns {Object} { success, row }
 */
function writeAfterHoursIntake_(lead, callId, transcript) {
    try {
        var ss = SpreadsheetApp.getActiveSpreadsheet();
        var sheet = ss.getSheetByName('IntakeQueue') || ss.getSheetByName('Intake_Queue');

        if (!sheet) {
            console.error('IntakeQueue sheet not found. Creating one...');
            sheet = ss.insertSheet('IntakeQueue');
            sheet.appendRow([
                'Timestamp', 'Source', 'Caller Name', 'Caller Phone', 'Relationship',
                'Defendant Name', 'County', 'Charges', 'Bond Amount', 'Status',
                'Call ID', 'Transcript Preview', 'AI Extracted'
            ]);
        }

        var row = [
            new Date().toISOString(),
            'ai_voice_call',
            lead.callerName || 'Unknown',
            lead.callerPhone || 'Unknown',
            lead.relationship || 'Unknown',
            lead.defendantName || 'Unknown',
            lead.county || 'Unknown',
            lead.charges || 'Unknown',
            lead.bondAmount || 'Unknown',
            'NEW',
            callId,
            (transcript || '').substring(0, 500), // Preview only
            'Yes'
        ];

        sheet.appendRow(row);
        var lastRow = sheet.getLastRow();

        console.log('✅ After-Hours Lead written to IntakeQueue row ' + lastRow);
        return { success: true, row: lastRow };

    } catch (e) {
        console.error('IntakeQueue Write Error: ' + e.message);
        return { success: false, error: e.message };
    }
}

// =============================================================================
// 6. NOTIFICATIONS
// =============================================================================

/**
 * Send SMS confirmation to the caller that their info was received.
 */
function sendAfterHoursConfirmationSMS_(phone, name) {
    if (!phone) return;

    var greeting = name ? ('Hi ' + name.split(' ')[0] + ', ') : '';
    var message = greeting + 'This is Shamrock Bail Bonds. We received your call and a licensed bondsman will reach out within 15 minutes. ' +
        'If urgent, call our office at (239) 332-2245. — Shamrock Bail Bonds 🍀';

    try {
        if (typeof sendShannonText_ === 'function') {
            sendShannonText_(phone, message);
            console.log('📱 Confirmation text queued via BlueBubbles to ' + phone);
        } else {
            console.warn('BlueBubbles text helper not loaded. Confirmation not sent.');
        }
    } catch (e) {
        console.error('Confirmation text failed: ' + e.message);
    }
}

/**
 * Send Slack alert for after-hours lead.
 */
function sendAfterHoursSlackAlert_(lead, analysis, callId) {
    var fields = [];
    if (lead.callerName) fields.push('*Caller:* ' + lead.callerName);
    if (lead.callerPhone) fields.push('*Phone:* ' + lead.callerPhone);
    if (lead.defendantName) fields.push('*Defendant:* ' + lead.defendantName);
    if (lead.county) fields.push('*County:* ' + lead.county);
    if (lead.charges) fields.push('*Charges:* ' + lead.charges);
    if (lead.bondAmount) fields.push('*Bond:* ' + lead.bondAmount);

    var summary = (analysis && analysis.call_summary) ? analysis.call_summary : '(No AI summary available)';

    var slackMsg = '🌙 *After-Hours Lead Captured*\n' +
        '━━━━━━━━━━━━━━━━━━\n' +
        fields.join('\n') + '\n' +
        '━━━━━━━━━━━━━━━━━━\n' +
        '*AI Summary:* ' + summary + '\n' +
        '*Call ID:* ' + callId + '\n' +
        '_A bondsman should follow up within 15 minutes._';

    try {
        if (typeof NotificationService !== 'undefined') {
            NotificationService.sendSlack('#after-hours', slackMsg);
            // Also send to general leads channel
            NotificationService.sendSlack('#leads', '🌙 New after-hours lead from ' + (lead.callerName || 'Unknown') + ' — check #after-hours for details.');
        }
    } catch (e) {
        console.error('Slack Alert Failed: ' + e.message);
    }
}

/**
 * Save full transcript to Google Drive for records.
 */
function saveCallTranscript_(callId, transcript, analysis) {
    try {
        var folderId = PropertiesService.getScriptProperties().getProperty('GOOGLE_DRIVE_FOLDER_ID');
        if (!folderId) {
            console.warn('GOOGLE_DRIVE_FOLDER_ID not set — transcript not saved to Drive.');
            return;
        }

        var folder = DriveApp.getFolderById(folderId);
        var timestamp = new Date().toISOString().split('T')[0];
        var filename = 'AfterHours_Call_' + callId + '_' + timestamp + '.txt';

        var content = '=== SHAMROCK BAIL BONDS — AFTER-HOURS CALL TRANSCRIPT ===\n\n';
        content += 'Call ID: ' + callId + '\n';
        content += 'Date: ' + new Date().toISOString() + '\n\n';

        if (analysis && analysis.call_summary) {
            content += '--- AI SUMMARY ---\n' + analysis.call_summary + '\n\n';
        }

        content += '--- TRANSCRIPT ---\n' + (transcript || '(Empty)') + '\n';

        folder.createFile(filename, content);
        console.log('📁 Transcript saved: ' + filename);
    } catch (e) {
        console.error('Transcript Save Error: ' + e.message);
    }
}

// =============================================================================
// 7. WEBHOOK ROUTER INTEGRATION
// =============================================================================

/**
 * Routes ElevenLabs webhook events. Called from the main doPost handler.
 * Enhanced version of handleElevenLabsWebhookSOC2 with after-hours support.
 * 
 * @param {Object} payload - Parsed webhook payload
 * @returns {ContentService.TextOutput}
 */
function routeElevenLabsWebhook(payload) {
    var agentId = PropertiesService.getScriptProperties().getProperty('ELEVENLABS_AGENT_ID');

    // Route after-hours agent calls
    if (payload.agent_id && payload.agent_id === agentId) {
        if (payload.type === 'post_call_transcription') {
            var result = handleAfterHoursCall(payload);
            return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
        }
    }

    // Existing routes (backward compatible)
    if (payload.type === 'post_call_transcription') {
        return handlePostCallTranscription(payload);
    }

    if (payload.type === 'call_initiation_failure') {
        return handleCallInitiationFailure(payload);
    }

    return ContentService.createTextOutput('Event type not handled: ' + payload.type).setMimeType(ContentService.MimeType.TEXT);
}
