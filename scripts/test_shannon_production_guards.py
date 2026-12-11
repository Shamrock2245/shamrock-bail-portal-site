"""Source guards for the last-24h Shannon production path. No live API calls."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
AGENT = (ROOT / "backend-gas" / "ElevenLabs_AfterHoursAgent.js").read_text(encoding="utf-8")
WEBHOOK = (ROOT / "backend-gas" / "ElevenLabs_WebhookHandler.js").read_text(encoding="utf-8")
HELPERS = (ROOT / "backend-gas" / "Shannon_Helpers.js").read_text(encoding="utf-8")
CODE = (ROOT / "backend-gas" / "Code.js").read_text(encoding="utf-8")
PUSH = (ROOT / "scripts" / "push_shannon_agent.py").read_text(encoding="utf-8")


def _prompt() -> str:
    match = re.search(r"systemPrompt:\s*\[(.*?)\]\.join\('\\n'\)", AGENT, re.S)
    assert match, "systemPrompt block missing"
    lines = re.findall(r'"((?:\\.|[^"\\])*)"', match.group(1))
    return "\n".join(bytes(line, "utf-8").decode("unicode_escape") for line in lines)


def test_prompt_never_sends_callers_to_727():
    prompt = _prompt()
    assert "239-332-2245" in prompt
    assert "Never say 727-295-2245" in prompt or "Never tell them to call 727-295-2245" in prompt
    assert "Never send them to 727-295-2245" in PUSH


def test_prompt_does_not_invent_account_or_office_times():
    prompt = _prompt()
    assert "not_found" in prompt
    assert "Never invent an active bond" in prompt
    assert "status requested" in prompt
    assert "first_appearance" in prompt
    assert "SignNow" in prompt and "Never mention SignNow" in prompt


def test_webhook_routes_new_csr_tools():
    assert "case 'check_client_account':" in WEBHOOK
    assert "case 'schedule_office_visit':" in WEBHOOK
    assert "case 'pull_court_dates':" in WEBHOOK
    assert "function toolCheckClientAccount" in WEBHOOK
    assert "function toolScheduleOfficeVisit" in WEBHOOK
    assert "shannonBuildAccountSpoken_" in WEBHOOK
    assert "shannonParseOfficeVisitWhen_" in WEBHOOK
    assert "shannonSafeToolMessage_" in WEBHOOK
    assert "shannonUnwrapToolPayload_" in WEBHOOK


def test_tool_errors_do_not_leak_exceptions():
    assert "message: err.message" not in WEBHOOK
    assert "shannonSafeToolMessage_()" in WEBHOOK
    assert "I pulled up the file" not in WEBHOOK
    assert "The bond is currently active" not in WEBHOOK


def test_office_visit_does_not_fake_calendar_now():
    assert "Date.now() + 3600000" not in WEBHOOK
    assert "when.parsed" in WEBHOOK
    assert "status: when.parsed ? 'scheduled' : 'requested'" in WEBHOOK
    assert "shannonNormalizePhone10_" in WEBHOOK


def test_lookup_redacts_indemnitor_pii():
    assert "shannonRedactDefendantForVoice_" in WEBHOOK
    assert "shannonPersonNamesMatch_" in WEBHOOK
    assert "params.caller_name" not in WEBHOOK.split("function toolCheckClientAccount")[1][:800]


def test_county_resolver_lives_in_helpers():
    assert "function resolveCountyDirectoryEntry_" in HELPERS
    assert "function resolveCountyDirectoryEntry_" not in WEBHOOK
    assert "function getCountyDirectory_" in WEBHOOK
    assert "shannonCountyAliasMap_" in HELPERS
    assert "fortmyers" in HELPERS
    assert "miami-dade" in HELPERS


def test_code_js_still_gates_tool_secret():
    assert "source === 'elevenlabs_tool'" in CODE
    assert "verifyElevenLabsToolSecret_(e)" in CODE
    assert "clasp deploy -i" not in WEBHOOK  # sanity: handler is not a deploy script


def test_premium_accepts_bond_amount_alias():
    assert "params.bail_amount || params.bond_amount" in WEBHOOK
    assert "shannonParseMoney_" in WEBHOOK
    assert "resolveCountyDirectoryEntry_(params.county)" in WEBHOOK


def test_send_sms_uses_e164_and_blocks_727():
    fn = WEBHOOK.split("function toolSendSMS")[1].split("function ")[0]
    assert "shannonNormalizePhone10_" in fn
    assert "shannonE164_" in fn
    assert "727 office line" in fn
    assert "sendShannonText_(toPhone, message)" in fn


def test_knowledge_base_is_current_and_covers_release_timelines():
    kb = (ROOT / "docs" / "shannon-knowledge-base.txt").read_text(encoding="utf-8")
    assert "DocuSeal" in kb
    assert "WHEN WILL MY LOVED ONE BE RELEASED?" in kb
    assert "First Appearance" in kb
    assert "8-Hour" in kb or "8-hour" in kb
    assert "Domestic Violence" in kb
    assert "NEVER promise an exact release time" in kb or "NEVER promise a defendant will be released" in kb
    assert "say and transfer to (239) 955-0301" not in kb
    assert "The live desk is (239) 955-0301" not in kb
    assert "955-0301" not in kb
    assert "(239) 332-2245" in kb
    assert "(239) 955-0178" in kb
    assert "Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7" in kb
    assert "since 2012" in kb
    assert "2115 Dr. Martin Luther King Jr. Blvd" in kb
    assert "2501 Ortiz" not in kb
    assert "depends on the jail and its booking process" in kb
    for banned in (
        "1 to 4 hours",
        "1 to 3 hours",
        "2 to 6 hours",
        "2 to 5 hours",
        "4 to 8",
        "3 to 6",
        "10 to 15 minutes",
        "Typical Release Window",
    ):
        assert banned not in kb, banned


def test_kb_refresh_compares_content_not_length():
    import importlib.util

    spec = importlib.util.spec_from_file_location(
        "push_shannon_agent",
        ROOT / "scripts" / "push_shannon_agent.py",
    )
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(mod)

    local = (ROOT / "docs" / "shannon-knowledge-base.txt").read_text(encoding="utf-8")
    stale = local.replace(
        "How long that takes depends on the jail and its booking process.",
        "typically 1 to 4 hours after arrest. " * 40,
        1,
    )
    assert "WHEN WILL MY LOVED ONE BE RELEASED?" in stale
    assert len(stale) > len(local)
    assert len(stale) >= len(local) - 200
    assert mod._kb_same_content(local, stale) is False
    assert mod._kb_same_content(local, local) is True
    assert mod._kb_same_content(local, "") is False
    wrapped = "<p>" + html_escape_newlines(local) + "</p>"
    assert mod._kb_same_content(local, wrapped) is True
    source = (ROOT / "scripts" / "push_shannon_agent.py").read_text(encoding="utf-8")
    assert "len(live_text) >= len(text) - 200" not in source
    assert "_kb_same_content(text, live_text)" in source


def html_escape_newlines(value: str) -> str:
    return value.replace("\n", "<br>")


def test_voice_prompts_do_not_promise_release_hours():
    prompt = _prompt()
    assert "two to six hours" not in prompt
    assert "released right away" not in prompt
    assert "without sitting in a jail cell" not in prompt
    assert "depends on the jail and its booking process" in prompt
    assert "Office walk-in hours are Monday through Friday, 9 to 5" in prompt
    push = PUSH
    assert "1 to 3 hours" not in push
    assert "2-6 hours" not in push
    assert "4-8+" not in push
    secondary = (ROOT / "scripts" / "sync_secondary_voice_agents.py").read_text(encoding="utf-8")
    assert "1–4 hours" not in secondary
    assert "1 a 4 horas" not in secondary
    assert "2–6 hours" not in secondary
    assert "2 a 6 horas" not in secondary
    assert "10–15 minutos" not in secondary


if __name__ == "__main__":
    test_prompt_never_sends_callers_to_727()
    test_prompt_does_not_invent_account_or_office_times()
    test_webhook_routes_new_csr_tools()
    test_tool_errors_do_not_leak_exceptions()
    test_office_visit_does_not_fake_calendar_now()
    test_lookup_redacts_indemnitor_pii()
    test_county_resolver_lives_in_helpers()
    test_code_js_still_gates_tool_secret()
    test_premium_accepts_bond_amount_alias()
    test_send_sms_uses_e164_and_blocks_727()
    test_knowledge_base_is_current_and_covers_release_timelines()
    test_kb_refresh_compares_content_not_length()
    test_voice_prompts_do_not_promise_release_hours()
    print("ok")
