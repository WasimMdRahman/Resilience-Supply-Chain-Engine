"""Live Disruption Radar: fetches free weather (Open-Meteo) + trade RSS news and classifies with local AI."""

import xml.etree.ElementTree as ET
from urllib.parse import quote_plus
import httpx
from sqlalchemy.orm import Session

from .ml_service import ml_service
from .models import DisruptionAlert, Supplier, User


async def scan_live_disruptions(db: Session, user: User) -> dict:
    """
    Scans free real-world data sources for the user's active supplier cities/ports:
    1. Open-Meteo live weather API (free, no API key)
    2. Google News RSS for port congestion / supply chain / tariff news (free, no API key)
    Classifies every event using our local trained NLP model ($0 API cost).
    """
    suppliers = db.query(Supplier).filter(Supplier.user_id == user.id).all()
    op_scope = (getattr(user, "operation_scope", "global") or "global").lower()
    op_country = (getattr(user, "operation_country", None) or "").strip()
    if op_scope == "country" and op_country:
        suppliers = [s for s in suppliers if op_country.lower() in (s.country or "").lower()]

    if not suppliers:
        return {
            "new_alerts": 0,
            "scanned_locations": 0,
            "message": (
                f"No factories found in {op_country}. Upload a CSV with {op_country} factories or switch to Global mode."
                if op_scope == "country" and op_country
                else "Add suppliers or upload a CSV first."
            ),
        }

    existing_titles = {
        a.title.strip().lower()
        for a in db.query(DisruptionAlert).filter(DisruptionAlert.user_id == user.id).all()
    }

    created_alerts = []
    scanned_locations = set()

    async with httpx.AsyncClient(timeout=6.5, follow_redirects=True) as client:
        # 1. Free Live Weather Radar (Open-Meteo) for each unique supplier city
        for sup in suppliers:
            loc_key = f"{sup.city}-{sup.country}".lower()
            if loc_key in scanned_locations:
                continue
            scanned_locations.add(loc_key)

            try:
                url = (
                    f"https://api.open-meteo.com/v1/forecast"
                    f"?latitude={sup.latitude}&longitude={sup.longitude}"
                    f"&daily=precipitation_sum,windspeed_10m_max&forecast_days=3&timezone=auto"
                )
                resp = await client.get(url)
                if resp.status_code == 200:
                    data = resp.json().get("daily", {})
                    max_rain = max(data.get("precipitation_sum") or [0.0])
                    max_wind = max(data.get("windspeed_10m_max") or [0.0])

                    if max_rain >= 25.0 or max_wind >= 45.0:
                        headline = (
                            f"Severe coastal storm and heavy rainfall ({round(max_rain, 1)}mm, "
                            f"{round(max_wind, 0)} km/h winds) forecast near {sup.city} & {sup.port_name}"
                        )
                        if headline.lower() not in existing_titles:
                            cls = ml_service.classify_headline(headline)
                            sev = max(cls["severity"], 7.5 if (max_rain >= 50 or max_wind >= 65) else 5.8)
                            alert = DisruptionAlert(
                                user_id=user.id,
                                title=headline,
                                source="Open-Meteo Live Weather",
                                region=sup.city,
                                port_name=sup.port_name,
                                category="weather",
                                severity=round(min(9.6, sev), 1),
                                confidence=cls["confidence"],
                                summary=f"Live 3-day weather radar detected elevated storm/rain risk around {sup.city} ({sup.port_name}), which may slow trucking and port loading.",
                                is_active=True,
                            )
                            db.add(alert)
                            existing_titles.add(headline.lower())
                            created_alerts.append(alert)
            except Exception:
                # Non-fatal if offline or slow
                pass

        # 2. Free Global / Domestic Trade & Logistics News RSS (Google News RSS)
        unique_ports = list({(s.port_name, s.city, s.country) for s in suppliers})[:3]
        for port_name, city, country in unique_ports:
            if op_scope == "country":
                query = quote_plus(f'("{city}" OR "{port_name}" "{country}") (logistics OR freight OR highway OR rail OR storm OR flood OR strike OR delay)')
            else:
                query = quote_plus(f'("{port_name}" OR "{country}" port) (congestion OR tariff OR strike OR storm OR delay)')
            rss_url = f"https://news.google.com/rss/search?q={query}&hl=en-US&gl=US&ceid=US:en"
            try:
                resp = await client.get(rss_url)
                if resp.status_code == 200:
                    root = ET.fromstring(resp.text)
                    items = root.findall(".//item")[:2]
                    for item in items:
                        title = (item.findtext("title") or "").strip()
                        if not title or title.lower() in existing_titles:
                            continue
                        # Clean publisher suffix
                        clean_title = title.split(" - ")[0].strip()
                        if clean_title.lower() in existing_titles:
                            continue
                        cls = ml_service.classify_headline(clean_title)
                        alert = DisruptionAlert(
                            user_id=user.id,
                            title=clean_title[:290],
                            source="Live Trade News RSS",
                            region=city,
                            port_name=port_name,
                            category=cls["category"],
                            severity=cls["severity"],
                            confidence=cls["confidence"],
                            summary=f"Auto-classified by local AI as {cls['category_label']} (confidence {int(cls['confidence']*100)}%) impacting routes connected to {port_name}.",
                            is_active=True,
                        )
                        db.add(alert)
                        existing_titles.add(clean_title.lower())
                        created_alerts.append(alert)
            except Exception:
                pass

    db.commit()
    return {
        "new_alerts": len(created_alerts),
        "scanned_locations": len(scanned_locations),
        "message": (
            f"Scanned {len(scanned_locations)} supplier hubs and added {len(created_alerts)} new classified alert(s)."
            if created_alerts
            else f"Scanned {len(scanned_locations)} supplier hubs — your radar is up to date with no new threats."
        ),
    }
