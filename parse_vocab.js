/**
 * Parse SAT 高考3000词.md into structured data - V9
 *
 * V9 Strategy:
 * 1. Find ALL /pron/ occurrences
 * 2. Only keep those where 释 appears within 100 chars after the /pron/
 *    (This is the strongest signal of a real word entry)
 * 3. Take the last single word before /pron/ as the headword
 * 4. But scan back for example phrases to find the true headword
 * 5. Parse definition text between consecutive entries
 * 6. Assign to Level/List based on position
 */

const fs = require('fs');

const inputFile = 'C:\\Users\\luhon\\Documents\\Obsidian Vault\\SAT 高考3000词.md';
const outputJs = 'd:\\Desktop\\sat-vocab\\vocab-data.js';
const outputJson = 'd:\\Desktop\\sat-vocab\\vocab-data.json';

console.log('Reading file...');
const content = fs.readFileSync(inputFile, 'utf-8');

// Clean page summaries and normalize
let cleaned = content
    .replace(/(?:\b[a-zA-Z][a-zA-Z\-\'ʼ]*\s+){2,}\b(\d{1,3})\b\s+(?:\b[a-zA-Z][a-zA-Z\-\'ʼ]*\s+){0,12}K\s*[لا\s]*/g, ' ')
    .replace(/K\s+[لا]+\s*/g, ' ')
    .replace(/\s+/g, ' ');

console.log('Cleaned and normalized');

// =====================
// Find Level/List boundaries
// =====================
const levelMatches = [];
let lm;
const levelPatt = /Level (\d+)/g;
while ((lm = levelPatt.exec(cleaned)) !== null) {
    levelMatches.push({ level: parseInt(lm[1]), pos: lm.index });
}

const listMatches = [];
let lim;
const listPatt = /Word List (\d+)/g;
while ((lim = listPatt.exec(cleaned)) !== null) {
    listMatches.push({ list: parseInt(lim[1]), pos: lim.index });
}

// Build sections
const sections = [];
for (let i = 0; i < levelMatches.length; i++) {
    const lvlStart = levelMatches[i].pos;
    const lvlEnd = (i + 1 < levelMatches.length) ? levelMatches[i + 1].pos : cleaned.length;
    const lvlLists = listMatches.filter(lm => lm.pos >= lvlStart && lm.pos < lvlEnd);

    for (let j = 0; j < lvlLists.length; j++) {
        sections.push({
            level: levelMatches[i].level,
            list: lvlLists[j].list,
            startPos: lvlLists[j].pos,
            endPos: (j + 1 < lvlLists.length) ? lvlLists[j + 1].pos : lvlEnd
        });
    }
}

console.log(`Found ${sections.length} sections`);

// =====================
// STOP WORDS
// =====================
const STOP = new Set([
    'a','an','the','is','are','was','were','be','been','being',
    'it','its','he','she','they','we','you','i','my','me','us','him','her','his','our','your','their','them',
    'and','or','but','not','no','yes','for','with','nor','yet',
    'that','this','these','those','of','in','on','at','to','from',
    'by','as','has','had','have','can','do','does','did','so','will','would','could','should','shall','may','might','must',
    'if','than','then','also','such','all','each','every',
    'via','into','over','only','just','much','many','more','most',
    'now','new','old','very','here','there','where','why','what',
    'when','how','which','who',
    'see','use','used','make','made','know','known','got','get',
    'go','went','come','came','take','took','put','let','set',
    'back','way','own','well',
    'note','notes','word','list','level','about','after','before',
    'between','under','again','once','always','never','enough',
    'further','however','less','since','though','through','without',
    'around','already','another','something','really','often','near',
    'first','last','next','same','different','able','great','high',
    'low','large','small','long','short','right','left','both',
    'every','other','few','little','any','some',
    'one','two','three','four','five','six','seven','eight','nine','ten',
    'etc','per','without','within','during',
    'K','la','Notes','Note','ANT','REL','R',
    // Common example words
    'people','children','country','world','years','year','time','life',
    'money','water','work','home','house','family','group','school',
    'university','government','company','part','book','books',
    'example','case','fact','end','hand','place','point','state',
    'number','problem','system','program','question','information',
    'research','study','result','results','process','development',
    'power','city','town','war','law','name','president','student',
    'students','teacher','member','members','found','called','said',
    // Part of speech
    'n','v','adj','adv','prep','conj','pron','det','int','num',
]);

// =====================
// Process each section
// =====================
const allData = [];

for (const section of sections) {
    const sectionText = cleaned.substring(section.startPos, section.endPos);

    // Find all /pron/ occurrences
    const pronRegex = /\/[^\/\s]{1,60}\//g;
    const candidates = [];
    let pm;
    while ((pm = pronRegex.exec(sectionText)) !== null) {
        const pron = pm[0];
        const pronPos = pm.index;
        const pronEnd = pm.index + pron.length;

        // KEY FILTER: 释 must appear within 100 chars after /pron/
        const afterPron = sectionText.substring(pronEnd, Math.min(pronEnd + 100, sectionText.length));
        if (!/释/.test(afterPron)) continue;

        // Find the last single word before /pron/
        const before = sectionText.substring(Math.max(0, pronPos - 300), pronPos);
        const wordMatches = [];
        const wordRegex = /([a-zA-Z][a-zA-Z\-\'ʼ]*)/g;
        let wm;
        while ((wm = wordRegex.exec(before)) !== null) {
            wordMatches.push({ word: wm[1], pos: wm.index, end: wm.index + wm[1].length });
        }

        if (wordMatches.length === 0) continue;
        const lastWord = wordMatches[wordMatches.length - 1];

        // Stop word filter
        const wl = lastWord.word.toLowerCase();
        if (STOP.has(wl)) continue;
        if (/^\d+$/.test(lastWord.word)) continue;
        if (lastWord.word.length <= 1) continue;
        if (lastWord.word.length > 35) continue;
        if (/^[nva]\.$/i.test(lastWord.word)) continue;
        if (/[,;:]/.test(lastWord.word)) continue;

        // Filter: word preceded by '(' or '（' is a gloss (e.g., 联系(Connect))
        const charBeforeWord = before.charAt(lastWord.pos - 1);
        if (charBeforeWord === '(' || charBeforeWord === '（') continue;

        // Determine headword: check if last word is part of a longer phrase
        let headword = lastWord.word;

        if (wordMatches.length >= 2) {
            // Walk backwards through words to find the Chinese/punctuation boundary
            let phraseStart = wordMatches.length - 1;
            for (let k = wordMatches.length - 2; k >= 0; k--) {
                const curr = wordMatches[k];
                const next = wordMatches[k + 1];
                const gap = before.substring(curr.end, next.pos);
                if (/[一-鿿.!?;]/.test(gap)) break;
                phraseStart = k;
            }

            if (phraseStart < wordMatches.length - 1) {
                // Multiple adjacent words — need to pick the correct headword
                const phrase = wordMatches.slice(phraseStart);
                const phraseWords = phrase.map(p => p.word);

                // Check if phrase has function words (signals example phrase like "learn by trial and error")
                const hasFuncWord = phraseWords.some(w =>
                    /\b(the|a|an|by|in|to|of|and|or|for|with|from|on|at)\b/i.test(w)
                );

                // Collect content words (non-stop, non-POS)
                const contentWords = phrase.filter(pw => {
                    const pwl = pw.word.toLowerCase();
                    return !STOP.has(pwl) && pw.word.length > 1 &&
                        !/^[nva]\.$/i.test(pw.word) && !/[,;:]/.test(pw.word);
                });

                if (contentWords.length > 0) {
                    if (hasFuncWord) {
                        // Example phrase: headword is FIRST content word
                        headword = contentWords[0].word;
                    } else {
                        // Definition cross-ref: headword is LAST content word (closest to /pron/)
                        headword = contentWords[contentWords.length - 1].word;
                    }
                }
            }
        }

        // Final validation
        if (STOP.has(headword.toLowerCase())) continue;
        if (headword.length <= 1) continue;

        candidates.push({
            word: headword,
            pron: pron,
            pronEndPos: pronEnd
        });
    }

    // Parse definitions
    for (let i = 0; i < candidates.length; i++) {
        const entry = candidates[i];
        const defStart = entry.pronEndPos;
        let defEnd;

        if (i + 1 < candidates.length) {
            // Next entry starts where its headword appears
            // Find the next word's position in the section text
            const nextWord = candidates[i + 1].word;
            const searchStart = defStart;
            // Search for the next word near where its /pron/ is
            const nextPronEnd = candidates[i + 1].pronEndPos;
            // The next entry's headword should be just before its /pron/
            // So definition ends before the next word
            defEnd = nextPronEnd - candidates[i + 1].pron.length; // Back to before /pron/
            // Then try to find the actual word boundary
            const beforeNextPron = sectionText.substring(defStart, defEnd);
            const lastChinese = beforeNextPron.search(/[一-鿿](?!.*[一-鿿])/);
            if (lastChinese >= 0) {
                defEnd = defStart + lastChinese + 1;
            }
        } else {
            defEnd = Math.min(defStart + 5000, sectionText.length);
        }

        const defText = sectionText.substring(defStart, Math.min(defEnd, defStart + 5000));
        const parsed = parseDefinition(entry.word, entry.pron, defText, section.level, section.list);
        if (parsed) {
            allData.push(parsed);
        }
    }

    if (candidates.length > 0) {
        console.log(`  L${section.level} List ${section.list}: ${candidates.length} words`);
    }
}

console.log(`\n=== Total: ${allData.length} words ===`);

// =====================
// Deduplicate
// =====================
const seen = new Set();
const deduped = [];
for (const w of allData) {
    const key = `${w.level}|${w.list}|${w.word.toLowerCase()}`;
    if (!seen.has(key)) {
        seen.add(key);
        deduped.push(w);
    } else {
        // Keep the better definition
        const existing = deduped.find(d =>
            d.level === w.level && d.list === w.list && d.word.toLowerCase() === w.word.toLowerCase()
        );
        if (existing && w.meaning.length > existing.meaning.length && w.meaning !== '(see examples)') {
            Object.assign(existing, w);
        }
    }
}
console.log(`After dedup: ${deduped.length} words`);

// =====================
// Parse definition
// =====================
function parseDefinition(word, pron, text, level, listNum) {
    const meaningParts = [];
    const examples = [];
    const synonyms = [];
    const antonyms = [];
    const related = [];

    const markerPattern = /(释|例|近|反|形)\s*/g;
    const markers = [];
    let m;
    while ((m = markerPattern.exec(text)) !== null) {
        markers.push({ marker: m[1], index: m.index, end: m.index + m[0].length });
    }

    if (markers.length === 0) {
        const cleaned = cleanText(text);
        if (cleaned.length > 1 && !/^[a-zA-Z]+\s+\//.test(cleaned)) {
            meaningParts.push(cleaned);
        }
    } else {
        if (markers[0].index > 0) {
            const pre = text.slice(0, markers[0].index).trim();
            if (pre && pre.length > 0) {
                const cleanedPre = cleanText(pre);
                if (cleanedPre.length > 1) meaningParts.push(cleanedPre);
            }
        }

        for (let i = 0; i < markers.length; i++) {
            const mp = markers[i];
            const contentStart = mp.end;
            const contentEnd = (i + 1 < markers.length) ? markers[i + 1].index : text.length;
            const part = text.slice(contentStart, contentEnd).trim();
            const cleaned = cleanText(part);

            switch (mp.marker) {
                case '释':
                    if (cleaned.length > 1) meaningParts.push(cleaned);
                    break;
                case '例':
                    if (cleaned.length > 3) examples.push(cleaned);
                    break;
                case '近':
                    if (cleaned.length > 1) synonyms.push(cleaned);
                    break;
                case '反':
                    if (cleaned.length > 1) antonyms.push(cleaned);
                    break;
                case '形':
                    if (cleaned.length > 1) related.push(cleaned);
                    break;
            }
        }
    }

    const mf = [...new Set(meaningParts.filter(x => x.length > 1))];
    const ex = examples.filter(x => x.length > 3);
    const sy = synonyms.filter(x => x.length > 1);
    const an = antonyms.filter(x => x.length > 1);
    const re = related.filter(x => x.length > 1);

    const cleanMf = mf.map(x => {
        let t = x.replace(/\/[^\/\s]*?\//g, '');
        t = t.replace(/\s+/g, ' ').trim();
        return t;
    }).filter(x => x.length > 1);

    if (cleanMf.length === 0 && sy.length > 0) {
        const firstSyn = sy[0];
        if (/[vndja]\.|adj\.|adv\.|prep\.|[一-鿿]/.test(firstSyn)) {
            cleanMf.push(firstSyn);
            sy.shift();
        }
    }

    if (cleanMf.length === 0 && sy.length === 0 && ex.length === 0) return null;

    return {
        level, list: listNum, word, pron,
        meaning: cleanMf.join('; ') || (ex.length > 0 ? '(see examples)' : ''),
        example: ex.slice(0, 3).join(' | '),
        synonyms: sy.join(', '),
        antonyms: an.join(', '),
        related: re.join(', ')
    };
}

function cleanText(text) {
    let t = text.replace(/\s+/g, ' ').trim();
    t = t.replace(/لا/g, '').replace(/기/g, '');
    t = t.replace(/[؛،۔。]/g, '');
    t = t.replace(/^[\s\)\]}]+/, '').replace(/[\s\(\[\{]+$/, '');
    t = t.replace(/\/[^\/\s]*?\//g, '');
    return t.trim();
}

// =====================
// Generate output
// =====================
function escapeJs(text) {
    return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ').replace(/\r/g, '');
}

function generateJsFile(data, outputPath) {
    const lines = [
        '// SAT 高考3000词 - Vocabulary Database',
        '// Auto-generated from Obsidian markdown (V9 parser)',
        `// Total: ${data.length} words`,
        '',
        'const vocabularyDatabase = ['
    ];

    for (let i = 0; i < data.length; i++) {
        const e = data[i];
        const allSyn = [
            e.synonyms,
            e.antonyms ? 'ANT: ' + e.antonyms : '',
            e.related ? 'REL: ' + e.related : ''
        ].filter(Boolean).join('; ');

        lines.push(
            `  { level: ${e.level}, list: ${e.list}, ` +
            `word: "${escapeJs(e.word)}", pron: "${escapeJs(e.pron)}", ` +
            `meaning: "${escapeJs(e.meaning)}", example: "${escapeJs(e.example)}", ` +
            `synonyms: "${escapeJs(allSyn)}" }` +
            (i < data.length - 1 ? ',' : '')
        );
    }

    lines.push('];\n');
    fs.writeFileSync(outputPath, lines.join('\n'), 'utf-8');
    console.log(`Generated: ${outputPath}`);
}

generateJsFile(deduped, outputJs);
fs.writeFileSync(outputJson, JSON.stringify(deduped, null, 2), 'utf-8');
console.log(`Generated: ${outputJson}`);

// Stats
const singleWord = deduped.filter(w => !w.word.includes(' '));
const multiWord = deduped.filter(w => w.word.includes(' '));
console.log(`\n=== Stats ===`);
console.log(`Single-word: ${singleWord.length}`);
console.log(`Multi-word: ${multiWord.length}`);
console.log(`Level 1: ${deduped.filter(w => w.level === 1).length}`);
console.log(`Level 2: ${deduped.filter(w => w.level === 2).length}`);

if (multiWord.length > 0) {
    console.log(`\nMulti-word samples:`);
    multiWord.slice(0, 15).forEach(w => console.log(`  ${w.word} | ${w.pron}`));
}
