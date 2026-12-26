import { Bookmark, Check, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { ListStatus } from "../../api/listy";
import PillButton from "../../components/ui/PillButton";
import { useAuth } from "../auth/AuthContext";
import { useMyLists } from "./useMyLists";

interface ListActionButtonsProps {
  movieId: number;
}

export default function ListActionButtons({ movieId }: ListActionButtonsProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { statusMap, setStatus, removeFromList, isMutating } = useMyLists();

  const currentStatus: ListStatus | undefined = statusMap.get(movieId);

  const handleSelect = (status: ListStatus) => {
    if (!user) {
      navigate("/login");
      return;
    }
    if (currentStatus === status) {
      removeFromList(movieId);
    } else {
      setStatus({ movieId, status });
    }
  };

  return (
    <div className="space-y-2 border-t border-neutral-200 pt-2.5">
      <div className="grid grid-cols-2 gap-2">
        <PillButton
          type="button"
          variant={currentStatus === "to_watch" ? "solid" : "outline"}
          disabled={isMutating}
          onClick={() => handleSelect("to_watch")}
          className="px-2.5 py-1.5 text-[11px]"
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>Do obejrzenia</span>
        </PillButton>

        <PillButton
          type="button"
          variant={currentStatus === "already_watched" ? "solid" : "outline"}
          disabled={isMutating}
          onClick={() => handleSelect("already_watched")}
          className="px-2.5 py-1.5 text-[11px]"
        >
          <Check className="h-3.5 w-3.5" />
          <span>Obejrzane</span>
        </PillButton>
      </div>

      {currentStatus && (
        <button
          type="button"
          disabled={isMutating}
          onClick={() => removeFromList(movieId)}
          className="inline-flex w-full items-center justify-center gap-1.5 py-1 text-[11px] text-neutral-600 transition hover:text-[#8B0000] disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Usuń z mojej listy</span>
        </button>
      )}
    </div>
  );
}
