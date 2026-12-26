import { CheckCircle2, Image as ImageIcon, Send, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import type { MediaType, ProposalDetail, ProposalPayload } from "../../api/propozycje";
import { FEATURED_TAGS } from "../../components/MovieFilterBar";
import TagPill from "../../components/TagPill";
import FormAlert from "../../components/ui/FormAlert";
import PillButton from "../../components/ui/PillButton";
import PillInput from "../../components/ui/PillInput";
import SectionDivider from "../../components/ui/SectionDivider";

interface ProposalFormProps {
  mode: "create" | "user-edit" | "admin-edit";
  initial?: ProposalDetail | null;
  isBusy?: boolean;
  error?: string | null;
  success?: string | null;
  onSubmit: (payload: ProposalPayload, options?: { resubmit?: boolean }) => void;
  onApprove?: (payload: ProposalPayload, note: string) => void;
  onReject?: (reason: string) => void;
}

const MEDIA_TYPES: MediaType[] = ["FILM", "SERIAL", "ANIME", "DOKUMENT"];

export default function ProposalForm({
  mode,
  initial,
  isBusy = false,
  error,
  success,
  onSubmit,
  onApprove,
  onReject,
}: ProposalFormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [mediaType, setMediaType] = useState<MediaType>(initial?.media_type ?? "FILM");
  const [releaseYear, setReleaseYear] = useState(
    initial?.release_year ? String(initial.release_year) : ""
  );
  const [posterUrl, setPosterUrl] = useState(initial?.poster_url ?? "");
  const [castText, setCastText] = useState((initial?.cast ?? []).join(", "));
  const [selectedTags, setSelectedTags] = useState<string[]>(initial?.tags ?? []);
  const [customTag, setCustomTag] = useState("");
  const [description, setDescription] = useState(initial?.description ?? "");

  // Admin decision fields
  const [adminNote, setAdminNote] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectBox, setShowRejectBox] = useState(false);

  useEffect(() => {
    setTitle(initial?.title ?? "");
    setMediaType(initial?.media_type ?? "FILM");
    setReleaseYear(initial?.release_year ? String(initial.release_year) : "");
    setPosterUrl(initial?.poster_url ?? "");
    setCastText((initial?.cast ?? []).join(", "));
    setSelectedTags(initial?.tags ?? []);
    setDescription(initial?.description ?? "");
    setAdminNote("");
    setRejectReason("");
    setShowRejectBox(false);
  }, [initial?.id_propozycji, initial?.status]);

  const buildPayload = (): ProposalPayload => ({
    title: title.trim(),
    media_type: mediaType,
    release_year: releaseYear.trim() ? Number(releaseYear) : null,
    description: description.trim(),
    poster_url: posterUrl.trim(),
    cast: castText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    tags: selectedTags,
  });

  const toggleTag = (tag: string) => {
    const lower = tag.toLowerCase();
    const exists = selectedTags.some((t) => t.toLowerCase() === lower);
    setSelectedTags(
      exists ? selectedTags.filter((t) => t.toLowerCase() !== lower) : [...selectedTags, lower]
    );
  };

  const addCustomTag = () => {
    const cleaned = customTag.trim().toLowerCase();
    if (!cleaned) return;
    if (!selectedTags.some((t) => t.toLowerCase() === cleaned)) {
      setSelectedTags([...selectedTags, cleaned]);
    }
    setCustomTag("");
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(buildPayload(), { resubmit: mode === "user-edit" && initial?.status === "REJECTED" });
  };

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4 border border-black bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
        <div>
          <span className="block text-[11px] font-semibold uppercase text-[#8B0000]">
            {mode === "create"
              ? "NOWA PRODUKCJA"
              : mode === "admin-edit"
                ? `WERYFIKACJA PROPOZYCJI #${initial?.id_propozycji}`
                : `EDYCJA PROPOZYCJI #${initial?.id_propozycji}`}
          </span>
          <h2 className="text-base font-semibold uppercase text-black">
            {mode === "create" ? "Dodaj propozycję do bazy" : initial?.title}
          </h2>
        </div>

        {initial && (
          <span
            className={`rounded-full px-3 py-1 text-[10px] font-semibold uppercase ${
              initial.status === "APPROVED"
                ? "bg-emerald-700 text-white"
                : initial.status === "REJECTED"
                  ? "bg-[#8B0000] text-white"
                  : "border border-[#8B0000] bg-red-50 text-[#8B0000]"
            }`}
          >
            {initial.status === "APPROVED"
              ? "ZATWIERDZONA (PUBLICZNA)"
              : initial.status === "REJECTED"
                ? "ODRZUCONA (TYLKO U CIEBIE)"
                : "OCZEKUJE (TYLKO U CIEBIE)"}
          </span>
        )}
      </div>

      {/* Main fields grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_140px]">
        <div className="space-y-3">
          <PillInput
            id="proposal-title"
            label="Tytuł produkcji:"
            type="text"
            required
            placeholder="np. Zielona Mila"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block px-2 text-xs font-medium text-neutral-800">
                Typ produkcji:
              </label>
              <select
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as MediaType)}
                className="w-full rounded-full border border-[#8B0000] bg-white px-4 py-2.5 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#8B0000]/25"
              >
                {MEDIA_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <PillInput
              id="proposal-year"
              label="Rok produkcji:"
              type="number"
              min={1888}
              max={2100}
              placeholder="np. 1999"
              value={releaseYear}
              onChange={(e) => setReleaseYear(e.target.value)}
            />
          </div>

          <PillInput
            id="proposal-poster"
            label="Link do okładki (URL, opcjonalnie):"
            type="url"
            placeholder="https://..."
            value={posterUrl}
            onChange={(e) => setPosterUrl(e.target.value)}
          />
        </div>

        {/* Live Poster Preview */}
        <div className="flex h-[200px] items-center justify-center overflow-hidden border border-black bg-neutral-900 text-neutral-400">
          {posterUrl.trim() ? (
            <img src={posterUrl} alt="Podgląd okładki" className="h-full w-full object-cover" />
          ) : (
            <div className="flex flex-col items-center gap-1.5 px-2 text-center">
              <ImageIcon className="h-6 w-6" />
              <span className="text-[10px]">Podgląd okładki</span>
            </div>
          )}
        </div>
      </div>

      <PillInput
        id="proposal-cast"
        label="Aktorzy / Obsada (oddzieleni przecinkiem):"
        type="text"
        placeholder="Tom Hanks, Michael Clarke Duncan, David Morse"
        value={castText}
        onChange={(e) => setCastText(e.target.value)}
      />

      {/* Tags */}
      <div className="space-y-2">
        <span className="block px-2 text-xs font-medium text-neutral-800">Tagi / Gatunki:</span>
        <div className="flex flex-wrap gap-1.5">
          {FEATURED_TAGS.map((tag) => (
            <TagPill
              key={tag}
              label={tag}
              active={selectedTags.some((t) => t.toLowerCase() === tag.toLowerCase())}
              onClick={() => toggleTag(tag)}
            />
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={customTag}
            onChange={(e) => setCustomTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustomTag();
              }
            }}
            placeholder="Dodaj własny tag i naciśnij Enter..."
            className="flex-1 rounded-full border border-neutral-400 bg-white px-3.5 py-1.5 text-xs text-black focus:border-[#8B0000] focus:outline-none"
          />
          <PillButton type="button" variant="outline" onClick={addCustomTag} className="py-1 text-[11px]">
            Dodaj tag
          </PillButton>
        </div>
      </div>

      {/* Description */}
      <div className="space-y-1">
        <label htmlFor="proposal-desc" className="block px-2 text-xs font-medium text-neutral-800">
          Opis fabuły:
        </label>
        <textarea
          id="proposal-desc"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Krótki opis filmu, serialu lub anime..."
          className="w-full resize-y border border-[#8B0000] bg-white px-3.5 py-2.5 text-xs text-black placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#8B0000]/25"
        />
      </div>

      {error && <FormAlert variant="error" message={error} />}
      {success && <FormAlert variant="success" message={success} />}

      {/* User Submit / Edit Buttons */}
      {mode !== "admin-edit" && (
        <PillButton type="submit" variant="solid" fullWidth disabled={isBusy}>
          <Send className="h-4 w-4" />
          <span>
            {isBusy
              ? "Zapisywanie..."
              : mode === "create"
                ? "Dodaj produkcję i wyślij do weryfikacji"
                : initial?.status === "REJECTED"
                  ? "Zapisz poprawki i wyślij ponownie"
                  : "Zapisz zmiany"}
          </span>
        </PillButton>
      )}

      {/* Admin Controls: Save, Approve & Publish, Reject with Reason */}
      {mode === "admin-edit" && (
        <div className="space-y-3 border-t border-neutral-300 pt-3">
          <PillInput
            id="admin-approve-note"
            label="Opcjonalna wiadomość dla użytkownika przy zatwierdzeniu:"
            type="text"
            placeholder="np. Świetny opis, dzięki za zgłoszenie!"
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <PillButton type="submit" variant="neutral" disabled={isBusy}>
              Zapisz edycję
            </PillButton>

            <PillButton
              type="button"
              variant="solid"
              disabled={isBusy}
              onClick={() => onApprove?.(buildPayload(), adminNote)}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Zatwierdź</span>
            </PillButton>

            <PillButton
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => setShowRejectBox((prev) => !prev)}
            >
              <XCircle className="h-4 w-4" />
              <span>Odrzuć</span>
            </PillButton>
          </div>

          {showRejectBox && (
            <div className="space-y-2 border border-[#8B0000] bg-red-50/50 p-3">
              <SectionDivider label="Powód odrzucenia (trafi na czat z użytkownikiem)" />
              <textarea
                rows={2}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Opisz, dlaczego propozycja została odrzucona i co należy poprawić..."
                className="w-full border border-[#8B0000] bg-white px-3 py-2 text-xs text-black focus:outline-none"
              />
              <PillButton
                type="button"
                variant="solid"
                fullWidth
                disabled={isBusy || rejectReason.trim().length < 2}
                onClick={() => onReject?.(rejectReason.trim())}
              >
                Potwierdź odrzucenie i wyślij wiadomość
              </PillButton>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
