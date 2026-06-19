import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html.parser import HTMLParser

import requests
from flask import Flask, jsonify, render_template
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
ATOM_NS = "http://www.w3.org/2005/Atom"

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

class _TextExtractor(HTMLParser):
    """Strip HTML tags and return plain text."""

    def __init__(self):
        super().__init__()
        self._parts: list[str] = []

    def handle_data(self, data: str) -> None:
        self._parts.append(data)

    def get_text(self) -> str:
        return " ".join(part.strip() for part in self._parts if part.strip())


def _html_to_text(html: str) -> str:
    extractor = _TextExtractor()
    extractor.feed(html)
    return extractor.get_text()


def _tag(name: str) -> str:
    return f"{{{ATOM_NS}}}{name}"


def _parse_feed(xml_text: str) -> dict:
    root = ET.fromstring(xml_text)

    feed_title = root.findtext(_tag("title"), default="BigQuery Release Notes")
    feed_updated_raw = root.findtext(_tag("updated"), default="")

    entries = []
    for entry in root.findall(_tag("entry")):
        title = entry.findtext(_tag("title"), default="")
        entry_id = entry.findtext(_tag("id"), default="")
        updated_raw = entry.findtext(_tag("updated"), default="")
        link_el = entry.find(_tag("link"))
        link = link_el.get("href", "") if link_el is not None else ""
        content_el = entry.find(_tag("content"))
        content_html = content_el.text if content_el is not None else ""
        content_text = _html_to_text(content_html or "")

        # Parse date
        date_display = title  # fallback: the entry title is already a date string
        try:
            dt = datetime.fromisoformat(updated_raw)
            date_display = dt.strftime("%B %d, %Y")
        except ValueError:
            pass

        # Extract categories / update types from h3 tags in the HTML
        categories: list[str] = []
        if content_html:
            import re
            categories = re.findall(r"<h3[^>]*>(.*?)</h3>", content_html, re.IGNORECASE)

        entries.append(
            {
                "id": entry_id,
                "title": title,
                "date": date_display,
                "updated": updated_raw,
                "link": link,
                "content_html": content_html,
                "content_text": content_text[:280],  # short text for tweet
                "categories": list(dict.fromkeys(categories)),  # deduplicated
            }
        )

    return {
        "feed_title": feed_title,
        "feed_updated": feed_updated_raw,
        "entries": entries,
    }


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/release-notes")
def release_notes():
    try:
        resp = requests.get(FEED_URL, timeout=15)
        resp.raise_for_status()
        data = _parse_feed(resp.text)
        return jsonify({"ok": True, "data": data})
    except requests.RequestException as exc:
        return jsonify({"ok": False, "error": str(exc)}), 502
    except ET.ParseError as exc:
        return jsonify({"ok": False, "error": f"XML parse error: {exc}"}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
