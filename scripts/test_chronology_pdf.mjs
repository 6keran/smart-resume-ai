// Run after the Chronology Rail Playwright export suite.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import Module from 'node:module';
import { chronologyFixture, allFieldsFixture } from '../e2e/chronology-fixture';

// As in the existing ATS regression suite, load the server-only modules in a local Node test.
const originalLoad = Module._load;
Module._load = function(id, ...args) {
  if (id === 'server-only') return {};
  return originalLoad.call(this, id, ...args);
};
const { extractResumeText } = await import('../src/server/services/extractResumeText.ts');
const { calculateDeterministicAtsScore } = await import('../src/server/services/deterministicAtsEngine.ts');
const dir = path.resolve(process.argv[2] || 'scripts/visual-qa/templates/chronology-rail');
const job = 'Data engineer with SQL, Python, PostgreSQL, reporting, analysis, and data modeling experience.';
const reports = [];

function tokens(text) {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function counts(words) {
  const result = new Map();
  for (const word of words) result.set(word, (result.get(word) || 0) + 1);
  return result;
}

function fieldValues(value) {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).filter(([key]) => !['id', 'lastUpdated', 'templateId', 'candidateType'].includes(key))
    .flatMap(([, child]) => fieldValues(child));
}

for (const [size, jobs] of [['short', 1], ['medium', 8], ['long', 14], ['all-fields', 1]]) {
  const data = size === 'all-fields' ? allFieldsFixture() : chronologyFixture(jobs);
  const { title: fileTitle, ...displayFields } = data;
  for (const template of ['chronology-rail', 'ats-classic']) {
    const file = template + '-' + size + '.pdf';
    const { text, method } = await extractResumeText(await readFile(path.join(dir, file)), file, 'application/pdf');
    assert.equal(method, 'pdfjs-primary');
    const result = calculateDeterministicAtsScore(text, job, 'Data Engineer');
    const scores = Object.fromEntries(['overallAtsScore','keywordMatchScore','formattingScore','contentScore','sectionScore']
      .map(key => [key, result[key]]));
    const report = { file, method, scores, sectionScores: Object.fromEntries(Object.entries(result.sectionScores).map(([k,v])=>[k,v.score])) };
    if (template === 'chronology-rail') {
      const actual = counts(tokens(text));
      const needed = counts(fieldValues(displayFields).flatMap(tokens));
      for (const [word, count] of needed) assert.ok((actual.get(word) || 0) >= count, file + ' missing field token ' + word);
      for (const marker of ['Morgan Vale', 'Transit Atlas', 'Foothill College', 'Applied Analytics']) {
        assert.equal(text.split(marker).length - 1, 1, file + ' missing or duplicated ' + marker);
      }
      assert.ok(text.trimStart().startsWith('Morgan Vale'));
      const headings = ['Professional Summary', 'Work Experience', 'Projects', 'Education', 'Skills', 'Certifications'];
      report.extractedSectionOrder = headings.sort((a,b) => text.indexOf(a) - text.indexOf(b));
      report.firstMixedLine = text.split('\n').find(line => line.includes('Work Experience') && line.includes('Education')) ?? null;
      assert.ok(text.indexOf('Work Experience') < text.indexOf('Projects'));
      report.fieldTokenCount = [...needed.values()].reduce((sum, n) => sum + n, 0);
    }
    reports.push(report);
    console.log(file, JSON.stringify(report));
  }
}
await writeFile(path.join(dir, 'pdf-results.json'), JSON.stringify(reports, null, 2) + '\n');
