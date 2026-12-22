import { openUrl } from "@tauri-apps/plugin-opener";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Code,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from "lucide-react";
import * as React from "react";
import { notify } from "@/lib/store";
import { cn, shortcut } from "@/lib/utils";
import { Button, IconButton, Tooltip } from "./ui";

/*
  Adapted from the Liro UI Rich Text Editor on 21st.dev, on top of Tiptap.
  The toolbar is one Tab stop and the arrow keys move inside it. Typing
  "## ", "- ", "1. " or "> " at the start of a line also works.
*/

type Props = {
  defaultValue: string;
  onChange: (html: string) => void;
  placeholder: string;
  label: string;
  minHeight: number;
};

/** "example.com" becomes "https://example.com". */
function toUrl(text: string) {
  const url = text.trim();
  if (!url) return null;
  return /^(https?:\/\/|mailto:)/i.test(url) ? url : `https://${url}`;
}

export function RichTextEditor({ defaultValue, onChange, placeholder, label, minHeight }: Props) {
  const [linkUrl, setLinkUrl] = React.useState<string | null>(null);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, protocols: ["mailto"], defaultProtocol: "https" },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: defaultValue,
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        style: `min-height: ${minHeight}px`,
        class: cn(
          "px-3.5 py-3 text-sm leading-relaxed outline-none select-text wrap-anywhere",
          "[&_h2]:mt-3 [&_h2]:mb-1.5 [&_h2]:text-[17px] [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_h3]:font-semibold",
          "[&_p]:my-1.5 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5",
          "[&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-input [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
          "[&_code]:rounded-[5px] [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-[13px]",
          "[&_pre]:my-2 [&_pre]:rounded-[8px] [&_pre]:bg-muted [&_pre]:p-3 [&_hr]:my-3 [&_hr]:border-border",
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

  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      heading: e.isActive("heading", { level: 2 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      link: e.isActive("link"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();
  const toggleLink = () => {
    if (on.link) chain().extendMarkRange("link").unsetLink().run();
    else setLinkUrl("");
  };

  const tools: {
    name: string;
    icon: React.ReactNode;
    run: () => void;
    on?: boolean;
    keys?: string;
    off?: boolean;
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
    {
      name: "Strikethrough",
      icon: <Strikethrough />,
      on: on.strike,
      run: () => chain().toggleStrike().run(),
    },
    { name: "Code", icon: <Code />, on: on.code, keys: shortcut("E"), run: () => chain().toggleCode().run() },
    { name: "Bulleted list", icon: <List />, on: on.bullet, run: () => chain().toggleBulletList().run() },
    {
      name: "Numbered list",
      icon: <ListOrdered />,
      on: on.ordered,
      run: () => chain().toggleOrderedList().run(),
    },
    { name: "Quote", icon: <Quote />, on: on.quote, run: () => chain().toggleBlockquote().run() },
    { name: on.link ? "Remove link" : "Add link", icon: <Link2 />, on: on.link, run: toggleLink },
    { name: "Undo typing", icon: <Undo2 />, off: !on.canUndo, run: () => chain().undo().run() },
    { name: "Redo typing", icon: <Redo2 />, off: !on.canRedo, run: () => chain().redo().run() },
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
    <div className="rounded-[12px] border border-input bg-card has-[.ProseMirror:focus]:border-ring has-[.ProseMirror:focus]:ring-1 has-[.ProseMirror:focus]:ring-ring">
      <div
        role="toolbar"
        aria-label="Formatting"
        onKeyDown={onToolbarKey}
        className="flex flex-wrap gap-0.5 border-b border-border p-1"
      >
        {tools.map((t, i) => (
          <Tooltip key={i} label={t.name} keys={t.keys}>
            <IconButton
              label={t.name}
              aria-pressed={t.on}
              disabled={t.off}
              tabIndex={i === 0 ? 0 : -1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={t.run}
              className={cn(t.on && "bg-accent text-foreground")}
            >
              {t.icon}
            </IconButton>
          </Tooltip>
        ))}
      </div>
      {linkUrl !== null && (
        <form
          className="flex items-center gap-2 border-b border-border p-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            const href = toUrl(linkUrl);
            setLinkUrl(null);
            if (!href) return;
            // With nothing selected, the address itself becomes the link text.
            if (editor.state.selection.empty) {
              chain()
                .insertContent({
                  type: "text",
                  text: linkUrl.trim(),
                  marks: [{ type: "link", attrs: { href } }],
                })
                .run();
            } else chain().setLink({ href }).run();
          }}
        >
          <input
            autoFocus
            aria-label="Link address"
            placeholder="example.com"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.preventDefault();
              setLinkUrl(null);
              editor.commands.focus();
            }}
            className="h-8 min-w-0 flex-1 rounded-[7px] bg-transparent px-2 text-[13px] placeholder:text-muted-foreground"
          />
          <Button type="submit" tone="primary">
            Add link
          </Button>
        </form>
      )}
      <EditorContent editor={editor} />
      {on.link && (
        <p className="border-t border-border px-3.5 py-1.5 text-xs text-muted-foreground">
          {shortcut("click")} opens the link
        </p>
      )}
    </div>
  );
}
