/**
 * QuikdownEditor — A drop-in markdown editor control.
 */

/** Editor view mode. */
export type EditorMode = 'source' | 'preview' | 'split';

/** One of the editor's two panes. */
export type EditorPane = 'source' | 'preview';

/** HTML passthrough setting. */
export type HtmlMode = false | 'limited' | true;

/** A selection as character offsets into the markdown. A caret has start === end. */
export interface EditorSelection {
    start: number;
    end: number;
    /** The selected markdown text. */
    text: string;
    /** The pane the selection was read from. */
    pane: EditorPane;
}

/** Formatting at the caret or selection. */
export interface FormatState {
    bold: boolean;
    italic: boolean;
    strike: boolean;
    code: boolean;
    link: boolean;
    /** Heading level 1–6, or 0 when the line is not a heading. */
    heading: number;
    list: 'ul' | 'ol' | 'task' | null;
    quote: boolean;
    /** The caret is inside a fenced code block. */
    codeblock: boolean;
}

/** Command names accepted by `format()`. */
export type FormatCommand =
    | 'bold' | 'italic' | 'strike' | 'code' | 'link'
    | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'heading' | 'paragraph'
    | 'ul' | 'ol' | 'task' | 'quote' | 'codeblock' | 'hr' | 'table'
    | 'indent' | 'outdent';

/** Result of `QuikdownEditor.formatMarkdown()`. */
export interface FormatResult {
    markdown: string;
    start: number;
    end: number;
}

/**
 * Where a change came from: typing ('user'), `setMarkdown` and option
 * setters ('api'), `format()` and its shortcuts ('format'), `insertText` /
 * `replaceRange` ('edit'), 'undo', 'redo', or the string passed as
 * `setMarkdown(md, { source })`.
 */
export type ChangeSource = 'user' | 'api' | 'format' | 'edit' | 'undo' | 'redo' | (string & {});

export interface ChangeMeta {
    source: ChangeSource;
}

/** Undo and redo stacks, oldest entry first. */
export interface EditorHistory {
    undo: string[];
    redo: string[];
}

/** Scroll positions (scrollTop) of the two panes. */
export interface EditorScroll {
    source: number;
    preview: number;
}

export interface SetMarkdownOptions {
    /**
     * 'keep' (default) leaves the undo history as it is, 'reset' clears it
     * (use when loading a different document), 'push' records the replaced
     * text as an undo step.
     */
    history?: 'keep' | 'reset' | 'push';
    /** Reported to `onChange` as `meta.source`. Default: 'api'. */
    source?: ChangeSource;
}

export interface EditorOptions {
    /** Editor mode. Default: 'split'. */
    mode?: EditorMode;
    /** Show the toolbar. Default: true. */
    showToolbar?: boolean;
    /** Show button to remove horizontal rules. Default: false. */
    showRemoveHR?: boolean;
    /** Show button to toggle lazy linefeeds. Default: false. */
    showLazyLinefeeds?: boolean;
    /** Color theme. Default: 'auto'. */
    theme?: 'light' | 'dark' | 'auto';
    /** Single newlines become <br>. Default: false. */
    lazy_linefeeds?: boolean;
    /** Use inline styles instead of CSS classes. Default: false. */
    inline_styles?: boolean;
    /** Debounce delay in ms. Default: 20. */
    debounceDelay?: number;
    /** Placeholder text for the source panel. */
    placeholder?: string;
    /** Markdown to load when the editor is ready. */
    initialContent?: string;
    /** Legacy plugin flags. */
    plugins?: { highlightjs?: boolean; mermaid?: boolean };
    /** Preload fence-rendering libraries. */
    preloadFences?: 'all' | string[] | Array<string | { name?: string; script: string; css?: string }> | null;
    /**
     * Custom fence renderers, keyed by language. `lang` is the first word of
     * the fence info string and `info` is the whole string, so ```js run #a
     * calls the `js` handler with lang "js" and info "js run #a". A key equal
     * to the whole info string is tried first.
     */
    customFences?: Record<string, (code: string, lang: string, info: string) => string | undefined>;
    /**
     * Use the first word of a fence info string as its language, and ignore
     * the rest when choosing a renderer. Default: true. With false, the whole
     * info string is the language, as before 1.3.2.
     */
    allowFenceArguments?: boolean;
    /** Enable CSV tables, math rendering, SVG, etc. Default: true. */
    enableComplexFences?: boolean;
    /** Show undo/redo toolbar buttons. Default: false. */
    showUndoRedo?: boolean;
    /** Maximum number of undo states. Default: 100. */
    undoStackSize?: number;
    /** HTML passthrough control. Default: false. */
    allowUnsafeHTML?: HtmlMode;
    /** Show toolbar button to cycle HTML mode. Default: false. */
    showAllowUnsafeHTML?: boolean;
    /** Let fence renderers fetch external resources (CDN scripts, map tiles). Default: true. */
    allowExternalFetch?: boolean;
    /** Enable reference-style links. Default: false. */
    reference_links?: boolean;
    /** Enable footnotes. Default: false. */
    footnotes?: boolean;
    /**
     * Inline dollar math (`$…$`), as the quikdown() option. Typeset with
     * MathJax; the markdown keeps the dollars. Default: false.
     */
    inline_math?: boolean;
    /**
     * Display math blocks (`$$` lines), as the quikdown() option. Typeset with
     * MathJax, keeping the TeX's line breaks. Default: false.
     */
    display_math?: boolean;
    /**
     * Keyboard shortcuts for the editor that has focus: Cmd/Ctrl+1/2/3
     * (mode), Cmd/Ctrl+Z / Shift+Z / Y (history), Cmd/Ctrl+B / I (bold,
     * italic), Tab / Shift+Tab in a list item. Default: true.
     */
    shortcuts?: boolean;
    /** Show line numbers beside the source pane (default: false). */
    lineNumbers?: boolean;
    /**
     * 'replace' (default) takes over the container. 'append' adds the
     * editor as a child and leaves the container's other content alone.
     */
    mount?: 'replace' | 'append';
    /** Keep both panes at the same relative scroll position in split mode. Default: false. */
    syncScroll?: boolean;
    /** Directory URL for the standalone build's runtime assets (basemap files). */
    assetBase?: string | null;
    /**
     * Rewrite image URLs for display. The markdown and `getHTML()` keep the
     * original URL.
     */
    resolveImageSrc?: ((src: string, info: { alt: string; title: string }) => string | void) | null;
    /** Called after every change with the markdown, the HTML, and where the change came from. */
    onChange?: (markdown: string, html: string, meta: ChangeMeta) => void;
    /** Called after the mode changes. */
    onModeChange?: (mode: EditorMode) => void;
    /** Called after every render of the preview pane. */
    onRender?: ((preview: HTMLElement) => void) | null;
    /** Called when the selection in either pane changes. */
    onSelectionChange?: ((selection: EditorSelection & { format: FormatState }) => void) | null;
    /**
     * Called when a link in the rendered pane is clicked. Navigation is
     * cancelled unless the handler returns true.
     */
    onLinkClick?: ((href: string, event: MouseEvent) => boolean | void) | null;
}

/**
 * Drop-in markdown editor with live preview.
 */
declare class QuikdownEditor {
    /** Curated safe HTML tag whitelist for use with allow_unsafe_html. */
    static readonly SAFE_HTML_TAGS: Record<string, 1>;
    /** Library version. */
    static readonly version: string;
    /** Command names accepted by `format()`. */
    static readonly FORMAT_COMMANDS: FormatCommand[];

    /** Apply a formatting command to a markdown string. Returns null for an unknown command. */
    static formatMarkdown(markdown: string, start: number, end: number, command: FormatCommand, value?: unknown): FormatResult;
    static formatMarkdown(markdown: string, start: number, end: number, command: string, value?: unknown): FormatResult | null;
    /** Formatting state at a selection in a markdown string. */
    static getFormatState(markdown: string, start: number, end: number): FormatState;
    /** Translate a character offset in one version of a document to the matching offset in another. */
    static mapOffset(from: string, to: string, offset: number): number;
    /** Remove horizontal rules from a markdown string. */
    static removeHRFromMarkdown(markdown: string): string;
    /** Turn single newlines between lines into paragraph breaks in a markdown string. */
    static convertLazyLinefeeds(markdown: string): string;

    constructor(container: string | HTMLElement, options?: EditorOptions);

    /** Resolves when the editor has built its UI. */
    readonly initPromise: Promise<void>;
    /** The element passed to the constructor. */
    readonly host: HTMLElement;
    /** The editor's root element: the host, or a child of it with `mount: 'append'`. */
    readonly container: HTMLElement;
    /** Current markdown. Assigning calls `setMarkdown`. */
    markdown: string;
    /** Current HTML. */
    readonly html: string;
    /** Current mode. */
    readonly mode: EditorMode;

    /** Initialize the editor (called automatically by constructor). */
    init(): Promise<void>;
    /** Set the markdown source and update preview. */
    setMarkdown(markdown: string, options?: SetMarkdownOptions): Promise<void>;
    /** Get the current markdown source. */
    getMarkdown(): string;
    /** Get the rendered HTML. */
    getHTML(): string;
    /** Apply an edit that is still waiting on the debounce timer. */
    flush(): void;
    /** Set the editor mode. */
    setMode(mode: EditorMode): void;
    /** Get the editor mode. */
    getMode(): EditorMode;
    /**
     * Choose the pane split mode shows when the editor is too narrow for two
     * panes. setMode() resets it to 'source'.
     */
    setSplitPane(pane: EditorPane): void;
    /** The pane split mode shows on a narrow editor. */
    getSplitPane(): EditorPane;
    /** Show or hide line numbers beside the source pane. */
    setLineNumbers(enabled: boolean): void;
    /** Whether line numbers are shown. */
    getLineNumbers(): boolean;
    /** Set the color theme. */
    setTheme(theme: 'light' | 'dark' | 'auto'): void;
    /** Get the configured theme. */
    getTheme(): 'light' | 'dark' | 'auto';
    /** Enable or disable lazy linefeeds. */
    setLazyLinefeeds(enabled: boolean): void;
    /** Get whether lazy linefeeds are enabled. */
    getLazyLinefeeds(): boolean;
    /**
     * Turn footnotes on or off and render the preview again. Not an edit:
     * the undo history is not touched and onChange is not called.
     */
    setFootnotes(enabled: boolean): void;
    /** Whether footnotes are on. */
    getFootnotes(): boolean;
    /**
     * Turn reference-style links on or off and render the preview again. Not
     * an edit: the undo history is not touched and onChange is not called.
     */
    setReferenceLinks(enabled: boolean): void;
    /** Whether reference-style links are on. */
    getReferenceLinks(): boolean;
    /**
     * Turn inline math on or off and render the preview again. Not an edit:
     * the undo history is not touched and onChange is not called. An edit
     * still waiting on the debounce is applied first, under the old setting.
     */
    setInlineMath(enabled: boolean): void;
    /** Whether inline math is on. */
    getInlineMath(): boolean;
    /**
     * Turn display math on or off and render the preview again. Not an edit,
     * as setInlineMath().
     */
    setDisplayMath(enabled: boolean): void;
    /** Whether display math is on. */
    getDisplayMath(): boolean;
    /** Set the debounce delay. */
    setDebounceDelay(delay: number): void;
    /** Get the debounce delay. */
    getDebounceDelay(): number;
    /** Set the HTML passthrough mode. */
    setAllowUnsafeHTML(mode: HtmlMode): void;
    /** Get the HTML passthrough mode. */
    getAllowUnsafeHTML(): HtmlMode;
    /** Cycle the HTML passthrough mode: off → limited → raw → off. */
    cycleAllowUnsafeHTML(): void;
    /** Remove all horizontal rules from the markdown. */
    removeHR(): Promise<void>;
    /** Turn single newlines between lines into paragraph breaks. */
    convertLazyLinefeeds(): Promise<void>;
    /** Copy the markdown or the HTML to the clipboard as text. */
    copy(type: 'markdown' | 'html'): Promise<void>;
    /** Copy the rendered preview to the clipboard as rich text. */
    copyRendered(output?: 'default' | 'quikdown' | 'stripped'): Promise<void>;

    /** The pane that has keyboard focus, or null when focus is outside the editor. */
    getFocusedPane(): EditorPane | null;
    /** Move keyboard focus into the editor. */
    focus(pane?: EditorPane): void;
    /** Current selection as offsets into the markdown, from whichever pane the user is in. */
    getSelection(): EditorSelection;
    /** Select a range of the markdown, or place the caret when `end` is omitted. */
    setSelection(start: number, end?: number, pane?: EditorPane): { start: number; end: number };
    /** Insert text at the caret, replacing the selection. Returns the caret after the text. */
    insertText(text: string): { start: number; end: number };
    /** Replace a range of the markdown. Returns the resulting selection. */
    replaceRange(start: number, end: number, text: string, select?: boolean): { start: number; end: number };

    /** Apply a formatting command to the selection. Returns false for an unknown command. */
    format(command: FormatCommand, value?: unknown): boolean;
    format(command: string, value?: unknown): boolean;
    /** Formatting at the caret or selection. */
    getFormatState(): FormatState;

    /** Scroll positions of both panes. */
    getScroll(): EditorScroll;
    /** Restore scroll positions. Either field may be omitted. */
    setScroll(scroll?: Partial<EditorScroll> | null): void;
    /** Zero-based source line of an element in the rendered pane, or -1. */
    lineOf(element: Element | null): number;
    /** Scroll a zero-based source line into view. Returns the preview block scrolled to, if any. */
    scrollToLine(line: number, pane?: EditorPane): Element | null;

    /** Undo the last edit. */
    undo(): void;
    /** Redo the last undone edit. */
    redo(): void;
    /** Whether undo is available. */
    canUndo(): boolean;
    /** Whether redo is available. */
    canRedo(): boolean;
    /** Clear the undo and redo history. */
    clearHistory(): void;
    /** Copy of the undo and redo stacks. */
    getHistory(): EditorHistory;
    /** Replace the undo and redo stacks. */
    setHistory(state?: Partial<EditorHistory> | null): void;

    /** Tear down the editor: remove its listeners, timers and DOM. */
    destroy(): void;
}

export default QuikdownEditor;
