"""Hybrid ML + SLM Layer powered by Cloudflare Workers AI (with deterministic fallback).

XGBoost + SHAP compute 100% of the exact delay days, stockout dates, and profit numbers.
This module passes ONLY those verified JSON facts to a Small Language Model (Llama 3.2 3B
on Cloudflare Workers AI) to draft supplier emails or answer executive questions cleanly.
"""

import json
import httpx

from .config import CF_ACCOUNT_ID, CF_API_TOKEN, CF_SLM_MODEL


async def _call_cloudflare_slm(
    system_prompt: str,
    user_prompt: str,
    max_tokens: int = 340,
    history: list[dict[str, str]] | None = None,
) -> tuple[str | None, str]:
    """Calls Cloudflare Workers AI REST API. Returns (text, engine_label) or (None, fallback_label)."""
    if not CF_ACCOUNT_ID or not CF_API_TOKEN:
        return None, "Deterministic Template Engine (Set CF_ACCOUNT_ID & CF_API_TOKEN for Live SLM)"

    url = f"https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/ai/run/{CF_SLM_MODEL}"
    headers = {
        "Authorization": f"Bearer {CF_API_TOKEN}",
        "Content-Type": "application/json",
    }
    messages = [{"role": "system", "content": system_prompt}]
    if history:
        for turn in history[-4:]:
            role = turn.get("role")
            content = (turn.get("content") or "").strip()
            if role in ("user", "assistant") and content:
                messages.append({"role": role, "content": content[:500]})
    messages.append({"role": "user", "content": user_prompt})

    payload = {
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": 0.2,
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code != 200:
                err_snippet = ""
                try:
                    errs = resp.json().get("errors") or []
                    if errs:
                        err_snippet = errs[0].get("message", "")[:120]
                except Exception:
                    err_snippet = resp.text[:120]
                print(f"[SLM ERROR] Cloudflare HTTP {resp.status_code}: {err_snippet}")
                return None, f"Fallback (CF HTTP {resp.status_code}: {err_snippet or 'check Workers AI token permissions'})"
            data = resp.json()
            result = data.get("result") or {}
            text = (result.get("response") or "").strip()
            if text:
                short_model = CF_SLM_MODEL.split("/")[-1]
                return text, f"Cloudflare Workers AI ({short_model})"
    except Exception as exc:
        print(f"[SLM EXCEPTION] {exc}")
        return None, f"Fallback (SLM exception: {type(exc).__name__})"

    return None, "Fallback (empty SLM response)"


async def draft_supplier_email(
    store_name: str,
    sim_name: str,
    predicted_delay_days: float,
    affected_skus: list[dict],
    playbook: dict,
) -> dict:
    """Drafts a concise, ready-to-send supplier/3PL action email grounded in XGBoost simulation numbers."""
    top_skus = affected_skus[:3]
    supplier_name = top_skus[0]["supplier_name"] if top_skus else "Supply Partner"
    port_name = top_skus[0]["port_name"] if top_skus else "Origin Hub"

    facts = {
        "store_name": store_name,
        "supplier_name": supplier_name,
        "port_name": port_name,
        "scenario": sim_name,
        "predicted_delay_days": predicted_delay_days,
        "selected_plan": playbook.get("title"),
        "mitigation_cost_usd": playbook.get("extra_cost"),
        "days_saved": playbook.get("days_saved"),
        "action_steps": playbook.get("action_steps", []),
        "priority_skus": [
            {
                "sku": s["sku"],
                "name": s["name"],
                "current_stock": s["current_stock"],
                "days_left": s["days_of_stock_left"],
                "stockout_date": s["stockout_date"],
                "urgent_units": max(20, int(s.get("lost_units", 0))),
            }
            for s in top_skus
        ],
    }

    subject = f"Urgent Shipment Action Needed ({port_name}): {playbook.get('title', 'Recovery Plan')}"

    system_prompt = (
        "You are a concise B2B supply chain operations manager writing a professional email to a factory or logistics partner. "
        "CRITICAL RULE: Use ONLY the exact SKU codes, unit counts, dates, and delay numbers from the JSON provided. "
        "Never invent numbers, prices, or dates. Keep the email under 170 words, direct, polite, and ready to send. "
        "Do NOT include a Subject line in the body; start directly with 'Hi <Supplier> Team,'."
    )
    user_prompt = f"Draft the action email using ONLY these verified facts:\n{json.dumps(facts, indent=2)}"

    slm_text, engine = await _call_cloudflare_slm(system_prompt, user_prompt, max_tokens=320)

    if slm_text:
        return {"subject": subject, "body": slm_text, "engine": engine}

    # Clean deterministic fallback (zero failure even without Cloudflare keys)
    sku_lines = "\n".join(
        f"- {s['sku']} ({s['name']}): {s['urgent_units']} urgent units (current runway: {s['days_left']} days, projected stockout: {s['stockout_date']})"
        for s in facts["priority_skus"]
    )
    steps_lines = "\n".join(f"{i + 1}. {step}" for i, step in enumerate(facts["action_steps"]))
    fallback_body = (
        f"Hi {supplier_name} Team,\n\n"
        f"Our supply chain forecast is flagging an estimated +{predicted_delay_days} day delay impacting {port_name} ({sim_name}). "
        f"To prevent stockouts, we would like to execute our recovery plan: {playbook.get('title')}.\n\n"
        f"Priority SKUs needing immediate action:\n{sku_lines or '- Affected catalog SKUs'}\n\n"
        f"Requested next steps:\n{steps_lines}\n\n"
        f"Please confirm feasibility, updated ETD, and booking details by end of day.\n\n"
        f"Best regards,\n{store_name} Operations"
    )
    return {"subject": subject, "body": fallback_body, "engine": engine}


async def answer_copilot_question(
    question: str,
    workspace_facts: dict,
    history: list[dict[str, str]] | None = None,
) -> dict:
    """Answers an executive operations question grounded strictly in workspace KPIs, alerts, and ML outputs."""
    system_prompt = (
        "You are the Resilience OS Operations Copilot. "
        "STRICT SCOPE RULES:\n"
        "1. Only answer questions about the user's supply chain, inventory SKUs, suppliers, shipping hubs, disruption alerts, simulations, recovery plans, or Resilience OS features.\n"
        "2. If asked your name or who you are, reply briefly: 'I am the Resilience OS Operations Copilot.'\n"
        "3. If the user asks ANY off-topic or general-knowledge question unrelated to their business or supply chain (for example geography trivia, cities not in their store, politics, weather outside their suppliers, coding, personal chat), reply ONLY with: "
        "'I can only help with your Resilience OS supply chain, inventory, alerts, and recovery plans.'\n"
        "4. Use ONLY the verified numbers in the Workspace Telemetry JSON below. Never invent SKUs, suppliers, or dollar figures. Keep replies concise (2 to 4 short sentences or bullets).\n\n"
        f"Workspace Telemetry JSON:\n{json.dumps(workspace_facts)}"
    )

    slm_text, engine = await _call_cloudflare_slm(
        system_prompt,
        question,
        max_tokens=260,
        history=history,
    )

    if slm_text:
        return {"answer": slm_text, "engine": engine}

    # Deterministic grounded fallback
    kpis = workspace_facts.get("kpis", {})
    urgent = workspace_facts.get("urgent_products", [])
    alerts = workspace_facts.get("top_alerts", [])

    if kpis.get("total_products", 0) == 0:
        return {
            "answer": "No inventory is loaded in this workspace yet. Connect Shopify, link a Google Sheet, or upload a CSV under Inventory & Sync to generate forecasts.",
            "engine": engine,
        }

    top_sku_text = (
        f"Your highest-exposure SKU is {urgent[0]['sku']} ({urgent[0]['name']}) with {urgent[0]['days_left']} days of runway and ${urgent[0]['estimated_revenue_at_risk']:,.0f} at risk."
        if urgent
        else "No individual SKUs are currently below the 15-day runway threshold."
    )
    top_alert_text = (
        f"Top active threat: {alerts[0]['title']} (severity {alerts[0]['severity']}/10 in {alerts[0]['region']})."
        if alerts
        else "There are currently no active disruption alerts in your selected scope."
    )
    fallback_answer = (
        f"Across {kpis.get('total_products', 0)} active SKUs (${kpis.get('monthly_revenue', 0):,.0f}/mo revenue), "
        f"${kpis.get('estimated_revenue_at_risk', 0):,.0f} is currently exposed across {kpis.get('products_in_danger_count', 0)} SKU(s). "
        f"{top_sku_text} {top_alert_text} Run the What-If Simulator on the top alert to compare air-freight vs. backup factory recovery margins."
    )
    return {"answer": fallback_answer, "engine": engine}
