import * as React from "react";
import { emptyTrash, listTrash, notify, restoreCard } from "@/lib/store";
import { titleOf, type TrashedCard } from "@/lib/types";
import { Button, Dialog } from "./ui";

export function TrashDialog({ onClose }: { onClose: () => void }) {
  const [cards, setCards] = React.useState<TrashedCard[] | null>(null);
  const [confirming, setConfirming] = React.useState(false);

  const run = React.useCallback(async (action?: () => Promise<void>) => {
    try {
      await action?.();
      setCards(await listTrash());
    } catch (e) {
      notify(`The trash could not be updated: ${e}`, { error: true });
    }
  }, []);

  React.useEffect(() => void run(), [run]);

  if (!cards) return null;

  return (
    <Dialog title="Trash" onClose={onClose}>
      {cards.length === 0 ? (
        <p className="mt-2 text-[13px] text-muted-foreground">
          The trash is empty. Todos you delete wait here until you restore them or empty it.
        </p>
      ) : (
        <ul className="-mx-2 mt-3 min-h-0 overflow-y-auto">
          {cards.map((c) => (
            <li key={c.id} data-note={c.color} className="flex items-center gap-3 rounded-[8px] px-2 py-1.5">
              <span aria-hidden className="h-7 w-[3px] shrink-0 rounded-full bg-note" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">{titleOf(c)}</span>
                <span className="block truncate text-xs text-muted-foreground">{c.projectName}</span>
              </span>
              <Button onClick={() => run(() => restoreCard(c.id))}>Restore</Button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex items-center justify-end gap-2">
        {confirming ? (
          <>
            <p className="mr-auto text-[13px]">
              Delete {cards.length === 1 ? "it" : `all ${cards.length}`} for good?
            </p>
            <Button onClick={() => setConfirming(false)}>Cancel</Button>
            <Button
              tone="danger"
              onClick={() => {
                setConfirming(false);
                run(emptyTrash);
              }}
            >
              Delete
            </Button>
          </>
        ) : (
          <>
            {cards.length > 0 && (
              <Button className="mr-auto -ml-3 text-danger" onClick={() => setConfirming(true)}>
                Empty trash
              </Button>
            )}
            <Button tone="primary" onClick={onClose}>
              Close
            </Button>
          </>
        )}
      </div>
    </Dialog>
  );
}
