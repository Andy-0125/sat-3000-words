"""
Parse SAT 高考3000词.md into structured JavaScript data.
The markdown file has this format:
  Level N
  Word List N
  word1 /pron/ 释 def1 例 ex1 近 syn1 形 rel1
  word2 /pron/ 释 def2 ...
  ... summary line with all words ... Word List N+1

Strategy:
1. Split by Level markers
2. Within each level, split by Word List markers
3. Extract word entries using word/phrase /pron/ regex
4. Parse definition (释), example (例), synonyms (近), antonyms (反), related forms (形)
"""

import re
import json
import sys

def parse_vocab_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Split into Level sections
    level_sections = re.split(r'Level (\d+)', content)
    # level_sections will be like: ['', '1', '...content...', '2', '...content...']

    all_data = []

    for i in range(1, len(level_sections), 2):
        level_num = int(level_sections[i])
        level_content = level_sections[i + 1]
        print(f"\n=== Level {level_num} ===")

        # Split into Word Lists
        list_sections = re.split(r'Word List (\d+)', level_content)
        # list_sections: ['...preamble...', '1', '...words...', '2', '...words...', ...]

        for j in range(1, len(list_sections), 2):
            list_num = int(list_sections[j])
            list_content = list_sections[j + 1]
            words = extract_words_from_list(list_content, level_num, list_num)
            all_data.extend(words)
            print(f"  List {list_num}: {len(words)} words")

    print(f"\n=== Total: {len(all_data)} words ===")
    return all_data


def extract_words_from_list(text, level, list_num):
    """
    Extract word entries from a single word list's text content.
    Pattern: word_phrase /pronunciation/ followed by definitions
    """
    words = []

    # Regex to find word entries:
    # Word starts with a letter, may contain letters, hyphens, apostrophes, spaces (for phrases)
    # Followed by space and /pronunciation/
    # Pronunciation can contain: a-z A-Z 0-9 ǝ æ ŋ ɔ ɛ ʃ ʒ ʌ ɒ θ ð ʊ ɪ ɑ ɜ ː ' : . , ; ɝ ɚ ɾ ʔ ɨ ʉ /
    word_pattern = re.compile(
        r'([a-zA-Z][a-zA-Z\s\-\'ʼ]+?)\s+(/[a-zA-Z0-9ǝæŋɔɛʃʒʌɒθðʊɪɑɜː\'\,\.\;\:ɝɚɾʔɨʉə\s]+?/)\s*'
    )

    # Find all matches
    matches = list(word_pattern.finditer(text))

    for idx, match in enumerate(matches):
        word = match.group(1).strip()
        pron = match.group(2).strip()

        # Skip if word looks like a noise match (too many spaces, too long, etc.)
        if len(word) > 80:
            continue
        if word.lower() in ('a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been',
                            'it', 'its', 'he', 'she', 'they', 'we', 'you', 'i', 'my',
                            'and', 'or', 'but', 'not', 'no', 'yes', 'for', 'with',
                            'that', 'this', 'these', 'those', 'of', 'in', 'on', 'at',
                            'to', 'from', 'by', 'as', 'has', 'had', 'have', 'can',
                            'will', 'would', 'could', 'should', 'may', 'might', 'do',
                            'does', 'did', 'so', 'if', 'than', 'then', 'also', 'such',
                            'each', 'all', 'some', 'any', 'many', 'more', 'most', 'one',
                            'two', 'three', 'etc', 'see', 'use', 'used', 'make', 'made',
                            'new', 'old', 'very', 'just', 'like', 'into', 'over', 'only'):
            continue

        # Get the text after this word/pron until the next word/pron (or end)
        start = match.end()
        if idx + 1 < len(matches):
            end = matches[idx + 1].start()
        else:
            # Go until we hit structural markers or end
            end = len(text)

        definition_text = text[start:end].strip()

        # Parse the definition components
        entry = parse_definition(word, pron, definition_text, level, list_num)
        if entry:
            words.append(entry)

    return words


def parse_definition(word, pron, text, level, list_num):
    """
    Parse the definition text into components:
    释 = meaning (can be multiple)
    例 = example
    近 = synonym
    反 = antonym
    形 = related forms (word family)
    """
    meaning_parts = []
    examples = []
    synonyms = []
    antonyms = []
    related_forms = []

    # Remove leading Chinese punctuation/symbols
    text = text.strip()

    # Split by key markers
    # Pattern: 释|例|近|反|形 followed by content
    # Keep track of which section we're in

    # Normalize the text for parsing
    # The markers can appear multiple times for multiple meanings

    # Strategy: iterate through the text and split by markers
    current_section = 'meaning'  # default
    current_text = []

    # Use regex to find all markers
    marker_pattern = re.compile(r'(释|例|近|反|形)(?:\s*)')
    marker_positions = list(marker_pattern.finditer(text))

    if not marker_positions:
        # No markers found - the entire text might be the meaning
        meaning_parts.append(clean_text(text))
    else:
        # Process from start to first marker as first meaning
        if marker_positions[0].start() > 0:
            pre_text = text[:marker_positions[0].start()].strip()
            if pre_text:
                meaning_parts.append(clean_text(pre_text))

        for idx, mp in enumerate(marker_positions):
            marker = mp.group(1)
            # Content goes from after this marker to the next marker (or end)
            content_start = mp.end()
            if idx + 1 < len(marker_positions):
                content_end = marker_positions[idx + 1].start()
            else:
                content_end = len(text)
            part = text[content_start:content_end].strip()

            if marker == '释':
                meaning_parts.append(clean_text(part))
            elif marker == '例':
                examples.append(clean_text(part))
            elif marker == '近':
                synonyms.append(clean_text(part))
            elif marker == '反':
                antonyms.append(clean_text(part))
            elif marker == '形':
                related_forms.append(clean_text(part))

    # Filter out empty/meaningless parts
    meaning_parts = [m for m in meaning_parts if len(m) > 1]
    examples = [e for e in examples if len(e) > 2]
    synonyms = [s for s in synonyms if len(s) > 1]
    antonyms = [a for a in antonyms if len(a) > 1]
    related_forms = [r for r in related_forms if len(r) > 1]

    # Skip entries with no meaningful definition
    if not meaning_parts:
        # Try to use something as meaning
        if synonyms:
            meaning_parts = ["(see synonyms)"]
        else:
            return None

    meaning = '; '.join(meaning_parts)
    example = ' | '.join(examples[:3])  # Max 3 examples
    synonym = ', '.join(synonyms)
    antonym = ', '.join(antonyms)
    related = ', '.join(related_forms)

    return {
        'level': level,
        'list': list_num,
        'word': word,
        'pron': pron,
        'meaning': meaning,
        'example': example,
        'synonyms': synonym,
        'antonyms': antonym,
        'related': related
    }


def clean_text(text):
    """Clean up definition text"""
    # Remove excessive whitespace
    text = re.sub(r'\s+', ' ', text).strip()
    # Remove noisily-rendered characters
    text = text.replace('لا', '').strip()
    # Remove leading/trailing punctuation that looks wrong
    text = text.strip('؛،。，、')
    return text


def generate_js_file(data, output_path):
    """Generate JavaScript file with the vocabulary database"""
    with open(output_path, 'w', encoding='utf-8') as f:
        f.write('// SAT 高考3000词 - Vocabulary Database\n')
        f.write('// Auto-generated from Obsidian markdown\n')
        f.write(f'// Total: {len(data)} words\n')
        f.write('//\n')
        f.write('const vocabularyDatabase = [\n')

        for i, entry in enumerate(data):
            # Escape special characters for JS string
            word = escape_js(entry['word'])
            pron = escape_js(entry['pron'])
            meaning = escape_js(entry['meaning'])
            example = escape_js(entry['example'])
            synonyms = escape_js(entry['synonyms'])
            antonyms = escape_js(entry.get('antonyms', ''))
            related = escape_js(entry.get('related', ''))

            # Build synonyms string (include antonyms with a prefix)
            all_synonyms = synonyms
            if antonyms:
                all_synonyms += ('; ' if all_synonyms else '') + f"ANT: {antonyms}"
            if related:
                all_synonyms += ('; ' if all_synonyms else '') + f"REL: {related}"

            f.write(f'  {{ level: {entry["level"]}, list: {entry["list"]}, '
                   f'word: "{word}", pron: "{pron}", '
                   f'meaning: "{meaning}", example: "{example}", '
                   f'synonyms: "{all_synonyms}" }}')

            if i < len(data) - 1:
                f.write(',\n')
            else:
                f.write('\n')

        f.write('];\n')

    print(f"\nGenerated: {output_path}")


def escape_js(text):
    """Escape text for JavaScript string"""
    return text.replace('\\', '\\\\').replace('"', '\\"').replace('\n', ' ').replace('\r', '')


if __name__ == '__main__':
    input_file = r'C:\Users\luhon\Documents\Obsidian Vault\SAT 高考3000词.md'
    output_file = r'd:\Desktop\vocab-data.js'

    print("Parsing vocabulary file...")
    data = parse_vocab_file(input_file)
    generate_js_file(data, output_file)

    # Also output JSON for inspection
    json_output = r'd:\Desktop\vocab-data.json'
    with open(json_output, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"Generated: {json_output}")

    # Print stats
    levels = {}
    for entry in data:
        lvl = entry['level']
        lst = entry['list']
        if lvl not in levels:
            levels[lvl] = {}
        if lst not in levels[lvl]:
            levels[lvl][lst] = 0
        levels[lvl][lst] += 1

    print("\n=== Summary ===")
    for lvl in sorted(levels.keys()):
        total = sum(levels[lvl].values())
        print(f"Level {lvl}: {total} words across {len(levels[lvl])} lists")
        for lst in sorted(levels[lvl].keys()):
            print(f"  List {lst}: {levels[lvl][lst]} words")
