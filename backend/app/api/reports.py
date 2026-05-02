from __future__ import annotations

from flask import Blueprint, Response

from ..auth import require_session
from ..services import audit
from ..services.reports import weekly_summary_pdf

bp = Blueprint("reports", __name__)


@bp.get("/reports/weekly-summary.pdf")
@require_session
def weekly_summary():
    pdf = weekly_summary_pdf()
    audit.record("report.export", target_type="report", target_id="weekly-summary")
    return Response(
        pdf,
        mimetype="application/pdf",
        headers={"Content-Disposition": "attachment; filename=sentinel-weekly-summary.pdf"},
    )
