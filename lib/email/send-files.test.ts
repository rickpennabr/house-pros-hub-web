import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ATTACH_LIMIT_BYTES, deliveryMode, fillTemplate, formatFileSize, generateFilesEmail } from './send-files';

describe('fillTemplate', () => {
  it('fills every placeholder', () => {
    const text = fillTemplate('Hi {first_name} ({client}), {address} · {project} · {business}', {
      client: 'Bruce Gardiner',
      address: '4008 Highland Castle Ct',
      project: 'Backyard pavers',
      business: 'The Paver Pro',
    });
    assert.equal(text, 'Hi Bruce (Bruce Gardiner), 4008 Highland Castle Ct · Backyard pavers · The Paver Pro');
  });

  it('never leaves a placeholder when a value is missing', () => {
    assert.equal(fillTemplate('Hi {first_name}, {address}, {project}', {}), 'Hi there, your property, your project');
  });
});

describe('deliveryMode', () => {
  it('attaches small files and links big ones', () => {
    assert.equal(deliveryMode([1024, 2048]), 'attach');
    assert.equal(deliveryMode([ATTACH_LIMIT_BYTES]), 'attach');
    assert.equal(deliveryMode([ATTACH_LIMIT_BYTES, 1]), 'links');
  });
});

describe('formatFileSize', () => {
  it('reads as KB or MB', () => {
    assert.equal(formatFileSize(500), '1 KB');
    assert.equal(formatFileSize(1536 * 1024), '1.5 MB');
    assert.equal(formatFileSize(0), '');
  });
});

describe('generateFilesEmail', () => {
  const brand = { businessName: 'The Paver Pro' };

  it('escapes the message and file names, and lists links with the expiry note', () => {
    const html = generateFilesEmail(brand, {
      subject: 'HOA <submission>',
      message: 'See <b>this</b>',
      files: [{ name: 'plan<1>.pdf', sizeBytes: 2048, url: 'https://example.com/a?x=1&y=2' }],
    });
    assert.ok(html.includes('HOA &lt;submission&gt;'));
    assert.ok(html.includes('See &lt;b&gt;this&lt;/b&gt;'));
    assert.ok(html.includes('plan&lt;1&gt;.pdf'));
    assert.ok(html.includes('https://example.com/a?x=1&amp;y=2'));
    assert.ok(html.includes('Download links work for 30 days'));
  });

  it('says the files are attached when there are no links', () => {
    const html = generateFilesEmail(brand, { subject: 'Files', message: 'Hi', files: [{ name: 'a.pdf', sizeBytes: 10 }, { name: 'b.jpg', sizeBytes: 10 }] });
    assert.ok(html.includes('The 2 files are attached to this email'));
    assert.ok(!html.includes('Download links work'));
  });
});
