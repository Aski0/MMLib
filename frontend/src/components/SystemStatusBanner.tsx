import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronDown, ChevronUp, Database, RefreshCw, XCircle } from "lucide-react";
import { useState } from "react";
import { apiClient, type DatabaseHealth } from "../api/client";

const DB_LABELS: Array<{ key: "postgres" | "mongo" | "neo4j"; label: string }> = [
  { key: "postgres", label: "PostgreSQL" },
  { key: "mongo", label: "MongoDB" },
  { key: "neo4j", label: "Neo4j" },
];

function DbBadge({ label, health }: { label: string; health: DatabaseHealth }) {
  return (
    <div className="flex items-center justify-between border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px]">
      <div className="flex items-center gap-1.5">
        {health.connected ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
        ) : (
          <XCircle className="h-3.5 w-3.5 text-[#8B0000]" />
        )}
        <span className="font-medium text-black">{label}</span>
      </div>
      <span className={health.connected ? "text-emerald-700" : "text-[#8B0000]"}>
        {health.connected ? `OK (${health.latency_ms} ms)` : "Offline"}
      </span>
    </div>
  );
}

export default function SystemStatusBanner() {
  const [expanded, setExpanded] = useState(false);
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["health"],
    queryFn: apiClient.getHealth,
    retry: false,
  });

  const isHealthy = data?.status === "ok";

  return (
    <div className="border border-neutral-300 bg-neutral-50 px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-2 text-left text-[11px] font-medium text-neutral-700"
        >
          <Database className="h-3.5 w-3.5 text-[#8B0000]" />
          <span>
            System:{" "}
            {isLoading ? (
              "sprawdzanie..."
            ) : error ? (
              <strong className="text-[#8B0000]">API OFFLINE</strong>
            ) : (
              <strong className={isHealthy ? "text-emerald-700" : "text-amber-700"}>
                {isHealthy ? "3/3 BAZY OK" : "DEGRADED"}
              </strong>
            )}
          </span>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1 rounded-full border border-[#8B0000] bg-white px-2.5 py-0.5 text-[10px] font-medium uppercase text-[#8B0000] transition hover:bg-[#8B0000] hover:text-white disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
          Odśwież
        </button>
      </div>

      {expanded && data && (
        <div className="mt-2 grid gap-1.5">
          {DB_LABELS.map(({ key, label }) => (
            <DbBadge key={key} label={label} health={data.databases[key]} />
          ))}
        </div>
      )}
    </div>
  );
}
