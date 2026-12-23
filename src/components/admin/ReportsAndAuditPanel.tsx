import { useEffect, useState } from "react";
import { Check, Flag, History, ShieldAlert, X } from "lucide-react";
import { format } from "date-fns";
import {
  loadSafetyStore,
  subscribeSafetyStore,
  updateReportStatus,
  type AuditLogRecord,
  type UserReportRecord,
} from "@/lib/safety/safetyStore";
import { toast } from "@/hooks/use-toast";

interface ReportsAndAuditPanelProps {
  actorId: string;
  actorUsername: string;
  totalMembers?: number;
  onlineMembers?: number;
  pendingCount?: number;
  bannedCount?: number;
}

export function ReportsAndAuditPanel({
  actorId,
  actorUsername,
}: ReportsAndAuditPanelProps) {
  const [reports, setReports] = useState<UserReportRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  const sync = () => {
    const store = loadSafetyStore();
    setReports(store.reports);
    setAuditLogs(store.auditLogs);
  };

  useEffect(() => {
    sync();
    return subscribeSafetyStore(sync);
  }, []);

  const openReportsCount = reports.filter((r) => r.status === "open").length;
  const reviewedReportsCount = reports.length - openReportsCount;

  const handleReview = (report: UserReportRecord, next: "resolved" | "dismissed") => {
    updateReportStatus(report.id, next, actorId, actorUsername);
    toast({
      title: next === "resolved" ? "Report resolved" : "Report dismissed",
      description: `Updated report for @${report.target_username}.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Moderation Summary */}
      <div className="grid grid-cols-3 gap-3">
        <StatTile icon={Flag} label="Open" value={String(openReportsCount)} />
        <StatTile icon={ShieldAlert} label="Reviewed" value={String(reviewedReportsCount)} />
        <StatTile icon={History} label="Audit" value={String(auditLogs.length)} />
      </div>

      {/* Reports Moderation Queue */}
      <section className="rounded-2xl border border-white/10 bg-[#0a0a0a] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-white" />
            <h2 className="text-sm font-semibold text-white">Reports Queue</h2>
          </div>
          <span className="text-xs text-neutral-400 tabular-nums">
            {openReportsCount} open · {reports.length} total
          </span>
        </div>

        {reports.length === 0 ? (
          <p className="text-xs text-neutral-500 py-4">
            No user reports have been submitted yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {reports.map((report) => (
              <div
                key={report.id}
                className="p-3.5 rounded-xl bg-black/60 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-white">
                      @{report.target_username}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-white/10 text-neutral-200">
                      {report.reason}
                    </span>
                    <span
                      className={`text-[10px] uppercase tracking-wider font-semibold ${
                        report.status === "open"
                          ? "text-amber-400"
                          : report.status === "resolved"
                          ? "text-emerald-400"
                          : "text-neutral-500"
                      }`}
                    >
                      {report.status}
                    </span>
                  </div>
                  {report.details && (
                    <p className="text-xs text-neutral-400 break-words">{report.details}</p>
                  )}
                  <p className="text-[10px] text-neutral-500">
                    {format(new Date(report.created_at), "MMM d, h:mm a")}
                    {report.resolved_by ? ` · reviewed by @${report.resolved_by}` : ""}
                  </p>
                </div>

                {report.status === "open" && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleReview(report, "resolved")}
                      className="h-8 px-3 rounded-lg bg-white text-black text-[11px] font-semibold hover:bg-neutral-200 inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" />
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(report, "dismissed")}
                      className="h-8 px-3 rounded-lg border border-white/15 text-neutral-300 hover:text-white text-[11px] inline-flex items-center gap-1"
                    >
                      <X className="w-3 h-3" />
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Audit Log */}
      <section className="rounded-2xl border border-white/10 bg-[#0a0a0a] p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-white" />
          <h2 className="text-sm font-semibold text-white">Audit Log</h2>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-neutral-500 py-3">
            Administrative and moderation actions will be recorded here automatically.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06] max-h-72 overflow-y-auto">
            {auditLogs.slice(0, 50).map((log) => (
              <div key={log.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <p className="text-neutral-200">
                    <span className="font-semibold text-white">@{log.actor_username}</span>{" "}
                    <span className="text-neutral-400">{log.action.replace(/_/g, " ")}</span>{" "}
                    <span className="text-white">{log.target}</span>
                  </p>
                  {log.details && <p className="text-[11px] text-neutral-500 mt-0.5">{log.details}</p>}
                </div>
                <span className="text-[10px] text-neutral-500 whitespace-nowrap shrink-0">
                  {format(new Date(log.created_at), "MMM d, h:mm a")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Flag;
  label: string;
  value: string;
}) {
  return (
    <div className="p-3 sm:p-3.5 rounded-2xl border border-white/10 bg-[#0a0a0a] flex flex-col justify-between gap-2 min-w-0">
      <div className="flex items-center gap-1.5 text-[11px] text-neutral-400 min-w-0">
        <Icon className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </div>
      <p className="text-lg font-bold text-white tabular-nums leading-none">{value}</p>
    </div>
  );
}
