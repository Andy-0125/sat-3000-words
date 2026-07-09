/**
 * SAT Vocab Builder — Application Logic
 * Depends on: vocabularyDatabase (from vocab-data.js)
 */

// Use vocabularyDatabase from vocab-data.js, fallback to empty array
const database = typeof vocabularyDatabase !== 'undefined' ? vocabularyDatabase : [];

let currentQueue = [];
let currentWordIndex = 0;
let isReviewMode = false;
let initialQueueLength = 0;
let vocabBook = JSON.parse(localStorage.getItem('satVocabBook')) || [];
let reviewWords = JSON.parse(localStorage.getItem('satReviewWords')) || [];

// Update total word count on home screen
document.addEventListener('DOMContentLoaded', function() {
    const countEl = document.getElementById('total-word-count');
    if (countEl) countEl.textContent = database.length;
    updateReviewBadge();
});

// ========== Screen Navigation ==========

function showScreen(screenId) {
    document.querySelectorAll('.container').forEach(el => el.classList.add('hidden'));
    const target = document.getElementById(screenId);
    if (target) target.classList.remove('hidden');

    if (screenId === 'level-select') {
        isReviewMode = false;
        renderLists(false);
    }
    if (screenId === 'review-select') {
        isReviewMode = true;
        renderReviewLists();
    }
    if (screenId === 'vocab-book-screen') {
        renderVocabBook();
    }
    if (screenId === 'home-screen') {
        updateReviewBadge();
    }
}

function exitToHome() {
    // Vocab book and review words are already saved to localStorage on each change
    // Just navigate home
    showScreen('home-screen');
}

// ========== Review Badge ==========

function updateReviewBadge() {
    const badge = document.getElementById('review-badge');
    if (!badge) return;
    const count = reviewWords.length;
    if (count > 0) {
        badge.textContent = count;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
}

// ========== List Rendering ==========

function renderLists(isReview) {
    isReviewMode = isReview;
    const container = document.getElementById('lists-container');
    if (!container) return;
    container.innerHTML = '';

    // Group words by level and list
    const levels = {};
    for (const w of database) {
        if (!levels[w.level]) levels[w.level] = new Set();
        levels[w.level].add(w.list);
    }

    const sortedLevels = Object.keys(levels).sort((a, b) => a - b);

    for (const lvl of sortedLevels) {
        const maxList = Math.max(...levels[lvl]);

        const title = document.createElement('h3');
        title.className = 'level-header';
        const wordCount = database.filter(w => w.level === parseInt(lvl)).length;
        title.innerText = 'Level ' + lvl + ' (' + wordCount + ' words)';
        container.appendChild(title);

        for (let i = 1; i <= maxList; i++) {
            if (!levels[lvl].has(i)) continue;
            const listWords = database.filter(w => w.level === parseInt(lvl) && w.list === i).length;

            const btn = document.createElement('button');
            btn.className = 'list-btn';
            btn.innerText = 'List ' + i + ' (' + listWords + ')';
            btn.onclick = () => startLearning(parseInt(lvl), i);
            container.appendChild(btn);
        }
    }
}

function renderReviewLists() {
    const container = document.getElementById('review-lists-container');
    const noWords = document.getElementById('no-review-words');
    if (!container) return;
    container.innerHTML = '';

    if (reviewWords.length === 0) {
        if (noWords) noWords.classList.remove('hidden');
        return;
    }

    if (noWords) noWords.classList.add('hidden');

    // Group review words by level and list
    const levels = {};
    for (const w of reviewWords) {
        if (!levels[w.level]) levels[w.level] = {};
        if (!levels[w.level][w.list]) levels[w.level][w.list] = 0;
        levels[w.level][w.list]++;
    }

    const sortedLevels = Object.keys(levels).sort((a, b) => a - b);

    for (const lvl of sortedLevels) {
        const totalInLevel = Object.values(levels[lvl]).reduce((a, b) => a + b, 0);
        const title = document.createElement('h3');
        title.className = 'level-header';
        title.innerText = 'Level ' + lvl + ' (' + totalInLevel + ' to review)';
        container.appendChild(title);

        const sortedLists = Object.keys(levels[lvl]).sort((a, b) => a - b);
        for (const listNum of sortedLists) {
            const count = levels[lvl][listNum];
            const btn = document.createElement('button');
            btn.className = 'list-btn';
            btn.innerText = 'List ' + listNum + ' (' + count + ')';
            btn.onclick = () => startReviewLearning(parseInt(lvl), parseInt(listNum));
            container.appendChild(btn);
        }
    }
}

// ========== Learning Logic ==========

function startLearning(level, list) {
    currentQueue = database.filter(w => w.level === level && w.list === list);

    if (currentQueue.length === 0) {
        alert('This list has no data!');
        return;
    }

    // Shuffle for better learning
    currentQueue = shuffleArray([...currentQueue]);
    currentWordIndex = 0;
    initialQueueLength = currentQueue.length;

    document.getElementById('mode-title').innerText = 'Learning Level ' + level + ' List ' + list;
    showScreen('learning-screen');
    displayCurrentWord();
}

function startReviewLearning(level, list) {
    // Only include words from reviewWords that match this level/list
    currentQueue = reviewWords.filter(w => w.level === level && w.list === list);

    if (currentQueue.length === 0) {
        alert('No words to review in this list!');
        return;
    }

    // Shuffle
    currentQueue = shuffleArray([...currentQueue]);
    currentWordIndex = 0;
    initialQueueLength = currentQueue.length;

    document.getElementById('mode-title').innerText = 'Review Level ' + level + ' List ' + list;
    showScreen('learning-screen');
    displayCurrentWord();
}

function displayCurrentWord() {
    if (currentQueue.length === 0) {
        if (isReviewMode) {
            alert('Done! All review words completed.');
        } else {
            alert('Done! All words completed.');
        }
        showScreen('home-screen');
        return;
    }

    document.getElementById('word-count').innerText = currentQueue.length;

    // Update progress bar
    const progress = ((initialQueueLength - currentQueue.length) / initialQueueLength) * 100;
    const progressFill = document.getElementById('progress-fill');
    if (progressFill) progressFill.style.width = progress + '%';

    document.getElementById('current-word').innerText = currentQueue[0].word;
    document.getElementById('action-buttons').classList.remove('hidden');
    document.getElementById('word-details').classList.add('hidden');
}

function handleAnswer(status) {
    const word = currentQueue[0];

    if (status === 'know') {
        if (isReviewMode) {
            // Remove from reviewWords (mastered)
            reviewWords = reviewWords.filter(w =>
                !(w.word === word.word && w.level === word.level && w.list === word.list)
            );
            localStorage.setItem('satReviewWords', JSON.stringify(reviewWords));
        }
        currentQueue.shift();
        displayCurrentWord();
    } else {
        // Unknown or unsure — show details
        displayWordDetails(word);

        if (status === 'dont_know') {
            if (!isReviewMode) {
                // Learning mode: add to reviewWords for later review
                const alreadyInReview = reviewWords.some(w =>
                    w.word === word.word && w.level === word.level && w.list === word.list
                );
                if (!alreadyInReview) {
                    reviewWords.push(word);
                    localStorage.setItem('satReviewWords', JSON.stringify(reviewWords));
                }
            }
            // In review mode: re-queue at end for re-testing
            if (isReviewMode) {
                const failedWord = currentQueue.shift();
                currentQueue.push(failedWord);
                initialQueueLength = currentQueue.length;
            } else {
                currentQueue.shift();
            }
        } else {
            // 'unsure' — remove after showing details
            currentQueue.shift();
        }
    }
}

function displayWordDetails(word) {
    document.getElementById('detail-pron').innerText = word.pron || '(none)';
    document.getElementById('detail-meaning').innerText = word.meaning || '(none)';
    document.getElementById('detail-example').innerText = word.example || '(none)';
    document.getElementById('detail-synonyms').innerText = word.synonyms || 'none';

    document.getElementById('action-buttons').classList.add('hidden');
    document.getElementById('word-details').classList.remove('hidden');
}

function nextWord() {
    displayCurrentWord();
}

// ========== Vocab Book ==========

function addToVocabBook() {
    const wordText = document.getElementById('current-word').innerText;
    if (!wordText) return;

    const wordObj = database.find(w => w.word === wordText);
    if (!wordObj) {
        alert('Could not find data for this word.');
        return;
    }

    const existing = vocabBook.find(w => w.word === wordText);
    if (!existing) {
        vocabBook.push(wordObj);
        localStorage.setItem('satVocabBook', JSON.stringify(vocabBook));
        alert('"' + wordText + '" added to Vocab Book!');
    } else {
        alert('"' + wordText + '" is already in your Vocab Book!');
    }
}

function showVocabBook() {
    showScreen('vocab-book-screen');
}

function renderVocabBook(filter) {
    const listDiv = document.getElementById('vocab-list');
    if (!listDiv) return;
    listDiv.innerHTML = '';

    let displayList = [...vocabBook];
    if (filter) {
        const q = filter.toLowerCase();
        displayList = vocabBook.filter(w =>
            w.word.toLowerCase().includes(q) ||
            w.meaning.toLowerCase().includes(q)
        );
    }

    if (displayList.length === 0) {
        listDiv.innerHTML = '<p style="text-align:center; color:#999;">Your Vocab Book is empty.</p>';
        return;
    }

    for (let i = 0; i < displayList.length; i++) {
        const w = displayList[i];
        const div = document.createElement('div');
        div.style.cssText = 'margin: 10px 0; padding: 10px; background: #f9f9f9; border-radius: 5px;';

        div.innerHTML =
            '<p style="margin: 0 0 5px 0;">' +
                '<strong style="font-size: 18px;">' + (i + 1) + '. ' + w.word + '</strong>' +
                '<span style="color: #7f8c8d; font-size: 14px;"> ' + (w.pron || '') + '</span>' +
            '</p>' +
            '<p style="margin: 0 0 5px 0; font-size: 14px;">' + (w.meaning || '') + '</p>' +
            '<p style="margin: 0; font-size: 12px; color: #999;">' + (w.example ? 'Ex: ' + w.example : '') + '</p>' +
            '<button onclick="removeFromVocabBook(\'' + w.word.replace(/'/g, "\\'") + '\')"' +
                ' style="padding: 2px 8px; margin-top: 5px; font-size: 12px; background: #e74c3c; color: white; border: none; border-radius: 3px; cursor: pointer;">' +
                'Remove' +
            '</button>';
        listDiv.appendChild(div);
    }
}

function filterVocabBook() {
    const query = document.getElementById('vocab-search').value;
    renderVocabBook(query);
}

function removeFromVocabBook(word) {
    vocabBook = vocabBook.filter(w => w.word !== word);
    localStorage.setItem('satVocabBook', JSON.stringify(vocabBook));
    renderVocabBook();
}

function clearVocabBook() {
    if (confirm('Are you sure you want to clear your entire Vocab Book? This cannot be undone.')) {
        vocabBook = [];
        localStorage.removeItem('satVocabBook');
        renderVocabBook();
    }
}

function exportVocabBook() {
    if (vocabBook.length === 0) {
        alert('Vocab Book is empty. Nothing to export.');
        return;
    }

    let text = 'SAT Vocab Builder — Vocab Book Export\n';
    text += '='.repeat(50) + '\n\n';

    for (let i = 0; i < vocabBook.length; i++) {
        const w = vocabBook[i];
        text += (i + 1) + '. ' + w.word + ' ' + (w.pron || '') + '\n';
        text += '   Meaning: ' + (w.meaning || '') + '\n';
        if (w.example) text += '   Example: ' + w.example + '\n';
        if (w.synonyms) text += '   Synonyms: ' + w.synonyms + '\n';
        text += '\n';
    }

    // Create download
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'SAT_VocabBook_' + new Date().toISOString().slice(0, 10) + '.txt';
    a.click();
    URL.revokeObjectURL(url);
}

// ========== Utilities ==========

function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

// ========== Keyboard Navigation ==========

document.addEventListener('keydown', function(e) {
    const learningScreen = document.getElementById('learning-screen');
    if (!learningScreen || learningScreen.classList.contains('hidden')) return;

    const detailsVisible = !document.getElementById('word-details').classList.contains('hidden');

    if (detailsVisible) {
        // When details are shown
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
            e.preventDefault();
            nextWord();
        }
    } else {
        // When showing word, awaiting answer
        switch (e.key) {
            case '1':
            case 'ArrowLeft':
                e.preventDefault();
                handleAnswer('know');
                break;
            case '2':
            case 'ArrowDown':
                e.preventDefault();
                handleAnswer('unsure');
                break;
            case '3':
            case 'ArrowRight':
                e.preventDefault();
                handleAnswer('dont_know');
                break;
        }
    }
});
