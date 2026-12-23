import { openUrl } from "@tauri-apps/plugin-opener";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
} from "lucide-react";
import * as React from "react";
import { insertPictures, Picture } from "@/lib/pictures";
import { notify } from "@/lib/store";
import { cn, shortcut } from "@/lib/utils";
import { Button, IconButton, Tooltip } from "./ui";

/*
  Adapted from the Liro UI Rich Text Editor on 21st.dev, on top of Tiptap.
  The toolbar is one Tab stop and the arrow keys move inside it. It is kept
  short: Ctrl+E for code and Ctrl+Shift+S for strikethrough still work. Typing
  "## ", "- ", "1. " or "> " at the start of a line also works.
*/

/** "example.com" becomes "https://example.com". */
function toUrl(text: string) {
  const url = text.trim();
  if (!url) return null;
  return /^(https?:\/\/|mailto:)/i.test(url) ? url : `https://${url}`;
}

export function useNoteEditor({ content, onChange }: { content: string; onChange: (html: string) => void }) {
  return useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, protocols: ["mailto"], defaultProtocol: "https" },
      }),
      Picture,
      Placeholder.configure({ placeholder: "Write down ideas, links, pictures…" }),
    ],
    content,
    editorProps: {
      attributes: {
        "aria-label": "Notes",
        "aria-multiline": "true",
        role: "textbox",
        class: cn(
          "flex-1 pt-4 pb-24 text-[16px] leading-[1.7] outline-none select-text wrap-anywhere",
          "[&_h2]:mt-6 [&_h2]:mb-1.5 [&_h2]:text-[21px] [&_h2]:leading-snug [&_h2]:font-bold [&_h3]:mt-4 [&_h3]:mb-1 [&_h3]:font-bold",
          "[&_p]:my-2 [&_li_p]:my-0.5 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5",
          "[&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-input [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
          "[&_code]:rounded-[5px] [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-[14px]",
          "[&_pre]:my-2 [&_pre]:rounded-[8px] [&_pre]:bg-muted [&_pre]:p-3 [&_hr]:my-3 [&_hr]:border-border",
          "[&_img]:my-4 [&_img]:max-h-[70vh] [&_img]:max-w-full [&_img]:rounded-[8px] [&_img.ProseMirror-selectednode]:ring-2 [&_img.ProseMirror-selectednode]:ring-ring",
          "[&_a]:underline [&_a]:decoration-foreground/40 [&_a]:underline-offset-4",
          "[&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-muted-foreground [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
        ),
      },
      handleClick: (_view, _pos, event) => {
        const link = (event.target as HTMLElement).closest("a");
        if (!link || !(event.ctrlKey || event.metaKey)) return false;
        event.preventDefault();
        openUrl(link.href).catch(() => notify("That link could not be opened", { error: true }));
        return true;
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.getHTML()),
  });
}

export function NoteEditor({ editor }: { editor: Editor }) {
  return <EditorContent editor={editor} className="mt-1 flex flex-1 flex-col" />;
}

export function Toolbar({ editor, onLink }: { editor: Editor; onLink: () => void }) {
  const picker = React.useRef<HTMLInputElement>(null);
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      heading: e.isActive("heading", { level: 2 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      link: e.isActive("link"),
    }),
  });

  const chain = () => editor.chain().focus();
  const toggleLink = () => {
    if (on.link) chain().extendMarkRange("link").unsetLink().run();
    else onLink();
  };

  const tools: {
    name: string;
    icon: React.ReactNode;
    run: () => void;
    on?: boolean;
    keys?: string;
  }[] = [
    {
      name: "Heading",
      icon: <Heading2 />,
      on: on.heading,
      run: () => chain().toggleHeading({ level: 2 }).run(),
    },
    { name: "Bold", icon: <Bold />, on: on.bold, keys: shortcut("B"), run: () => chain().toggleBold().run() },
    {
      name: "Italic",
      icon: <Italic />,
      on: on.italic,
      keys: shortcut("I"),
      run: () => chain().toggleItalic().run(),
    },
    { name: "Bulleted list", icon: <List />, on: on.bullet, run: () => chain().toggleBulletList().run() },
    {
      name: "Numbered list",
      icon: <ListOrdered />,
      on: on.ordered,
      run: () => chain().toggleOrderedList().run(),
    },
    { name: "Quote", icon: <Quote />, on: on.quote, run: () => chain().toggleBlockquote().run() },
    { name: on.link ? "Remove link" : "Add link", icon: <Link2 />, on: on.link, run: toggleLink },
    { name: "Add a picture", icon: <ImagePlus />, run: () => picker.current?.click() },
  ];

  const onToolbarKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons.at((i + step) % buttons.length)?.focus();
  };

  return (
    <div role="toolbar" aria-label="Formatting" onKeyDown={onToolbarKey} className="flex gap-0.5">
      {tools.map((t, i) => (
        <Tooltip key={i} label={t.name} keys={t.keys} side="bottom">
          <IconButton
            label={t.name}
            aria-pressed={t.on}
            tabIndex={i === 0 ? 0 : -1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={t.run}
            className={cn(t.on && "bg-accent text-foreground")}
          >
            {t.icon}
          </IconButton>
        </Tooltip>
      ))}
      <input
        ref={picker}
        type="file"
        hidden
        multiple
        aria-label="Picture files"
        accept="image/png,image/jpeg,image/gif,image/webp"
        onChange={(e) => {
          insertPictures(editor, [...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function LinkBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [url, setUrl] = React.useState("");
  return (
    <form
      className="flex items-center gap-2 border-y border-border px-5 py-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        const href = toUrl(url);
        onClose();
        if (!href) return;
        // With nothing selected, the address itself becomes the link text.
        if (editor.state.selection.empty) {
          editor
            .chain()
            .focus()
            .insertContent({ type: "text", text: url.trim(), marks: [{ type: "link", attrs: { href } }] })
            .run();
        } else editor.chain().focus().setLink({ href }).run();
      }}
    >
      <input
        autoFocus
        aria-label="Link address"
        placeholder="example.com"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onBlur={(e) => !e.currentTarget.form!.contains(e.relatedTarget) && onClose()}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          onClose();
          editor.commands.focus();
        }}
        className="h-8 min-w-0 flex-1 bg-transparent px-1 text-[14px] outline-none placeholder:text-muted-foreground"
      />
      <Button type="submit" tone="primary">
        Add link
      </Button>
    </form>
  );
}
