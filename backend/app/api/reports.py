from __future__ import annotations

from flask import Blueprint, Response

from ..auth import require_session
from ..services import audit
from ..services.reports import weekly_summary_pdf, incidents_csv, compliance_pdf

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


@bp.get("/reports/incidents.csv")
@require_session
def export_incidents():
    csv_data = incidents_csv()
    audit.record("report.export", target_type="report", target_id="incidents-csv")
    return Response(
        csv_data,
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=sentinel-incidents.csv"},
    )


@bp.get("/reports/compliance.pdf")
@require_session
def export_compliance():
    pdf = compliance_pdf()
    audit.record("report.export", target_type="report", target_id="compliance-pdf")
    return Response(
        pdf,
        mimetype="application/pdf",
        headers={"Content-Disposition": "attachment; filename=sentinel-compliance.pdf"},
    )
