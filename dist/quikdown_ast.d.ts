/**
 * quikdown_ast — Markdown to AST parser.
 */

export interface ASTNode {
    type: string;
    children?: ASTNode[];
    value?: string;
    level?: number;
    /** code_block: first word of the fence info string. */
    lang?: string;
    /** code_block: the rest of the info string after the language, when present. */
    meta?: string;
    /** code_block: the fence marker (```, ~~~, or $$ for a display math block). */
    fence?: string;
    content?: string;
    ordered?: boolean;
    items?: ASTNode[];
    checked?: boolean;
    url?: string;
    alt?: string;
    alignments?: string[];
    rows?: ASTNode[];
}

export interface ASTDocument {
    type: 'document';
    children: ASTNode[];
}

export interface ASTOptions {
    /**
     * Inline dollar math, as the quikdown() option: `$…$` becomes a
     * `math_inline` node with the TeX in `value`. Default: false.
     */
    inline_math?: boolean;
    /**
     * Display math blocks, as the quikdown() option: a `$$` block becomes a
     * `code_block` with lang `math` and fence `$$`. Default: false.
     */
    display_math?: boolean;
    /** Options passed through to the parser. */
    [key: string]: unknown;
}

/**
 * Parse markdown into an AST.
 * @param markdown  The markdown source text.
 * @param options   Configuration options.
 * @returns AST document node.
 */
declare function quikdown_ast(markdown: string, options?: ASTOptions): ASTDocument;

declare namespace quikdown_ast {
    /** Semantic version string. */
    const version: string;
}

export default quikdown_ast;
