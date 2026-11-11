const normalize = value => String(value ?? '').normalize('NFKC').trim().toLocaleLowerCase();
export function searchReceiveProducts(products, query, lines = []) {
  const added = new Set(lines.map(line => String(line.productId)));
  const q = normalize(query), terms = q.split(/\s+/).filter(Boolean);
  return products.filter(product => !added.has(String(product.id))).map(product => {
    const codes = [product.code, product.sku, product.barCode, product.barcode].map(normalize);
    const names = [typeof product.name === 'object' ? product.name?.en : product.name, product.nameEn, product.nameKh, product.name?.kh, product.description].map(normalize);
    const searchable = [...codes, ...names].join(' ');
    const score = q && codes.includes(q) ? 0 : q && names.some(name => name.startsWith(q)) ? 1 : 2;
    return { product, score, match: terms.every(term => searchable.includes(term)) };
  }).filter(result => result.match).sort((a, b) => a.score - b.score).map(result => result.product);
}
