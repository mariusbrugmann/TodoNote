import { convertFileSrc } from "@tauri-apps/api/core";
import { Node, type Editor } from "@tiptap/core";
import { NodeSelection, Plugin, Selection } from "@tiptap/pm/state";
import { addImage } from "./store";

/*
  Pictures in notes. The picture itself is in the database, and the note only
  holds <img data-image="id">. Pictures on web pages are left out when text is
  pasted, so opening a note never contacts anyone.
*/

const picturesIn = (data: DataTransfer | null) =>
  [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/"));

export async function insertPictures(editor: Editor, files: File[], at?: number) {
  if (at !== undefined) editor.commands.setTextSelection(at);
  for (const file of files) {
    const id = await addImage(file);
    if (id === null || editor.isDestroyed) continue;
    leavePicture(editor);
    editor.chain().focus().insertContent({ type: "picture", attrs: { id } }).run();
    leavePicture(editor);
  }
}

/** Puts the cursor after a selected picture, so the next thing added doesn't replace it. */
function leavePicture(editor: Editor) {
  const { selection, tr } = editor.state;
  if (!(selection instanceof NodeSelection)) return;
  editor.view.dispatch(tr.setSelection(Selection.near(selection.$to, 1)));
}

export const Picture = Node.create({
  name: "picture",
  group: "block",
  draggable: true,
  addAttributes: () => ({
    id: {
      default: null,
      parseHTML: (el: HTMLElement) => Number(el.dataset.image),
      renderHTML: ({ id }: { id: number }) => ({ "data-image": id }),
    },
  }),
  parseHTML: () => [{ tag: "img[data-image]" }],
  renderHTML: ({ HTMLAttributes }) => ["img", HTMLAttributes],
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("img");
      dom.src = convertFileSrc(String(node.attrs.id), "note-image");
      dom.alt = "Picture in this note";
      return { dom };
    };
  },
  addProseMirrorPlugins() {
    const { editor } = this;
    return [
      new Plugin({
        props: {
          handlePaste(_view, event) {
            const files = picturesIn(event.clipboardData);
            // Office programs add a picture of the copied text. The text is what is wanted.
            if (!files.length || event.clipboardData!.getData("text/plain")) return false;
            insertPictures(editor, files);
            return true;
          },
          handleDrop(view, event) {
            const files = picturesIn(event.dataTransfer);
            if (!files.length) return false;
            event.preventDefault();
            const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
            insertPictures(editor, files, at);
            return true;
          },
        },
      }),
    ];
  },
});
