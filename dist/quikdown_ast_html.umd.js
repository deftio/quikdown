/**
 * quikdown_ast_html - AST to HTML Markdown Parser
 * @version 1.3.9
 * @license BSD-2-Clause
 * @copyright DeftIO 2025
 */
(function (global, factory) {
    typeof exports === 'object' && typeof module !== 'undefined' ? module.exports = factory() :
    typeof define === 'function' && define.amd ? define(factory) :
    (global = typeof globalThis !== 'undefined' ? globalThis : global || self, global.quikdown_ast_html = factory());
})(this, (function () { 'use strict';

    /**
     * quikdown_ast - Forgiving markdown to AST parser
     * Converts markdown to a structured Abstract Syntax Tree
     * @param {string} markdown - The markdown source text
     * @param {Object} options - Optional configuration object
     * @returns {Object} - The AST object
     */

    // Version will be injected at build time
    const quikdownVersion$1 = '1.3.9';

    // Safety limit to prevent infinite loops in list parsing
    const MAX_LOOP_ITERATIONS = 1000;

    /**
     * Parse markdown into an AST
     * @param {string} markdown - The markdown source text
     * @param {Object} options - Optional configuration object
     * @returns {Object} - The AST object
     */
    function quikdown_ast(markdown, options = {}) {
        if (!markdown || typeof markdown !== 'string') {
            return { type: 'document', children: [] };
        }

        // Normalize line endings (handle CRLF, CR, LF uniformly)
        const text = markdown.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

        const children = parseBlocks(text, options);

        return {
            type: 'document',
            children
        };
    }

    /**
     * Check if a line breaks lazy blockquote continuation (AST version).
     * Uses raw markdown (not HTML-escaped).
     */
    function isAstLazyContinuationBreaker(line) {
        const trimmed = line.trim();
        if (trimmed === '') return true;
        if (/^#{1,6}\s/.test(trimmed)) return true;
        if (/^---+\s*$/.test(trimmed) || /^\*\*\*+\s*$/.test(trimmed) || /^___+\s*$/.test(trimmed)) return true;
        if (/^>\s*/.test(trimmed)) return true;
        if (/^[-*+]\s/.test(trimmed)) return true;
        if (/^\d+\.\s/.test(trimmed)) return true;
        if (trimmed.startsWith('|')) return true;
        if (/^(```|~~~)/.test(trimmed)) return true;
        return false;
    }

    /**
     * Strip trailing punctuation from an autolinked URL (AST version).
     * Handles balanced parentheses (e.g. Wikipedia URLs).
     */
    function stripTrailingPunctuationAst(url) {
        let trailing = '';
        const punct = /[.,;:!?)]/;
        while (url.length > 0 && punct.test(url[url.length - 1])) {
            const ch = url[url.length - 1];
            if (ch === ')') {
                const opens = (url.match(/\(/g) || []).length;
                const closes = (url.match(/\)/g) || []).length;
                if (opens >= closes) break;
            }
            trailing = ch + trailing;
            url = url.slice(0, -1);
        }
        return { url, trailing };
    }

    /**
     * Parse block-level elements
     */
    function parseBlocks(text, options) {
        const blocks = [];
        const lines = text.split('\n');
        let i = 0;

        while (i < lines.length) {
            const line = lines[i];

            // Empty line - skip
            if (line.trim() === '') {
                i++;
                continue;
            }

            // Fenced code block (``` or ~~~)
            const fenceMatch = line.match(/^(```|~~~)(.*)$/);
            if (fenceMatch) {
                const [, openFence, langPart] = fenceMatch;
                // Info string: the first word is the language, the rest (if any)
                // is kept as `meta`, following mdast.
                const info = langPart.trim();
                const lang = info.split(/\s/, 1)[0];
                const meta = info.slice(lang.length).trim();
                const codeLines = [];
                i++;

                // Find closing fence (forgiving: accept mismatched fences or EOF)
                while (i < lines.length) {
                    const closingMatch = lines[i].match(/^(```|~~~)\s*$/);
                    if (closingMatch) {
                        i++;
                        break;
                    }
                    codeLines.push(lines[i]);
                    i++;
                }

                const codeBlock = {
                    type: 'code_block',
                    lang: lang || null,
                    content: codeLines.join('\n'),
                    fence: openFence
                };
                if (meta) codeBlock.meta = meta;
                blocks.push(codeBlock);
                continue;
            }

            // Display math block (display_math option): a code block with lang
            // "math" and fence "$$", as in quikdown's HTML output
            const mathBlock = options.display_math ? matchMathBlock(lines, i) : null;
            if (mathBlock) {
                blocks.push({ type: 'code_block', lang: 'math', content: mathBlock.content, fence: '$$' });
                i = mathBlock.nextIndex;
                continue;
            }

            // Horizontal rule
            if (/^---+\s*$/.test(line) || /^\*\*\*+\s*$/.test(line) || /^___+\s*$/.test(line)) {
                blocks.push({ type: 'hr' });
                i++;
                continue;
            }

            // Heading (forgiving: accept #heading without space)
            const headingMatch = line.match(/^(#{1,6})\s*(.+?)\s*#*$/);
            if (headingMatch) {
                const [, hashes, content] = headingMatch;
                blocks.push({
                    type: 'heading',
                    level: hashes.length,
                    children: parseInline(content, options)
                });
                i++;
                continue;
            }

            // Table (look for separator line)
            if (line.includes('|')) {
                const tableResult = tryParseTable(lines, i, options);
                if (tableResult) {
                    blocks.push(tableResult.node);
                    i = tableResult.nextIndex;
                    continue;
                }
            }

            // Blockquote (with lazy continuation + GFM alert detection)
            if (line.match(/^>\s*/)) {
                const quoteLines = [];
                let inQuote = true;
                while (i < lines.length) {
                    if (lines[i].match(/^>\s*/)) {
                        quoteLines.push(lines[i].replace(/^>\s*/, ''));
                        inQuote = true;
                        i++;
                    } else if (inQuote && !isAstLazyContinuationBreaker(lines[i])) {
                        quoteLines.push(lines[i]);
                        i++;
                    } else {
                        break;
                    }
                }

                // Check for GFM alert syntax on first line
                const alertMatch = quoteLines.length > 0
                    ? quoteLines[0].trim().match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i)
                    : null;

                if (alertMatch) {
                    const alertType = alertMatch[1].toLowerCase();
                    blocks.push({
                        type: 'alert',
                        alertType,
                        children: parseBlocks(quoteLines.slice(1).join('\n'), options)
                    });
                } else {
                    blocks.push({
                        type: 'blockquote',
                        children: parseBlocks(quoteLines.join('\n'), options)
                    });
                }
                continue;
            }

            // List (ordered or unordered)
            const listMatch = line.match(/^(\s*)([*\-+]|\d+\.)\s+(.*)$/);
            if (listMatch) {
                const listResult = parseList(lines, i, options);
                blocks.push(listResult.node);
                i = listResult.nextIndex;
                continue;
            }

            // Paragraph - collect lines until empty line or block element
            const paragraphLines = [];
            while (i < lines.length) {
                const pLine = lines[i];

                // Stop on empty line
                if (pLine.trim() === '') break;

                // Stop on block elements
                if (/^(```|~~~)/.test(pLine)) break;
                if (options.display_math && matchMathBlock(lines, i)) break;
                if (/^#{1,6}\s/.test(pLine)) break;
                if (/^---+\s*$/.test(pLine) || /^\*\*\*+\s*$/.test(pLine) || /^___+\s*$/.test(pLine)) break;
                if (/^>\s*/.test(pLine)) break;
                if (/^(\s*)([*\-+]|\d+\.)\s+/.test(pLine)) break;
                if (pLine.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) break;

                paragraphLines.push(pLine);
                i++;
            }

            // Every pass must consume a line. If a line stopped the paragraph
            // but no block parser above took it, keep it as paragraph text.
            /* istanbul ignore next -- guard against a scanner hang; no known input reaches it */
            if (paragraphLines.length === 0) {
                paragraphLines.push(lines[i]);
                i++;
            }

            blocks.push({
                type: 'paragraph',
                children: parseInline(paragraphLines.join('\n'), options)
            });
        }

        return blocks;
    }

    /**
     * Display math block at line `i` (math option): `$$` alone on a line, the
     * TeX, then `$$` alone on a line; or `$$TeX$$` alone on one line. An
     * unclosed or empty block is not math.
     * @returns {{content: string, nextIndex: number}|null}
     */
    function matchMathBlock(lines, i) {
        const single = lines[i].match(/^\$\$([^$]+)\$\$[ \t]*$/);
        if (single) {
            return single[1].trim() ? { content: single[1].trim(), nextIndex: i + 1 } : null;
        }
        if (!/^\$\$[ \t]*$/.test(lines[i])) return null;
        for (let j = i + 1; j < lines.length; j++) {
            // A block cannot take in a code fence, as in quikdown
            if (/^(```|~~~)/.test(lines[j])) return null;
            if (/^\$\$[ \t]*$/.test(lines[j])) {
                const content = lines.slice(i + 1, j).join('\n').trim();
                return content ? { content, nextIndex: j + 1 } : null;
            }
        }
        return null;
    }

    /**
     * Inline math at `pos` (inline_math option), following quikdown's rules:
     * the opening $ is not followed by whitespace, the closing $ is not
     * preceded by whitespace or followed by a digit, \$ inside is part of the
     * TeX, and the span stays on one line and takes in no code span. A run of
     * two or more dollars never opens or closes math, so $$…$$ in a sentence
     * is text.
     * @returns {{value: string, end: number}|null}
     */
    function matchInlineMath(text, pos) {
        const next = text[pos + 1];
        if (!next || next === '$' || /\s/.test(next)) return null;
        if (text[pos - 1] === '$' && text[pos - 2] !== '\\') return null;
        for (let k = pos + 1; k < text.length; k++) {
            const ch = text[k];
            if (ch === '\\' && text[k + 1] === '$') {
                k++;
            } else if (ch === '\n' || ch === '`') {
                return null;
            } else if (ch === '$') {
                if (/\s/.test(text[k - 1]) || /[\d$]/.test(text[k + 1] || '')) return null;
                const value = text.slice(pos + 1, k);
                // As in quikdown, a $ in a URL or link destination is not math
                return /(?:^|\s)https?:\/\/|\]\(/.test(value) ? null : { value, end: k + 1 };
            }
        }
        return null;
    }

    /**
     * A table separator row: pipes, dashes, colons and spaces, with at least one dash.
     */
    function isTableSeparator(line) {
        return /^\|?[\s\-:|]+\|?$/.test(line) && line.includes('-');
    }

    /**
     * Try to parse a table starting at the given line
     */
    function tryParseTable(lines, startIndex, options) {
        // Need at least 2 lines (header + separator)
        if (startIndex + 1 >= lines.length) return null;

        const headerLine = lines[startIndex];
        const separatorLine = lines[startIndex + 1];

        if (!isTableSeparator(separatorLine)) return null;

        // Parse header
        const headerCells = parseTableRow(headerLine);
        if (headerCells.length === 0) return null;

        // Parse alignments from separator
        const separatorCells = parseTableRow(separatorLine);
        const alignments = separatorCells.map(cell => {
            const trimmed = cell.trim();
            if (trimmed.startsWith(':') && trimmed.endsWith(':')) return 'center';
            if (trimmed.endsWith(':')) return 'right';
            return 'left';
        });

        const colCount = alignments.length;

        // Parse headers with inline formatting, normalized to colCount
        const headers = [];
        for (let c = 0; c < colCount; c++) {
            const cell = c < headerCells.length ? headerCells[c] : '';
            headers.push(parseInline(cell.trim(), options));
        }

        // Parse body rows, normalized to colCount
        const rows = [];
        let i = startIndex + 2;
        while (i < lines.length) {
            const rowLine = lines[i];
            if (!rowLine.includes('|') || rowLine.trim() === '') break;

            const cells = parseTableRow(rowLine);
            const row = [];
            for (let c = 0; c < colCount; c++) {
                const cell = c < cells.length ? cells[c] : '';
                row.push(parseInline(cell.trim(), options));
            }
            rows.push(row);
            i++;
        }

        return {
            node: {
                type: 'table',
                headers,
                rows,
                alignments
            },
            nextIndex: i
        };
    }

    /**
     * Parse a table row into cells
     */
    function parseTableRow(line) {
        // Handle pipes at start/end or not
        let trimmed = line.trim();
        if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
        if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
        return trimmed.split('|');
    }

    /** Leading-whitespace width of a line (tabs count as 1, like list indents). */
    function astIndentWidth(line) {
        const m = line.match(/^[ \t]*/);
        return m[0].length;
    }

    /**
     * True when an indented, non-blank line is wrapped text belonging to the
     * list item above it (issue #36).  Mirrors isListContinuation in quikdown.js:
     * lines that start a block construct (fence, blockquote, table row, heading,
     * HR) are excluded.
     */
    function isAstListContinuation(line) {
        const m = line.match(/^[ \t]+(\S.*)$/);
        if (!m) return false;
        const t = m[1];
        if (/^(```|~~~|>|\||#{1,6}(\s|$))/.test(t)) return false;
        if (/^([-*_])\1{2,}\s*$/.test(t)) return false;
        return true;
    }

    /**
     * Parse a list starting at the given line
     *
     * An indented, non-blank line directly under an item is wrapped item text
     * and is appended to that item (joined with a space, or kept as a line
     * break when the item ends with two spaces or a backslash so parseInline
     * emits a `br` node).
     */
    function parseList(lines, startIndex, options) {
        const items = [];
        let i = startIndex;
        let loopCount = 0;
        let lastText = null;   // raw source text of the last direct item, for continuation lines

        // Determine initial list type
        const firstMatch = lines[i].match(/^(\s*)([*\-+]|\d+\.)\s+(.*)$/);
        const isOrdered = /^\d+\./.test(firstMatch[2]);
        const baseIndent = firstMatch[1].length;

        while (i < lines.length && loopCount < MAX_LOOP_ITERATIONS) {
            loopCount++;
            const line = lines[i];
            const match = line.match(/^(\s*)([*\-+]|\d+\.)\s+(.*)$/);

            if (!match) {
                // Wrapped item text — append to the item above
                if (lastText !== null && isAstListContinuation(line) && astIndentWidth(line) >= baseIndent) {
                    const sep = /( {2}|\\)$/.test(lastText) ? '\n' : ' ';
                    lastText += sep + line.trim();
                    items[items.length - 1].children = parseInline(lastText, options);
                    i++;
                    continue;
                }
                break;
            }

            const [, indent, marker, content] = match;
            const indentLevel = indent.length;

            // If less indented than base, stop
            if (indentLevel < baseIndent) break;

            // If same indentation but different list type, stop
            const itemIsOrdered = /^\d+\./.test(marker);
            if (indentLevel === baseIndent && itemIsOrdered !== isOrdered) break;

            // If more indented, it's a nested list - handle by collecting sub-lines
            if (indentLevel > baseIndent) {
                // This is a nested list item, collect and parse as sublist
                const subLines = [];
                let subLoopCount = 0;
                while (i < lines.length && subLoopCount < MAX_LOOP_ITERATIONS) {
                    subLoopCount++;
                    const subLine = lines[i];
                    const subMatch = subLine.match(/^(\s*)([*\-+]|\d+\.)\s+/);
                    if (subMatch) {
                        if (subMatch[1].length <= baseIndent) break;
                    } else if (!(isAstListContinuation(subLine) && astIndentWidth(subLine) > baseIndent)) {
                        // Not a nested item and not wrapped text of one
                        break;
                    }
                    subLines.push(subLine);
                    i++;
                }

                if (subLines.length > 0 && items.length > 0) {
                    // Add nested list to last item
                    const nestedResult = parseList(subLines, 0, options);
                    const lastItem = items[items.length - 1];
                    /* istanbul ignore next -- defensive: parseInline always returns an array */
                    if (!lastItem.children) {
                        lastItem.children = [];
                    } else if (!Array.isArray(lastItem.children)) {
                        lastItem.children = [{ type: 'paragraph', children: lastItem.children }];
                    }
                    lastItem.children.push(nestedResult.node);
                }
                lastText = null;   // a continuation after a sublist belongs to the sublist
                continue;
            }

            // Parse list item
            const itemNode = {
                type: 'list_item',
                checked: null,
                children: null
            };

            // Check for task list syntax
            const taskMatch = content.match(/^\[([x ])\]\s*(.*)$/i);
            if (taskMatch && !isOrdered) {
                itemNode.checked = taskMatch[1].toLowerCase() === 'x';
                lastText = taskMatch[2];
            } else {
                lastText = content;
            }
            itemNode.children = parseInline(lastText, options);

            items.push(itemNode);
            i++;
        }

        return {
            node: {
                type: 'list',
                ordered: isOrdered,
                items
            },
            nextIndex: i
        };
    }

    /** Parse link/image destination with optional title (mirrors quikdown.js). */
    function parseLinkDestinationAst(raw) {
        if (raw === undefined || raw === null || raw === '') return { url: '', title: null };

        const dblQuote = raw.match(/^(.*)\s+"([^"]*)"\s*$/);
        if (dblQuote) return { url: dblQuote[1].replace(/\s+$/, ''), title: dblQuote[2] };

        const sglQuote = raw.match(/^(.*)\s+'([^']*)'\s*$/);
        if (sglQuote) return { url: sglQuote[1].replace(/\s+$/, ''), title: sglQuote[2] };

        if (raw.startsWith('<') && raw.endsWith('>')) {
            return { url: raw.slice(1, -1), title: null };
        }

        return { url: raw, title: null };
    }

    // Inline patterns. All are sticky: they are matched at an index into the
    // full text, so the scanner never has to copy the unparsed remainder.
    const INLINE_CODE = /`([^`\n]+)`/y;
    const INLINE_BOLD = /(\*\*|__)(.+?)\1/y;
    const INLINE_STRIKE = /~~(.+?)~~/y;
    const INLINE_EM_STAR = /\*(?!\*)(.+?)(?<!\*)\*(?!\*)/y;
    const INLINE_EM_UNDERSCORE = /_(?![_\s])(.+?)(?<![\s_])_(?![A-Za-z0-9_])/y;
    const INLINE_URL = /(https?:\/\/[^\s<>[\]]+)/y;
    // eslint-disable-next-line security/detect-unsafe-regex -- linear: the two alternatives differ on their first char, so each input has only one match path
    const INLINE_DESTINATION = /\(((?:[^()]|\([^()]*\))+)\)/y;
    const INLINE_MARKER = /[`*_~![\n]|https?:\/\//g;
    const INLINE_MARKER_MATH = /[`*_~![\n$\\]|https?:\/\//g;

    function matchAt(pattern, text, index) {
        pattern.lastIndex = index;
        return pattern.exec(text);
    }

    /**
     * `text` with each inline math span (and code span, which is kept) as
     * quikdown finds it, the math replaced by § characters of the same length.
     * Emphasis is matched on this copy, so a * or _ inside TeX cannot open or
     * close emphasis, as quikdown sets math aside before its inline pass.
     */
    function maskMath(text) {
        let out = '';
        let k = 0;
        while (k < text.length) {
            const code = text[k] === '`' ? matchAt(INLINE_CODE, text, k) : null;
            if (code) {
                out += code[0];
                k += code[0].length;
                continue;
            }
            if (text[k] === '\\' && text[k + 1] === '$') {
                out += '\\$';
                k += 2;
                continue;
            }
            const math = text[k] === '$' ? matchInlineMath(text, k) : null;
            if (math) {
                out += '§'.repeat(math.end - k);
                k = math.end;
                continue;
            }
            out += text[k];
            k++;
        }
        return out;
    }

    /**
     * Parse inline elements.
     *
     * The scanner walks the text by index. The lookups that would otherwise
     * rescan the rest of the text at every marker (next newline, next `]`,
     * next closing `_`) are cached, so the cost stays linear in the text length.
     */
    function parseInline(text, options) {
        if (!text) return [];

        const nodes = [];
        let pos = 0;
        // Delimiters of emphasis, bold and strikethrough are matched on a copy
        // with math masked out; their content is taken from `text`
        const masked = options.inline_math && text.includes('$') ? maskMath(text) : text;
        // Cached forward lookups; -2 = not searched yet, -1 = none left.
        let newlineAt = -2;      // next '\n' at or after pos
        let bracketAt = -2;      // next ']' after the last '[' looked at
        let underscoreAt = -2;   // next '_' that can close an emphasis
        let destinationAt = -1;  // index of the ']' the cached destination follows
        let destination = null;

        // Match `[label](destination)` whose '[' is at `open`.
        const matchBracket = (open, minLabel) => {
            if (bracketAt !== -1 && bracketAt <= open) bracketAt = text.indexOf(']', open + 1);
            if (bracketAt === -1 || bracketAt - open - 1 < minLabel || text[bracketAt + 1] !== '(') return null;
            if (destinationAt !== bracketAt) {
                destinationAt = bracketAt;
                destination = matchAt(INLINE_DESTINATION, text, bracketAt + 1);
            }
            if (!destination) return null;
            return {
                label: text.slice(open + 1, bracketAt),
                target: destination[1],
                end: bracketAt + 1 + destination[0].length
            };
        };

        // True when a '_' that can close an emphasis opened at `open` exists on the same line.
        const hasUnderscoreCloser = (open) => {
            if (underscoreAt !== -1 && underscoreAt < open + 2) {
                underscoreAt = -1;
                for (let k = masked.indexOf('_', open + 2); k !== -1; k = masked.indexOf('_', k + 1)) {
                    if (!/[\s_]/.test(masked[k - 1]) && !/[A-Za-z0-9_]/.test(masked[k + 1] || '')) {
                        underscoreAt = k;
                        break;
                    }
                }
            }
            return underscoreAt !== -1 && (newlineAt === -1 || underscoreAt < newlineAt);
        };

        while (pos < text.length) {
            if (newlineAt !== -1 && newlineAt < pos) newlineAt = text.indexOf('\n', pos);

            // Hard line break: two trailing spaces or a backslash before the newline
            if (newlineAt !== -1) {
                const beforeText = text.slice(pos, newlineAt);
                if (beforeText.endsWith('  ') || beforeText.endsWith('\\')) {
                    const cleanText = beforeText.replace(/\\$/, '').replace(/  +$/, '');
                    if (cleanText) {
                        nodes.push(...parseInlineContent(cleanText, options));
                    }
                    nodes.push({ type: 'br' });
                    pos = newlineAt + 1;
                    continue;
                }
            }

            const ch = text[pos];

            // Images: ![alt](url) or ![alt](url "title")
            const img = ch === '!' && text[pos + 1] === '[' ? matchBracket(pos + 1, 0) : null;
            if (img) {
                const { url, title } = parseLinkDestinationAst(img.target);
                const node = {
                    type: 'image',
                    alt: img.label,
                    url: url.trim()
                };
                if (title) node.title = title;
                nodes.push(node);
                pos = img.end;
                continue;
            }

            // Links: [text](url) or [text](url "title")
            const link = ch === '[' ? matchBracket(pos, 1) : null;
            if (link) {
                const { url, title } = parseLinkDestinationAst(link.target);
                const node = {
                    type: 'link',
                    url: url.trim(),
                    children: parseInlineContent(link.label, options)
                };
                if (title) node.title = title;
                nodes.push(node);
                pos = link.end;
                continue;
            }

            // Inline code: `code`
            const codeMatch = matchAt(INLINE_CODE, text, pos);
            if (codeMatch) {
                nodes.push({
                    type: 'code',
                    value: codeMatch[1]
                });
                pos += codeMatch[0].length;
                continue;
            }

            // With either math option \$ is a literal dollar
            if (ch === '\\' && text[pos + 1] === '$' && (options.inline_math || options.display_math)) {
                nodes.push({ type: 'text', value: '$' });
                pos += 2;
                continue;
            }

            // Inline math (inline_math option): $TeX$
            if (options.inline_math) {
                const mathMatch = ch === '$' ? matchInlineMath(text, pos) : null;
                if (mathMatch) {
                    nodes.push({ type: 'math_inline', value: mathMatch.value });
                    pos = mathMatch.end;
                    continue;
                }
            }

            // Bold: **text** or __text__
            const boldMatch = matchAt(INLINE_BOLD, masked, pos);
            if (boldMatch) {
                nodes.push({
                    type: 'strong',
                    children: parseInlineContent(text.slice(pos + 2, pos + boldMatch[0].length - 2), options)
                });
                pos += boldMatch[0].length;
                continue;
            }

            // Strikethrough: ~~text~~
            const strikeMatch = matchAt(INLINE_STRIKE, masked, pos);
            if (strikeMatch) {
                nodes.push({
                    type: 'del',
                    children: parseInlineContent(text.slice(pos + 2, pos + strikeMatch[0].length - 2), options)
                });
                pos += strikeMatch[0].length;
                continue;
            }

            // Italic: *text* or _text_. Single underscores require word boundaries
            // so identifiers like snake_case_variable stay plain text.
            const canOpenUnderscore = ch === '_' && !/[A-Za-z0-9_]/.test(text[pos - 1] || '');
            const emMatch = matchAt(INLINE_EM_STAR, masked, pos)
                || (canOpenUnderscore && hasUnderscoreCloser(pos) && matchAt(INLINE_EM_UNDERSCORE, masked, pos));
            if (emMatch) {
                nodes.push({
                    type: 'em',
                    children: parseInlineContent(text.slice(pos + 1, pos + emMatch[0].length - 1), options)
                });
                pos += emMatch[0].length;
                continue;
            }

            // Autolinks: URLs starting with http:// or https://
            const urlMatch = matchAt(INLINE_URL, text, pos);
            if (urlMatch) {
                const { url: cleanUrl, trailing } = stripTrailingPunctuationAst(urlMatch[1]);
                nodes.push({
                    type: 'link',
                    url: cleanUrl,
                    children: [{ type: 'text', value: cleanUrl }]
                });
                if (trailing) {
                    nodes.push({ type: 'text', value: trailing });
                }
                pos += urlMatch[0].length;
                continue;
            }

            // Plain text: consume up to the next potential inline marker. A
            // newline is a marker so the hard-break check runs on every line.
            const marker = matchAt(options.inline_math || options.display_math ? INLINE_MARKER_MATH : INLINE_MARKER, text, pos);
            if (!marker) {
                nodes.push({ type: 'text', value: text.slice(pos) });
                break;
            } else if (marker.index === pos) {
                // Current char is a marker but didn't match - consume it as text
                nodes.push({ type: 'text', value: ch });
                pos += 1;
            } else {
                nodes.push({ type: 'text', value: text.slice(pos, marker.index) });
                pos = marker.index;
            }
        }

        // Merge adjacent text nodes
        return mergeTextNodes(nodes);
    }

    /**
     * Parse inline content (recursive helper for nested inline elements)
     */
    function parseInlineContent(text, options) {
        // For simple nested content, use parseInline
        // But handle newlines as spaces for inline content
        const normalized = text.replace(/\n/g, ' ');
        return parseInline(normalized, options);
    }

    /**
     * Merge adjacent text nodes
     */
    function mergeTextNodes(nodes) {
        const merged = [];
        for (const node of nodes) {
            if (node.type === 'text' && merged.length > 0 && merged[merged.length - 1].type === 'text') {
                merged[merged.length - 1].value += node.value;
            } else {
                merged.push(node);
            }
        }
        return merged;
    }

    // Attach version
    quikdown_ast.version = quikdownVersion$1;

    // Export for both CommonJS and ES6
    /* istanbul ignore next */
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = quikdown_ast;
    }

    // For browser global
    /* istanbul ignore next */
    if (typeof window !== 'undefined') {
        window.quikdown_ast = quikdown_ast;
    }

    /**
     * quikdown_url — Shared URL sanitizer
     * ═══════════════════════════════════
     *
     * Used by the main parser (quikdown.js) and the AST renderer
     * (quikdown_ast_html.js) so both block the same URLs.
     *
     * The check runs on a copy of the URL normalised the way a browser
     * would read it:
     *   1. Character references are decoded once, in a single pass, so a
     *      decoded '&' can never start a second reference
     *      (&#106;avascript:, javascript&colon;, java&Tab;script:).
     *   2. ASCII whitespace and control characters are dropped.  Browsers
     *      strip leading C0/space and remove tab/CR/LF anywhere, so
     *      "\x01javascript:" and "java\tscript:" both run as javascript:.
     * The URL returned is the caller's original (trimmed) string; the
     * normalised copy is only used for the decision.
     */

    // Named references that can spell a scheme or hide one.  HTML has no
    // named references for plain ASCII letters, so these are the only ones
    // that matter for "javascript:", "vbscript:" and "data:".
    const NAMED_REFS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t', newline: '\n' };

    function decodeRef(match, body) {
        if (body[0] === '#') {
            const code = body[1] === 'x' || body[1] === 'X'
                ? parseInt(body.slice(2), 16)
                : parseInt(body.slice(1), 10);
            // Out-of-range or surrogate code points decode to U+FFFD in browsers
            return code > 0x10FFFF || (code >= 0xD800 && code <= 0xDFFF) ? '�' : String.fromCodePoint(code);
        }
        const named = NAMED_REFS[body.toLowerCase()];
        return named === undefined ? match : named;
    }

    /**
     * Block javascript:, vbscript: and non-image data: URLs.
     * @param {string} url
     * @param {boolean} [allowUnsafe=false]  Skip the check entirely
     * @returns {string} the trimmed URL, or '#' when blocked
     */
    function sanitizeUrl(url, allowUnsafe = false) {
        if (!url) return '';
        if (allowUnsafe) return url;
        const trimmedUrl = url.trim();

        const decoded = trimmedUrl.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, decodeRef);
        let scheme = '';
        for (let i = 0; i < decoded.length; i++) {
            const c = decoded.charCodeAt(i);
            if (c > 0x20 && c !== 0x7f) scheme += decoded[i];
        }
        scheme = scheme.toLowerCase();

        if (scheme.startsWith('javascript:') || scheme.startsWith('vbscript:')) return '#';
        if (scheme.startsWith('data:') && !scheme.startsWith('data:image/')) return '#';
        return trimmedUrl;
    }

    /**
     * quikdown_ast_html - AST to HTML converter
     * Converts AST (or markdown/JSON/YAML) to HTML
     * @param {string|Object} input - Markdown string, AST object, JSON string, or YAML string
     * @param {Object} options - Optional configuration object
     * @returns {string} - HTML string
     */


    // Version will be injected at build time
    const quikdownVersion = '1.3.9';

    // Constants
    const CLASS_PREFIX = 'quikdown-';

    // Escape map for HTML
    const ESC_MAP = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};

    // Style definitions (matching quikdown.js)
    const QUIKDOWN_STYLES = {
        h1: 'font-size:2em;font-weight:600;margin:.67em 0;text-align:left',
        h2: 'font-size:1.5em;font-weight:600;margin:.83em 0',
        h3: 'font-size:1.25em;font-weight:600;margin:1em 0',
        h4: 'font-size:1em;font-weight:600;margin:1.33em 0',
        h5: 'font-size:.875em;font-weight:600;margin:1.67em 0',
        h6: 'font-size:.85em;font-weight:600;margin:2em 0',
        pre: 'background:#f4f4f4;padding:10px;border-radius:4px;overflow-x:auto;margin:1em 0',
        code: 'background:#f0f0f0;padding:2px 4px;border-radius:3px;font-family:monospace',
        blockquote: 'border-left:4px solid #ddd;margin-left:0;padding-left:1em',
        table: 'border-collapse:collapse;width:100%;margin:1em 0',
        th: 'border:1px solid #ddd;padding:8px;background-color:#f2f2f2;font-weight:bold;text-align:left',
        td: 'border:1px solid #ddd;padding:8px;text-align:left',
        hr: 'border:none;border-top:1px solid #ddd;margin:1em 0',
        img: 'max-width:100%;height:auto',
        a: 'color:#06c;text-decoration:underline',
        strong: 'font-weight:bold',
        em: 'font-style:italic',
        del: 'text-decoration:line-through',
        ul: 'margin:.5em 0;padding-left:2em',
        ol: 'margin:.5em 0;padding-left:2em',
        li: 'margin:.25em 0',
        'task-item': 'list-style:none',
        'task-checkbox': 'margin-right:.5em',
        'alert': 'padding:1em;margin:1em 0;border-left:4px solid #0969da;border-radius:4px;background:#ddf4ff',
        'alert-title': 'font-weight:600;margin:0 0 .4em',
        'alert-note': 'border-left-color:#0969da;background:#ddf4ff',
        'alert-tip': 'border-left-color:#1a7f37;background:#dafbe1',
        'alert-important': 'border-left-color:#8250df;background:#fbefff',
        'alert-warning': 'border-left-color:#9a6700;background:#fff8c5',
        'alert-caution': 'border-left-color:#cf222e;background:#ffebe9'
    };

    /**
     * Escape HTML entities
     */
    function escapeHtml(text) {
        if (!text) return '';
        return String(text).replace(/[&<>"']/g, m => ESC_MAP[m]);
    }

    /**
     * Escape markdown text for HTML.  With decode_entities (default true) an
     * '&' that starts a character reference (&amp; &copy; &#169;) is kept so
     * the browser shows the character, matching quikdown().  Code uses
     * escapeHtml() and keeps references literal.
     */
    function escapeText(text, options) {
        if (!text) return '';
        if (options.decode_entities === false) return escapeHtml(text);
        return String(text).replace(/&(?!#\d{1,7};|#[xX][0-9a-fA-F]{1,6};|[A-Za-z][A-Za-z0-9]{1,31};)|[<>"']/g, m => ESC_MAP[m]);
    }

    /**
     * Create attribute string generator
     */
    function createGetAttr(inline_styles) {
        return function(tag, additionalStyle = '') {
            if (inline_styles) {
                let style = QUIKDOWN_STYLES[tag];
                if (!style && !additionalStyle) return '';

                if (additionalStyle && additionalStyle.includes('text-align') && style && style.includes('text-align')) {
                    style = style.replace(/text-align:[^;]+;?/, '').trim();
                    if (style && !style.endsWith(';')) style += ';';
                }

                const fullStyle = additionalStyle ? (style ? `${style}${additionalStyle}` : additionalStyle) : style;
                return ` style="${fullStyle}"`;
            } else {
                const classAttr = ` class="${CLASS_PREFIX}${tag}"`;
                if (additionalStyle) {
                    return `${classAttr} style="${additionalStyle}"`;
                }
                return classAttr;
            }
        };
    }

    /**
     * Convert input to AST
     * Accepts markdown string, AST object, JSON string, or YAML string
     */
    function toAst(input, options = {}) {
        if (!input) {
            return { type: 'document', children: [] };
        }

        // Already an AST object
        if (typeof input === 'object' && input.type) {
            return input;
        }

        if (typeof input === 'string') {
            const trimmed = input.trim();

            // Try JSON first (starts with { or [)
            if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
                try {
                    const parsed = JSON.parse(trimmed);
                    if (parsed.type === 'document') {
                        return parsed;
                    }
                    // If it's an array, wrap it as document children
                    if (Array.isArray(parsed)) {
                        return { type: 'document', children: parsed };
                    }
                    return parsed;
                } catch (_e) {
                    // Not valid JSON, fall through to markdown
                }
            }

            // Try YAML detection (has type: and children: patterns typical of AST)
            if (trimmed.includes('type:') && (trimmed.includes('children:') || trimmed.includes('value:'))) {
                try {
                    const parsed = parseYaml(trimmed);
                    if (parsed && parsed.type) {
                        return parsed;
                    }
                } catch (_e) {
                    // Not valid YAML AST, fall through to markdown
                }
            }

            // Treat as markdown
            return quikdown_ast(input, options);
        }

        return { type: 'document', children: [] };
    }

    /**
     * Simple YAML parser for AST format
     * Only handles the subset needed for quikdown AST
     */
    function parseYaml(yaml) {
        const lines = yaml.split('\n');
        return parseYamlNode(lines, 0, 0).value;
    }

    /**
     * Parse a YAML node starting at given line and indent
     */
    function parseYamlNode(lines, startLine, minIndent) {
        if (startLine >= lines.length) {
            return { value: null, nextLine: startLine };
        }

        const line = lines[startLine];
        const trimmed = line.trim();

        // Skip empty lines
        if (trimmed === '') {
            return parseYamlNode(lines, startLine + 1, minIndent);
        }

        // Get current indent
        const indent = line.search(/\S/);
        if (indent < minIndent && indent >= 0) {
            return { value: null, nextLine: startLine };
        }

        // Array item
        if (trimmed.startsWith('- ')) {
            return parseYamlArray(lines, startLine, indent);
        }

        // Empty array
        if (trimmed === '[]') {
            return { value: [], nextLine: startLine + 1 };
        }

        // Empty object
        if (trimmed === '{}') {
            return { value: {}, nextLine: startLine + 1 };
        }

        // Key-value pair
        const colonIndex = trimmed.indexOf(':');
        if (colonIndex > 0) {
            return parseYamlObject(lines, startLine, indent);
        }

        // Scalar value
        return { value: parseYamlScalar(trimmed), nextLine: startLine + 1 };
    }

    /**
     * Parse YAML array
     */
    function parseYamlArray(lines, startLine, baseIndent) {
        const items = [];
        let i = startLine;

        while (i < lines.length) {
            const line = lines[i];
            const trimmed = line.trim();

            if (trimmed === '') {
                i++;
                continue;
            }

            const indent = line.search(/\S/);
            if (indent < baseIndent && indent >= 0) break;
            if (indent > baseIndent && items.length > 0) {
                // Continuation of previous item
                i++;
                continue;
            }

            if (!trimmed.startsWith('- ')) break;

            // Parse the item after "- "
            const itemContent = trimmed.slice(2);

            if (itemContent.includes(':')) {
                // Object item - parse inline and following properties
                const obj = {};
                const colonIdx = itemContent.indexOf(':');
                const key = itemContent.slice(0, colonIdx).trim();
                const value = itemContent.slice(colonIdx + 1).trim();

                if (value === '' || value.startsWith('\n')) {
                    // Value on next lines
                    const result = parseYamlNode(lines, i + 1, indent + 2);
                    obj[key] = result.value;
                    i = result.nextLine;
                } else {
                    obj[key] = parseYamlScalar(value);
                    i++;
                }

                // Parse remaining properties at same indent
                while (i < lines.length) {
                    const nextLine = lines[i];
                    const nextTrimmed = nextLine.trim();
                    if (nextTrimmed === '') {
                        i++;
                        continue;
                    }

                    const nextIndent = nextLine.search(/\S/);
                    if (nextIndent <= baseIndent) break;
                    if (nextTrimmed.startsWith('- ')) break;

                    const nextColonIdx = nextTrimmed.indexOf(':');
                    if (nextColonIdx > 0) {
                        const nextKey = nextTrimmed.slice(0, nextColonIdx).trim();
                        const nextValue = nextTrimmed.slice(nextColonIdx + 1).trim();

                        if (nextValue === '' || nextValue.startsWith('\n')) {
                            const result = parseYamlNode(lines, i + 1, nextIndent + 2);
                            obj[nextKey] = result.value;
                            i = result.nextLine;
                        } else {
                            obj[nextKey] = parseYamlScalar(nextValue);
                            i++;
                        }
                    } else {
                        i++;
                    }
                }

                items.push(obj);
            } else {
                items.push(parseYamlScalar(itemContent));
                i++;
            }
        }

        return { value: items, nextLine: i };
    }

    /**
     * Parse YAML object
     */
    function parseYamlObject(lines, startLine, baseIndent) {
        const obj = {};
        let i = startLine;

        while (i < lines.length) {
            const line = lines[i];
            const trimmed = line.trim();

            if (trimmed === '') {
                i++;
                continue;
            }

            const indent = line.search(/\S/);
            if (indent < baseIndent && indent >= 0) break;

            const colonIdx = trimmed.indexOf(':');
            if (colonIdx <= 0) {
                i++;
                continue;
            }

            const key = trimmed.slice(0, colonIdx).trim();
            const value = trimmed.slice(colonIdx + 1).trim();

            if (value === '' || value === '|' || value === '>') {
                // Value on next lines
                const result = parseYamlNode(lines, i + 1, indent + 2);
                obj[key] = result.value;
                i = result.nextLine;
            } else {
                obj[key] = parseYamlScalar(value);
                i++;
            }
        }

        return { value: obj, nextLine: i };
    }

    /**
     * Parse YAML scalar value
     */
    function parseYamlScalar(str) {
        if (!str) return null;

        const trimmed = str.trim();

        if (trimmed === 'null' || trimmed === '~') return null;
        if (trimmed === 'true') return true;
        if (trimmed === 'false') return false;

        // Quoted string
        if ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
            (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
            // Single pass, so an escaped backslash can't pair with the next char
            return trimmed.slice(1, -1).replace(/\\([n"\\])/g, (_, c) => c === 'n' ? '\n' : c);
        }

        // Number
        if (/^-?\d+$/.test(trimmed)) return parseInt(trimmed, 10);
        if (/^-?\d+\.\d+$/.test(trimmed)) return parseFloat(trimmed);

        return trimmed;
    }

    /**
     * Convert AST (or any valid input) to HTML
     * @param {string|Object} input - Markdown, AST, JSON, or YAML
     * @param {Object} options - Configuration options
     * @returns {string} - HTML string
     */
    function quikdown_ast_html(input, options = {}) {
        const ast = toAst(input, options);
        return renderAst(ast, options);
    }

    /**
     * Render an AST node to HTML
     */
    function renderAst(node, options = {}) {
        if (!node) return '';

        const { inline_styles = false } = options;
        const getAttr = createGetAttr(inline_styles);

        return renderNode(node, getAttr, options);
    }

    /**
     * Render a single node
     */
    function renderNode(node, getAttr, options) {
        if (!node) return '';

        switch (node.type) {
            case 'document':
                return renderChildren(node.children, getAttr, options);

            case 'paragraph':
                return `<p>${renderChildren(node.children, getAttr, options)}</p>`;

            case 'heading':
                const level = node.level || 1;
                return `<h${level}${getAttr('h' + level)}>${renderChildren(node.children, getAttr, options)}</h${level}>`;

            case 'code_block':
                const langClass = !options.inline_styles && node.lang ? ` class="language-${escapeHtml(node.lang)}"` : '';
                const codeAttr = options.inline_styles ? getAttr('code') : langClass;
                return `<pre${getAttr('pre')}><code${codeAttr}>${escapeHtml(node.content)}</code></pre>`;

            case 'blockquote':
                return `<blockquote${getAttr('blockquote')}>${renderChildren(node.children, getAttr, options)}</blockquote>`;

            case 'alert': {
                const alertType = (node.alertType || 'note').toLowerCase();
                const label = { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' }[alertType] || 'Note';
                if (options.inline_styles) {
                    const baseStyle = QUIKDOWN_STYLES['alert'];
                    const typeStyle = QUIKDOWN_STYLES['alert-' + alertType];
                    const merged = typeStyle ? `${baseStyle};${typeStyle}` : baseStyle;
                    return `<div style="${merged}"><p style="${QUIKDOWN_STYLES['alert-title']}">${label}</p>${renderChildren(node.children, getAttr, options)}</div>`;
                }
                return `<div class="${CLASS_PREFIX}alert ${CLASS_PREFIX}alert-${alertType}"><p class="${CLASS_PREFIX}alert-title">${label}</p>${renderChildren(node.children, getAttr, options)}</div>`;
            }

            case 'list':
                const listTag = node.ordered ? 'ol' : 'ul';
                const items = (node.items || []).map(item => renderNode(item, getAttr, options)).join('');
                return `<${listTag}${getAttr(listTag)}>${items}</${listTag}>`;

            case 'list_item':
                // Handle task list items
                if (node.checked !== null && node.checked !== undefined) {
                    const checkboxAttr = options.inline_styles
                        ? ' style="margin-right:.5em"'
                        : ` class="${CLASS_PREFIX}task-checkbox"`;
                    const checked = node.checked ? ' checked' : '';
                    const itemAttr = options.inline_styles
                        ? ' style="list-style:none"'
                        : ` class="${CLASS_PREFIX}task-item"`;
                    return `<li${itemAttr}><input type="checkbox"${checkboxAttr}${checked} disabled> ${renderChildren(node.children, getAttr, options)}</li>`;
                }
                return `<li${getAttr('li')}>${renderChildren(node.children, getAttr, options)}</li>`;

            case 'table':
                return renderTable(node, getAttr, options);

            case 'hr':
                return `<hr${getAttr('hr')}>`;

            case 'text':
                return escapeText(node.value, options);

            case 'strong':
                return `<strong${getAttr('strong')}>${renderChildren(node.children, getAttr, options)}</strong>`;

            case 'em':
                return `<em${getAttr('em')}>${renderChildren(node.children, getAttr, options)}</em>`;

            case 'del':
                return `<del${getAttr('del')}>${renderChildren(node.children, getAttr, options)}</del>`;

            case 'code':
                return `<code${getAttr('code')}>${escapeHtml(node.value || '')}</code>`;

            case 'math_inline':
                // \(…\) as in quikdown's HTML, for MathJax or KaTeX auto-render
                return `<span${getAttr('math')}>\\(${escapeHtml(node.value || '')}\\)</span>`;

            case 'link': {
                const sanitizedHref = sanitizeUrl(node.url, options.allow_unsafe_urls);
                const isExternal = /^https?:\/\//i.test(sanitizedHref);
                const rel = isExternal ? ' rel="noopener noreferrer"' : '';
                const titleAttr = node.title ? ` title="${escapeText(node.title, options)}"` : '';
                return `<a${getAttr('a')} href="${escapeText(sanitizedHref, options)}"${rel}${titleAttr}>${renderChildren(node.children, getAttr, options)}</a>`;
            }

            case 'image': {
                const sanitizedSrc = sanitizeUrl(node.url, options.allow_unsafe_urls);
                const titleAttr = node.title ? ` title="${escapeText(node.title, options)}"` : '';
                return `<img${getAttr('img')} src="${escapeText(sanitizedSrc, options)}" alt="${escapeText(node.alt, options)}"${titleAttr}>`;
            }

            case 'br':
                return '<br>';

            default:
                // Unknown node type - try to render children if present
                if (node.children) {
                    return renderChildren(node.children, getAttr, options);
                }
                if (node.value !== undefined) {
                    return escapeHtml(String(node.value));
                }
                return '';
        }
    }

    /**
     * Render children array
     */
    function renderChildren(children, getAttr, options) {
        if (!children) return '';
        if (!Array.isArray(children)) {
            return renderNode(children, getAttr, options);
        }
        return children.map(child => renderNode(child, getAttr, options)).join('');
    }

    /**
     * Render a table node
     */
    function renderTable(node, getAttr, options) {
        const alignments = node.alignments || [];
        const colCount = alignments.length || (node.headers ? node.headers.length : 0);

        let html = `<table${getAttr('table')}>\n`;

        // Headers
        if (node.headers && node.headers.length > 0) {
            html += '<thead>\n<tr>\n';
            for (let i = 0; i < colCount; i++) {
                const header = i < node.headers.length ? node.headers[i] : [];
                const alignStyle = alignments[i] && alignments[i] !== 'left' ? `text-align:${alignments[i]}` : '';
                html += `<th${getAttr('th', alignStyle)}>${renderChildren(header, getAttr, options)}</th>\n`;
            }
            html += '</tr>\n</thead>\n';
        }

        // Body
        if (node.rows && node.rows.length > 0) {
            html += '<tbody>\n';
            node.rows.forEach(row => {
                html += '<tr>\n';
                for (let i = 0; i < colCount; i++) {
                    const cell = i < row.length ? row[i] : [];
                    const alignStyle = alignments[i] && alignments[i] !== 'left' ? `text-align:${alignments[i]}` : '';
                    html += `<td${getAttr('td', alignStyle)}>${renderChildren(cell, getAttr, options)}</td>\n`;
                }
                html += '</tr>\n';
            });
            html += '</tbody>\n';
        }

        html += '</table>';
        return html;
    }

    // Expose helper functions
    quikdown_ast_html.toAst = toAst;
    quikdown_ast_html.renderAst = renderAst;

    // Attach version
    quikdown_ast_html.version = quikdownVersion;

    // Export for both CommonJS and ES6
    /* istanbul ignore next */
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = quikdown_ast_html;
    }

    // For browser global
    /* istanbul ignore next */
    if (typeof window !== 'undefined') {
        window.quikdown_ast_html = quikdown_ast_html;
    }

    return quikdown_ast_html;

}));
