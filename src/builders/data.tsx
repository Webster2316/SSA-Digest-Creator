import { useEffect, useState, useCallback } from "react";
import {
  ArrowLeft,
  Loader2,
  Users,
  CheckCircle,
  XCircle,
  RefreshCw,
} from "lucide-react";

interface Buttons {
  id: string;
  title: string;
}

interface ResponseData {
  answer: "Yes" | "No";
  email: string;
  submitted_at: string;
}

interface TrackingData {
  title: string;
  total: number;
  yesCount: number;
  noCount: number;
  responses: ResponseData[];
}

interface ConfirmationDataProps {
  button: Buttons;
  onBack: () => void;
}

function formatDateTime(date: string) {
  return new Date(date).toLocaleString("en-SG", {
    timeZone: "Asia/Singapore",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}
export default function Data({
  button,
  onBack,
}: ConfirmationDataProps) {
  const [data, setData] = useState<TrackingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterDuplicates, setFilterDuplicates] = useState(false);

  const loadResponses = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const res = await fetch(
        `/api/surveys?view=responses&surveyId=${encodeURIComponent(button.id)}`
      );

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.error || "Failed to load responses");
      }

      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load responses"
      );
    } finally {
      setLoading(false);
    }
  }, [button.id]);

  useEffect(() => {
    loadResponses();
  }, [loadResponses]);


  const displayResponses = filterDuplicates ? data?.responses.filter((response, index, self) => index === self.findIndex((r) => r.email.toLowerCase() === response.email.toLowerCase() && r.answer === response.answer)) ?? [] : data?.responses ?? [];

const totalCount = displayResponses.length;
const yesCount = displayResponses.filter(
  (response) => response.answer === "Yes"
).length;

const noCount = displayResponses.filter(
  (response) => response.answer === "No"
).length;

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="mx-auto max-w-4xl">
        <button
          type="button"
          onClick={onBack}
          className="mb-4 flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-900"
        >
          <ArrowLeft size={16} />
          Back to generator
        </button>

        <div className="mb-6">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-indigo-900">
              Response Tracking
            </h1>

            <button
              type="button"
              onClick={loadResponses}
              disabled={loading}
              className="flex items-center gap-2 rounded-md p-2 text-gray-500 hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-50"
              title="Refresh responses"
              aria-label="Refresh responses"
            >
              <RefreshCw
                size={18}
                className={loading ? "animate-spin" : ""}
              />
              <span className="text-sm">Refresh</span>
            </button>
          </div>

          <p className="mt-1 text-sm text-gray-500">
            {button.title}
          </p>
        </div>

        {loading && (
          <div className="flex items-center gap-2 text-gray-500">
            <Loader2 size={18} className="animate-spin" />
            Loading responses...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <p>{error}</p>
            <button
              type="button"
              onClick={loadResponses}
              className="mt-2 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && data && (
          <>
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border bg-white p-5">
                <div className="mb-2 flex items-center gap-2 text-gray-500">
                  <Users size={18} />
                  <span className="text-sm">Total Responses</span>
                </div>
                <p className="text-3xl font-bold text-indigo-900">
                  {totalCount}
                </p>
              </div>

              <div className="rounded-lg border bg-white p-5">
                <div className="mb-2 flex items-center gap-2 text-green-700">
                  <CheckCircle size={18} />
                  <span className="text-sm">Attending</span>
                </div>
                <p className="text-3xl font-bold text-green-700">
                {yesCount}
                </p>
              </div>

              <div className="rounded-lg border bg-white p-5">
                <div className="mb-2 flex items-center gap-2 text-red-600">
                  <XCircle size={18} />
                  <span className="text-sm">Not Attending</span>
                </div>
                <p className="text-3xl font-bold text-red-600">
                {noCount}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
                <h2 className="font-semibold text-gray-800">
                  Individual Responses
                </h2>

                <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterDuplicates}
                    onChange={(e) => setFilterDuplicates(e.target.checked)}
                    className="accent-indigo-700"
                  />
                  Hide duplicate responses
                </label>
              </div>

              <div>
                {/* Column headers */}
                <div className="hidden sm:grid grid-cols-[1fr_2fr_1.5fr_100px] gap-3 bg-gray-50 px-4 py-3 text-xs font-semibold uppercase text-gray-500">
                  <span>No.</span>
                  <span>Email</span>
                  <span>Submitted At</span>
                  <span>Answer</span>
                </div>

                <div className="divide-y">
                  {displayResponses.map((response, index) => (
                    <div
                      key={index}
                      className="grid grid-cols-1 sm:grid-cols-[1fr_2fr_1.5fr_100px] gap-2 sm:gap-3 px-4 py-3 items-center"
                    >
                      <span className="text-sm text-gray-500">
                        {index + 1}
                      </span>

                      <span className="break-all text-sm text-gray-700">
                        {response.email}
                      </span>

                      <span className="text-sm text-gray-500">
                        {formatDateTime(response.submitted_at)}
                      </span>

                      <span
                        className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${response.answer === "Yes"
                            ? "bg-green-100 text-green-800"
                            : "bg-red-100 text-red-800"
                          }`}
                      >
                        {response.answer}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
