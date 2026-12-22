/**
 * quikdown_bd - Bidirectional markdown/HTML converter
 * Extends core quikdown with HTML→Markdown conversion
 * 
 * Uses data-qd attributes to preserve original markdown syntax
 * Enables HTML→Markdown conversion for quikdown-generated HTML
 */

import quikdown from './quikdown.js';
import { quotePrefix, scanDisplayMath, fenceOpen, isFenceClose, pickMarker } from './quikdown_classify.js';

/**
 * Create bidirectional version by extending quikdown
 * This wraps quikdown and adds the toMarkdown method
 */
function quikdown_bd(markdown, options = {}) {
    // Use core quikdown with bidirectional flag to add data-qd attributes
    return quikdown(markdown, { ...options, bidirectional: true });
}

// Copy all properties and methods from quikdown (including version).
// Skip `configure` — quikdown_bd provides its own override below, so the
// inner quikdown.configure is dead code in this bundle.
Object.keys(quikdown).forEach(key => {
    if (key === 'configure') return;
    quikdown_bd[key] = quikdown[key];
});

// Add the toMarkdown method for HTML→Markdown conversion
/**
 * Escape text for markdown output so it reads back as the same text.
 * The DOM holds decoded characters: the text "&amp;" (from \&amp; or
 * &amp;amp;) must not come back as a character reference, so an '&' that
 * starts one is written as \&.  When HTML is allowed (escapeTags), text
 * such as "<b>" (from &lt;b&gt;) must not come back as a real tag, so a
 * '<' that starts a tag is written as \<.  With HTML off a raw '<' is
 * always shown as text, so it is left as the author wrote it.
 */
function escapeMarkdownText(text, escapeTags) {
    const out = text.replace(/&(?=#\d{1,7};|#[xX][0-9a-fA-F]{1,6};|[A-Za-z][A-Za-z0-9]{1,31};)/g, '\\&');
    return escapeTags ? out.replace(/<(?=[A-Za-z/!?])/g, '\\<') : out;
}

/**
 * A fenced block in markdown. "$$" is a display math block (display_math
 * option): it has no language after the opening marker. A fence of only
 * whitespace is an indented code block's indent.
 */
function fencedBlock(fence, lang, content) {
    if (fence === '$$') return `$$\n${content}\n$$\n\n`;
    // An indented code block records its indent ("    " or a tab) as the
    // fence: indent every line by it, as written
    if (!fence.trim()) {
        return content.split('\n').map(line => (line ? fence + line : line)).join('\n') + '\n\n';
    }
    return `${fence}${lang}\n${content}\n${fence}\n\n`;
}

/**
 * When the document opens with an indented code block: its indent plus
 * the leading spaces of the code's first line, the whitespace that starts
 * the markdown. Otherwise ''. Only an element counts as the start; blank
 * text before it does not.
 */
function leadingCodeIndent(container) {
    let first = container.firstChild;
    while (first && first.nodeType === 3 && !first.textContent.trim()) first = first.nextSibling;
    if (!first || first.nodeType !== 1 || first.tagName !== 'PRE') return '';
    const fence = first.getAttribute('data-qd-fence') || first.getAttribute('data-qd') || '';
    if (!fence || fence.trim()) return '';
    // The block as fencedBlock writes it; the trim took its leading whitespace
    const block = fencedBlock(fence, '', (first.querySelector('code') || first).textContent);
    return block.match(/^\s*/)[0];
}

/**
 * Inline math as the parser reads it (inline_math option). With that
 * option, a dollar from text is written as a marker character while the
 * document is walked; once the whole markdown is known, a text dollar
 * that would read back as a math delimiter is escaped (\$), so text stays
 * text. Dollars from math spans are real and stay as they are. The marker
 * is a private-use character that does not occur in the document, so no
 * character of the user's text is reserved.
 */
// eslint-disable-next-line security/detect-unsafe-regex -- linear: content cannot contain $, so each start scans to the next $ or newline once
const INLINE_MATH = /(?<!\$)\$([^\s$](?:[^\n$]*[^\s$])?)\$(?![\d$])/g;

/**
 * Lines of `markdown` where quikdown, with display_math, would open a
 * display math block. Fenced code is set aside first, as the parser does.
 */
function displayMathOpeners(lines) {
    const probe = [];
    let fence = null;
    for (const line of lines) {
        const body = line.slice(quotePrefix(line).len).trim();
        if (fence) {
            if (isFenceClose(body, fence.char, fence.len)) fence = null;
            probe.push('');
            continue;
        }
        const open = fenceOpen(body);
        if (open) {
            fence = open;
            // A fence ends any block that would take it in
            probe.push('\u0000');
            continue;
        }
        probe.push(line);
    }
    const openers = new Set();
    scanDisplayMath(probe.join('\n'), (tex, i) => {
        openers.add(i);
        return '';
    }, line => line === '\u0000');
    return openers;
}

/**
 * Write the text dollars (marker characters) of one line, escaping those
 * that would read back as math. `inlineMath` says whether $…$ is math;
 * `leadingBlock` is true when the line's leading $$ would open a display
 * block.
 */
function escapeTextDollars(line, marker, inlineMath, leadingBlock) {
    if (!line.includes(marker)) return line;
    const delimiters = new Set();
    if (inlineMath) {
        // Read the line as the parser would, with code spans blanked out
        const probe = line.split(marker).join('$')
            .replace(/`[^`\n]+`/g, m => ' '.repeat(m.length));
        let m;
        INLINE_MATH.lastIndex = 0;
        while ((m = INLINE_MATH.exec(probe)) !== null) {
            delimiters.add(m.index);
            delimiters.add(m.index + m[0].length - 1);
        }
    }
    const lead = quotePrefix(line).len;
    let out = '';
    for (let i = 0; i < line.length; i++) {
        if (line[i] !== marker) {
            out += line[i];
            continue;
        }
        // A text dollar next to a math span's $ would turn that span into
        // a $$ run, which is not math: escape it. A run of text dollars
        // alone cannot open inline math and is left as it is.
        const nextToMath = inlineMath && (line[i - 1] === '$' || line[i + 1] === '$');
        const opensBlock = leadingBlock && (i === lead || i === lead + 1);
        out += delimiters.has(i) || nextToMath || opensBlock ? '\\$' : '$';
    }
    return out;
}

quikdown_bd.toMarkdown = function(htmlOrElement, options = {}) {
    // Pass the allow_unsafe_html used to render, so text that looks like a
    // tag is written back as \< and stays text (see escapeMarkdownText)
    // Accept either HTML string or DOM element
    let container;
    if (typeof htmlOrElement === 'string') {
        container = document.createElement('div');
        container.innerHTML = htmlOrElement;
    } else if (htmlOrElement instanceof Element) {
        /* istanbul ignore next - browser-only code path, not testable in jsdom */
        container = htmlOrElement;
    } else {
        return '';
    }

    // With either math option, text dollars are written as a marker (see
    // escapeTextDollars), one the document does not contain
    const marker = options.inline_math || options.display_math ? pickMarker(container.innerHTML) : null;
    const mdText = (text) => {
        const out = escapeMarkdownText(text, !!options.allow_unsafe_html);
        return marker ? out.split('$').join(marker) : out;
    };
    // Text with text dollars as plain dollars, for comparisons with attributes
    const plainDollars = (text) => (marker ? text.split(marker).join('$') : text);
    
    // Reference-link definitions seen while walking, keyed by lowercased id.
    // They are written back at the end of the document.
    const refDefs = new Map();

    // The markdown of an inline math span, or null for any other node
    function mathSource(node) {
        if (node.tagName !== 'SPAN' || node.getAttribute('data-qd') !== '$') return null;
        const tex = node.getAttribute('data-qd-source');
        return '$' + (tex !== null ? tex : node.textContent.replace(/^\\\(|\\\)$/g, '')) + '$';
    }

    // Plain text of an element (table cells, footnotes), keeping inline math
    function plainText(el) {
        let text = '';
        for (const child of el.childNodes) {
            if (child.nodeType === Node.TEXT_NODE) text += mdText(child.textContent);
            else if (child.nodeType === Node.ELEMENT_NODE) text += mathSource(child) ?? plainText(child);
        }
        return text;
    }

    // Walk the DOM tree and reconstruct markdown
    function walkNode(node, parentContext = {}) {
        if (node.nodeType === Node.TEXT_NODE) {
            // Return text content, preserving whitespace where needed.
            // Code keeps its text as is; elsewhere escape what would be
            // read back as a reference or a tag.
            return parentContext.inCode ? node.textContent : mdText(node.textContent);
        }
        
        if (node.nodeType !== Node.ELEMENT_NODE) {
            return '';
        }
        
        const tag = node.tagName.toLowerCase();
        const dataQd = node.getAttribute('data-qd');
        
        // Process children with context
        let childContent = '';
        for (const child of node.childNodes) {
            childContent += walkNode(child, { parentTag: tag, ...parentContext, inCode: parentContext.inCode || tag === 'code' || tag === 'pre' });
        }
        
        // Determine markdown based on element and attributes
        switch (tag) {
            case 'h1':
            case 'h2':
            case 'h3':
            case 'h4':
            case 'h5':
            case 'h6':
                const level = parseInt(tag[1]);
                const prefix = dataQd || '#'.repeat(level);
                return `${prefix} ${childContent.trim()}\n\n`;
                
            case 'strong':
            case 'b':
                if (!childContent) return ''; // Don't add markers for empty content
                const boldMarker = dataQd || '**';
                return `${boldMarker}${childContent}${boldMarker}`;
                
            case 'em':
            case 'i':
                if (!childContent) return ''; // Don't add markers for empty content
                const emMarker = dataQd || '*';
                return `${emMarker}${childContent}${emMarker}`;
                
            case 'del':
            case 's':
            case 'strike':
                if (!childContent) return ''; // Don't add markers for empty content
                const delMarker = dataQd || '~~';
                return `${delMarker}${childContent}${delMarker}`;
                
            case 'code':
                // Note: code inside pre is handled directly by the pre case using querySelector
                if (!childContent) return ''; // Don't add markers for empty content
                const codeMarker = dataQd || '`';
                return `${codeMarker}${childContent}${codeMarker}`;
                
            case 'pre':
                const fence = node.getAttribute('data-qd-fence') || dataQd || '```';
                const lang = node.getAttribute('data-qd-lang') || '';
                
                // Check if this was created by a fence plugin with reverse handler
                if (options.fence_plugin && options.fence_plugin.reverse && lang) {
                    try {
                        const result = options.fence_plugin.reverse(node);
                        if (result && result.content) {
                            // A $$ math block stays $$ whatever the plugin says
                            const fenceMarker = fence === '$$' ? fence : result.fence || fence;
                            const langStr = result.lang || lang;
                            return fencedBlock(fenceMarker, langStr, result.content);
                        }
                    } catch (err) {
                        console.warn('Fence reverse handler error:', err);
                        // Fall through to default handling
                    }
                }
                
                // Fallback: use data-qd-source if available
                const source = node.getAttribute('data-qd-source');
                if (source) {
                    return fencedBlock(fence, lang, source);
                }
                
                // Final fallback: extract text content
                const codeEl = node.querySelector('code');
                const codeContent = codeEl ? codeEl.textContent : childContent;
                return fencedBlock(fence, lang, codeContent.trimEnd());
                
            case 'blockquote':
                const quoteMarker = dataQd || '>';
                const lines = childContent.trim().split('\n');
                // A blank line between paragraphs is written as a bare marker.
                return lines.map(line => line.trim() ? `${quoteMarker} ${line}` : quoteMarker).join('\n') + '\n\n';
                
            case 'hr':
                const hrMarker = dataQd || '---';
                return `${hrMarker}\n\n`;
                
            case 'br':
                const brMarker = dataQd || '  ';
                return `${brMarker}\n`;
                
            case 'a': {
                const href = node.getAttribute('href') || '';
                // Skip footnote back-links (↩)
                if (href.startsWith('#fnref-')) {
                    return '';
                }
                // Reference link
                const refId = node.getAttribute('data-qd-ref');
                if (refId !== null) {
                    const linkText = childContent.trim() || node.getAttribute('data-qd-text') || '';
                    const defId = refId === '' ? plainDollars(linkText) : refId;
                    if (!refDefs.has(defId.toLowerCase())) {
                        refDefs.set(defId.toLowerCase(), {
                            id: defId,
                            url: node.getAttribute('data-qd-ref-url') || href,
                            title: node.getAttribute('title')
                        });
                    }
                    if (refId === '') {
                        // Collapsed reference: [text][]
                        return `[${linkText}][]`;
                    }
                    if (refId.toLowerCase() === plainDollars(linkText).toLowerCase()) {
                        // Shortcut reference: [id]
                        return `[${refId}]`;
                    }
                    // Full reference: [text][id]
                    return `[${linkText}][${refId}]`;
                }
                const linkText = childContent.trim() || node.getAttribute('data-qd-text') || '';
                // Check for autolinks
                if (plainDollars(linkText) === href && !dataQd) {
                    return `<${href}>`;
                }
                return `[${linkText}](${href})`;
            }

            case 'sup': {
                // Footnote marker
                const fnId = node.getAttribute('data-qd-fn');
                if (fnId) {
                    return `[^${fnId}]`;
                }
                return childContent;
            }

            case 'section': {
                // Footnotes section
                if (dataQd === '[^section') {
                    // Walk <ol> children to extract footnote definitions
                    let fnDefs = '';
                    const ol = node.querySelector('ol');
                    if (ol) {
                        for (const li of ol.children) {
                            if (li.tagName !== 'LI') continue;
                            const fnId = li.getAttribute('data-qd-fn-id');
                            if (!fnId) continue;
                            // Extract text content, skipping the back-reference <a>
                            let text = '';
                            for (const child of li.childNodes) {
                                if (child.nodeType === Node.TEXT_NODE) {
                                    text += mdText(child.textContent);
                                } else if (child.nodeType === Node.ELEMENT_NODE) {
                                    if (child.tagName === 'A' && (child.getAttribute('href') || '').startsWith('#fnref-')) {
                                        continue; // skip backref
                                    }
                                    text += mathSource(child) ?? plainText(child);
                                }
                            }
                            fnDefs += `[^${fnId}]: ${text.trim()}\n`;
                        }
                    }
                    return fnDefs ? '\n' + fnDefs : '';
                }
                return childContent;
            }

            case 'img':
                const alt = node.getAttribute('data-qd-alt') || node.getAttribute('alt') || '';
                const src = node.getAttribute('data-qd-src') || node.getAttribute('src') || '';
                const imgMarker = dataQd || '!';
                return `${imgMarker}[${alt}](${src})`;
                
            case 'ul':
            case 'ol':
                return walkList(node, tag === 'ol') + '\n';
                
            case 'li':
                // Handled by list processor
                return childContent;
                
            case 'table':
                return walkTable(node) + '\n\n';
                
            case 'p':
                // Check if it's actually a paragraph or just a wrapper
                if (childContent.trim()) {
                    // Check if paragraph ends with a line that's just whitespace
                    // This indicates an intentional blank line before the next element
                    const lines = childContent.split('\n');
                    let content = childContent.trim();
                    
                    // If the last line(s) are just whitespace, preserve one blank line
                    if (lines.length > 1) {
                        let trailingBlankLines = 0;
                        for (let i = lines.length - 1; i >= 0; i--) {
                            if (lines[i].trim() === '') {
                                trailingBlankLines++;
                            } else {
                                break;
                            }
                        }
                        if (trailingBlankLines > 0) {
                            // Add a line with just a space, followed by single newline
                            // The \n\n will be added below for paragraph separation
                            content = content + '\n ';
                            // Only add one newline since we're preserving the space line
                            return content + '\n';
                        }
                    }
                    
                    return content + '\n\n';
                }
                return '';
                
            case 'div':
                // Check if this was created by a fence plugin with reverse handler
                const divLang = node.getAttribute('data-qd-lang');
                const divFence = node.getAttribute('data-qd-fence');
                
                if (divLang && options.fence_plugin && options.fence_plugin.reverse) {
                    try {
                        const result = options.fence_plugin.reverse(node);
                        if (result && result.content) {
                            const fenceMarker = divFence === '$$' ? divFence : result.fence || divFence || '```';
                            const langStr = result.lang || divLang;
                            return fencedBlock(fenceMarker, langStr, result.content);
                        }
                    } catch (err) {
                        console.warn('Fence reverse handler error:', err);
                        // Fall through to default handling
                    }
                }
                
                // Fallback: use data-qd-source if available
                const divSource = node.getAttribute('data-qd-source');
                if (divSource && divFence) {
                    return fencedBlock(divFence, divLang || '', divSource);
                }
                
                // Check if it's a mermaid container
                if (node.classList && node.classList.contains('mermaid-container')) {
                    const fence = node.getAttribute('data-qd-fence') || '```';
                    const lang = node.getAttribute('data-qd-lang') || 'mermaid';
                    
                    // First check for data-qd-source attribute on the container
                    const source = node.getAttribute('data-qd-source');
                    // getAttribute() already returns the decoded value
                    if (source) {
                        return `${fence}${lang}\n${source}\n${fence}\n\n`;
                    }
                    
                    // Check for source on the pre.mermaid element
                    const mermaidPre = node.querySelector('pre.mermaid');
                    if (mermaidPre) {
                        const preSource = mermaidPre.getAttribute('data-qd-source');
                        if (preSource) {
                            return `${fence}${lang}\n${preSource}\n${fence}\n\n`;
                        }
                    }
                    
                    // Fallback: Look for the legacy .mermaid-source element
                    const sourceElement = node.querySelector('.mermaid-source');
                    if (sourceElement) {
                        // Decode HTML entities
                        const temp = document.createElement('div');
                        temp.innerHTML = sourceElement.innerHTML;
                        const code = temp.textContent;
                        return `${fence}${lang}\n${code}\n${fence}\n\n`;
                    }
                    
                    // Final fallback: try to extract from the mermaid element (unreliable after rendering)
                    const mermaidElement = node.querySelector('.mermaid');
                    if (mermaidElement && mermaidElement.textContent.includes('graph')) {
                        return `${fence}${lang}\n${mermaidElement.textContent.trim()}\n${fence}\n\n`;
                    }
                }
                // Check if it's a standalone mermaid diagram (legacy)
                if (node.classList && node.classList.contains('mermaid')) {
                    const fence = node.getAttribute('data-qd-fence') || '```';
                    const lang = node.getAttribute('data-qd-lang') || 'mermaid';
                    const code = node.textContent.trim();
                    return `${fence}${lang}\n${code}\n${fence}\n\n`;
                }
                // Pass through other divs
                return childContent;
            
            case 'span':
                // Inline math (math option), else pass through container elements
                return mathSource(node) ?? childContent;
                
            default:
                return childContent;
        }
    }
    
    // Walk list elements
    function walkList(listNode, isOrdered, depth = 0) {
        let result = '';
        let index = 1;
        const indent = '  '.repeat(depth);
        
        for (const child of listNode.children) {
            // The parser emits a nested list as a sibling of the <li> it
            // belongs to (not inside it), so walk it one level deeper.
            if (child.tagName === 'UL' || child.tagName === 'OL') {
                result += walkList(child, child.tagName === 'OL', depth + 1);
                continue;
            }
            if (child.tagName !== 'LI') continue;
            
            const dataQd = child.getAttribute('data-qd');
            let marker = dataQd || (isOrdered ? `${index}.` : '-');
            
            // Check for task list checkbox
            const checkbox = child.querySelector('input[type="checkbox"]');
            if (checkbox) {
                const checked = checkbox.checked ? 'x' : ' ';
                marker = '-';
                // Continuation lines (after <br>) indent to the item's text column
                const cont = '\n' + indent + ' '.repeat(marker.length + 5);
                // Get text without the checkbox
                let text = '';
                for (const node of child.childNodes) {
                    if (node.nodeType === Node.TEXT_NODE) {
                        text += mdText(node.textContent);
                    } else if (node.tagName && node.tagName !== 'INPUT') {
                        text += walkNode(node);
                    }
                }
                result += `${indent}${marker} [${checked}] ${text.trim().replace(/\n/g, cont)}\n`;
            } else {
                const cont = '\n' + indent + ' '.repeat(marker.length + 1);
                let text = '';
                let nested = '';
                
                for (const node of child.childNodes) {
                    if (node.tagName === 'UL' || node.tagName === 'OL') {
                        // Nested list placed inside the <li> (hand-written or edited HTML)
                        nested += walkList(node, node.tagName === 'OL', depth + 1);
                    } else {
                        text += walkNode(node);
                    }
                }
                
                result += `${indent}${marker} ${text.trim().replace(/\n/g, cont)}\n${nested}`;
            }
            
            index++;
        }
        
        return result;
    }
    
    // Walk table elements
    function walkTable(table) {
        let result = '';
        const alignData = table.getAttribute('data-qd-align');
        const alignments = alignData ? alignData.split(',') : [];
        
        // Process header
        const thead = table.querySelector('thead');
        if (thead) {
            const headerRow = thead.querySelector('tr');
            if (headerRow) {
                const headers = [];
                for (const th of headerRow.querySelectorAll('th')) {
                    headers.push(plainText(th).trim());
                }
                result += '| ' + headers.join(' | ') + ' |\n';
                
                // Add separator with alignment
                const separators = headers.map((_, i) => {
                    const align = alignments[i] || 'left';
                    if (align === 'center') return ':---:';
                    if (align === 'right') return '---:';
                    return '---';
                });
                result += '| ' + separators.join(' | ') + ' |\n';
            }
        }
        
        // Process body
        const tbody = table.querySelector('tbody');
        if (tbody) {
            for (const row of tbody.querySelectorAll('tr')) {
                const cells = [];
                for (const td of row.querySelectorAll('td')) {
                    cells.push(plainText(td).trim());
                }
                if (cells.length > 0) {
                    result += '| ' + cells.join(' | ') + ' |\n';
                }
            }
        }
        
        return result.trim();
    }
    
    // Process the DOM tree
    let markdown = walkNode(container);
    
    // Clean up
    markdown = markdown.replace(/\n{3,}/g, '\n\n'); // Remove excessive newlines
    markdown = markdown.trim();
    // A document that opens with an indented code block gets back the
    // start of its first line (the block indent and the code's own leading
    // spaces), which the trim above took away
    markdown = leadingCodeIndent(container) + markdown;
    if (marker) {
        const lines = markdown.split('\n');
        const openers = options.display_math
            ? displayMathOpeners(lines.map(line => line.split(marker).join('$')))
            : new Set();
        markdown = lines.map((line, i) => escapeTextDollars(line, marker, !!options.inline_math, openers.has(i))).join('\n');
    }

    // Write the reference-link definitions back, after the content
    if (refDefs.size > 0) {
        const lines = [];
        for (const { id, url, title } of refDefs.values()) {
            let line = `[${id}]: ${url}`;
            if (title) line += title.includes('"') ? ` '${title}'` : ` "${title}"`;
            lines.push(line);
        }
        markdown += '\n\n' + lines.join('\n');
    }
    
    return markdown;
};

// Override the configure method to return a bidirectional version.
// We delegate to the inner quikdown.configure so the shared closure
// machinery is exercised in both bundles (no dead code).
quikdown_bd.configure = function(options) {
    const innerParser = quikdown.configure({ ...options, bidirectional: true });
    return function(markdown) {
        return innerParser(markdown);
    };
};

// Set version
// Version is already copied from quikdown via Object.keys loop

// Export for both module and browser
/* istanbul ignore next */
if (typeof module !== 'undefined' && module.exports) {
    module.exports = quikdown_bd;
}

/* istanbul ignore next */
if (typeof window !== 'undefined') {
    window.quikdown_bd = quikdown_bd;
}

export default quikdown_bd;