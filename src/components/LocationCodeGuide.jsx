import React from 'react';

export default function LocationCodeGuide() {
  const parts = [
    ['R01', 'Fixture / លេខទូ ឬជួរ', 'Dry shelf row 01'],
    ['A', 'Face / ខាង', 'Face A or B of the fixture'],
    ['01', 'Bay / ផ្នែក', 'Bay number on that face; A01 = face A, bay 01'],
    ['A–G', 'Level / កម្រិត', 'A = bottom/base; B, C, D, E, F, G go upward'],
  ];
  return <section className="card" aria-label="Location code guide"
    style={{ marginBottom: '1.25rem', padding: '1.25rem', borderLeft: '4px solid var(--primary)' }}>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
      <strong>B'Groceries Location Code Format: <code>R01-A01-A</code></strong>
      <span className="count-pill light">Fixture • Face • Bay • Level</span>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.5rem' }}>
      {parts.map(([code, title, description]) => <div key={title}
        style={{ padding: '0.65rem 0.75rem', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
        <div style={{ color: 'var(--primary)', fontWeight: 800 }}>{code}</div>
        <div style={{ fontWeight: 600 }}>{title}</div>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{description}</div>
      </div>)}
    </div>
    <p style={{ margin: '0.75rem 0 0', fontSize: '0.85rem' }}>
      Each bay has an English and Khmer category shared by its levels. For example,
      R01-A01 = SPECIAL PRICE / តម្លៃពិសេស. The final A is a shelf level, not a product position.
    </p>
    <p style={{ margin: '0.5rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
      This example describes dry shelves. Other fixtures keep their Excel codes, such as CH01-A and DISP01-A1A.
      Available levels vary by fixture. Overview contains instructions; Bay Map shows categories and levels from top to bottom.
    </p>
  </section>;
}
