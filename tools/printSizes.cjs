#!/usr/bin/env node

/**
 * Print a size table for the dist/ bundles: original, minified, and
 * minified + gzipped (level 9, as in pages/downloads.json). Gzipped is what
 * most users download from a CDN or a server with compression on.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m'
};

const distDir = path.join(__dirname, '..', 'dist');

function formatSize(bytes) {
    return bytes === null ? '—' : `${(bytes / 1024).toFixed(1)} KB`;
}

function readFile(name) {
    try {
        return fs.readFileSync(path.join(distDir, name));
    } catch {
        return null;
    }
}

function gzipSize(content) {
    return content ? zlib.gzipSync(content, { level: 9 }).length : null;
}

// Group title, colour, and [label, original, minified] rows
const GROUPS = [
    ['QuikDown Core', colors.yellow, 'quikdown'],
    ['QuikDown Bidirectional', colors.magenta, 'quikdown_bd'],
    ['Quikdown Editor', colors.blue, 'quikdown_edit'],
    ['AST', colors.cyan, 'quikdown_ast'],
    ['AST → JSON', colors.cyan, 'quikdown_json'],
    ['AST → YAML', colors.cyan, 'quikdown_yaml'],
    ['AST → HTML', colors.cyan, 'quikdown_ast_html'],
];

const W = [27, 10, 10, 10, 10];
const line = (l, m, r) => l + W.map(w => '─'.repeat(w + 2)).join(m) + r;
const row = cells => '│ ' + cells.map((c, i) => (i === 0 ? c.padEnd(W[i]) : c.padStart(W[i]))).join(' │ ') + ' │';
const titleRow = (title, color) => '│ ' + color + colors.bright + title.padEnd(W[0]) + colors.reset + ' │ ' + W.slice(1).map(w => ' '.repeat(w)).join(' │ ') + ' │';

function printRow(label, originalName, minifiedName) {
    const original = readFile(originalName);
    const minified = minifiedName ? readFile(minifiedName) : null;
    const reduction = original && minified
        ? `${((1 - minified.length / original.length) * 100).toFixed(1)}%`
        : 'N/A';
    console.log(row([
        label,
        formatSize(original ? original.length : null),
        formatSize(minified ? minified.length : null),
        formatSize(gzipSize(minified)),
        reduction
    ]));
}

function printBuildSizes() {
    const rule = '═'.repeat(83);
    console.log('\n' + colors.bright + colors.cyan + rule + colors.reset);
    console.log(colors.bright + colors.cyan + '                         QuikDown Build Size Summary' + colors.reset);
    console.log(colors.bright + colors.cyan + rule + colors.reset);

    console.log(line('┌', '┬', '┐'));
    console.log(row(['File', 'Original', 'Minified', 'Gzipped', 'Reduction']));

    for (const [title, color, base] of GROUPS) {
        console.log(line('├', '┼', '┤'));
        console.log(titleRow(title, color));
        console.log(line('├', '┼', '┤'));
        printRow(`  ${base}.esm.js`, `${base}.esm.js`, `${base}.esm.min.js`);
        printRow(`  ${base}.umd.js`, `${base}.umd.js`, `${base}.umd.min.js`);
        printRow(`  ${base}.cjs`, `${base}.cjs`, null);
    }

    console.log(line('├', '┼', '┤'));
    console.log(titleRow('CSS Themes', colors.green));
    console.log(line('├', '┼', '┤'));
    printRow('  quikdown.light.css', 'quikdown.light.css', 'quikdown.light.min.css');
    printRow('  quikdown.dark.css', 'quikdown.dark.css', 'quikdown.dark.min.css');
    console.log(line('└', '┴', '┘'));

    console.log('\n' + colors.bright + 'Key Bundle Sizes (minified / gzipped):' + colors.reset);
    for (const [label, color, file] of [
        ['Quikdown Core', colors.cyan, 'quikdown.esm.min.js'],
        ['Quikdown BD', colors.magenta, 'quikdown_bd.esm.min.js'],
        ['Quikdown Editor', colors.blue, 'quikdown_edit.esm.min.js'],
    ]) {
        const content = readFile(file);
        if (content) {
            console.log(`  ${color}●${colors.reset} ${label.padEnd(17)} ${colors.bright}${formatSize(content.length)} / ${formatSize(gzipSize(content))}${colors.reset}`);
        }
    }
    console.log('\n');
}

if (require.main === module) {
    printBuildSizes();
}

module.exports = printBuildSizes;
