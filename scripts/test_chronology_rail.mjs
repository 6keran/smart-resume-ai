import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { hasChronologyContent } from '../src/components/builder/templates/chronologySections';
import { INITIAL_RESUME_DATA } from '../src/lib/initialData';
import { RESUME_TEMPLATES, normalizeTemplateId } from '../src/lib/templates';
import { allFieldsFixture } from '../e2e/chronology-fixture';

const { default: ChronologyRailTemplate } = createRequire(import.meta.url)('../src/components/builder/templates/ChronologyRailTemplate.tsx');
const render = data => renderToStaticMarkup(React.createElement(ChronologyRailTemplate, { data }));
const sectionIds = html => [...html.matchAll(/data-section="([^"]+)"/g)].map(match => match[1]);

test('registry describes the designer layout and retains aliases and unknown-id fallback', () => {
  const matches = RESUME_TEMPLATES.filter(t => t.id === 'chronology-rail');
  assert.equal(matches.length, 1);
  const item = matches[0];
  assert.deepEqual([item.columns, item.atsLabel, item.typicalPages, item.supportsPhoto, item.isAtsFriendly, item.atsScoreRating],
    [2, 'Designer layout', [1, 2], false, false, undefined]);
  assert.deepEqual(item.recommendedFor, ['Experienced']);
  assert.match(item.atsNote, /columns/);
  for (const t of RESUME_TEMPLATES) assert.equal(normalizeTemplateId(t.id), t.id);
  assert.equal(normalizeTemplateId('contemporary'), 'modern-two-column');
  assert.equal(normalizeTemplateId('future-template'), 'ats-classic');
});

test('blank builder defaults produce no names, dates, labels, or example content', () => {
  assert.equal(hasChronologyContent(INITIAL_RESUME_DATA), false);
  assert.equal(render(INITIAL_RESUME_DATA).replace(/<[^>]*>/g, ''), '');
});

test('sparse and hidden-only drafts do not trigger the example', () => {
  const sparse = { ...INITIAL_RESUME_DATA, education: [{ id: 'a', honors: 'Book prize' }] };
  assert.deepEqual(sectionIds(render(sparse)), ['education']);
  assert.match(render(sparse), /Book prize/);
  assert.equal(hasChronologyContent(sparse), true);
  const hidden = { ...sparse, hiddenSections: ['education'] };
  assert.equal(hasChronologyContent(hidden), true);
  assert.deepEqual(sectionIds(render(hidden)), []);
});

test('all user fields render, including legacy strings, skill levels and links', () => {
  const data = allFieldsFixture();
  const html = render(data);
  function check(value, key = '') {
    if (['id', 'candidateType', 'templateId', 'lastUpdated'].includes(key)) return;
    if (typeof value === 'string') {
      for (const word of value.split(/[\s()]+/).filter(Boolean)) assert.ok(html.includes(word), key + ' missing ' + word);
    } else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => check(v, k));
  }
  const { title: documentTitle, ...fields } = data;
  check(fields);
  assert.match(html, /href="mailto:morgan@example.invalid"/);
  assert.match(html, /href="https:\/\/verify.example.invalid"/);
  assert.match(html, /href="tel:\+1 202 555 0136"/);
  assert.doesNotMatch(html, /<img|<table|<svg/);
  assert.match(html, /<h1>Morgan Vale<\/h1>/);
});

test('explicit order spans columns and visibility filters personal, optional and individual custom sections', () => {
  const data = allFieldsFixture();
  data.sectionOrder = ['languages', 'projects', 'summary', 'education', 'experience', 'customSections'];
  data.hiddenSections = ['personal', 'education', 'softSkills', 'volunteering'];
  const html = render(data);
  assert.deepEqual(sectionIds(html).slice(0, 4), ['languages', 'projects', 'summary', 'experience']);
  assert.doesNotMatch(html, /Morgan Vale|Foothill College|Facilitation|Hosted library/);
  data.hiddenSections = ['customSections'];
  assert.doesNotMatch(render(data), /Volunteering/);
});

test('factory ordering uses the template hierarchy; rendering never mutates saved data', () => {
  const data = { ...allFieldsFixture(), sectionOrder: INITIAL_RESUME_DATA.sectionOrder };
  const snapshot = JSON.stringify(data);
  assert.deepEqual(sectionIds(render(data)).slice(0, 6), ['summary', 'objective', 'experience', 'projects', 'education', 'skills']);
  assert.equal(JSON.stringify(data), snapshot);
});

test('very long words, multiline descriptions and oversized roles retain their first and last characters', () => {
  const data = allFieldsFixture();
  data.projects[0].link = 'https://example.invalid/' + 'a'.repeat(450);
  data.experience[0].bulletPoints = Array.from({length: 100}, (_, i) => 'Workshop item ' + i + '.');
  data.summary = 'Line one.\nLine two.';
  const html = render(data);
  for (const value of [data.projects[0].link, data.summary, ...data.experience[0].bulletPoints]) assert.ok(html.includes(value));
});
